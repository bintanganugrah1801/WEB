import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  Coins,
  Cpu,
  Gauge,
  Info,
  Layers,
  Plus,
  Save,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
} from '@/components/ui/primitives';
import {
  calculateApplianceWatt,
  calculateMeterConsumption,
  calculateMultiAppliance,
  calculateTokenPln,
  FORMULA_VERSION,
  getActiveTariffVersion,
} from '@/lib/calculator';
import { formatKwh, formatRupiah } from '@/lib/format';
import type { CustomerType } from '@/types/domain';

type CalcTab = 'meter_kwh' | 'appliance_watt' | 'multi_appliance' | 'token_pln';

export const CalculatorsPage: React.FC = () => {
  const {
    houses,
    activeHouseId,
    meters,
    appliances,
    meterReadings,
    tariffs,
    powerGroups,
    saveCalculation,
    createCustomTariff,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<CalcTab>('meter_kwh');
  const [houseId, setHouseId] = useState(activeHouseId ?? houses[0]?.id ?? '');
  const [tariffId, setTariffId] = useState(tariffs[0]?.id ?? '');

  // Custom Personal Tariff modal
  const [showCustomTariff, setShowCustomTariff] = useState(false);
  const [ctName, setCtName] = useState('');
  const [ctRate, setCtRate] = useState('1444.7');
  const [ctPpj, setCtPpj] = useState('3');
  const [ctAdminFee, setCtAdminFee] = useState('2500');
  const [ctType, setCtType] = useState<CustomerType>('prabayar');
  const [ctPg, setCtPg] = useState(powerGroups[1]?.id ?? powerGroups[0]?.id ?? '');

  // Tab A: Meter kWh
  const effectiveHouseId = houses.some((h) => h.id === houseId) ? houseId : houses[0]?.id ?? '';
  const houseMeters = useMemo(
    () => meters.filter((m) => m.houseId === effectiveHouseId),
    [meters, effectiveHouseId]
  );
  const [meterId, setMeterId] = useState('');
  const effectiveMeterId = houseMeters.some((m) => m.id === meterId)
    ? meterId
    : houseMeters[0]?.id ?? '';
  const selectedMeter = houseMeters.find((m) => m.id === effectiveMeterId) ?? null;

  const readingsForMeter = useMemo(
    () => meterReadings.filter((r) => r.meterId === effectiveMeterId),
    [meterReadings, effectiveMeterId]
  );

  const [startReading, setStartReading] = useState(() =>
    readingsForMeter[1] ? String(readingsForMeter[1].readingValue) : '1200'
  );
  const [endReading, setEndReading] = useState(() =>
    readingsForMeter[0] ? String(readingsForMeter[0].readingValue) : '1410'
  );
  const [isRollover, setIsRollover] = useState(false);
  const [meterTitle, setMeterTitle] = useState('Perhitungan Meter Periode Berjalan');

  // Tab B: Single Appliance Watt
  const [appName, setAppName] = useState('AC Kamar Utama');
  const [appWatt, setAppWatt] = useState('750');
  const [appQty, setAppQty] = useState('1');
  const [appHours, setAppHours] = useState('8');
  const [appDays, setAppDays] = useState('30');

  // Tab C: Multi Appliance
  const houseAppliances = useMemo(
    () => appliances.filter((a) => a.houseId === effectiveHouseId),
    [appliances, effectiveHouseId]
  );
  const [selectedAppIds, setSelectedAppIds] = useState<string[]>(() =>
    houseAppliances.filter((a) => a.isActive).map((a) => a.id)
  );
  const [multiTitle, setMultiTitle] = useState('Simulasi Beban Bulanan Rumah');

  // Tab D: Token PLN
  const [tokenMode, setTokenMode] = useState<'nominal_to_kwh' | 'kwh_to_nominal'>('nominal_to_kwh');
  const [tokenNominal, setTokenNominal] = useState('100000');
  const [tokenTargetKwh, setTokenTargetKwh] = useState('65');

  const selectedTariff = tariffs.find((t) => t.id === tariffId) ?? tariffs[0] ?? null;
  const activeVersion = selectedTariff ? getActiveTariffVersion(selectedTariff) : null;

  const handleSaveCustomTariff = (e: React.FormEvent) => {
    e.preventDefault();
    const rate = Number(ctRate);
    if (!ctName.trim() || rate <= 0) {
      pushToast({ title: 'Nama tarif dan nilai Rp/kWh wajib valid', variant: 'error' });
      return;
    }
    const created = createCustomTariff({
      name: ctName,
      powerGroupId: ctPg,
      customerType: ctType,
      ratePerKwh: rate,
      notes: 'Tarif khusus simulasi pribadi (tidak mengubah tarif global)',
      components: [
        ...(Number(ctPpj) > 0
          ? [
              {
                name: 'PPJ Khusus',
                componentType: 'percentage' as const,
                value: Number(ctPpj),
                appliesTo: 'energy' as const,
                sourceReference: 'Input Pribadi',
                isActive: true,
              },
            ]
          : []),
        ...(Number(ctAdminFee) > 0
          ? [
              {
                name: 'Biaya Admin Khusus',
                componentType: 'fixed' as const,
                value: Number(ctAdminFee),
                appliesTo: 'token' as const,
                sourceReference: 'Input Pribadi',
                isActive: true,
              },
            ]
          : []),
      ],
    });
    setTariffId(created.id);
    setShowCustomTariff(false);
    setCtName('');
  };

  // Compute live preview for current tab
  const liveComputation = useMemo(() => {
    if (!selectedTariff || !activeVersion) {
      return { ok: false as const, error: 'Belum ada tarif aktif yang tersedia.' };
    }
    try {
      if (tab === 'meter_kwh') {
        const res = calculateMeterConsumption({
          startReading: Number(startReading),
          endReading: Number(endReading),
          isRollover,
          maxDigits: selectedMeter?.maxDigits ?? 6,
          tariff: selectedTariff,
          version: activeVersion,
        });
        return { ok: true as const, kind: 'meter_kwh' as const, result: res };
      }
      if (tab === 'appliance_watt') {
        const res = calculateApplianceWatt({
          wattage: Number(appWatt),
          quantity: Number(appQty),
          hoursPerDay: Number(appHours),
          daysPerMonth: Number(appDays),
          tariff: selectedTariff,
          version: activeVersion,
        });
        return { ok: true as const, kind: 'appliance_watt' as const, result: res };
      }
      if (tab === 'multi_appliance') {
        const chosen = houseAppliances.filter((a) => selectedAppIds.includes(a.id));
        const res = calculateMultiAppliance(
          chosen.map((a) => ({
            applianceId: a.id,
            name: a.name,
            wattage: a.wattage,
            quantity: a.quantity,
            hoursPerDay: a.hoursPerDay,
            daysPerMonth: a.daysPerMonth,
          })),
          selectedTariff,
          activeVersion
        );
        return { ok: true as const, kind: 'multi_appliance' as const, result: res };
      }
      const res = calculateTokenPln({
        mode: tokenMode,
        nominalAmount: Number(tokenNominal),
        targetKwh: Number(tokenTargetKwh),
        tariff: selectedTariff,
        version: activeVersion,
      });
      return { ok: true as const, kind: 'token_pln' as const, result: res };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : 'Input tidak valid.',
      };
    }
  }, [
    tab,
    selectedTariff,
    activeVersion,
    startReading,
    endReading,
    isRollover,
    selectedMeter,
    appWatt,
    appQty,
    appHours,
    appDays,
    houseAppliances,
    selectedAppIds,
    tokenMode,
    tokenNominal,
    tokenTargetKwh,
  ]);

  const handleSaveToHistory = () => {
    if (!effectiveHouseId) {
      pushToast({ title: 'Tambahkan rumah terlebih dahulu', variant: 'error' });
      return;
    }
    if (!liveComputation.ok) {
      pushToast({ title: liveComputation.error, variant: 'error' });
      return;
    }

    if (liveComputation.kind === 'meter_kwh') {
      const r = liveComputation.result;
      saveCalculation({
        houseId: effectiveHouseId,
        meterId: effectiveMeterId || null,
        calculationType: 'meter_kwh',
        title: meterTitle.trim() || `Meter (${r.energyKwh} kWh)`,
        isEstimate: false,
        inputSnapshot: {
          startReading: Number(startReading),
          endReading: Number(endReading),
          isRollover,
        },
        resultSnapshot: {
          energyKwh: r.energyKwh,
          energyCost: r.energyCost,
          componentsTotal: r.componentsTotal,
          totalCost: r.totalCost,
        },
        tariffSnapshot: r.tariffSnapshot,
        formulaVersion: FORMULA_VERSION,
      });
    } else if (liveComputation.kind === 'appliance_watt') {
      const r = liveComputation.result;
      saveCalculation({
        houseId: effectiveHouseId,
        calculationType: 'appliance_watt',
        title: `Simulasi: ${appName}`,
        isEstimate: true,
        inputSnapshot: {
          name: appName,
          wattage: Number(appWatt),
          quantity: Number(appQty),
          hoursPerDay: Number(appHours),
          daysPerMonth: Number(appDays),
        },
        resultSnapshot: {
          energyKwh: r.energyKwh,
          energyCost: r.energyCost,
          componentsTotal: r.componentsTotal,
          totalCost: r.totalCost,
        },
        tariffSnapshot: r.tariffSnapshot,
        formulaVersion: FORMULA_VERSION,
      });
    } else if (liveComputation.kind === 'multi_appliance') {
      const r = liveComputation.result;
      saveCalculation({
        houseId: effectiveHouseId,
        calculationType: 'multi_appliance',
        title: multiTitle.trim() || `Simulasi ${r.items.length} Perangkat`,
        isEstimate: true,
        inputSnapshot: { itemCount: r.items.length },
        resultSnapshot: {
          energyKwh: r.energyKwh,
          energyCost: r.energyCost,
          componentsTotal: r.componentsTotal,
          totalCost: r.totalCost,
        },
        tariffSnapshot: r.tariffSnapshot,
        items: r.items.map((item, idx) => ({
          id: `item-${idx}`,
          applianceId: item.applianceId,
          name: item.name,
          wattage: item.wattage,
          quantity: item.quantity,
          hoursPerDay: item.hoursPerDay,
          daysPerMonth: item.daysPerMonth,
          energyKwh: item.energyKwh,
          estimatedCost: item.estimatedCost,
        })),
        formulaVersion: FORMULA_VERSION,
      });
    } else {
      const r = liveComputation.result;
      saveCalculation({
        houseId: effectiveHouseId,
        meterId: effectiveMeterId || null,
        calculationType: 'token_pln',
        title: `Estimasi Token PLN (${formatRupiah(r.totalCost)})`,
        isEstimate: true,
        inputSnapshot: { mode: tokenMode, nominalInput: r.nominalInput },
        resultSnapshot: {
          energyKwh: r.energyKwh,
          energyCost: r.energyCost,
          componentsTotal: r.componentsTotal,
          totalCost: r.totalCost,
          nominalInput: r.nominalInput,
        },
        tariffSnapshot: r.tariffSnapshot,
        formulaVersion: FORMULA_VERSION,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Mesin Kalkulasi Listrik</h1>
          <p className="text-xs text-zinc-500">
            Hitung konsumsi meter kWh, estimasi perangkat Watt, simulasi multi-perangkat, dan
            estimasi token PLN dengan snapshot tarif.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setShowCustomTariff((s) => !s)}>
          <Plus className="h-3.5 w-3.5" /> Buat Tarif Khusus Pribadi
        </Button>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {(
          [
            { key: 'meter_kwh', label: 'Meter kWh', icon: <Gauge className="h-4 w-4" /> },
            { key: 'appliance_watt', label: 'Perangkat Watt', icon: <Cpu className="h-4 w-4" /> },
            { key: 'multi_appliance', label: 'Multi Peralatan', icon: <Layers className="h-4 w-4" /> },
            { key: 'token_pln', label: 'Token PLN (Estimasi)', icon: <Coins className="h-4 w-4" /> },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
              tab === t.key
                ? 'border-violet-500 bg-violet-600 text-white shadow-sm'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-zinc-600 dark:text-zinc-300 hover:border-zinc-700'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {showCustomTariff && (
        <Card className="border-violet-500/40">
          <CardHeader>
            <CardTitle>Buat Tarif Khusus Simulasi Pribadi</CardTitle>
            <CardDescription>
              Hanya terlihat dan berlaku untuk simulasi Anda; tidak mengubah tarif global Admin.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveCustomTariff} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label>Nama Tarif Khusus *</Label>
                <Input
                  value={ctName}
                  onChange={(e) => setCtName(e.target.value)}
                  placeholder="Contoh: Tarif Simulasi Pribadi"
                  required
                />
              </div>
              <div>
                <Label>Golongan</Label>
                <Select value={ctPg} onChange={(e) => setCtPg(e.target.value)}>
                  {powerGroups.map((pg) => (
                    <option key={pg.id} value={pg.id}>
                      {pg.code}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Jenis Pelanggan</Label>
                <Select value={ctType} onChange={(e) => setCtType(e.target.value as CustomerType)}>
                  <option value="prabayar">Prabayar</option>
                  <option value="pascabayar">Pascabayar</option>
                </Select>
              </div>
              <div>
                <Label>Tarif per kWh (Rp)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={ctRate}
                  onChange={(e) => setCtRate(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label>PPJ (%)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={ctPpj}
                  onChange={(e) => setCtPpj(e.target.value)}
                />
              </div>
              <div>
                <Label>Biaya Admin Token (Rp)</Label>
                <Input
                  type="number"
                  value={ctAdminFee}
                  onChange={(e) => setCtAdminFee(e.target.value)}
                />
              </div>
              <div className="sm:col-span-3 flex justify-end gap-2">
                <Button variant="outline" onClick={() => setShowCustomTariff(false)}>
                  Batal
                </Button>
                <Button type="submit">Simpan Tarif Khusus</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Inputs */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Parameter Input</CardTitle>
            <CardDescription>Pilih rumah, tarif berlaku, lalu isi data perhitungan</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Rumah / Lokasi</Label>
                <Select value={effectiveHouseId} onChange={(e) => setHouseId(e.target.value)}>
                  {houses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Tarif &amp; Versi Berlaku</Label>
                <Select
                  value={selectedTariff?.id ?? ''}
                  onChange={(e) => setTariffId(e.target.value)}
                >
                  {tariffs.map((t) => {
                    const ver = getActiveTariffVersion(t);
                    return (
                      <option key={t.id} value={t.id}>
                        {t.name} ({ver ? `${formatRupiah(ver.ratePerKwh)}/kWh` : '-'})
                        {t.isCustom ? ' [Khusus]' : ''}
                      </option>
                    );
                  })}
                </Select>
              </div>
            </div>

            {tab === 'meter_kwh' && (
              <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label>Judul Catatan</Label>
                    <Input value={meterTitle} onChange={(e) => setMeterTitle(e.target.value)} />
                  </div>
                  <div>
                    <Label>Meter</Label>
                    <Select
                      value={effectiveMeterId}
                      onChange={(e) => setMeterId(e.target.value)}
                    >
                      {houseMeters.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} ({m.meterIdentifier})
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label>Angka Meter Awal (kWh)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={startReading}
                      onChange={(e) => setStartReading(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Angka Meter Akhir (kWh)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={endReading}
                      onChange={(e) => setEndReading(e.target.value)}
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isRollover}
                    onChange={(e) => setIsRollover(e.target.checked)}
                    className="accent-violet-600"
                  />
                  <span>
                    Prosedur rollover/reset meter (gunakan hanya jika angka meter berputar melewati
                    batas digit maksimum)
                  </span>
                </label>
              </div>
            )}

            {tab === 'appliance_watt' && (
              <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div>
                  <Label>Nama Perangkat</Label>
                  <Input value={appName} onChange={(e) => setAppName(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <Label>Daya (Watt)</Label>
                    <Input
                      type="number"
                      value={appWatt}
                      onChange={(e) => setAppWatt(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Jumlah Unit</Label>
                    <Input
                      type="number"
                      value={appQty}
                      onChange={(e) => setAppQty(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Jam / Hari</Label>
                    <Input
                      type="number"
                      step="0.25"
                      value={appHours}
                      onChange={(e) => setAppHours(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Hari / Bulan</Label>
                    <Input
                      type="number"
                      value={appDays}
                      onChange={(e) => setAppDays(e.target.value)}
                    />
                  </div>
                </div>
                <p className="text-[11px] text-zinc-500 flex items-start gap-1.5">
                  <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-violet-400" />
                  <span>
                    Daya nominal tidak selalu sama dengan konsumsi aktual, terutama perangkat
                    berkompresor, motor, atau termostat.
                  </span>
                </p>
              </div>
            )}

            {tab === 'multi_appliance' && (
              <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div>
                  <Label>Judul Simulasi</Label>
                  <Input value={multiTitle} onChange={(e) => setMultiTitle(e.target.value)} />
                </div>
                <div>
                  <Label>Pilih Perangkat di Rumah Ini ({houseAppliances.length})</Label>
                  {houseAppliances.length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      Belum ada perangkat di rumah ini. Tambahkan di menu Peralatan.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {houseAppliances.map((a) => {
                        const checked = selectedAppIds.includes(a.id);
                        return (
                          <label
                            key={a.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 p-2.5 text-xs cursor-pointer"
                          >
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setSelectedAppIds((prev) =>
                                    e.target.checked
                                      ? [...prev, a.id]
                                      : prev.filter((id) => id !== a.id)
                                  )
                                }
                                className="accent-violet-600"
                              />
                              <span className="font-medium">{a.name}</span>
                            </span>
                            <span className="text-zinc-500 tabular-nums">
                              {a.wattage}W × {a.quantity} × {a.hoursPerDay}j × {a.daysPerMonth}h
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500">
                  Simulasi multi-perangkat bersifat estimasi dan tidak otomatis menjadi data aktual
                  meter.
                </p>
              </div>
            )}

            {tab === 'token_pln' && (
              <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant={tokenMode === 'nominal_to_kwh' ? 'primary' : 'outline'}
                    onClick={() => setTokenMode('nominal_to_kwh')}
                  >
                    Nominal Beli → Estimasi kWh
                  </Button>
                  <Button
                    size="sm"
                    variant={tokenMode === 'kwh_to_nominal' ? 'primary' : 'outline'}
                    onClick={() => setTokenMode('kwh_to_nominal')}
                  >
                    Target kWh → Estimasi Nominal
                  </Button>
                </div>
                {tokenMode === 'nominal_to_kwh' ? (
                  <div>
                    <Label>Nominal Pembelian Token (Rp)</Label>
                    <Input
                      type="number"
                      step="1000"
                      value={tokenNominal}
                      onChange={(e) => setTokenNominal(e.target.value)}
                    />
                  </div>
                ) : (
                  <div>
                    <Label>Target Energi (kWh)</Label>
                    <Input
                      type="number"
                      step="0.5"
                      value={tokenTargetKwh}
                      onChange={(e) => setTokenTargetKwh(e.target.value)}
                    />
                  </div>
                )}
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
                  <strong>Label Estimasi:</strong> Kalkulator ini hanya menghasilkan estimasi kWh
                  berdasarkan konfigurasi tarif, PPJ, dan biaya admin saat ini. Aplikasi tidak
                  menjual token dan nilai resmi dapat berbeda menurut kanal pembelian.
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Transparent Breakdown & Save */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-violet-400" />
                <CardTitle>Rincian Hasil</CardTitle>
              </div>
              {liveComputation.ok && (
                <Badge tone={liveComputation.kind === 'meter_kwh' ? 'emerald' : 'violet'}>
                  {liveComputation.kind === 'meter_kwh' ? 'Aktual Meter' : 'Estimasi'}
                </Badge>
              )}
            </div>
            <CardDescription>
              Transparansi komponen tarif, pajak daerah, dan biaya administrasi
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!liveComputation.ok ? (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-300 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{liveComputation.error}</span>
              </div>
            ) : (
              <>
                <div className="rounded-2xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-zinc-500">
                    <span>Energi Terhitung</span>
                    <span className="font-bold text-lg text-violet-500 tabular-nums">
                      {formatKwh(liveComputation.result.energyKwh, 2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-500">Biaya Energi Pokok</span>
                    <span className="tabular-nums font-medium">
                      {formatRupiah(liveComputation.result.energyCost)}
                    </span>
                  </div>
                  {liveComputation.result.tariffSnapshot.components.map((comp, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs">
                      <span className="text-zinc-500">
                        {comp.name}{' '}
                        {comp.componentType === 'percentage' ? `(${comp.value}%)` : ''}
                      </span>
                      <span className="tabular-nums">{formatRupiah(comp.calculatedAmount)}</span>
                    </div>
                  ))}
                  <div className="border-t border-zinc-200 dark:border-zinc-800 pt-2 mt-2 flex items-center justify-between">
                    <span className="text-xs font-semibold">
                      {liveComputation.kind === 'token_pln'
                        ? 'Total Estimasi Nominal'
                        : 'Estimasi Total Biaya'}
                    </span>
                    <span className="text-lg font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                      {formatRupiah(liveComputation.result.totalCost)}
                    </span>
                  </div>
                </div>

                {/* Multi-appliance per-item table */}
                {liveComputation.kind === 'multi_appliance' && (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                    <p className="font-semibold text-zinc-400">Rincian Per Perangkat:</p>
                    {liveComputation.result.items.map((item, i) => (
                      <div key={i} className="flex justify-between tabular-nums text-zinc-400">
                        <span className="truncate pr-2">{item.name}</span>
                        <span>
                          {formatKwh(item.energyKwh, 2)} ({formatRupiah(item.estimatedCost)})
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Tariff Snapshot Metadata */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-[11px] text-zinc-500 space-y-1">
                  <div className="flex items-center gap-1.5 text-zinc-300 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Snapshot Tarif yang Akan Disimpan</span>
                  </div>
                  <p>
                    {liveComputation.result.tariffSnapshot.tariffName} (v
                    {liveComputation.result.tariffSnapshot.versionNumber} @{' '}
                    {formatRupiah(liveComputation.result.tariffSnapshot.ratePerKwh)}/kWh)
                  </p>
                  <p>Sumber: {liveComputation.result.tariffSnapshot.sourceReference}</p>
                </div>

                <Button className="w-full" onClick={handleSaveToHistory}>
                  <Save className="h-4 w-4" /> Simpan ke Riwayat Kalkulasi
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
