import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  FileText,
  Upload,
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
  Label,
  Select,
} from '@/components/ui/primitives';
import {
  buildJsonBackup,
  exportReportExcel,
  exportReportPdf,
  validateAndPreviewBackup,
  type RestorePreview,
} from '@/lib/exportReports';

export const ReportsAndBackupPage: React.FC = () => {
  const {
    currentUser,
    houses,
    activeHouseId,
    meters,
    appliances,
    meterReadings,
    calculations,
    reminders,
    tariffs,
    preferences,
    applyBackupRestore,
    pushToast,
  } = useApp();

  const [reportHouseId, setReportHouseId] = useState(activeHouseId ?? houses[0]?.id ?? '');
  const [period, setPeriod] = useState<'30d' | '90d' | 'all'>('all');
  const [restorePreview, setRestorePreview] = useState<RestorePreview | null>(null);

  const selectedHouse = houses.find((h) => h.id === reportHouseId) ?? houses[0] ?? null;

  const filteredData = useMemo(() => {
    if (!selectedHouse) return { calcs: [], readings: [], houseMeters: [], houseApps: [] };
    const now = Date.now();
    const days = period === '30d' ? 30 : period === '90d' ? 90 : null;
    const houseMeters = meters.filter((m) => m.houseId === selectedHouse.id);
    const meterIds = new Set(houseMeters.map((m) => m.id));

    const calcs = calculations.filter((c) => {
      if (c.houseId !== selectedHouse.id) return false;
      if (days !== null && (now - new Date(c.calculatedAt).getTime()) / 86_400_000 > days) {
        return false;
      }
      return true;
    });

    const readings = meterReadings.filter((r) => meterIds.has(r.meterId));
    const houseApps = appliances.filter((a) => a.houseId === selectedHouse.id);

    return { calcs, readings, houseMeters, houseApps };
  }, [selectedHouse, period, meters, calculations, meterReadings, appliances]);

  const periodLabel =
    period === '30d' ? '30 Hari Terakhir' : period === '90d' ? '90 Hari Terakhir' : 'Semua Periode';

  const handleDownloadBackup = () => {
    if (!currentUser) return;
    const payload = buildJsonBackup({
      profile: currentUser,
      houses,
      meters,
      appliances,
      meterReadings,
      calculations,
      reminders,
      customTariffs: tariffs,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-kalkulasi-listrik-${currentUser.username}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: 'File backup JSON berhasil diunduh', variant: 'success' });
  };

  const handleBackupUpload = async (file: File | undefined) => {
    if (!file || !currentUser) return;
    const text = await file.text();
    const preview = validateAndPreviewBackup(text, currentUser.id, {
      houses,
      meters,
      appliances,
      meterReadings,
      calculations,
      reminders,
    });
    setRestorePreview(preview);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Laporan &amp; Backup Data Pribadi</h1>
        <p className="text-xs text-zinc-500">
          Ekspor laporan PDF/Excel per rumah dan cadangkan data pribadi Anda dalam format JSON
          terstruktur.
        </p>
      </div>

      {/* Export Reports */}
      <Card>
        <CardHeader>
          <CardTitle>Ekspor Laporan (PDF &amp; Excel)</CardTitle>
          <CardDescription>
            Hanya memuat data milik akun Anda untuk rumah dan periode yang dipilih
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!selectedHouse || !currentUser ? (
            <p className="text-xs text-zinc-500">Tambahkan rumah terlebih dahulu untuk mengekspor laporan.</p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Pilih Rumah</Label>
                  <Select value={selectedHouse.id} onChange={(e) => setReportHouseId(e.target.value)}>
                    {houses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Periode Laporan</Label>
                  <Select value={period} onChange={(e) => setPeriod(e.target.value as typeof period)}>
                    <option value="30d">30 Hari Terakhir</option>
                    <option value="90d">90 Hari Terakhir</option>
                    <option value="all">Semua Periode</option>
                  </Select>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-xs text-zinc-500 flex flex-wrap gap-4">
                <span>Kalkulasi: {filteredData.calcs.length}</span>
                <span>Pembacaan Meter: {filteredData.readings.length}</span>
                <span>Peralatan: {filteredData.houseApps.length}</span>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  onClick={() =>
                    exportReportPdf({
                      profile: currentUser,
                      house: selectedHouse,
                      periodLabel,
                      timezone: preferences.timezone,
                      calculations: filteredData.calcs,
                      readings: filteredData.readings,
                      meters: filteredData.houseMeters,
                      appliances: filteredData.houseApps,
                    })
                  }
                >
                  <FileText className="h-4 w-4" /> Unduh Laporan PDF
                </Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    exportReportExcel({
                      profile: currentUser,
                      house: selectedHouse,
                      periodLabel,
                      timezone: preferences.timezone,
                      calculations: filteredData.calcs,
                      readings: filteredData.readings,
                      meters: filteredData.houseMeters,
                      appliances: filteredData.houseApps,
                    })
                  }
                >
                  <FileSpreadsheet className="h-4 w-4" /> Unduh Laporan Excel (.xlsx)
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Backup & Restore JSON */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Backup &amp; Restore JSON Terstruktur</CardTitle>
              <CardDescription>
                Ekspor PDF/Excel bukan pengganti backup. Gunakan backup JSON versi skema 1.0.0.
              </CardDescription>
            </div>
            <Badge tone="violet">Skema v1.0.0</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={handleDownloadBackup}>
              <Download className="h-4 w-4" /> Unduh Backup JSON
            </Button>

            <label className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white px-4 py-2 text-sm font-medium cursor-pointer min-h-[40px]">
              <Upload className="h-4 w-4" />
              <span>Pilih File Backup untuk Restore</span>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => handleBackupUpload(e.target.files?.[0])}
              />
            </label>
          </div>

          {restorePreview && (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              {!restorePreview.valid ? (
                <div className="flex items-start gap-2 text-xs text-rose-400">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{restorePreview.error}</span>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Validasi Format &amp; Kepemilikan Berhasil — Preview Perubahan:</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-zinc-400">
                    <div>
                      Rumah: +{restorePreview.counts.housesAdd} baru,{' '}
                      {restorePreview.counts.housesUpdate} perbarui
                    </div>
                    <div>
                      Meter: +{restorePreview.counts.metersAdd} baru,{' '}
                      {restorePreview.counts.metersUpdate} perbarui
                    </div>
                    <div>
                      Peralatan: +{restorePreview.counts.appliancesAdd} baru,{' '}
                      {restorePreview.counts.appliancesUpdate} perbarui
                    </div>
                    <div>
                      Catatan Meter: +{restorePreview.counts.readingsAdd} baru,{' '}
                      {restorePreview.counts.readingsUpdate} perbarui
                    </div>
                    <div>
                      Kalkulasi: +{restorePreview.counts.calculationsAdd} baru,{' '}
                      {restorePreview.counts.calculationsUpdate} perbarui
                    </div>
                    <div>
                      Pengingat: +{restorePreview.counts.remindersAdd} baru,{' '}
                      {restorePreview.counts.remindersUpdate} perbarui
                    </div>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        if (restorePreview.payload) {
                          applyBackupRestore(restorePreview.payload);
                          setRestorePreview(null);
                        }
                      }}
                    >
                      <DatabaseBackup className="h-4 w-4" /> Konfirmasi &amp; Pulihkan
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setRestorePreview(null)}>
                      Batalkan
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
