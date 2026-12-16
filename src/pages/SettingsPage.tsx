import React, { useState } from 'react';
import {
  AlertTriangle,
  KeyRound,
  Laptop,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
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
  ConfirmDialog,
  Input,
  Label,
  Select,
  Textarea,
} from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/format';

export const SettingsPage: React.FC = () => {
  const {
    currentUser,
    preferences,
    updateProfile,
    updatePreferences,
    toggleMfa,
    sessions,
    revokeSession,
    requestPasswordReset,
    requestAccountDeletion,
    userAuditLogs,
    pushToast,
  } = useApp();

  const [displayName, setDisplayName] = useState(currentUser?.displayName ?? '');
  const [totpCode, setTotpCode] = useState('');
  const [deletionReason, setDeletionReason] = useState('');
  const [confirmDeleteAcc, setConfirmDeleteAcc] = useState(false);

  if (!currentUser) return null;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) return;
    updateProfile(displayName);
  };

  const handleMfaToggle = () => {
    if (!currentUser.mfaEnabled && totpCode.trim().length !== 6) {
      pushToast({
        title: 'Masukkan 6 digit kode verifikasi TOTP (contoh demo: 123456)',
        variant: 'warning',
      });
      return;
    }
    toggleMfa(!currentUser.mfaEnabled);
    setTotpCode('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Pengaturan Akun, Keamanan &amp; Preferensi</h1>
        <p className="text-xs text-zinc-500">
          Kelola profil, MFA/2FA, sesi perangkat aktif, tema, dan permintaan penghapusan akun.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Profile */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-violet-400" />
                <CardTitle>Profil Pengguna</CardTitle>
              </div>
              <AccountStatusBadge status={currentUser.status} />
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <Label>Username</Label>
                <Input value={`@${currentUser.username}`} disabled />
              </div>
              <div>
                <Label>Email</Label>
                <Input value={currentUser.email} disabled />
              </div>
              <div>
                <Label>Nama Tampilan</Label>
                <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              </div>
              <Button type="submit">Simpan Perubahan Profil</Button>
            </form>
          </CardContent>
        </Card>

        {/* Preferences */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Preferensi Tampilan &amp; Analisis</CardTitle>
            <CardDescription>
              Timestamp disimpan dalam UTC di database dan ditampilkan sesuai zona waktu ini.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Tema Antarmuka</Label>
              <Select
                value={preferences.theme}
                onChange={(e) => updatePreferences({ theme: e.target.value as 'dark' | 'light' })}
              >
                <option value="dark">Dark Mode (Hitam / Charcoal + Ungu — Default)</option>
                <option value="light">Light Mode</option>
              </Select>
            </div>
            <div>
              <Label>Zona Waktu Tampilan</Label>
              <Select
                value={preferences.timezone}
                onChange={(e) => updatePreferences({ timezone: e.target.value })}
              >
                <option value="Asia/Makassar">WITA — Asia/Makassar (Default)</option>
                <option value="Asia/Jakarta">WIB — Asia/Jakarta</option>
                <option value="Asia/Jayapura">WIT — Asia/Jayapura</option>
                <option value="UTC">UTC</option>
              </Select>
            </div>
            <div>
              <Label>Ambang Deteksi Anomali Pemakaian (%)</Label>
              <Input
                type="number"
                min={5}
                max={200}
                value={preferences.anomalyThresholdPct}
                onChange={(e) =>
                  updatePreferences({ anomalyThresholdPct: Math.max(5, Number(e.target.value) || 25) })
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* Security: MFA & Password & Sessions */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-violet-400" />
                <CardTitle>Keamanan &amp; MFA (2FA)</CardTitle>
              </div>
              <Badge tone={currentUser.mfaEnabled ? 'emerald' : 'zinc'}>
                {currentUser.mfaEnabled ? 'MFA Aktif' : 'MFA Nonaktif'}
              </Badge>
            </div>
            <CardDescription>
              Lindungi akun dengan autentikasi dua faktor TOTP dan kelola kata sandi.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {!currentUser.mfaEnabled ? (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2.5">
                <p className="font-medium">Aktivasi TOTP Authenticator</p>
                <p className="text-zinc-500">
                  Pindai secret key di aplikasi Authenticator Anda, lalu masukkan 6 digit kode
                  verifikasi (untuk simulasi demo masukkan 6 angka bebas, misal <code>123456</code>).
                </p>
                <div className="flex gap-2">
                  <Input
                    placeholder="Kode 6 digit"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                  />
                  <Button onClick={handleMfaToggle}>Aktifkan MFA</Button>
                </div>
              </div>
            ) : (
              <Button variant="outline" onClick={handleMfaToggle}>
                Nonaktifkan MFA
              </Button>
            )}

            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-zinc-500">Reset kata sandi melalui email</span>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  const res = await requestPasswordReset(currentUser.email);
                  pushToast({ title: res.message, variant: 'default' });
                }}
              >
                <KeyRound className="h-3.5 w-3.5" /> Kirim Tautan Reset
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Active Sessions (FR-AUTH-08) */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Laptop className="h-4 w-4 text-violet-400" />
              <CardTitle>Manajemen Sesi &amp; Perangkat</CardTitle>
            </div>
            <CardDescription>Lihat dan akhiri sesi login di perangkat lain</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{s.deviceLabel}</span>
                    {s.isCurrent && <Badge tone="emerald">Sesi Ini</Badge>}
                  </div>
                  <p className="text-zinc-500 mt-0.5">
                    {s.browser} • Aktif {formatDateTime(s.lastActiveAt, preferences.timezone)}
                  </p>
                </div>
                {!s.isCurrent && (
                  <Button size="sm" variant="outline" onClick={() => revokeSession(s.id)}>
                    Akhiri Sesi
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Account Activity Logs */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Aktivitas Keamanan Akun Saya</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-60 overflow-y-auto text-xs">
            {userAuditLogs.slice(0, 12).map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800/70 pb-2"
              >
                <span className="font-mono text-violet-400">{log.action}</span>
                <span className="text-zinc-500">
                  {formatDateTime(log.createdAt, preferences.timezone)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Account Deletion Request (PRD 10.6) */}
        {currentUser.role === 'user' && (
          <Card className="lg:col-span-6 border-rose-500/30">
            <CardHeader>
              <div className="flex items-center gap-2 text-rose-400">
                <AlertTriangle className="h-4 w-4" />
                <CardTitle>Permintaan Penghapusan Akun &amp; Kebijakan Privasi</CardTitle>
              </div>
              <CardDescription>
                Penghapusan diproses melalui verifikasi Admin sesuai kebijakan retensi data &amp;
                backup.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <p className="text-zinc-500 leading-relaxed">
                Aplikasi menerapkan minimisasi data: rumah, meter, peralatan, dan riwayat kalkulasi
                bersifat privat. Penghapusan dari sistem aktif akan mencabut sesi, sedangkan salinan
                backup &amp; audit log keamanan mengikuti jadwal retensi yang berlaku.
              </p>
              <div>
                <Label>Alasan Permintaan Penghapusan</Label>
                <Textarea
                  rows={2}
                  value={deletionReason}
                  onChange={(e) => setDeletionReason(e.target.value)}
                  placeholder="Tuliskan alasan Anda mengajukan penghapusan akun..."
                />
              </div>
              <Button variant="danger" onClick={() => setConfirmDeleteAcc(true)}>
                <Trash2 className="h-4 w-4" /> Ajukan Penghapusan Akun
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={confirmDeleteAcc}
        title="Konfirmasi Pengajuan Penghapusan Akun"
        description="Setelah diajukan, status akun akan berubah menjadi Ajuan Hapus Akun dan akses aplikasi akan dibatasi sementara hingga Admin menyelesaikan proses penghapusan."
        confirmLabel="Ajukan Penghapusan"
        onCancel={() => setConfirmDeleteAcc(false)}
        onConfirm={() => {
          requestAccountDeletion(deletionReason.trim() || 'Permintaan pemilik akun');
          setConfirmDeleteAcc(false);
        }}
      />
    </div>
  );
};
