import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calculator,
  Cpu,
  Home,
  Info,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '@/context/AppContext';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Select,
} from '@/components/ui/primitives';
import { detectUsageAnomaly } from '@/lib/anomaly';
import { formatDateShort, formatDateTime, formatKwh, formatRupiah } from '@/lib/format';
import type { AppRouteKey } from '@/components/layout/AppShell';

export const UserDashboardPage: React.FC<{ onNavigate: (r: AppRouteKey) => void }> = ({
  onNavigate,
}) => {
  const {
    houses,
    activeHouseId,
    setActiveHouseId,
    meters,
    appliances,
    calculations,
    preferences,
  } = useApp();

  const [periodFilter, setPeriodFilter] = useState<'30d' | '90d' | '365d' | 'all'>('all');

  const activeHouse = houses.find((h) => h.id === activeHouseId) ?? null;

  const filteredCalcs = useMemo(() => {
    const now = Date.now();
    const cutoffDays =
      periodFilter === '30d' ? 30 : periodFilter === '90d' ? 90 : periodFilter === '365d' ? 365 : null;
    return calculations.filter((c) => {
      if (activeHouseId && c.houseId !== activeHouseId) return false;
      if (cutoffDays !== null) {
        const diff = (now - new Date(c.calculatedAt).getTime()) / 86_400_000;
        if (diff > cutoffDays) return false;
      }
      return true;
    });
  }, [calculations, activeHouseId, periodFilter]);

  const actualMeterCalcs = useMemo(
    () =>
      filteredCalcs
        .filter((c) => !c.isEstimate)
        .sort((a, b) => new Date(a.calculatedAt).getTime() - new Date(b.calculatedAt).getTime()),
    [filteredCalcs]
  );

  const estimateCalcs = useMemo(
    () => filteredCalcs.filter((c) => c.isEstimate),
    [filteredCalcs]
  );

  const totalActualKwh = actualMeterCalcs.reduce((s, c) => s + c.resultSnapshot.energyKwh, 0);
  const totalActualCost = actualMeterCalcs.reduce((s, c) => s + c.resultSnapshot.totalCost, 0);
  const totalEstimateKwh = estimateCalcs.reduce((s, c) => s + c.resultSnapshot.energyKwh, 0);
  const totalEstimateCost = estimateCalcs.reduce((s, c) => s + c.resultSnapshot.totalCost, 0);

  const activeHouseAppliances = appliances.filter(
    (a) => !activeHouseId || a.houseId === activeHouseId
  );

  // Anomaly check on actual meter calculations for active house
  const anomaly = useMemo(() => {
    const allActualForHouse = calculations
      .filter((c) => (!activeHouseId || c.houseId === activeHouseId) && !c.isEstimate)
      .sort((a, b) => new Date(a.calculatedAt).getTime() - new Date(b.calculatedAt).getTime());

    if (allActualForHouse.length === 0) return null;
    const latest = allActualForHouse[allActualForHouse.length - 1];
    const previous = allActualForHouse.slice(0, -1).map((c) => c.resultSnapshot.energyKwh);
    return detectUsageAnomaly(
      latest.resultSnapshot.energyKwh,
      previous,
      preferences.anomalyThresholdPct
    );
  }, [calculations, activeHouseId, preferences.anomalyThresholdPct]);

  const chartData = useMemo(() => {
    return [...filteredCalcs]
      .sort((a, b) => new Date(a.calculatedAt).getTime() - new Date(b.calculatedAt).getTime())
      .map((c) => ({
        tanggal: formatDateShort(c.calculatedAt, preferences.timezone),
        kwh: c.resultSnapshot.energyKwh,
        biaya: Math.round(c.resultSnapshot.totalCost),
        jenis: c.isEstimate ? 'Estimasi' : 'Aktual Meter',
      }));
  }, [filteredCalcs, preferences.timezone]);

  if (houses.length === 0) {
    return (
      <EmptyState
        icon={<Home className="h-6 w-6" />}
        title="Belum Ada Rumah Terdaftar"
        description="Mulai dengan menambahkan rumah atau lokasi listrik pertama Anda, lalu tambahkan meter kWh atau peralatan."
        action={
          <Button onClick={() => onNavigate('houses')}>
            Tambah Rumah Pertama <ArrowRight className="h-4 w-4" />
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Filter & Context Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight">
              {activeHouse ? activeHouse.name : 'Ringkasan Konsumsi'}
            </h1>
            {activeHouse?.isDefault && <Badge tone="violet">Rumah Utama</Badge>}
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            {activeHouse?.address ?? 'Data terisolasi per rumah. Angka estimasi bukan tagihan resmi PLN.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filter Rumah"
            value={activeHouseId ?? ''}
            onChange={(e) => setActiveHouseId(e.target.value)}
            className="w-44 min-h-[36px] text-xs"
          >
            {houses.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter Periode"
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value as typeof periodFilter)}
            className="w-40 min-h-[36px] text-xs"
          >
            <option value="30d">30 Hari Terakhir</option>
            <option value="90d">90 Hari Terakhir</option>
            <option value="365d">1 Tahun Terakhir</option>
            <option value="all">Semua Periode</option>
          </Select>

          <Button size="sm" onClick={() => onNavigate('calculator')}>
            <Calculator className="h-3.5 w-3.5" /> Hitung Baru
          </Button>
        </div>
      </div>

      {/* Anomaly Alert (PRD 7.13) */}
      {anomaly && anomaly.status === 'elevated' && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-amber-300">
              Indikator Peningkatan Pemakaian (+{anomaly.percentChange}%)
            </p>
            <p className="text-zinc-300 leading-relaxed">{anomaly.explanation}</p>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardDescription>Konsumsi Aktual (Meter)</CardDescription>
              <Badge tone="emerald">Aktual</Badge>
            </div>
            <CardTitle className="text-2xl tabular-nums mt-1">
              {formatKwh(totalActualKwh, 1)}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-zinc-500 tabular-nums">
            Estimasi biaya meter: {formatRupiah(totalActualCost)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardDescription>Simulasi / Estimasi Tersimpan</CardDescription>
              <Badge tone="violet">Estimasi</Badge>
            </div>
            <CardTitle className="text-2xl tabular-nums mt-1">
              {formatKwh(totalEstimateKwh, 1)}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-zinc-500 tabular-nums">
            Nilai estimasi: {formatRupiah(totalEstimateCost)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardDescription>Rumah &amp; Meter</CardDescription>
              <Home className="h-4 w-4 text-violet-400" />
            </div>
            <CardTitle className="text-2xl tabular-nums mt-1">{houses.length} Rumah</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-zinc-500">
            {meters.length} meter kWh terdaftar di akun Anda
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardDescription>Perangkat Rumah Aktif</CardDescription>
              <Cpu className="h-4 w-4 text-violet-400" />
            </div>
            <CardTitle className="text-2xl tabular-nums mt-1">
              {activeHouseAppliances.length} Perangkat
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-zinc-500">
            {activeHouseAppliances.filter((a) => a.isActive).length} aktif untuk simulasi
          </CardContent>
        </Card>
      </div>

      {/* Chart + Recent History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Tren Pemakaian &amp; Estimasi (kWh)</CardTitle>
                <CardDescription>
                  Menampilkan data untuk {activeHouse?.name ?? 'rumah terpilih'}
                </CardDescription>
              </div>
              <TrendingUp className="h-4 w-4 text-violet-400" />
            </div>
          </CardHeader>
          <CardContent>
            {chartData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-zinc-500">
                Belum ada riwayat kalkulasi pada periode ini.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="kwhGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                    <XAxis dataKey="tanggal" tick={{ fontSize: 11, fill: '#a1a1aa' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#a1a1aa' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#18181b',
                        borderColor: '#3f3f46',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="kwh"
                      name="Energi (kWh)"
                      stroke="#8b5cf6"
                      strokeWidth={2}
                      fill="url(#kwhGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="mt-3 text-[11px] text-zinc-500 flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0" />
              Ringkasan: terdapat {filteredCalcs.length} kalkulasi tersimpan pada periode filter ini.
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Histori Terbaru</CardTitle>
                <CardDescription>Kalkulasi &amp; pencatatan terakhir</CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('history')}>
                Lihat Semua
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {filteredCalcs.length === 0 ? (
              <p className="text-xs text-zinc-500 py-8 text-center">
                Belum ada riwayat kalkulasi untuk rumah ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredCalcs.slice(0, 5).map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Zap className="h-3.5 w-3.5 text-violet-400 shrink-0" />
                        <p className="text-xs font-semibold truncate">{c.title}</p>
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        {formatDateTime(c.calculatedAt, preferences.timezone)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-semibold tabular-nums">
                        {formatKwh(c.resultSnapshot.energyKwh, 2)}
                      </p>
                      <div className="flex items-center justify-end gap-1.5 mt-0.5">
                        <Badge tone={c.isEstimate ? 'violet' : 'emerald'}>
                          {c.isEstimate ? 'Estimasi' : 'Aktual'}
                        </Badge>
                        <span className="text-[11px] text-zinc-400 tabular-nums">
                          {formatRupiah(c.resultSnapshot.totalCost)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Baseline Status Footer */}
      {anomaly && anomaly.status !== 'elevated' && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/40 px-4 py-3 flex items-center gap-2.5 text-xs text-zinc-500">
          <Activity className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{anomaly.explanation}</span>
        </div>
      )}
    </div>
  );
};
