import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Edit3,
  Gauge,
  History,
  Home,
  Plus,
  Star,
  Trash2,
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
  ConfirmDialog,
  EmptyState,
  Input,
  Label,
  Select,
  Textarea,
} from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/format';
import type { CustomerType, House, MeterReading } from '@/types/domain';

export const HousesAndMetersPage: React.FC = () => {
  const {
    houses,
    activeHouseId,
    setActiveHouseId,
    meters,
    meterReadings,
    powerGroups,
    calculations,
    preferences,
    addHouse,
    updateHouse,
    softDeleteHouse,
    addMeter,
    softDeleteMeter,
    addMeterReading,
    correctMeterReading,
    softDeleteMeterReading,
    pushToast,
  } = useApp();

  // House form state
  const [showHouseForm, setShowHouseForm] = useState(false);
  const [editingHouse, setEditingHouse] = useState<House | null>(null);
  const [hName, setHName] = useState('');
  const [hAddr, setHAddr] = useState('');
  const [hNotes, setHNotes] = useState('');
  const [hDefault, setHDefault] = useState(false);

  // Meter form state
  const [showMeterForm, setShowMeterForm] = useState(false);
  const [mLabel, setMLabel] = useState('');
  const [mIdent, setMIdent] = useState('');
  const [mType, setMType] = useState<CustomerType>('prabayar');
  const [mPowerGroup, setMPowerGroup] = useState(powerGroups[1]?.id ?? powerGroups[0]?.id ?? '');
  const [mDigits, setMDigits] = useState(6);

  // Reading form + OCR state
  const [selectedMeterId, setSelectedMeterId] = useState<string>('');
  const [rValue, setRValue] = useState('');
  const [rDate, setRDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [rNotes, setRNotes] = useState('');
  const [rRollover, setRRollover] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<string | null>(null);
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [ocrConfirmed, setOcrConfirmed] = useState(true);
  const [ocrSource, setOcrSource] = useState<'manual' | 'ocr'>('manual');
  const [ocrBusy, setOcrBusy] = useState(false);

  // Correction modal
  const [correctingReading, setCorrectingReading] = useState<MeterReading | null>(null);
  const [corrValue, setCorrValue] = useState('');
  const [corrReason, setCorrReason] = useState('');

  // Confirm delete dialog
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'house' | 'meter' | 'reading';
    id: string;
    label: string;
    warning?: string;
  } | null>(null);

  const selectedHouse = houses.find((h) => h.id === activeHouseId) ?? houses[0] ?? null;
  const houseMeters = useMemo(
    () => (selectedHouse ? meters.filter((m) => m.houseId === selectedHouse.id) : []),
    [meters, selectedHouse]
  );

  const effectiveMeterId =
    houseMeters.some((m) => m.id === selectedMeterId)
      ? selectedMeterId
      : houseMeters[0]?.id ?? '';

  const meterHistory = useMemo(
    () => meterReadings.filter((r) => r.meterId === effectiveMeterId),
    [meterReadings, effectiveMeterId]
  );

  const openHouseModal = (house?: House) => {
    if (house) {
      setEditingHouse(house);
      setHName(house.name);
      setHAddr(house.address ?? '');
      setHNotes(house.notes ?? '');
      setHDefault(house.isDefault);
    } else {
      setEditingHouse(null);
      setHName('');
      setHAddr('');
      setHNotes('');
      setHDefault(houses.length === 0);
    }
    setShowHouseForm(true);
  };

  const handleSaveHouse = (e: React.FormEvent) => {
    e.preventDefault();
    if (hName.trim().length < 2) {
      pushToast({ title: 'Nama rumah minimal 2 karakter', variant: 'error' });
      return;
    }
    if (editingHouse) {
      updateHouse(editingHouse.id, {
        name: hName,
        address: hAddr,
        notes: hNotes,
        isDefault: hDefault,
      });
    } else {
      addHouse({ name: hName, address: hAddr, notes: hNotes, isDefault: hDefault });
    }
    setShowHouseForm(false);
  };

  const handleSaveMeter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHouse) return;
    if (!mLabel.trim() || !mIdent.trim()) {
      pushToast({ title: 'Label dan ID/Nomor Meter wajib diisi', variant: 'error' });
      return;
    }
    const created = addMeter({
      houseId: selectedHouse.id,
      label: mLabel,
      meterIdentifier: mIdent,
      customerType: mType,
      powerGroupId: mPowerGroup,
      maxDigits: Number(mDigits) || 6,
    });
    setSelectedMeterId(created.id);
    setMLabel('');
    setMIdent('');
    setShowMeterForm(false);
  };

  const handleOcrFile = async (file: File | undefined) => {
    if (!file) return;
    setOcrBusy(true);
    setOcrStatus('Memproses foto meter di browser (foto tidak disimpan ke server)...');
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      await worker.setParameters({ tessedit_char_whitelist: '0123456789.' });
      const res = await worker.recognize(file);
      await worker.terminate();

      const digitsMatch = res.data.text.replace(/[^\d.]/g, ' ').trim().split(/\s+/)[0];
      const conf = Math.round(res.data.confidence);
      if (digitsMatch && !Number.isNaN(Number(digitsMatch))) {
        setRValue(digitsMatch);
        setOcrSource('ocr');
        setOcrConfidence(conf);
        setOcrConfirmed(false);
        setOcrStatus(
          `OCR mendeteksi angka "${digitsMatch}" (keyakinan ${conf}%). Anda WAJIB memeriksa & mencentang konfirmasi sebelum menyimpan.`
        );
      } else {
        setOcrStatus(
          'OCR tidak dapat membaca angka meter secara jelas. Silakan masukkan angka secara manual.'
        );
      }
    } catch {
      setOcrStatus('Gagal memproses OCR di browser. Silakan masukkan angka secara manual.');
    } finally {
      setOcrBusy(false);
    }
  };

  const handleSaveReading = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveMeterId) return;
    const val = Number(rValue);
    if (Number.isNaN(val) || val < 0) {
      pushToast({ title: 'Angka meter harus berupa bilangan >= 0', variant: 'error' });
      return;
    }
    if (ocrSource === 'ocr' && !ocrConfirmed) {
      pushToast({
        title: 'Konfirmasi OCR Diperlukan',
        description: 'Centang persetujuan bahwa angka hasil OCR sudah diperiksa sesuai meter fisik.',
        variant: 'warning',
      });
      return;
    }

    // Validate chronological ordering against previous reading (FR-MTR-05)
    const latestPrev = meterHistory[0];
    if (latestPrev && val < latestPrev.readingValue && !rRollover) {
      pushToast({
        title: 'Angka meter lebih kecil dari pembacaan terakhir',
        description: `Terakhir tercatat ${latestPrev.readingValue} kWh. Aktifkan opsi Rollover jika meter berputar ke 0.`,
        variant: 'error',
      });
      return;
    }

    addMeterReading({
      meterId: effectiveMeterId,
      readingValue: val,
      readingAt: new Date(rDate).toISOString(),
      source: rRollover ? 'rollover' : ocrSource,
      ocrConfidence: ocrSource === 'ocr' ? ocrConfidence : null,
      confirmedByUser: true,
      isRollover: rRollover,
      notes: rNotes.trim() || undefined,
    });
    setRValue('');
    setRNotes('');
    setRRollover(false);
    setOcrSource('manual');
    setOcrStatus(null);
    setOcrConfidence(null);
    setOcrConfirmed(true);
  };

  return (
    <div className="space-y-6">
      {/* Header & House Cards */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Rumah, Meter &amp; Pencatatan</h1>
          <p className="text-xs text-zinc-500">
            Kelola multi-rumah, identitas meter kWh, serta histori pencatatan manual atau kamera OCR.
          </p>
        </div>
        <Button onClick={() => openHouseModal()}>
          <Plus className="h-4 w-4" /> Tambah Rumah
        </Button>
      </div>

      {houses.length === 0 ? (
        <EmptyState
          icon={<Home className="h-6 w-6" />}
          title="Belum Ada Rumah"
          description="Tambahkan rumah atau lokasi pertama Anda untuk mulai mencatat meter dan menghitung listrik."
          action={
            <Button onClick={() => openHouseModal()}>
              <Plus className="h-4 w-4" /> Tambah Rumah
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {houses.map((h) => {
            const isSelected = selectedHouse?.id === h.id;
            const hMetersCount = meters.filter((m) => m.houseId === h.id).length;
            const hCalcCount = calculations.filter((c) => c.houseId === h.id).length;
            return (
              <Card
                key={h.id}
                className={
                  isSelected
                    ? 'border-violet-500/60 ring-1 ring-violet-500/30'
                    : 'hover:border-zinc-700 transition'
                }
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveHouseId(h.id)}
                      className="text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <CardTitle>{h.name}</CardTitle>
                        {h.isDefault && <Badge tone="violet">Utama</Badge>}
                      </div>
                      <CardDescription className="mt-1">
                        {h.address || 'Alamat belum diisi'}
                      </CardDescription>
                    </button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-3 text-xs text-zinc-500">
                    <span>{hMetersCount} Meter</span>
                    <span>•</span>
                    <span>{hCalcCount} Kalkulasi</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {!isSelected && (
                      <Button size="sm" variant="secondary" onClick={() => setActiveHouseId(h.id)}>
                        Pilih Aktif
                      </Button>
                    )}
                    {!h.isDefault && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => updateHouse(h.id, { isDefault: true })}
                      >
                        <Star className="h-3.5 w-3.5" /> Jadikan Utama
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => openHouseModal(h)}>
                      <Edit3 className="h-3.5 w-3.5" /> Ubah
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-rose-400 hover:text-rose-300"
                      onClick={() =>
                        setConfirmDelete({
                          type: 'house',
                          id: h.id,
                          label: h.name,
                          warning:
                            hCalcCount > 0
                              ? `Rumah ini memiliki ${hCalcCount} riwayat kalkulasi dan ${hMetersCount} meter. Menghapus rumah akan memindahkannya ke Tempat Sampah (dapat dipulihkan 30 hari).`
                              : undefined,
                        })
                      }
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

      {/* House Form Modal */}
      {showHouseForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>{editingHouse ? 'Ubah Informasi Rumah' : 'Tambah Rumah Baru'}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveHouse} className="space-y-4">
                <div>
                  <Label htmlFor="house-name">Nama Rumah / Lokasi *</Label>
                  <Input
                    id="house-name"
                    value={hName}
                    onChange={(e) => setHName(e.target.value)}
                    placeholder="Contoh: Rumah Utama / Kontrakan B"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="house-addr">Alamat (Opsional)</Label>
                  <Input
                    id="house-addr"
                    value={hAddr}
                    onChange={(e) => setHAddr(e.target.value)}
                    placeholder="Jl. Contoh No. 12"
                  />
                </div>
                <div>
                  <Label htmlFor="house-notes">Catatan</Label>
                  <Textarea
                    id="house-notes"
                    rows={2}
                    value={hNotes}
                    onChange={(e) => setHNotes(e.target.value)}
                  />
                </div>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hDefault}
                    onChange={(e) => setHDefault(e.target.checked)}
                    className="rounded border-zinc-600 accent-violet-600"
                  />
                  <span>Tetapkan sebagai rumah utama</span>
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" onClick={() => setShowHouseForm(false)}>
                    Batal
                  </Button>
                  <Button type="submit">Simpan Rumah</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Selected House Meters & Reading Recorder */}
      {selectedHouse && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Meters List */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Meter di {selectedHouse.name}</CardTitle>
                  <CardDescription>Satu rumah dapat memiliki lebih dari satu meter</CardDescription>
                </div>
                <Button size="sm" variant="outline" onClick={() => setShowMeterForm((s) => !s)}>
                  <Plus className="h-3.5 w-3.5" /> Meter
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {showMeterForm && (
                <form
                  onSubmit={handleSaveMeter}
                  className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-3.5 space-y-3"
                >
                  <div>
                    <Label htmlFor="meter-label">Label Meter</Label>
                    <Input
                      id="meter-label"
                      value={mLabel}
                      onChange={(e) => setMLabel(e.target.value)}
                      placeholder="Contoh: Meter Utama Lantai 1"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label htmlFor="meter-id">Nomor / ID Meter</Label>
                      <Input
                        id="meter-id"
                        value={mIdent}
                        onChange={(e) => setMIdent(e.target.value)}
                        placeholder="54120099881"
                      />
                    </div>
                    <div>
                      <Label htmlFor="meter-type">Jenis Pelanggan</Label>
                      <Select
                        id="meter-type"
                        value={mType}
                        onChange={(e) => setMType(e.target.value as CustomerType)}
                      >
                        <option value="prabayar">Prabayar (Token)</option>
                        <option value="pascabayar">Pascabayar</option>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label htmlFor="meter-pg">Golongan Daya</Label>
                      <Select
                        id="meter-pg"
                        value={mPowerGroup}
                        onChange={(e) => setMPowerGroup(e.target.value)}
                      >
                        {powerGroups.map((pg) => (
                          <option key={pg.id} value={pg.id}>
                            {pg.code}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="meter-digits">Digit Meter</Label>
                      <Input
                        id="meter-digits"
                        type="number"
                        min={4}
                        max={10}
                        value={mDigits}
                        onChange={(e) => setMDigits(Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setShowMeterForm(false)}>
                      Tutup
                    </Button>
                    <Button size="sm" type="submit">
                      Tambah Meter
                    </Button>
                  </div>
                </form>
              )}

              {houseMeters.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  Belum ada meter pada rumah ini.
                </p>
              ) : (
                houseMeters.map((m) => {
                  const pg = powerGroups.find((p) => p.id === m.powerGroupId);
                  const active = effectiveMeterId === m.id;
                  return (
                    <div
                      key={m.id}
                      onClick={() => setSelectedMeterId(m.id)}
                      className={`rounded-xl border p-3.5 cursor-pointer transition ${
                        active
                          ? 'border-violet-500/60 bg-violet-500/5'
                          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <Gauge className="h-4 w-4 text-violet-400" />
                            <p className="text-sm font-semibold">{m.label}</p>
                          </div>
                          <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                            ID: {m.meterIdentifier} • {pg?.code ?? '-'} • {m.customerType}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-400"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDelete({ type: 'meter', id: m.id, label: m.label });
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Meter Readings & Camera OCR */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Pencatatan Angka Meter &amp; OCR Kamera</CardTitle>
              <CardDescription>
                Catat angka meter manual atau unggah/ambil foto meter dengan konfirmasi wajib.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {!effectiveMeterId ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  Tambahkan meter terlebih dahulu untuk mulai mencatat angka kWh.
                </p>
              ) : (
                <>
                  <form onSubmit={handleSaveReading} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <Label htmlFor="reading-val">Angka Meter (kWh)</Label>
                        <Input
                          id="reading-val"
                          type="number"
                          step="0.01"
                          value={rValue}
                          onChange={(e) => setRValue(e.target.value)}
                          placeholder="Contoh: 1945.5"
                          required
                        />
                      </div>
                      <div>
                        <Label htmlFor="reading-date">Tanggal &amp; Waktu Pembacaan</Label>
                        <Input
                          id="reading-date"
                          type="datetime-local"
                          value={rDate}
                          onChange={(e) => setRDate(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    {/* Browser OCR Camera / Upload */}
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-medium">
                          <Camera className="h-4 w-4 text-violet-400" />
                          <span>Scan Meter via Kamera / Foto (OCR Browser)</span>
                        </div>
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800">
                          <Upload className="h-3.5 w-3.5" />
                          <span>{ocrBusy ? 'Memindai...' : 'Pilih / Ambil Foto'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            disabled={ocrBusy}
                            onChange={(e) => handleOcrFile(e.target.files?.[0])}
                          />
                        </label>
                      </div>
                      <p className="text-[11px] text-zinc-500">
                        Foto diproses lokal di browser dan tidak disimpan permanen secara default.
                      </p>
                      {ocrStatus && (
                        <div className="text-xs rounded-lg bg-violet-500/10 border border-violet-500/25 p-2.5 space-y-2">
                          <p>{ocrStatus}</p>
                          {ocrSource === 'ocr' && (
                            <label className="flex items-center gap-2 font-medium text-violet-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={ocrConfirmed}
                                onChange={(e) => setOcrConfirmed(e.target.checked)}
                                className="accent-violet-600"
                              />
                              <span>
                                Saya telah memeriksa dan mengonfirmasi angka pembacaan di atas benar.
                              </span>
                            </label>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <Input
                        placeholder="Catatan opsional (misal: posisi siang hari)"
                        value={rNotes}
                        onChange={(e) => setRNotes(e.target.value)}
                      />
                      <label className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rRollover}
                          onChange={(e) => setRRollover(e.target.checked)}
                          className="accent-violet-600"
                        />
                        <span>Meter rollover / reset ke 0</span>
                      </label>
                    </div>

                    <Button type="submit">
                      <CheckCircle2 className="h-4 w-4" /> Simpan Pembacaan Meter
                    </Button>
                  </form>

                  {/* Reading History */}
                  <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3 flex items-center gap-1.5">
                      <History className="h-3.5 w-3.5" /> Histori Pembacaan ({meterHistory.length})
                    </h4>
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {meterHistory.map((r) => (
                        <div
                          key={r.id}
                          className="rounded-xl border border-zinc-200 dark:border-zinc-800/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold tabular-nums">
                                {r.readingValue.toLocaleString('id-ID')} kWh
                              </span>
                              <Badge tone={r.source === 'ocr' ? 'sky' : 'zinc'}>
                                {r.source.toUpperCase()}
                              </Badge>
                              {r.correctionHistory.length > 0 && (
                                <Badge tone="amber">
                                  Dikoreksi ({r.correctionHistory.length}x)
                                </Badge>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-500 mt-0.5">
                              {formatDateTime(r.readingAt, preferences.timezone)}
                              {r.notes ? ` • ${r.notes}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setCorrectingReading(r);
                                setCorrValue(String(r.readingValue));
                                setCorrReason('');
                              }}
                            >
                              Koreksi
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-rose-400"
                              onClick={() =>
                                setConfirmDelete({
                                  type: 'reading',
                                  id: r.id,
                                  label: `Catatan ${r.readingValue} kWh`,
                                })
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Correction Dialog (FR-MTR-07) */}
      {correctingReading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Koreksi Catatan Meter</CardTitle>
              <CardDescription>
                Nilai sebelumnya ({correctingReading.readingValue} kWh) akan tersimpan di audit
                histori koreksi.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label>Angka Baru (kWh)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={corrValue}
                  onChange={(e) => setCorrValue(e.target.value)}
                />
              </div>
              <div>
                <Label>Alasan Koreksi *</Label>
                <Input
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  placeholder="Contoh: Salah ketik digit ratusan"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setCorrectingReading(null)}>
                  Batal
                </Button>
                <Button
                  onClick={() => {
                    if (!corrReason.trim()) return;
                    correctMeterReading(correctingReading.id, Number(corrValue), corrReason.trim());
                    setCorrectingReading(null);
                  }}
                >
                  Simpan Koreksi
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Hapus ${confirmDelete?.label ?? ''}?`}
        description={
          confirmDelete?.warning ??
          'Item akan dipindahkan ke Tempat Sampah dan dapat dipulihkan dalam waktu 30 hari.'
        }
        confirmLabel="Pindahkan ke Sampah"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (!confirmDelete) return;
          if (confirmDelete.type === 'house') softDeleteHouse(confirmDelete.id);
          if (confirmDelete.type === 'meter') softDeleteMeter(confirmDelete.id);
          if (confirmDelete.type === 'reading') softDeleteMeterReading(confirmDelete.id);
          setConfirmDelete(null);
        }}
      />
    </div>
  );
};
