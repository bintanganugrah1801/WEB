import type {
  Tariff,
  TariffComponent,
  TariffSnapshot,
  TariffVersion,
} from '@/types/domain';

export const FORMULA_VERSION = 'v1.0.0';

/** Round kWh to 4 decimal places cleanly */
export function roundKwh(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

/** Round IDR currency to 2 decimal places (or whole rupiah) */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getActiveTariffVersion(tariff: Tariff, atDate = new Date()): TariffVersion | null {
  const ts = atDate.getTime();
  const valid = tariff.versions
    .filter((v) => {
      const from = new Date(v.effectiveFrom).getTime();
      const to = v.effectiveTo ? new Date(v.effectiveTo).getTime() : Infinity;
      return ts >= from && ts <= to;
    })
    .sort((a, b) => b.versionNumber - a.versionNumber);

  if (valid.length > 0) return valid[0];
  const sorted = [...tariff.versions].sort((a, b) => b.versionNumber - a.versionNumber);
  return sorted[0] ?? null;
}

function buildComponentBreakdown(
  baseEnergyCost: number,
  components: TariffComponent[],
  targetScope: 'bill' | 'token'
) {
  const active = components.filter((c) => {
    if (!c.isActive) return false;
    if (targetScope === 'token') return c.appliesTo === 'token' || c.appliesTo === 'energy';
    return c.appliesTo === 'energy' || c.appliesTo === 'total';
  });

  const percentageEnergyComponents = active.filter(
    (c) => c.componentType === 'percentage' && c.appliesTo !== 'total'
  );
  const fixedComponents = active.filter((c) => c.componentType === 'fixed');
  const percentageTotalComponents = active.filter(
    (c) => c.componentType === 'percentage' && c.appliesTo === 'total'
  );

  const items: TariffSnapshot['components'] = [];
  let runningSubtotal = baseEnergyCost;

  for (const comp of percentageEnergyComponents) {
    const amount = roundMoney(baseEnergyCost * (comp.value / 100));
    runningSubtotal += amount;
    items.push({
      name: comp.name,
      componentType: comp.componentType,
      value: comp.value,
      appliesTo: comp.appliesTo,
      calculatedAmount: amount,
    });
  }

  for (const comp of fixedComponents) {
    const amount = roundMoney(comp.value);
    runningSubtotal += amount;
    items.push({
      name: comp.name,
      componentType: comp.componentType,
      value: comp.value,
      appliesTo: comp.appliesTo,
      calculatedAmount: amount,
    });
  }

  for (const comp of percentageTotalComponents) {
    const amount = roundMoney(runningSubtotal * (comp.value / 100));
    runningSubtotal += amount;
    items.push({
      name: comp.name,
      componentType: comp.componentType,
      value: comp.value,
      appliesTo: comp.appliesTo,
      calculatedAmount: amount,
    });
  }

  const componentsTotal = roundMoney(items.reduce((sum, i) => sum + i.calculatedAmount, 0));
  return { items, componentsTotal };
}

export function createTariffSnapshot(
  tariff: Tariff,
  version: TariffVersion,
  breakdownItems: TariffSnapshot['components']
): TariffSnapshot {
  return {
    tariffId: tariff.id,
    tariffName: tariff.name,
    versionId: version.id,
    versionNumber: version.versionNumber,
    ratePerKwh: version.ratePerKwh,
    sourceReference: version.sourceReference,
    effectiveFrom: version.effectiveFrom,
    isCustom: tariff.isCustom,
    components: breakdownItems,
  };
}

export interface MeterCalculationInput {
  startReading: number;
  endReading: number;
  isRollover?: boolean;
  maxDigits?: number;
  tariff: Tariff;
  version: TariffVersion;
}

export interface CalculationOutput {
  energyKwh: number;
  energyCost: number;
  componentsTotal: number;
  totalCost: number;
  tariffSnapshot: TariffSnapshot;
}

export function calculateMeterConsumption(input: MeterCalculationInput): CalculationOutput {
  const { startReading, endReading, isRollover = false, maxDigits = 6, tariff, version } = input;

  if (startReading < 0 || endReading < 0 || Number.isNaN(startReading) || Number.isNaN(endReading)) {
    throw new Error('Angka meter tidak boleh bernilai negatif atau kosong.');
  }

  let kwhUsed: number;
  if (endReading < startReading) {
    if (!isRollover) {
      throw new Error(
        'Angka meter akhir lebih kecil dari angka meter awal. Aktifkan opsi rollover/reset meter jika meter berputar kembali ke 0.'
      );
    }
    const rolloverCap = Math.pow(10, maxDigits);
    if (startReading >= rolloverCap) {
      throw new Error('Angka meter awal melebihi kapasitas digit meter yang dikonfigurasi.');
    }
    kwhUsed = roundKwh(rolloverCap - startReading + endReading);
  } else {
    kwhUsed = roundKwh(endReading - startReading);
  }

  const energyCost = roundMoney(kwhUsed * version.ratePerKwh);
  const { items, componentsTotal } = buildComponentBreakdown(energyCost, version.components, 'bill');
  const totalCost = roundMoney(energyCost + componentsTotal);

  return {
    energyKwh: kwhUsed,
    energyCost,
    componentsTotal,
    totalCost,
    tariffSnapshot: createTariffSnapshot(tariff, version, items),
  };
}

export interface ApplianceWattInput {
  wattage: number;
  quantity: number;
  hoursPerDay: number;
  daysPerMonth: number;
  tariff: Tariff;
  version: TariffVersion;
}

export function calculateApplianceWatt(input: ApplianceWattInput): CalculationOutput {
  const { wattage, quantity, hoursPerDay, daysPerMonth, tariff, version } = input;

  if (wattage <= 0) throw new Error('Daya perangkat (Watt) harus lebih dari 0.');
  if (quantity < 1) throw new Error('Jumlah unit minimal 1.');
  if (hoursPerDay < 0 || hoursPerDay > 24) throw new Error('Jam pemakaian per hari harus antara 0 hingga 24 jam.');
  if (daysPerMonth < 1 || daysPerMonth > 31) throw new Error('Hari pemakaian harus antara 1 hingga 31 hari.');

  const energyKwh = roundKwh((wattage * quantity * hoursPerDay * daysPerMonth) / 1000);
  const energyCost = roundMoney(energyKwh * version.ratePerKwh);
  const { items, componentsTotal } = buildComponentBreakdown(energyCost, version.components, 'bill');
  const totalCost = roundMoney(energyCost + componentsTotal);

  return {
    energyKwh,
    energyCost,
    componentsTotal,
    totalCost,
    tariffSnapshot: createTariffSnapshot(tariff, version, items),
  };
}

export interface MultiApplianceItemInput {
  applianceId?: string | null;
  name: string;
  wattage: number;
  quantity: number;
  hoursPerDay: number;
  daysPerMonth: number;
}

export function calculateMultiAppliance(
  itemsInput: MultiApplianceItemInput[],
  tariff: Tariff,
  version: TariffVersion
) {
  if (itemsInput.length === 0) {
    throw new Error('Pilih atau tambahkan minimal satu perangkat untuk simulasi.');
  }

  const calculatedItems = itemsInput.map((item) => {
    if (item.wattage <= 0 || item.quantity < 1 || item.hoursPerDay < 0 || item.hoursPerDay > 24) {
      throw new Error(`Input tidak valid pada perangkat "${item.name}".`);
    }
    const energyKwh = roundKwh(
      (item.wattage * item.quantity * item.hoursPerDay * item.daysPerMonth) / 1000
    );
    const estimatedCost = roundMoney(energyKwh * version.ratePerKwh);
    return {
      ...item,
      energyKwh,
      estimatedCost,
    };
  });

  const energyKwh = roundKwh(calculatedItems.reduce((s, i) => s + i.energyKwh, 0));
  const energyCost = roundMoney(energyKwh * version.ratePerKwh);
  const { items: breakdownItems, componentsTotal } = buildComponentBreakdown(
    energyCost,
    version.components,
    'bill'
  );
  const totalCost = roundMoney(energyCost + componentsTotal);

  return {
    items: calculatedItems,
    energyKwh,
    energyCost,
    componentsTotal,
    totalCost,
    tariffSnapshot: createTariffSnapshot(tariff, version, breakdownItems),
  };
}

export interface TokenCalculationInput {
  mode: 'nominal_to_kwh' | 'kwh_to_nominal';
  nominalAmount?: number;
  targetKwh?: number;
  tariff: Tariff;
  version: TariffVersion;
}

export function calculateTokenPln(input: TokenCalculationInput): CalculationOutput & { nominalInput: number } {
  const { mode, nominalAmount = 0, targetKwh = 0, tariff, version } = input;
  if (version.ratePerKwh <= 0) {
    throw new Error('Tarif per kWh harus lebih besar dari 0 untuk kalkulasi token.');
  }

  const activeTokenComponents = version.components.filter(
    (c) => c.isActive && (c.appliesTo === 'token' || c.appliesTo === 'energy')
  );
  const fixedSum = activeTokenComponents
    .filter((c) => c.componentType === 'fixed')
    .reduce((s, c) => s + c.value, 0);
  const pctSum = activeTokenComponents
    .filter((c) => c.componentType === 'percentage')
    .reduce((s, c) => s + c.value, 0);

  if (mode === 'nominal_to_kwh') {
    if (nominalAmount <= fixedSum) {
      throw new Error(
        `Nominal pembelian harus lebih besar dari total biaya tetap (${fixedSum.toLocaleString('id-ID')}).`
      );
    }
    const netAfterAdmin = nominalAmount - fixedSum;
    // netAfterAdmin = energyBudget * (1 + pctSum/100)
    const energyBudget = roundMoney(netAfterAdmin / (1 + pctSum / 100));
    const energyKwh = roundKwh(energyBudget / version.ratePerKwh);
    const { items, componentsTotal } = buildComponentBreakdown(energyBudget, version.components, 'token');

    return {
      energyKwh,
      energyCost: energyBudget,
      componentsTotal,
      totalCost: roundMoney(nominalAmount),
      nominalInput: roundMoney(nominalAmount),
      tariffSnapshot: createTariffSnapshot(tariff, version, items),
    };
  } else {
    if (targetKwh <= 0) {
      throw new Error('Target kWh harus lebih dari 0.');
    }
    const energyCost = roundMoney(targetKwh * version.ratePerKwh);
    const { items, componentsTotal } = buildComponentBreakdown(energyCost, version.components, 'token');
    const totalCost = roundMoney(energyCost + componentsTotal);

    return {
      energyKwh: roundKwh(targetKwh),
      energyCost,
      componentsTotal,
      totalCost,
      nominalInput: totalCost,
      tariffSnapshot: createTariffSnapshot(tariff, version, items),
    };
  }
}
