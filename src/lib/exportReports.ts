import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type {
  Appliance,
  BackupPayload,
  Calculation,
  ElectricityMeter,
  House,
  MeterReading,
  Profile,
  Reminder,
  Tariff,
} from '@/types/domain';
import { formatDateTime, formatKwh, formatRupiah } from '@/lib/format';

export interface ReportExportOptions {
  profile: Profile;
  house: House;
  periodLabel: string;
  timezone: string;
  calculations: Calculation[];
  readings: MeterReading[];
  meters: ElectricityMeter[];
  appliances: Appliance[];
}

export function exportReportPdf(opts: ReportExportOptions): void {
  const { profile, house, periodLabel, timezone, calculations, readings, meters } = opts;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFontSize(16);
  doc.text('Laporan Konsumsi & Estimasi Listrik', 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(80);
  doc.text(`Rumah / Lokasi : ${house.name}${house.address ? ` (${house.address})` : ''}`, 14, 26);
  doc.text(`Pemilik Akun   : ${profile.displayName} (@${profile.username})`, 14, 31);
  doc.text(`Periode        : ${periodLabel}`, 14, 36);
  doc.text(`Dibuat pada    : ${formatDateTime(new Date().toISOString(), timezone)}`, 14, 41);

  const totalKwh = calculations.reduce((s, c) => s + c.resultSnapshot.energyKwh, 0);
  const totalCost = calculations.reduce((s, c) => s + c.resultSnapshot.totalCost, 0);

  autoTable(doc, {
    startY: 48,
    head: [['Ringkasan', 'Nilai']],
    body: [
      ['Jumlah Kalkulasi', String(calculations.length)],
      ['Total Konsumsi / Simulasi', formatKwh(totalKwh, 2)],
      ['Total Estimasi Biaya', formatRupiah(totalCost)],
      ['Catatan', 'Seluruh nilai estimasi bukan pengganti tagihan resmi PLN.'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [109, 40, 217] },
  });

  const calcStartY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 85;

  if (calculations.length > 0) {
    autoTable(doc, {
      startY: calcStartY + 8,
      head: [['Tanggal', 'Judul', 'Jenis', 'Tarif Snapshot', 'kWh', 'Estimasi Biaya']],
      body: calculations.map((c) => [
        formatDateTime(c.calculatedAt, timezone),
        c.title,
        c.calculationType,
        `${c.tariffSnapshot.tariffName} (v${c.tariffSnapshot.versionNumber} @ ${formatRupiah(c.tariffSnapshot.ratePerKwh)}/kWh)`,
        formatKwh(c.resultSnapshot.energyKwh, 2),
        formatRupiah(c.resultSnapshot.totalCost),
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [39, 39, 42] },
    });
  }

  const readStartY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140;
  if (readings.length > 0) {
    autoTable(doc, {
      startY: readStartY + 8,
      head: [['Tanggal Catat', 'Meter', 'Angka Meter (kWh)', 'Sumber', 'Konfirmasi']],
      body: readings.map((r) => {
        const meter = meters.find((m) => m.id === r.meterId);
        return [
          formatDateTime(r.readingAt, timezone),
          meter ? `${meter.label} (${meter.meterIdentifier})` : r.meterId,
          r.readingValue.toLocaleString('id-ID'),
          r.source.toUpperCase(),
          r.confirmedByUser ? 'Ya' : 'Belum',
        ];
      }),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [39, 39, 42] },
    });
  }

  const safeSlug = house.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`laporan-listrik-${safeSlug}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportReportExcel(opts: ReportExportOptions): void {
  const { profile, house, periodLabel, timezone, calculations, readings, meters, appliances } = opts;
  const wb = XLSX.utils.book_new();

  const totalKwh = calculations.reduce((s, c) => s + c.resultSnapshot.energyKwh, 0);
  const totalCost = calculations.reduce((s, c) => s + c.resultSnapshot.totalCost, 0);

  // Sheet 1: Ringkasan
  const summarySheet = XLSX.utils.json_to_sheet([
    { Keterangan: 'Rumah / Lokasi', Nilai: house.name },
    { Keterangan: 'Alamat', Nilai: house.address ?? '-' },
    { Keterangan: 'Pemilik', Nilai: `${profile.displayName} (@${profile.username})` },
    { Keterangan: 'Periode', Nilai: periodLabel },
    { Keterangan: 'Jumlah Kalkulasi', Nilai: calculations.length },
    { Keterangan: 'Total Energi (kWh)', Nilai: totalKwh },
    { Keterangan: 'Total Estimasi Biaya (IDR)', Nilai: totalCost },
    { Keterangan: 'Tanggal Dibuat', Nilai: formatDateTime(new Date().toISOString(), timezone) },
  ]);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Ringkasan');

  // Sheet 2: Detail Pembacaan Meter
  const readingsSheet = XLSX.utils.json_to_sheet(
    readings.map((r) => {
      const m = meters.find((item) => item.id === r.meterId);
      return {
        Tanggal: formatDateTime(r.readingAt, timezone),
        Meter: m?.label ?? r.meterId,
        ID_Meter: m?.meterIdentifier ?? '-',
        Angka_kWh: r.readingValue,
        Sumber: r.source,
        Rollover: r.isRollover ? 'Ya' : 'Tidak',
        Catatan: r.notes ?? '',
      };
    })
  );
  XLSX.utils.book_append_sheet(wb, readingsSheet, 'Pembacaan Meter');

  // Sheet 3: Detail Perangkat & Kalkulasi
  const calcSheet = XLSX.utils.json_to_sheet(
    calculations.map((c) => ({
      Tanggal: formatDateTime(c.calculatedAt, timezone),
      Judul: c.title,
      Jenis: c.calculationType,
      Status: c.isEstimate ? 'Estimasi' : 'Aktual (Meter)',
      Energi_kWh: c.resultSnapshot.energyKwh,
      Biaya_Energi_IDR: c.resultSnapshot.energyCost,
      Komponen_Biaya_IDR: c.resultSnapshot.componentsTotal,
      Total_Estimasi_IDR: c.resultSnapshot.totalCost,
      Versi_Formula: c.formulaVersion,
    }))
  );
  XLSX.utils.book_append_sheet(wb, calcSheet, 'Kalkulasi');

  // Sheet 4: Tarif & Komponen Biaya yang Digunakan
  const tariffRows = calculations.map((c) => ({
    Kalkulasi: c.title,
    Nama_Tarif: c.tariffSnapshot.tariffName,
    Versi: `v${c.tariffSnapshot.versionNumber}`,
    Tarif_per_kWh: c.tariffSnapshot.ratePerKwh,
    Sumber_Referensi: c.tariffSnapshot.sourceReference,
    Komponen: c.tariffSnapshot.components
      .map((comp) => `${comp.name}: ${comp.calculatedAmount}`)
      .join('; '),
  }));
  const tariffSheet = XLSX.utils.json_to_sheet(
    tariffRows.length > 0 ? tariffRows : [{ Info: 'Belum ada kalkulasi pada periode ini' }]
  );
  XLSX.utils.book_append_sheet(wb, tariffSheet, 'Tarif dan Komponen');

  // Sheet 5: Daftar Perangkat
  const appSheet = XLSX.utils.json_to_sheet(
    appliances.map((a) => ({
      Nama: a.name,
      Kategori: a.category,
      Daya_Watt: a.wattage,
      Jumlah: a.quantity,
      Jam_per_Hari: a.hoursPerDay,
      Hari_per_Bulan: a.daysPerMonth,
      Aktif_Simulasi: a.isActive ? 'Ya' : 'Tidak',
    }))
  );
  XLSX.utils.book_append_sheet(wb, appSheet, 'Peralatan');

  const safeSlug = house.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  XLSX.writeFile(wb, `laporan-listrik-${safeSlug}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function buildJsonBackup(params: {
  profile: Profile;
  houses: House[];
  meters: ElectricityMeter[];
  appliances: Appliance[];
  meterReadings: MeterReading[];
  calculations: Calculation[];
  reminders: Reminder[];
  customTariffs: Tariff[];
}): BackupPayload {
  return {
    schemaVersion: '1.0.0',
    appName: 'Kalkulasi Listrik',
    exportedAt: new Date().toISOString(),
    ownerUserId: params.profile.id,
    ownerUsername: params.profile.username,
    data: {
      houses: params.houses.filter((h) => h.userId === params.profile.id),
      meters: params.meters.filter((m) => m.userId === params.profile.id),
      appliances: params.appliances.filter((a) => a.userId === params.profile.id),
      meterReadings: params.meterReadings.filter((r) => r.userId === params.profile.id),
      calculations: params.calculations.filter((c) => c.userId === params.profile.id),
      reminders: params.reminders.filter((rem) => rem.userId === params.profile.id),
      customTariffs: params.customTariffs.filter(
        (t) => t.isCustom && t.ownerUserId === params.profile.id
      ),
    },
  };
}

export interface RestorePreview {
  valid: boolean;
  error?: string;
  payload?: BackupPayload;
  ownerMismatch: boolean;
  counts: {
    housesAdd: number;
    housesUpdate: number;
    metersAdd: number;
    metersUpdate: number;
    appliancesAdd: number;
    appliancesUpdate: number;
    readingsAdd: number;
    readingsUpdate: number;
    calculationsAdd: number;
    calculationsUpdate: number;
    remindersAdd: number;
    remindersUpdate: number;
  };
}

export function validateAndPreviewBackup(
  rawJson: string,
  currentUserId: string,
  existing: {
    houses: House[];
    meters: ElectricityMeter[];
    appliances: Appliance[];
    meterReadings: MeterReading[];
    calculations: Calculation[];
    reminders: Reminder[];
  }
): RestorePreview {
  const emptyCounts = {
    housesAdd: 0,
    housesUpdate: 0,
    metersAdd: 0,
    metersUpdate: 0,
    appliancesAdd: 0,
    appliancesUpdate: 0,
    readingsAdd: 0,
    readingsUpdate: 0,
    calculationsAdd: 0,
    calculationsUpdate: 0,
    remindersAdd: 0,
    remindersUpdate: 0,
  };

  try {
    const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
    if (
      parsed.appName !== 'Kalkulasi Listrik' ||
      parsed.schemaVersion !== '1.0.0' ||
      !parsed.data ||
      !Array.isArray(parsed.data.houses)
    ) {
      return {
        valid: false,
        error: 'Format file backup tidak valid atau versi skema tidak didukung.',
        ownerMismatch: false,
        counts: emptyCounts,
      };
    }

    const payload = parsed as BackupPayload;
    const ownerMismatch = payload.ownerUserId !== currentUserId;
    if (ownerMismatch) {
      return {
        valid: false,
        error: `Backup ini milik akun @${payload.ownerUsername}. Restore lintas pemilik diblokir demi isolasi data.`,
        ownerMismatch: true,
        counts: emptyCounts,
      };
    }

    const diffCount = <T extends { id: string }>(incoming: T[], current: T[]) => {
      const existingIds = new Set(current.map((x) => x.id));
      let add = 0;
      let update = 0;
      for (const item of incoming) {
        if (existingIds.has(item.id)) update++;
        else add++;
      }
      return { add, update };
    };

    const h = diffCount(payload.data.houses ?? [], existing.houses);
    const m = diffCount(payload.data.meters ?? [], existing.meters);
    const a = diffCount(payload.data.appliances ?? [], existing.appliances);
    const r = diffCount(payload.data.meterReadings ?? [], existing.meterReadings);
    const c = diffCount(payload.data.calculations ?? [], existing.calculations);
    const rem = diffCount(payload.data.reminders ?? [], existing.reminders);

    return {
      valid: true,
      payload,
      ownerMismatch: false,
      counts: {
        housesAdd: h.add,
        housesUpdate: h.update,
        metersAdd: m.add,
        metersUpdate: m.update,
        appliancesAdd: a.add,
        appliancesUpdate: a.update,
        readingsAdd: r.add,
        readingsUpdate: r.update,
        calculationsAdd: c.add,
        calculationsUpdate: c.update,
        remindersAdd: rem.add,
        remindersUpdate: rem.update,
      },
    };
  } catch {
    return {
      valid: false,
      error: 'File tidak dapat dibaca sebagai JSON yang valid.',
      ownerMismatch: false,
      counts: emptyCounts,
    };
  }
}
