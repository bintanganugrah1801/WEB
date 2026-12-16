import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
  Zap,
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
  Input,
  Label,
} from '@/components/ui/primitives';

const loginSchema = z.object({
  identifier: z.string().min(3, 'Masukkan email atau username minimal 3 karakter'),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter'),
});

const registerSchema = z
  .object({
    email: z.string().email('Format email tidak valid'),
    username: z
      .string()
      .min(3, 'Username minimal 3 karakter')
      .max(32, 'Username maksimal 32 karakter')
      .regex(/^[a-zA-Z0-9._-]+$/, 'Hanya huruf, angka, titik, garis bawah, atau tanda hubung'),
    displayName: z.string().min(2, 'Nama tampilan minimal 2 karakter').max(60),
    password: z
      .string()
      .min(8, 'Kata sandi minimal 8 karakter')
      .regex(/[A-Z]/, 'Wajib mengandung minimal 1 huruf besar')
      .regex(/[0-9]/, 'Wajib mengandung minimal 1 angka'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Konfirmasi kata sandi tidak cocok',
    path: ['confirmPassword'],
  });

const resetSchema = z.object({
  email: z.string().email('Masukkan alamat email yang valid'),
});

export const AuthView: React.FC = () => {
  const {
    backendMode,
    login,
    register: registerAccount,
    requestPasswordReset,
    loginGuard,
    preferences,
    updatePreferences,
    resetDemoSandbox,
  } = useApp();

  const [tab, setTab] = useState<'login' | 'register' | 'reset'>('login');
  const [authError, setAuthError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (!loginGuard.lockedUntil) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [loginGuard.lockedUntil]);

  const remainingLockSec =
    loginGuard.lockedUntil && loginGuard.lockedUntil > nowMs
      ? Math.ceil((loginGuard.lockedUntil - nowMs) / 1000)
      : 0;

  const loginForm = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const regForm = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      username: '',
      displayName: '',
      password: '',
      confirmPassword: '',
    },
  });

  const resetForm = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: '' },
  });

  const handleLogin = loginForm.handleSubmit(async (vals) => {
    setAuthError(null);
    const res = await login(vals.identifier, vals.password);
    if (!res.ok) {
      setAuthError(res.error ?? 'Gagal masuk.');
    }
  });

  const handleRegister = regForm.handleSubmit(async (vals) => {
    setAuthError(null);
    const res = await registerAccount({
      email: vals.email,
      username: vals.username,
      displayName: vals.displayName,
      password: vals.password,
    });
    if (!res.ok) {
      setAuthError(res.error ?? 'Pendaftaran gagal.');
    }
  });

  const handleReset = resetForm.handleSubmit(async (vals) => {
    setAuthError(null);
    const res = await requestPasswordReset(vals.email);
    setResetNotice(res.message);
  });

  const fillDemo = (role: 'user' | 'admin') => {
    setTab('login');
    setAuthError(null);
    if (role === 'user') {
      loginForm.setValue('identifier', 'budi.santoso');
      loginForm.setValue('password', 'DemoUser123!');
    } else {
      loginForm.setValue('identifier', 'admin.sistem');
      loginForm.setValue('password', 'AdminDemo123!');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950">
      <header className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-900">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-violet-600 text-white flex items-center justify-center shadow-lg shadow-violet-600/25">
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <span className="font-semibold text-sm tracking-tight text-zinc-900 dark:text-zinc-50">
              Kalkulasi Listrik
            </span>
            <p className="text-[11px] text-zinc-500">Web &amp; PWA v1.0</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={backendMode === 'supabase' ? 'emerald' : 'violet'}>
            {backendMode === 'supabase' ? 'Supabase Terhubung' : 'Mode Demo Lokal'}
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })
            }
            aria-label="Ganti tema tampilan"
          >
            {preferences.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left Hero Summary */}
          <div className="lg:col-span-6 space-y-5">
            <Badge tone="violet">Privasi Data &amp; Transparansi Tarif</Badge>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 leading-tight">
              Pantau Konsumsi &amp; Estimasi Listrik Lebih Terukur
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Kelola beberapa rumah dan meter kWh, simulasikan biaya perangkat Watt maupun token
              prabayar, simpan snapshot tarif historis, deteksi lonjakan pemakaian, hingga ekspor
              laporan PDF &amp; Excel.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/80 bg-white/70 dark:bg-zinc-900/50 p-3.5">
                <ShieldCheck className="h-4 w-4 text-violet-500 mb-1.5" />
                <p className="font-semibold text-zinc-900 dark:text-zinc-100">Isolasi Data Ketat</p>
                <p className="text-zinc-500 mt-0.5">
                  Admin tidak dapat mengubah atau membuka data rumah, meter, dan kalkulasi pribadi.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/80 bg-white/70 dark:bg-zinc-900/50 p-3.5">
                <Clock className="h-4 w-4 text-violet-500 mb-1.5" />
                <p className="font-semibold text-zinc-900 dark:text-zinc-100">Snapshot Tarif Historis</p>
                <p className="text-zinc-500 mt-0.5">
                  Perubahan tarif masa depan tidak mengubah angka riwayat kalkulasi lama.
                </p>
              </div>
            </div>

            {backendMode === 'demo' && (
              <div className="rounded-2xl border border-violet-500/30 bg-violet-500/5 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                    Akun Sandbox Demo (Siap Coba)
                  </p>
                  <button
                    type="button"
                    onClick={resetDemoSandbox}
                    className="text-[11px] underline text-zinc-500 hover:text-zinc-300 cursor-pointer"
                  >
                    Reset Data Demo
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => fillDemo('user')}>
                    Isi Akun Pengguna (budi.santoso)
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => fillDemo('admin')}>
                    Isi Akun Admin (admin.sistem)
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Right Auth Card */}
          <Card className="lg:col-span-6">
            <CardHeader>
              <div className="flex gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 mb-2">
                {(['login', 'register', 'reset'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTab(t);
                      setAuthError(null);
                      setResetNotice(null);
                    }}
                    className={`flex-1 py-2 text-xs font-medium rounded-lg transition cursor-pointer ${
                      tab === t
                        ? 'bg-violet-600 text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {t === 'login' ? 'Masuk' : t === 'register' ? 'Daftar' : 'Reset Sandi'}
                  </button>
                ))}
              </div>
              <CardTitle>
                {tab === 'login'
                  ? 'Masuk ke Akun Anda'
                  : tab === 'register'
                  ? 'Registrasi Akun Baru'
                  : 'Atur Ulang Kata Sandi'}
              </CardTitle>
              <CardDescription>
                {tab === 'login'
                  ? 'Gunakan email atau username serta kata sandi terdaftar.'
                  : tab === 'register'
                  ? 'Akun baru memerlukan verifikasi email dan persetujuan Admin sebelum aktif.'
                  : 'Masukkan email terdaftar untuk menerima tautan pemulihan.'}
              </CardDescription>
            </CardHeader>

            <CardContent>
              {authError && (
                <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              {tab === 'login' && (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <Label htmlFor="login-identifier">Email atau Username</Label>
                    <Input
                      id="login-identifier"
                      placeholder="contoh: budi.santoso atau budi@contoh.id"
                      autoComplete="username"
                      {...loginForm.register('identifier')}
                    />
                    {loginForm.formState.errors.identifier && (
                      <p className="text-xs text-rose-400 mt-1">
                        {loginForm.formState.errors.identifier.message}
                      </p>
                    )}
                  </div>
                  <div>
                    <Label htmlFor="login-password">Kata Sandi</Label>
                    <Input
                      id="login-password"
                      type="password"
                      placeholder="Masukkan kata sandi"
                      autoComplete="current-password"
                      {...loginForm.register('password')}
                    />
                    {loginForm.formState.errors.password && (
                      <p className="text-xs text-rose-400 mt-1">
                        {loginForm.formState.errors.password.message}
                      </p>
                    )}
                  </div>

                  {remainingLockSec > 0 && (
                    <p className="text-xs text-amber-400">
                      Proteksi brute-force aktif. Tunggu {remainingLockSec} detik.
                    </p>
                  )}

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={remainingLockSec > 0 || loginForm.formState.isSubmitting}
                  >
                    <Lock className="h-4 w-4" />
                    Masuk ke Aplikasi
                  </Button>
                </form>
              )}

              {tab === 'register' && (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div>
                    <Label htmlFor="reg-email">Email</Label>
                    <Input
                      id="reg-email"
                      type="email"
                      placeholder="nama@domain.com"
                      {...regForm.register('email')}
                    />
                    {regForm.formState.errors.email && (
                      <p className="text-xs text-rose-400 mt-1">
                        {regForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="reg-username">Username</Label>
                      <Input
                        id="reg-username"
                        placeholder="misal: andi.wijaya"
                        {...regForm.register('username')}
                      />
                      {regForm.formState.errors.username && (
                        <p className="text-xs text-rose-400 mt-1">
                          {regForm.formState.errors.username.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <Label htmlFor="reg-display">Nama Tampilan</Label>
                      <Input
                        id="reg-display"
                        placeholder="Andi Wijaya"
                        {...regForm.register('displayName')}
                      />
                      {regForm.formState.errors.displayName && (
                        <p className="text-xs text-rose-400 mt-1">
                          {regForm.formState.errors.displayName.message}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="reg-pass">Kata Sandi</Label>
                      <Input
                        id="reg-pass"
                        type="password"
                        placeholder="Min 8 kar, huruf besar &amp; angka"
                        {...regForm.register('password')}
                      />
                      {regForm.formState.errors.password && (
                        <p className="text-xs text-rose-400 mt-1">
                          {regForm.formState.errors.password.message}
                        </p>
                      )}
                    </div>
                    <div>
                      <Label htmlFor="reg-confirm">Konfirmasi Sandi</Label>
                      <Input
                        id="reg-confirm"
                        type="password"
                        placeholder="Ulangi kata sandi"
                        {...regForm.register('confirmPassword')}
                      />
                      {regForm.formState.errors.confirmPassword && (
                        <p className="text-xs text-rose-400 mt-1">
                          {regForm.formState.errors.confirmPassword.message}
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    Role akun ditetapkan otomatis sebagai Pengguna. Akun Admin hanya dapat dibuat
                    secara manual oleh pemilik sistem.
                  </p>
                  <Button type="submit" className="w-full" disabled={regForm.formState.isSubmitting}>
                    Daftar Sekarang <ArrowRight className="h-4 w-4" />
                  </Button>
                </form>
              )}

              {tab === 'reset' && (
                <form onSubmit={handleReset} className="space-y-4">
                  <div>
                    <Label htmlFor="reset-email">Email Akun</Label>
                    <Input
                      id="reset-email"
                      type="email"
                      placeholder="nama@domain.com"
                      {...resetForm.register('email')}
                    />
                    {resetForm.formState.errors.email && (
                      <p className="text-xs text-rose-400 mt-1">
                        {resetForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>
                  {resetNotice && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{resetNotice}</span>
                    </div>
                  )}
                  <Button type="submit" className="w-full">
                    <KeyRound className="h-4 w-4" />
                    Kirim Tautan Reset Password
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
};

export const AccountGateView: React.FC = () => {
  const { currentUser, backendMode, simulateEmailVerifyDemo, logout } = useApp();
  if (!currentUser) return null;

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-zinc-50 dark:bg-zinc-950">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="flex items-center justify-between">
            <Badge tone="violet">Status Akses Akun</Badge>
            <AccountStatusBadge status={currentUser.status} />
          </div>
          <CardTitle className="mt-2">
            {currentUser.status === 'pending_email_verification'
              ? 'Verifikasi Email Diperlukan'
              : currentUser.status === 'pending_approval'
              ? 'Menunggu Persetujuan Admin'
              : 'Akses Aplikasi Terbatas'}
          </CardTitle>
          <CardDescription>
            Halo, <span className="font-medium text-zinc-200">{currentUser.displayName}</span> (@
            {currentUser.username})
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 text-sm text-zinc-600 dark:text-zinc-300">
          {currentUser.status === 'pending_email_verification' && (
            <>
              <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 p-4 flex items-start gap-3">
                <Mail className="h-5 w-5 text-sky-400 shrink-0 mt-0.5" />
                <p className="text-xs leading-relaxed">
                  Kami telah mengirim tautan verifikasi ke <strong>{currentUser.email}</strong>.
                  Setelah email terverifikasi, akun akan masuk antrean persetujuan Admin.
                </p>
              </div>
              {backendMode === 'demo' && (
                <Button
                  className="w-full"
                  onClick={() => simulateEmailVerifyDemo(currentUser.id)}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Simulasikan Klik Tautan Verifikasi Email (Demo)
                </Button>
              )}
            </>
          )}

          {currentUser.status === 'pending_approval' && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-4 flex items-start gap-3">
              <UserCheck className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed space-y-1">
                <p className="font-semibold text-amber-300">Email Anda sudah terverifikasi.</p>
                <p>
                  Sesuai kebijakan distribusi privat, Admin perlu menyetujui pendaftaran Anda
                  sebelum fitur rumah, meter, dan kalkulasi dibuka.
                </p>
              </div>
            </div>
          )}

          {(currentUser.status === 'rejected' ||
            currentUser.status === 'suspended' ||
            currentUser.status === 'deletion_requested' ||
            currentUser.status === 'closed') && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 text-xs space-y-1">
              <p className="font-semibold text-rose-300">Akun tidak dalam status aktif.</p>
              {currentUser.statusReason && <p>Keterangan: {currentUser.statusReason}</p>}
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <Button variant="outline" onClick={logout}>
              Keluar dari Akun
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
