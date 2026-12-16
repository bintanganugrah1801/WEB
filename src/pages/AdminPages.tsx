import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Layers,
  Plus,
  ScrollText,
  Shield,
  Sliders,
  Users,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '@/context/AppContext';
import {
  AccountStatusBadge,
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
import { formatDateTime, formatRupiah } from '@/lib/format';
import type { CustomerType } from '@/types/domain';

export const AdminDashboardPage: React.FC = () => {
  const { adminAggregateStats } = useApp();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Dashboard Operasional Admin</h1>
          <p className="text-xs text-zinc-500">
            Menampilkan statistik agregat sistem. Sesuai prinsip privasi (BR-12 &amp; BR-13),
            Admin tidak memiliki akses ke detail rumah, perangkat, atau konsumsi pribadi pengguna.
          </p>
        </div>
        <Badge tone="amber">Statistik Agregat</Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Total Akun Terdaftar</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {adminAggregateStats.totalAccounts}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-zinc-500">
            {adminAggregateStats.activeAccounts} akun aktif
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Menunggu Persetujuan</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-amber-400">
              {adminAggregateStats.pendingApproval}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-zinc-500">
            {adminAggregateStats.pendingEmailVerification} menunggu verifikasi email
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Total Rumah Terdaftar (Agregat)</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {adminAggregateStats.totalHouses}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-zinc-500">Tanpa tautan detail privat</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Total Kalkulasi (Agregat)</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {adminAggregateStats.totalCalculations}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-zinc-500">
            {adminAggregateStats.deletionRequestsPending} ajuan hapus akun pending
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-violet-400" />
            <CardTitle>Aktivitas Kalkulasi Agregat (14 Hari Terakhir)</CardTitle>
          </div>
          <CardDescription>Jumlah kalkulasi harian seluruh sistem tanpa identitas pemilik</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={adminAggregateStats.dailyCalculationsLast14d}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#a1a1aa' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#a1a1aa' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#18181b',
                    borderColor: '#3f3f46',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Jumlah Kalkulasi" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export const AdminUsersPage: React.FC = () => {
  const {
    currentUser,
    adminUsers,
    adminDeletionRequests,
    preferences,
    adminApproveUser,
    adminRejectUser,
    adminToggleSuspendUser,
    adminProcessDeletionRequest,
  } = useApp();

  const [tab, setTab] = useState<'all' | 'pending' | 'deletions'>('all');
  const [reasonInput, setReasonInput] = useState<Record<string, string>>({});

  const pendingUsers = adminUsers.filter((u) => u.status === 'pending_approval');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Manajemen Akun &amp; Persetujuan</h1>
        <p className="text-xs text-zinc-500">
          Setujui atau tolak registrasi baru, kelola status aktif akun dengan alasan teraudit, dan
          proses permintaan penghapusan akun.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={tab === 'all' ? 'primary' : 'outline'}
          onClick={() => setTab('all')}
        >
          <Users className="h-3.5 w-3.5" /> Semua Akun ({adminUsers.length})
        </Button>
        <Button
          size="sm"
          variant={tab === 'pending' ? 'primary' : 'outline'}
          onClick={() => setTab('pending')}
        >
          Menunggu Persetujuan ({pendingUsers.length})
        </Button>
        <Button
          size="sm"
          variant={tab === 'deletions' ? 'primary' : 'outline'}
          onClick={() => setTab('deletions')}
        >
          Permintaan Penghapusan ({adminDeletionRequests.length})
        </Button>
      </div>

      {tab !== 'deletions' ? (
        <div className="space-y-3">
          {(tab === 'pending' ? pendingUsers : adminUsers).map((u) => (
            <Card key={u.id}>
              <CardContent className="pt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{u.displayName}</span>
                    <span className="text-xs text-zinc-500">@{u.username}</span>
                    <Badge tone={u.role === 'admin' ? 'amber' : 'zinc'}>{u.role}</Badge>
                    <AccountStatusBadge status={u.status} />
                  </div>
                  <p className="text-xs text-zinc-500">
                    {u.email} • Terdaftar {formatDateTime(u.createdAt, preferences.timezone)}
                    {u.statusReason ? ` • ${u.statusReason}` : ''}
                  </p>
                </div>

                {u.id !== currentUser?.id && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      className="w-52 min-h-[34px] text-xs"
                      placeholder="Catatan / alasan audit..."
                      value={reasonInput[u.id] ?? ''}
                      onChange={(e) =>
                        setReasonInput((prev) => ({ ...prev, [u.id]: e.target.value }))
                      }
                    />
                    {u.status === 'pending_approval' && (
                      <>
                        <Button
                          size="sm"
                          onClick={() =>
                            adminApproveUser(u.id, reasonInput[u.id] || 'Disetujui Admin')
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Setujui
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            adminRejectUser(u.id, reasonInput[u.id] || 'Tidak memenuhi kriteria')
                          }
                        >
                          <XCircle className="h-3.5 w-3.5" /> Tolak
                        </Button>
                      </>
                    )}
                    {u.status === 'active' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-rose-400"
                        onClick={() =>
                          adminToggleSuspendUser(
                            u.id,
                            true,
                            reasonInput[u.id] || 'Dinonaktifkan oleh Admin'
                          )
                        }
                      >
                        Nonaktifkan
                      </Button>
                    )}
                    {u.status === 'suspended' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          adminToggleSuspendUser(
                            u.id,
                            false,
                            reasonInput[u.id] || 'Diaktifkan kembali oleh Admin'
                          )
                        }
                      >
                        Aktifkan Kembali
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {adminDeletionRequests.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-center text-xs text-zinc-500">
                Belum ada permintaan penghapusan akun.
              </CardContent>
            </Card>
          ) : (
            adminDeletionRequests.map((req) => (
              <Card key={req.id}>
                <CardContent className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">@{req.username}</span>
                      <Badge tone={req.status === 'completed' ? 'emerald' : 'amber'}>
                        {req.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {req.email} • Alasan: {req.reason ?? '-'}
                    </p>
                  </div>
                  {req.status === 'pending' && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        adminProcessDeletionRequest(
                          req.id,
                          'Data ditutup sesuai prosedur retensi dan permintaan pemilik.'
                        )
                      }
                    >
                      Selesaikan Penghapusan Akun
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export const AdminTariffsPage: React.FC = () => {
  const {
    powerGroups,
    tariffs,
    preferences,
    adminCreatePowerGroup,
    adminCreateTariffWithVersion,
    adminAddTariffVersion,
  } = useApp();

  // New power group
  const [pgCode, setPgCode] = useState('');
  const [pgName, setPgName] = useState('');
  const [pgVa, setPgVa] = useState('1300');

  // New tariff
  const [tName, setTName] = useState('');
  const [tPgId, setTPgId] = useState(powerGroups[0]?.id ?? '');
  const [tType, setTType] = useState<CustomerType>('prabayar');
  const [tRate, setTRate] = useState('');
  const [tSource, setTSource] = useState('');
  const [tPpj, setTPpj] = useState('3');
  const [tAdminFee, setTAdminFee] = useState('0');

  // Add new version modal
  const [versionTargetId, setVersionTargetId] = useState<string | null>(null);
  const [vRate, setVRate] = useState('');
  const [vSource, setVSource] = useState('');
  const [vNotes, setVNotes] = useState('');

  const handleCreatePg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pgCode.trim() || !pgName.trim()) return;
    adminCreatePowerGroup({
      code: pgCode.trim(),
      name: pgName.trim(),
      vaCapacity: Number(pgVa) || 1300,
      isActive: true,
    });
    setPgCode('');
    setPgName('');
  };

  const handleCreateTariff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim() || Number(tRate) <= 0 || !tSource.trim()) return;
    adminCreateTariffWithVersion({
      powerGroupId: tPgId,
      customerType: tType,
      name: tName,
      ratePerKwh: Number(tRate),
      effectiveFrom: new Date().toISOString(),
      sourceReference: tSource,
      components: [
        ...(Number(tPpj) > 0
          ? [
              {
                name: 'Pajak Penerangan Jalan (PPJ)',
                componentType: 'percentage' as const,
                value: Number(tPpj),
                appliesTo: 'energy' as const,
                sourceReference: tSource,
                isActive: true,
              },
            ]
          : []),
        ...(Number(tAdminFee) > 0
          ? [
              {
                name: 'Biaya Administrasi',
                componentType: 'fixed' as const,
                value: Number(tAdminFee),
                appliesTo: 'token' as const,
                sourceReference: tSource,
                isActive: true,
              },
            ]
          : []),
      ],
    });
    setTName('');
    setTRate('');
    setTSource('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Golongan Daya &amp; Versi Tarif Resmi</h1>
        <p className="text-xs text-zinc-500">
          Setiap tarif wajib mencantumkan sumber resmi dan tanggal berlaku. Pembaruan tarif selalu
          membuat versi baru agar histori kalkulasi lama tidak berubah (BR-07).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Create Power Group */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Tambah Golongan Daya</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreatePg} className="space-y-3">
              <div>
                <Label>Kode Golongan</Label>
                <Input
                  value={pgCode}
                  onChange={(e) => setPgCode(e.target.value)}
                  placeholder="Contoh: R-1/TR-1300"
                  required
                />
              </div>
              <div>
                <Label>Nama Golongan</Label>
                <Input
                  value={pgName}
                  onChange={(e) => setPgName(e.target.value)}
                  placeholder="Rumah Tangga 1.300 VA"
                  required
                />
              </div>
              <div>
                <Label>Kapasitas (VA)</Label>
                <Input type="number" value={pgVa} onChange={(e) => setPgVa(e.target.value)} />
              </div>
              <Button type="submit" size="sm" className="w-full">
                <Plus className="h-3.5 w-3.5" /> Tambah Golongan
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Create New Tariff */}
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Buat Tarif Baru (Dengan Sumber Verifikasi)</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateTariff} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label>Nama Tarif *</Label>
                <Input
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="Tarif R-1/TR 1.300 VA"
                  required
                />
              </div>
              <div>
                <Label>Golongan Daya</Label>
                <Select value={tPgId} onChange={(e) => setTPgId(e.target.value)}>
                  {powerGroups.map((pg) => (
                    <option key={pg.id} value={pg.id}>
                      {pg.code}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Jenis</Label>
                <Select value={tType} onChange={(e) => setTType(e.target.value as CustomerType)}>
                  <option value="prabayar">Prabayar</option>
                  <option value="pascabayar">Pascabayar</option>
                </Select>
              </div>
              <div>
                <Label>Tarif per kWh (Rp) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={tRate}
                  onChange={(e) => setTRate(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label>PPJ Daerah (%)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={tPpj}
                  onChange={(e) => setTPpj(e.target.value)}
                />
              </div>
              <div>
                <Label>Biaya Admin (Rp)</Label>
                <Input
                  type="number"
                  value={tAdminFee}
                  onChange={(e) => setTAdminFee(e.target.value)}
                />
              </div>
              <div className="sm:col-span-3">
                <Label>Sumber Referensi Resmi &amp; Tanggal Verifikasi *</Label>
                <Input
                  value={tSource}
                  onChange={(e) => setTSource(e.target.value)}
                  placeholder="Contoh: Penetapan Tarif Tenaga Listrik PLN / ESDM Triwulan IV"
                  required
                />
              </div>
              <div className="sm:col-span-3 flex justify-end">
                <Button type="submit">
                  <Layers className="h-4 w-4" /> Simpan Tarif &amp; Versi 1
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Tariff List + Version History */}
      <div className="space-y-3">
        {tariffs.map((t) => (
          <Card key={t.id}>
            <CardHeader className="pb-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle>{t.name}</CardTitle>
                  <CardDescription>
                    Jenis: {t.customerType} • {t.versions.length} versi tercatat
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setVersionTargetId(t.id);
                    setVRate(String(t.versions[0]?.ratePerKwh ?? ''));
                    setVSource('');
                    setVNotes('');
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Tambah Versi Tarif Baru
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {t.versions.map((v) => (
                <div
                  key={v.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone={v.effectiveTo ? 'zinc' : 'emerald'}>
                        Versi {v.versionNumber} {v.effectiveTo ? '(Arsip)' : '(Aktif)'}
                      </Badge>
                      <span className="font-bold tabular-nums">
                        {formatRupiah(v.ratePerKwh)} / kWh
                      </span>
                    </div>
                    <p className="text-zinc-500 mt-1">
                      Berlaku sejak {formatDateTime(v.effectiveFrom, preferences.timezone)} •
                      Sumber: {v.sourceReference}
                    </p>
                  </div>
                  <div className="text-zinc-400">
                    {v.components.map((c) => `${c.name}: ${c.value}${c.componentType === 'percentage' ? '%' : ' Rp'}`).join(' | ')}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      {versionTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Tambah Versi Tarif Baru</CardTitle>
              <CardDescription>
                Versi lama akan otomatis ditutup tanggal berlakunya tanpa menimpa snapshot historis.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label>Tarif per kWh Baru (Rp)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={vRate}
                  onChange={(e) => setVRate(e.target.value)}
                />
              </div>
              <div>
                <Label>Sumber Referensi Resmi *</Label>
                <Input
                  value={vSource}
                  onChange={(e) => setVSource(e.target.value)}
                  placeholder="Rujukan regulasi / pengumuman resmi"
                />
              </div>
              <div>
                <Label>Catatan Perubahan</Label>
                <Input value={vNotes} onChange={(e) => setVNotes(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setVersionTargetId(null)}>
                  Batal
                </Button>
                <Button
                  onClick={() => {
                    if (!vSource.trim() || Number(vRate) <= 0) return;
                    const existing = tariffs.find((x) => x.id === versionTargetId);
                    const lastComps = existing?.versions[0]?.components ?? [];
                    adminAddTariffVersion(versionTargetId, {
                      ratePerKwh: Number(vRate),
                      effectiveFrom: new Date().toISOString(),
                      sourceReference: vSource,
                      notes: vNotes,
                      components: lastComps.map(({ id: _id, ...rest }) => rest),
                    });
                    setVersionTargetId(null);
                  }}
                >
                  Simpan Versi Baru
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export const AdminConfigAndAuditPage: React.FC<{ mode: 'config' | 'audit' }> = ({ mode }) => {
  const { appConfig, adminAuditLogs, preferences, adminUpdateAppConfig } = useApp();
  const [search, setSearch] = useState('');

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return adminAuditLogs;
    return adminAuditLogs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        (l.actorUsername ?? '').toLowerCase().includes(q) ||
        l.targetType.toLowerCase().includes(q)
    );
  }, [adminAuditLogs, search]);

  if (mode === 'config') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Konfigurasi Global Aplikasi</h1>
          <p className="text-xs text-zinc-500">
            Pengaturan operasional sistem yang tercatat dalam audit log setiap kali diubah.
          </p>
        </div>

        <div className="space-y-3">
          {appConfig.map((cfg) => (
            <Card key={cfg.key}>
              <CardContent className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-violet-400" />
                    <span className="font-mono text-xs font-semibold">{cfg.key}</span>
                  </div>
                  <p className="text-xs text-zinc-500 mt-1">{cfg.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  {typeof cfg.value === 'boolean' ? (
                    <Button
                      size="sm"
                      variant={cfg.value ? 'primary' : 'outline'}
                      onClick={() => adminUpdateAppConfig(cfg.key, !cfg.value)}
                    >
                      {cfg.value ? 'Aktif (true)' : 'Nonaktif (false)'}
                    </Button>
                  ) : (
                    <Input
                      type="number"
                      className="w-28 min-h-[34px] text-xs"
                      value={String(cfg.value)}
                      onChange={(e) => adminUpdateAppConfig(cfg.key, Number(e.target.value) || 0)}
                    />
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Audit Log Operasional (Append-Only)</h1>
          <p className="text-xs text-zinc-500">
            Mencatat peristiwa autentikasi, persetujuan akun, tarif, dan konfigurasi tanpa
            menyimpan password atau token.
          </p>
        </div>
        <Input
          className="sm:w-64"
          placeholder="Filter aksi / username..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <Card>
        <CardContent className="pt-4 overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <th className="py-2 pr-3">Waktu</th>
                <th className="py-2 pr-3">Aktor</th>
                <th className="py-2 pr-3">Aksi</th>
                <th className="py-2 pr-3">Target</th>
                <th className="py-2">Metadata</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((log) => (
                <tr key={log.id} className="border-b border-zinc-800/60">
                  <td className="py-2.5 pr-3 whitespace-nowrap text-zinc-400">
                    {formatDateTime(log.createdAt, preferences.timezone)}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="font-medium">{log.actorUsername ?? log.actorRole}</span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="inline-flex items-center gap-1 font-mono text-violet-400">
                      <ScrollText className="h-3 w-3" /> {log.action}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-zinc-400">{log.targetType}</td>
                  <td className="py-2.5 font-mono text-[11px] text-zinc-500">
                    {JSON.stringify(log.metadata)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
};
