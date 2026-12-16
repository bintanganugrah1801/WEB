import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Eye,
  History,
  Info,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
  ConfirmDialog,
  EmptyState,
  Input,
  Label,
  Select,
} from '@/components/ui/primitives';
import { detectUsageAnomaly } from '@/lib/anomaly';
import { formatDateShort, formatDateTime, formatKwh, formatRupiah } from '@/lib/format';
import type { Calculation, CalculationType } from '@/types/domain';

export const HistoryPage: React.FC = () => {
  const {
    houses,
    activeHouseId,
    calculations,
    preferences,
    softDeleteCalculation,
  } = useApp();

  const [houseFilter, setHouseFilter] = useState<string>(activeHouseId ?? '');
  const [typeFilter, setTypeFilter] = useState<'all' | CalculationType>('all');
  const [search, setSearch] = useState('');
  const [selectedCalc, setSelectedCalc] = useState<Calculation | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return calculations.filter((c) => {
      if (houseFilter !== 'all_explicit' && houseFilter && c.houseId !== houseFilter) return false;
      if (typeFilter !== 'all' && c.calculationType !== typeFilter) return false;
      if (q && !c.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [calculations, houseFilter, typeFilter, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Riwayat Kalkulasi &amp; Snapshot Tarif</h1>
        <p className="text-xs text-zinc-500">
          Setiap riwayat menyimpan snapshot tarif saat kalkulasi dibuat agar perubahan tarif di
          masa depan tidak mengubah angka historis.
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-3" />
            <Input
              className="pl-9"
              placeholder="Cari judul kalkulasi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={houseFilter} onChange={(e) => setHouseFilter(e.target.value)}>
            {houses.map((h) => (
              <option key={h.id} value={h.id}>
                Rumah: {h.name}
              </option>
            ))}
            <option value="all_explicit">Gabungkan Semua Rumah (Pilihan Eksplisit)</option>
          </Select>
          <Select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
          >
            <option value="all">Semua Jenis Kalkulasi</option>
            <option value="meter_kwh">Meter kWh (Aktual)</option>
            <option value="appliance_watt">Perangkat Watt (Estimasi)</option>
            <option value="multi_appliance">Multi Peralatan (Estimasi)</option>
            <option value="token_pln">Token PLN (Estimasi)</option>
          </Select>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<History className="h-6 w-6" />}
          title="Belum Ada Riwayat yang Cocok"
          description="Simpan kalkulasi dari menu Kalkulasi atau ubah filter pencarian Anda."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => {
            const houseName = houses.find((h) => h.id === c.houseId)?.name ?? '-';
            return (
              <Card key={c.id} className="hover:border-zinc-700 transition">
                <CardContent className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold truncate">{c.title}</p>
                      <Badge tone={c.isEstimate ? 'violet' : 'emerald'}>
                        {c.isEstimate ? 'Estimasi' : 'Aktual Meter'}
                      </Badge>
                      <Badge tone="zinc">{c.calculationType}</Badge>
                    </div>
                    <p className="text-xs text-zinc-500">
                      {houseName} • {formatDateTime(c.calculatedAt, preferences.timezone)} •{' '}
                      {c.tariffSnapshot.tariffName} (v{c.tariffSnapshot.versionNumber})
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-violet-400">
                        {formatKwh(c.resultSnapshot.energyKwh, 2)}
                      </p>
                      <p className="text-xs text-zinc-400 tabular-nums">
                        {formatRupiah(c.resultSnapshot.totalCost)}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setSelectedCalc(c)}>
                      <Eye className="h-3.5 w-3.5" /> Detail
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-rose-400"
                      onClick={() => setDeleteId(c.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Snapshot Detail Modal */}
      {selectedCalc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <Card className="w-full max-w-lg max-h-[85vh] overflow-y-auto">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>{selectedCalc.title}</CardTitle>
                <Badge tone={selectedCalc.isEstimate ? 'violet' : 'emerald'}>
                  {selectedCalc.isEstimate ? 'Estimasi' : 'Aktual'}
                </Badge>
              </div>
              <CardDescription>
                {formatDateTime(selectedCalc.calculatedAt, preferences.timezone)} • Formula{' '}
                {selectedCalc.formulaVersion}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="rounded-xl bg-zinc-100 dark:bg-zinc-950 p-3.5 space-y-1.5">
                <p className="font-semibold text-zinc-300">Hasil &amp; Biaya</p>
                <div className="flex justify-between">
                  <span>Energi</span>
                  <span className="font-bold tabular-nums">
                    {formatKwh(selectedCalc.resultSnapshot.energyKwh, 2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Biaya Energi</span>
                  <span className="tabular-nums">
                    {formatRupiah(selectedCalc.resultSnapshot.energyCost)}
                  </span>
                </div>
                {selectedCalc.tariffSnapshot.components.map((cp, i) => (
                  <div key={i} className="flex justify-between text-zinc-400">
                    <span>{cp.name}</span>
                    <span className="tabular-nums">{formatRupiah(cp.calculatedAmount)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold border-t border-zinc-800 pt-1.5">
                  <span>Total</span>
                  <span className="tabular-nums">
                    {formatRupiah(selectedCalc.resultSnapshot.totalCost)}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800 p-3.5 space-y-1">
                <p className="font-semibold text-zinc-300">Snapshot Tarif Tersimpan</p>
                <p>Nama Tarif: {selectedCalc.tariffSnapshot.tariffName}</p>
                <p>
                  Versi: v{selectedCalc.tariffSnapshot.versionNumber} (
                  {formatRupiah(selectedCalc.tariffSnapshot.ratePerKwh)}/kWh)
                </p>
                <p>Sumber: {selectedCalc.tariffSnapshot.sourceReference}</p>
              </div>

              {selectedCalc.items && selectedCalc.items.length > 0 && (
                <div className="rounded-xl border border-zinc-800 p-3.5 space-y-1.5">
                  <p className="font-semibold text-zinc-300">Item Perangkat</p>
                  {selectedCalc.items.map((it) => (
                    <div key={it.id} className="flex justify-between text-zinc-400">
                      <span>
                        {it.name} ({it.wattage}W × {it.quantity})
                      </span>
                      <span className="tabular-nums">{formatKwh(it.energyKwh, 2)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end">
                <Button onClick={() => setSelectedCalc(null)}>Tutup</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Hapus Riwayat Kalkulasi?"
        description="Kalkulasi akan dipindahkan ke Tempat Sampah selama 30 hari sebelum dihapus permanen."
        confirmLabel="Pindahkan ke Sampah"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId) softDeleteCalculation(deleteId);
          setDeleteId(null);
        }}
      />
    </div>
  );
};

export const AnalyticsPage: React.FC = () => {
  const { houses, activeHouseId, calculations, preferences, updatePreferences } = useApp();
  const [selectedHouseId, setSelectedHouseId] = useState(activeHouseId ?? houses[0]?.id ?? '');

  const houseCalcs = useMemo(
    () =>
      calculations
        .filter((c) => c.houseId === selectedHouseId)
        .sort((a, b) => new Date(a.calculatedAt).getTime() - new Date(b.calculatedAt).getTime()),
    [calculations, selectedHouseId]
  );

  const actualSeries = houseCalcs.filter((c) => !c.isEstimate);

  const anomaly = useMemo(() => {
    if (actualSeries.length === 0) return null;
    const latest = actualSeries[actualSeries.length - 1];
    const prev = actualSeries.slice(0, -1).map((x) => x.resultSnapshot.energyKwh);
    return detectUsageAnomaly(
      latest.resultSnapshot.energyKwh,
      prev,
      preferences.anomalyThresholdPct
    );
  }, [actualSeries, preferences.anomalyThresholdPct]);

  const chartRows = useMemo(
    () =>
      houseCalcs.map((c) => ({
        periode: formatDateShort(c.calculatedAt, preferences.timezone),
        aktualKwh: c.isEstimate ? 0 : c.resultSnapshot.energyKwh,
        estimasiKwh: c.isEstimate ? c.resultSnapshot.energyKwh : 0,
        biaya: Math.round(c.resultSnapshot.totalCost),
      })),
    [houseCalcs, preferences.timezone]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Grafik &amp; Deteksi Anomali</h1>
          <p className="text-xs text-zinc-500">
            Perbandingan konsumsi aktual vs estimasi simulasi dan indikator lonjakan pemakaian.
          </p>
        </div>
        <Select
          className="w-56"
          value={selectedHouseId}
          onChange={(e) => setSelectedHouseId(e.target.value)}
        >
          {houses.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </Select>
      </div>

      {/* Anomaly Configurator & Result */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle>Deteksi Pemakaian Tidak Wajar</CardTitle>
              <CardDescription>
                Membandingkan periode meter aktual terbaru dengan rata-rata historis rumah yang sama
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Label className="mb-0 whitespace-nowrap">Ambang Batas (%):</Label>
              <Input
                type="number"
                min={5}
                max={200}
                className="w-24 min-h-[34px]"
                value={preferences.anomalyThresholdPct}
                onChange={(e) =>
                  updatePreferences({ anomalyThresholdPct: Math.max(5, Number(e.target.value) || 25) })
                }
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {!anomaly ? (
            <p className="text-xs text-zinc-500">
              Belum ada data pencatatan meter aktual pada rumah ini.
            </p>
          ) : (
            <div
              className={`rounded-xl border p-4 text-xs flex items-start gap-3 ${
                anomaly.status === 'elevated'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-zinc-300'
              }`}
            >
              {anomaly.status === 'elevated' ? (
                <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="h-5 w-5 text-violet-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <p className="font-semibold">
                  Status:{' '}
                  {anomaly.status === 'elevated'
                    ? 'Lonjakan Terdeteksi'
                    : anomaly.status === 'insufficient_data'
                    ? 'Belum Cukup Data'
                    : 'Dalam Rentang Wajar'}
                </p>
                <p className="leading-relaxed">{anomaly.explanation}</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Chart */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-violet-400" />
            <CardTitle>Perbandingan Aktual Meter vs Simulasi Estimasi (kWh)</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {chartRows.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-xs text-zinc-500">
              Belum ada data kalkulasi untuk digrafikkan.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                  <XAxis dataKey="periode" tick={{ fontSize: 11, fill: '#a1a1aa' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#a1a1aa' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      borderColor: '#3f3f46',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend />
                  <Bar dataKey="aktualKwh" name="Aktual Meter (kWh)" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="estimasiKwh" name="Estimasi Simulasi (kWh)" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Accessible Textual Summary Table (PRD 11.7) */}
          {chartRows.length > 0 && (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-400">
                    <th className="py-2 pr-3">Periode</th>
                    <th className="py-2 pr-3">Aktual (kWh)</th>
                    <th className="py-2 pr-3">Estimasi (kWh)</th>
                    <th className="py-2 text-right">Estimasi Biaya</th>
                  </tr>
                </thead>
                <tbody>
                  {chartRows.map((row, idx) => (
                    <tr key={idx} className="border-b border-zinc-800/50 tabular-nums">
                      <td className="py-2 pr-3">{row.periode}</td>
                      <td className="py-2 pr-3">{row.aktualKwh}</td>
                      <td className="py-2 pr-3">{row.estimasiKwh}</td>
                      <td className="py-2 text-right">{formatRupiah(row.biaya)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
