import React, { useState } from 'react';
import { Bell, BellRing, Plus, RotateCcw, Trash2 } from 'lucide-react';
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
import { formatDateTime } from '@/lib/format';

export const RemindersPage: React.FC = () => {
  const {
    houses,
    reminders,
    preferences,
    addReminder,
    toggleReminder,
    deleteReminder,
    updatePreferences,
    pushToast,
  } = useApp();

  const [title, setTitle] = useState('Catat Meter Bulanan');
  const [houseId, setHouseId] = useState(houses[0]?.id ?? '');
  const [frequency, setFrequency] = useState<'monthly' | 'weekly'>('monthly');
  const [dayOfMonth, setDayOfMonth] = useState('1');
  const [timeOfDay, setTimeOfDay] = useState('08:00');

  const notifSupported = typeof window !== 'undefined' && 'Notification' in window;
  const notifPermission = notifSupported ? Notification.permission : 'unsupported';

  const requestPushPermission = async () => {
    if (!notifSupported) {
      pushToast({
        title: 'Notifikasi browser tidak didukung',
        description: 'Pengingat dalam aplikasi tetap aktif sebagai fallback.',
        variant: 'warning',
      });
      return;
    }
    const perm = await Notification.requestPermission();
    updatePreferences({ webPushEnabled: perm === 'granted' });
    pushToast({
      title: perm === 'granted' ? 'Notifikasi browser diizinkan' : 'Izin notifikasi ditolak',
      description:
        perm === 'granted'
          ? 'Pengingat dapat muncul di perangkat Anda.'
          : 'Aplikasi akan tetap menampilkan pengingat di dalam aplikasi.',
      variant: perm === 'granted' ? 'success' : 'warning',
    });
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addReminder({
      houseId: houseId || null,
      title: title.trim(),
      frequency,
      dayOfMonth: frequency === 'monthly' ? Number(dayOfMonth) : undefined,
      dayOfWeek: frequency === 'weekly' ? 1 : undefined,
      timeOfDay,
      enabled: true,
    });
    setTitle('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Pengingat Pencatatan Meter</h1>
          <p className="text-xs text-zinc-500">
            Atur jadwal pengingat dalam aplikasi dan notifikasi perangkat (opsional dengan izin).
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={requestPushPermission}>
          <BellRing className="h-4 w-4" />
          {notifPermission === 'granted'
            ? 'Notifikasi Browser Aktif'
            : 'Aktifkan Izin Notifikasi Browser'}
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Buat Jadwal Pengingat</CardTitle>
            <CardDescription>
              Pengingat dalam aplikasi selalu aktif jika izin browser tidak tersedia.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAdd} className="space-y-3">
              <div>
                <Label>Judul Pengingat</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Catat Meter Rumah Utama"
                  required
                />
              </div>
              <div>
                <Label>Rumah</Label>
                <Select value={houseId} onChange={(e) => setHouseId(e.target.value)}>
                  {houses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Frekuensi</Label>
                  <Select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as 'monthly' | 'weekly')}
                  >
                    <option value="monthly">Bulanan</option>
                    <option value="weekly">Mingguan</option>
                  </Select>
                </div>
                {frequency === 'monthly' && (
                  <div>
                    <Label>Tanggal (1–28)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={28}
                      value={dayOfMonth}
                      onChange={(e) => setDayOfMonth(e.target.value)}
                    />
                  </div>
                )}
              </div>
              <div>
                <Label>Jam Pengingat</Label>
                <Input
                  type="time"
                  value={timeOfDay}
                  onChange={(e) => setTimeOfDay(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full">
                <Plus className="h-4 w-4" /> Simpan Pengingat
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Daftar Pengingat ({reminders.length})</CardTitle>
            <CardDescription>Zona waktu tampilan: {preferences.timezone}</CardDescription>
          </CardHeader>
          <CardContent>
            {reminders.length === 0 ? (
              <EmptyState
                icon={<Bell className="h-5 w-5" />}
                title="Belum Ada Pengingat"
                description="Buat pengingat rutin agar pencatatan meter tidak terlewat."
              />
            ) : (
              <div className="space-y-2.5">
                {reminders.map((r) => {
                  const hName = houses.find((h) => h.id === r.houseId)?.name ?? 'Semua Rumah';
                  return (
                    <div
                      key={r.id}
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold">{r.title}</p>
                          <Badge tone={r.enabled ? 'emerald' : 'zinc'}>
                            {r.enabled ? 'Aktif' : 'Nonaktif'}
                          </Badge>
                        </div>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          {hName} •{' '}
                          {r.frequency === 'monthly'
                            ? `Setiap tanggal ${r.dayOfMonth ?? 1}`
                            : 'Setiap minggu'}{' '}
                          pukul {r.timeOfDay}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="outline" onClick={() => toggleReminder(r.id)}>
                          {r.enabled ? 'Matikan' : 'Aktifkan'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-400"
                          onClick={() => deleteReminder(r.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export const TrashPage: React.FC = () => {
  const {
    trashRecords,
    preferences,
    restoreTrashRecord,
    permanentDeleteTrashRecord,
    purgeExpiredTrashNow,
    pushToast,
  } = useApp();

  const [permDeleteTarget, setPermDeleteTarget] = useState<{ id: string; label: string } | null>(
    null
  );

  const handlePurgeExpired = () => {
    const count = purgeExpiredTrashNow();
    pushToast({
      title:
        count > 0
          ? `${count} item kedaluwarsa (>30 hari) dihapus permanen`
          : 'Tidak ada item melewati batas 30 hari',
      variant: 'default',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Tempat Sampah (Trash)</h1>
          <p className="text-xs text-zinc-500">
            Data yang dihapus disimpan selama 30 hari sebelum dihapus permanen. Anda hanya melihat
            Trash milik Anda sendiri.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handlePurgeExpired}>
          Bersihkan Item &gt; 30 Hari
        </Button>
      </div>

      {trashRecords.length === 0 ? (
        <EmptyState
          icon={<Trash2 className="h-6 w-6" />}
          title="Tempat Sampah Kosong"
          description="Rumah, meter, catatan meter, perangkat, atau kalkulasi yang dihapus akan muncul di sini selama 30 hari."
        />
      ) : (
        <div className="space-y-2.5">
          {trashRecords.map((rec) => {
            const daysLeft = Math.max(
              0,
              Math.ceil((new Date(rec.expiresAt).getTime() - Date.now()) / 86_400_000)
            );
            return (
              <Card key={rec.id}>
                <CardContent className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold">{rec.entityLabel}</p>
                      <Badge tone="amber">Sisa {daysLeft} hari</Badge>
                    </div>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Dihapus pada: {formatDateTime(rec.deletedAt, preferences.timezone)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => restoreTrashRecord(rec.id)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Pulihkan
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setPermDeleteTarget({ id: rec.id, label: rec.entityLabel })}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Hapus Permanen
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(permDeleteTarget)}
        title={`Hapus Permanen "${permDeleteTarget?.label ?? ''}"?`}
        description="Tindakan ini tidak dapat dibatalkan. Data akan dihapus permanen dari penyimpanan aktif."
        confirmLabel="Hapus Permanen"
        onCancel={() => setPermDeleteTarget(null)}
        onConfirm={() => {
          if (permDeleteTarget) permanentDeleteTrashRecord(permDeleteTarget.id);
          setPermDeleteTarget(null);
        }}
      />
    </div>
  );
};
