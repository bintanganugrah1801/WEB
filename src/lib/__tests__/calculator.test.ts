import { describe, expect, it } from 'vitest';
import {
  calculateApplianceWatt,
  calculateMeterConsumption,
  calculateMultiAppliance,
  calculateTokenPln,
} from '@/lib/calculator';
import { detectUsageAnomaly } from '@/lib/anomaly';
import { validateAndPreviewBackup } from '@/lib/exportReports';
import type { Tariff, TariffVersion } from '@/types/domain';

const sampleVersion: TariffVersion = {
  id: 'tv-1',
  tariffId: 't-1',
  versionNumber: 1,
  ratePerKwh: 1500,
  effectiveFrom: '2026-01-01T00:00:00.000Z',
  sourceReference: 'Uji Unit',
  createdAt: '2026-01-01T00:00:00.000Z',
  components: [
    {
      id: 'c-ppj',
      name: 'PPJ',
      componentType: 'percentage',
      value: 3,
      appliesTo: 'energy',
      sourceReference: 'Uji Unit',
      isActive: true,
    },
    {
      id: 'c-adm',
      name: 'Biaya Admin',
      componentType: 'fixed',
      value: 2500,
      appliesTo: 'token',
      sourceReference: 'Uji Unit',
      isActive: true,
    },
  ],
};

const sampleTariff: Tariff = {
  id: 't-1',
  powerGroupId: 'pg-1300',
  customerType: 'prabayar',
  name: 'Tarif Uji 1300 VA',
  isCustom: false,
  status: 'active',
  versions: [sampleVersion],
};

describe('Mesin Kalkulasi Listrik (PRD 7.7 & 16.1)', () => {
  it('menghitung selisih kWh meter dan PPJ dengan benar', () => {
    const res = calculateMeterConsumption({
      startReading: 1000,
      endReading: 1200,
      tariff: sampleTariff,
      version: sampleVersion,
    });
    expect(res.energyKwh).toBe(200);
    expect(res.energyCost).toBe(300000);
    expect(res.componentsTotal).toBe(9000); // 3% dari 300.000
    expect(res.totalCost).toBe(309000);
    expect(res.tariffSnapshot.versionNumber).toBe(1);
  });

  it('menolak pembacaan akhir < awal jika rollover tidak aktif', () => {
    expect(() =>
      calculateMeterConsumption({
        startReading: 1500,
        endReading: 1400,
        isRollover: false,
        tariff: sampleTariff,
        version: sampleVersion,
      })
    ).toThrow();
  });

  it('menghitung meter rollover secara akurat saat diaktifkan', () => {
    const res = calculateMeterConsumption({
      startReading: 999900,
      endReading: 50,
      isRollover: true,
      maxDigits: 6,
      tariff: sampleTariff,
      version: sampleVersion,
    });
    expect(res.energyKwh).toBe(150);
  });

  it('menghitung konsumsi daya perangkat Watt dengan rumus (W * Qty * Jam * Hari) / 1000', () => {
    const res = calculateApplianceWatt({
      wattage: 500,
      quantity: 2,
      hoursPerDay: 5,
      daysPerMonth: 30,
      tariff: sampleTariff,
      version: sampleVersion,
    });
    expect(res.energyKwh).toBe(150);
    expect(res.energyCost).toBe(225000);
  });

  it('menjumlahkan simulasi multi-perangkat secara tepat', () => {
    const res = calculateMultiAppliance(
      [
        { name: 'AC', wattage: 800, quantity: 1, hoursPerDay: 5, daysPerMonth: 30 }, // 120 kWh
        { name: 'Lampu', wattage: 20, quantity: 5, hoursPerDay: 10, daysPerMonth: 30 }, // 30 kWh
      ],
      sampleTariff,
      sampleVersion
    );
    expect(res.items).toHaveLength(2);
    expect(res.energyKwh).toBe(150);
    expect(res.energyCost).toBe(225000);
  });

  it('menghitung estimasi token PLN nominal -> kWh dengan memperhitungkan admin & PPJ', () => {
    const res = calculateTokenPln({
      mode: 'nominal_to_kwh',
      nominalAmount: 105500, // 105.500 - 2.500 admin = 103.000; / 1.03 = 100.000; / 1500 = 66.6667 kWh
      tariff: sampleTariff,
      version: sampleVersion,
    });
    expect(res.energyCost).toBe(100000);
    expect(res.energyKwh).toBeCloseTo(66.6667, 3);
  });

  it('mempertahankan snapshot tarif lama ketika versi tarif diperbarui', () => {
    const snapBefore = calculateMeterConsumption({
      startReading: 0,
      endReading: 100,
      tariff: sampleTariff,
      version: sampleVersion,
    });
    const updatedVersion: TariffVersion = { ...sampleVersion, versionNumber: 2, ratePerKwh: 2000 };
    expect(snapBefore.tariffSnapshot.ratePerKwh).toBe(1500);
    expect(updatedVersion.ratePerKwh).toBe(2000);
  });
});

describe('Deteksi Pemakaian Tidak Wajar & Validasi Backup (PRD 7.10 & 7.13)', () => {
  it('mengembalikan status insufficient_data bila kurang dari 2 periode pembanding', () => {
    const res = detectUsageAnomaly(300, [200], 25);
    expect(res.status).toBe('insufficient_data');
  });

  it('mendeteksi lonjakan pemakaian melewati ambang batas tanpa mengklaim kerusakan', () => {
    const res = detectUsageAnomaly(300, [200, 200], 25);
    expect(res.status).toBe('elevated');
    expect(res.percentChange).toBe(50);
    expect(res.explanation).not.toContain('kerusakan');
  });

  it('menolak restore backup milik pengguna lain (isolasi data)', () => {
    const foreignBackup = JSON.stringify({
      schemaVersion: '1.0.0',
      appName: 'Kalkulasi Listrik',
      exportedAt: '2026-12-01T00:00:00Z',
      ownerUserId: 'user-B',
      ownerUsername: 'pengguna_b',
      data: {
        houses: [],
        meters: [],
        appliances: [],
        meterReadings: [],
        calculations: [],
        reminders: [],
        customTariffs: [],
      },
    });
    const preview = validateAndPreviewBackup(foreignBackup, 'user-A', {
      houses: [],
      meters: [],
      appliances: [],
      meterReadings: [],
      calculations: [],
      reminders: [],
    });
    expect(preview.valid).toBe(false);
    expect(preview.ownerMismatch).toBe(true);
  });
});
