import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createInitialDemoState, type DemoStoreState } from '@/data/demoSeed';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabaseClient';
import type {
  AdminAggregateStats,
  AppConfigItem,
  Appliance,
  ApplianceCatalogItem,
  AuditLog,
  BackupPayload,
  Calculation,
  CalculationItem,
  CalculationType,
  CustomerType,
  DeletionRequest,
  ElectricityMeter,
  House,
  MeterReading,
  NotificationItem,
  PowerGroup,
  Profile,
  ReadingSource,
  Reminder,
  Tariff,
  TariffComponent,
  TariffSnapshot,
  TrashRecord,
  UserPreferences,
  UserSessionInfo,
} from '@/types/domain';

const DEMO_STORAGE_KEY = 'kalkulasi_listrik_demo_v1';
const DEMO_SESSION_KEY = 'kalkulasi_listrik_demo_session_v1';
const LOGIN_LOCK_KEY = 'kalkulasi_listrik_login_guard_v1';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: 'default' | 'success' | 'error' | 'warning';
}

interface LoginGuardState {
  failedAttempts: number;
  lockedUntil: number | null;
}

interface AppContextValue {
  backendMode: 'supabase' | 'demo';
  isReady: boolean;
  currentUser: Profile | null;
  preferences: UserPreferences;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Auth
  login: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string; needsMfa?: boolean }>;
  register: (input: {
    email: string;
    username: string;
    displayName: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string; userId?: string }>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  simulateEmailVerifyDemo: (userId: string) => void;
  toggleMfa: (enable: boolean) => Promise<void>;
  sessions: UserSessionInfo[];
  revokeSession: (sessionId: string) => void;
  loginGuard: LoginGuardState;

  // Profile & Preferences
  updateProfile: (displayName: string) => void;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  requestAccountDeletion: (reason: string) => void;

  // User Domain Data (strictly isolated to currentUser where role === 'user')
  activeHouseId: string | null;
  setActiveHouseId: (id: string | null) => void;
  houses: House[];
  meters: ElectricityMeter[];
  appliances: Appliance[];
  meterReadings: MeterReading[];
  calculations: Calculation[];
  reminders: Reminder[];
  notifications: NotificationItem[];
  trashRecords: TrashRecord[];
  powerGroups: PowerGroup[];
  tariffs: Tariff[];
  applianceCatalog: ApplianceCatalogItem[];
  userAuditLogs: AuditLog[];

  // CRUD User
  addHouse: (input: { name: string; address?: string; notes?: string; isDefault?: boolean }) => House;
  updateHouse: (id: string, patch: Partial<Pick<House, 'name' | 'address' | 'notes' | 'isDefault'>>) => void;
  softDeleteHouse: (id: string) => void;
  addMeter: (input: {
    houseId: string;
    meterIdentifier: string;
    label: string;
    customerType: CustomerType;
    powerGroupId: string;
    maxDigits?: number;
  }) => ElectricityMeter;
  updateMeter: (id: string, patch: Partial<ElectricityMeter>) => void;
  softDeleteMeter: (id: string) => void;
  addMeterReading: (input: {
    meterId: string;
    readingValue: number;
    readingAt: string;
    source: ReadingSource;
    ocrConfidence?: number | null;
    confirmedByUser: boolean;
    isRollover?: boolean;
    notes?: string;
  }) => MeterReading;
  correctMeterReading: (id: string, newValue: number, reason: string) => void;
  softDeleteMeterReading: (id: string) => void;
  addAppliance: (input: Omit<Appliance, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'deletedAt'>) => Appliance;
  updateAppliance: (id: string, patch: Partial<Appliance>) => void;
  softDeleteAppliance: (id: string) => void;
  saveCalculation: (input: {
    houseId: string;
    meterId?: string | null;
    calculationType: CalculationType;
    title: string;
    isEstimate: boolean;
    inputSnapshot: Record<string, unknown>;
    resultSnapshot: Calculation['resultSnapshot'];
    tariffSnapshot: TariffSnapshot;
    items?: CalculationItem[];
    formulaVersion: string;
  }) => Calculation;
  softDeleteCalculation: (id: string) => void;
  createCustomTariff: (input: {
    powerGroupId: string;
    customerType: CustomerType;
    name: string;
    ratePerKwh: number;
    notes?: string;
    components?: Omit<TariffComponent, 'id'>[];
  }) => Tariff;

  // Reminders & Notifications
  addReminder: (input: Omit<Reminder, 'id' | 'userId' | 'createdAt'>) => void;
  toggleReminder: (id: string) => void;
  deleteReminder: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Trash & Backup
  restoreTrashRecord: (trashId: string) => void;
  permanentDeleteTrashRecord: (trashId: string) => void;
  purgeExpiredTrashNow: () => number;
  applyBackupRestore: (payload: BackupPayload) => { added: number; updated: number };

  // Admin Operations (Aggregate + Operational only — NO private user data access)
  adminUsers: Profile[];
  adminDeletionRequests: DeletionRequest[];
  adminAggregateStats: AdminAggregateStats;
  adminAuditLogs: AuditLog[];
  appConfig: AppConfigItem[];
  adminApproveUser: (targetUserId: string, reason?: string) => void;
  adminRejectUser: (targetUserId: string, reason: string) => void;
  adminToggleSuspendUser: (targetUserId: string, suspend: boolean, reason: string) => void;
  adminProcessDeletionRequest: (requestId: string, notes: string) => void;
  adminCreatePowerGroup: (input: Omit<PowerGroup, 'id'>) => void;
  adminCreateTariffWithVersion: (input: {
    powerGroupId: string;
    customerType: CustomerType;
    name: string;
    ratePerKwh: number;
    effectiveFrom: string;
    sourceReference: string;
    notes?: string;
    components: Omit<TariffComponent, 'id'>[];
  }) => void;
  adminAddTariffVersion: (
    tariffId: string,
    input: {
      ratePerKwh: number;
      effectiveFrom: string;
      sourceReference: string;
      notes?: string;
      components: Omit<TariffComponent, 'id'>[];
    }
  ) => void;
  adminUpdateAppConfig: (key: string, value: string | number | boolean) => void;
  resetDemoSandbox: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function uid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function loadDemoStore(): DemoStoreState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as DemoStoreState;
    }
  } catch {
    // ignore storage errors
  }
  const initial = createInitialDemoState();
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

function loadLoginGuard(): LoginGuardState {
  try {
    const raw = localStorage.getItem(LOGIN_LOCK_KEY);
    if (raw) return JSON.parse(raw) as LoginGuardState;
  } catch {
    // ignore
  }
  return { failedAttempts: 0, lockedUntil: null };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [store, setStore] = useState<DemoStoreState>(loadDemoStore);
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(DEMO_SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [activeHouseId, setActiveHouseId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [loginGuard, setLoginGuard] = useState<LoginGuardState>(loadLoginGuard);
  const [isReady, setIsReady] = useState(false);

  const backendMode: 'supabase' | 'demo' = isSupabaseConfigured ? 'supabase' : 'demo';

  // Persist demo store
  useEffect(() => {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(store));
    } catch {
      // ignore
    }
  }, [store]);

  useEffect(() => {
    try {
      localStorage.setItem(LOGIN_LOCK_KEY, JSON.stringify(loginGuard));
    } catch {
      // ignore
    }
  }, [loginGuard]);

  // Check Supabase session if configured
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setIsReady(true);
      return;
    }
    client.auth.getSession().then(({ data }) => {
      if (data.session?.user?.id) {
        setCurrentUserId(data.session.user.id);
      }
      setIsReady(true);
    });
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = uid('toast');
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const currentUser: Profile | null = useMemo(() => {
    if (!currentUserId) return null;
    const found = store.profiles.find((p) => p.id === currentUserId);
    if (!found) return null;
    const { passwordHash: _pw, ...safeProfile } = found;
    return safeProfile;
  }, [currentUserId, store.profiles]);

  const preferences: UserPreferences = useMemo(() => {
    const fallback: UserPreferences = {
      userId: currentUser?.id ?? 'guest',
      theme: 'dark',
      timezone: 'Asia/Makassar',
      anomalyThresholdPct: 25,
      inAppReminders: true,
      webPushEnabled: false,
    };
    if (!currentUser) return fallback;
    return store.preferences[currentUser.id] ?? fallback;
  }, [currentUser, store.preferences]);

  // Sync HTML theme class
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
  }, [preferences.theme]);

  // Auto-select default house for user
  const userHouses = useMemo(() => {
    if (!currentUser || currentUser.role === 'admin') return [];
    return store.houses.filter((h) => h.userId === currentUser.id && !h.deletedAt);
  }, [currentUser, store.houses]);

  useEffect(() => {
    if (userHouses.length === 0) {
      setActiveHouseId(null);
      return;
    }
    if (!activeHouseId || !userHouses.some((h) => h.id === activeHouseId)) {
      const def = userHouses.find((h) => h.isDefault) ?? userHouses[0];
      setActiveHouseId(def.id);
    }
  }, [userHouses, activeHouseId]);

  const appendAuditLog = useCallback(
    (log: Omit<AuditLog, 'id' | 'createdAt'>) => {
      setStore((prev) => ({
        ...prev,
        auditLogs: [
          {
            ...log,
            id: uid('aud'),
            createdAt: new Date().toISOString(),
          },
          ...prev.auditLogs,
        ],
      }));
    },
    []
  );

  // AUTH
  const login = useCallback(
    async (identifier: string, password: string) => {
      const now = Date.now();
      if (loginGuard.lockedUntil && now < loginGuard.lockedUntil) {
        const secs = Math.ceil((loginGuard.lockedUntil - now) / 1000);
        return {
          ok: false,
          error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${secs} detik.`,
        };
      }

      const cleanId = identifier.trim().toLowerCase();

      // Real Supabase Auth via Edge Function if configured
      const sb = getSupabaseClient();
      if (sb) {
        try {
          const { data, error } = await sb.functions.invoke('auth-login', {
            body: { identifier: cleanId, password },
          });
          if (error || !data?.session) {
            throw new Error('Invalid credentials');
          }
          await sb.auth.setSession(data.session);
          setLoginGuard({ failedAttempts: 0, lockedUntil: null });
          setCurrentUserId(data.user.id);
          return { ok: true };
        } catch {
          const nextAttempts = loginGuard.failedAttempts + 1;
          const lockedUntil = nextAttempts >= 5 ? Date.now() + 60_000 : null;
          setLoginGuard({ failedAttempts: nextAttempts, lockedUntil });
          return { ok: false, error: 'Email/username atau password salah.' };
        }
      }

      // Local Sandbox Mode
      const match = store.profiles.find(
        (p) =>
          p.email.toLowerCase() === cleanId || p.username.toLowerCase() === cleanId
      );

      if (!match || match.passwordHash !== password) {
        const maxAttempts = Number(
          store.appConfig.find((c) => c.key === 'max_login_attempts')?.value ?? 5
        );
        const nextAttempts = loginGuard.failedAttempts + 1;
        const lockedUntil = nextAttempts >= maxAttempts ? Date.now() + 60_000 : null;
        setLoginGuard({ failedAttempts: nextAttempts, lockedUntil });
        appendAuditLog({
          actorId: null,
          actorRole: 'anonymous',
          action: 'auth.login_failed',
          targetType: 'auth',
          metadata: { method: cleanId.includes('@') ? 'email' : 'username' },
        });
        // Uniform error message to prevent enumeration (PRD 10.3)
        return { ok: false, error: 'Email/username atau password salah.' };
      }

      setLoginGuard({ failedAttempts: 0, lockedUntil: null });
      setCurrentUserId(match.id);
      try {
        localStorage.setItem(DEMO_SESSION_KEY, match.id);
      } catch {
        // ignore
      }
      appendAuditLog({
        actorId: match.id,
        actorUsername: match.username,
        actorRole: match.role,
        action: 'auth.login_success',
        targetType: 'auth',
        targetId: match.id,
        metadata: { method: cleanId.includes('@') ? 'email' : 'username' },
      });
      return { ok: true };
    },
    [loginGuard, store.profiles, store.appConfig, appendAuditLog]
  );

  const register = useCallback(
    async (input: { email: string; username: string; displayName: string; password: string }) => {
      const cleanEmail = input.email.trim().toLowerCase();
      const cleanUsername = input.username.trim().toLowerCase();

      const sb = getSupabaseClient();
      if (sb) {
        const { data, error } = await sb.auth.signUp({
          email: cleanEmail,
          password: input.password,
          options: {
            data: {
              username: cleanUsername,
              display_name: input.displayName.trim(),
            },
          },
        });
        if (error) return { ok: false, error: error.message };
        return { ok: true, userId: data.user?.id };
      }

      // Check duplicates without exposing specifics unnecessarily while preventing collision
      const exists = store.profiles.some(
        (p) => p.email.toLowerCase() === cleanEmail || p.username.toLowerCase() === cleanUsername
      );
      if (exists) {
        return { ok: false, error: 'Email atau username sudah digunakan.' };
      }

      const newId = uid('u');
      const now = new Date().toISOString();
      const newProfile: Profile & { passwordHash: string } = {
        id: newId,
        username: cleanUsername,
        displayName: input.displayName.trim(),
        email: cleanEmail,
        status: 'pending_email_verification',
        role: 'user', // Strictly forced 'user' (FR-AUTH-12 / BR-14)
        mfaEnabled: false,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
        passwordHash: input.password,
      };

      setStore((prev) => ({
        ...prev,
        profiles: [...prev.profiles, newProfile],
        preferences: {
          ...prev.preferences,
          [newId]: {
            userId: newId,
            theme: 'dark',
            timezone: 'Asia/Makassar',
            anomalyThresholdPct: 25,
            inAppReminders: true,
            webPushEnabled: false,
          },
        },
        sessions: {
          ...prev.sessions,
          [newId]: [
            {
              id: uid('sess'),
              deviceLabel: 'Browser Saat Ini',
              browser: navigator.userAgent.includes('Firefox') ? 'Firefox' : 'Chrome',
              lastActiveAt: now,
              isCurrent: true,
            },
          ],
        },
        auditLogs: [
          {
            id: uid('aud'),
            actorId: newId,
            actorUsername: cleanUsername,
            actorRole: 'user',
            action: 'auth.registered',
            targetType: 'account',
            targetId: newId,
            metadata: { status: 'pending_email_verification' },
            createdAt: now,
          },
          ...prev.auditLogs,
        ],
      }));

      setCurrentUserId(newId);
      try {
        localStorage.setItem(DEMO_SESSION_KEY, newId);
      } catch {
        // ignore
      }
      return { ok: true, userId: newId };
    },
    [store.profiles]
  );

  const logout = useCallback(async () => {
    const sb = getSupabaseClient();
    if (sb) {
      await sb.auth.signOut();
    }
    if (currentUser) {
      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: currentUser.role,
        action: 'auth.logout',
        targetType: 'auth',
        targetId: currentUser.id,
        metadata: {},
      });
    }
    setCurrentUserId(null);
    setActiveHouseId(null);
    try {
      localStorage.removeItem(DEMO_SESSION_KEY);
    } catch {
      // ignore
    }
  }, [currentUser, appendAuditLog]);

  const requestPasswordReset = useCallback(async (email: string) => {
    const sb = getSupabaseClient();
    if (sb) {
      await sb.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
    }
    // Generic message so account existence is never leaked
    return {
      ok: true,
      message:
        'Jika alamat email tersebut terdaftar di sistem, tautan pengaturan ulang kata sandi telah dikirim.',
    };
  }, []);

  const simulateEmailVerifyDemo = useCallback(
    (userId: string) => {
      const requiresApproval = Boolean(
        store.appConfig.find((c) => c.key === 'registration_requires_admin_approval')?.value ?? true
      );
      setStore((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) =>
          p.id === userId
            ? {
                ...p,
                emailVerified: true,
                status: requiresApproval ? 'pending_approval' : 'active',
                statusReason: requiresApproval
                  ? 'Email terverifikasi, menunggu persetujuan Admin'
                  : 'Aktif',
                updatedAt: new Date().toISOString(),
              }
            : p
        ),
      }));
      pushToast({
        title: 'Email berhasil diverifikasi',
        description: requiresApproval
          ? 'Akun Anda kini berstatus menunggu persetujuan Admin.'
          : 'Akun Anda aktif.',
        variant: 'success',
      });
    },
    [store.appConfig, pushToast]
  );

  const toggleMfa = useCallback(
    async (enable: boolean) => {
      if (!currentUser) return;
      setStore((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) =>
          p.id === currentUser.id ? { ...p, mfaEnabled: enable, updatedAt: new Date().toISOString() } : p
        ),
      }));
      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: currentUser.role,
        action: enable ? 'auth.mfa_enabled' : 'auth.mfa_disabled',
        targetType: 'account',
        targetId: currentUser.id,
        metadata: {},
      });
      pushToast({
        title: enable ? 'MFA / 2FA Diaktifkan' : 'MFA / 2FA Dinonaktifkan',
        variant: 'success',
      });
    },
    [currentUser, appendAuditLog, pushToast]
  );

  const sessions = useMemo(() => {
    if (!currentUser) return [];
    return store.sessions[currentUser.id] ?? [];
  }, [currentUser, store.sessions]);

  const revokeSession = useCallback(
    (sessionId: string) => {
      if (!currentUser) return;
      setStore((prev) => ({
        ...prev,
        sessions: {
          ...prev.sessions,
          [currentUser.id]: (prev.sessions[currentUser.id] ?? []).filter((s) => s.id !== sessionId),
        },
      }));
      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: currentUser.role,
        action: 'auth.session_revoked',
        targetType: 'session',
        targetId: sessionId,
        metadata: {},
      });
      pushToast({ title: 'Sesi perangkat diakhiri', variant: 'success' });
    },
    [currentUser, appendAuditLog, pushToast]
  );

  const updateProfile = useCallback(
    (displayName: string) => {
      if (!currentUser) return;
      setStore((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) =>
          p.id === currentUser.id
            ? { ...p, displayName: displayName.trim(), updatedAt: new Date().toISOString() }
            : p
        ),
      }));
      pushToast({ title: 'Profil diperbarui', variant: 'success' });
    },
    [currentUser, pushToast]
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      const targetId = currentUser?.id;
      if (!targetId) {
        // Guest theme toggle before login
        if (patch.theme === 'dark' || patch.theme === 'light') {
          const root = document.documentElement;
          root.classList.toggle('dark', patch.theme === 'dark');
          root.classList.toggle('light', patch.theme === 'light');
        }
        return;
      }
      setStore((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          [targetId]: {
            ...(prev.preferences[targetId] ?? {
              userId: targetId,
              theme: 'dark',
              timezone: 'Asia/Makassar',
              anomalyThresholdPct: 25,
              inAppReminders: true,
              webPushEnabled: false,
            }),
            ...patch,
          },
        },
      }));
    },
    [currentUser]
  );

  const requestAccountDeletion = useCallback(
    (reason: string) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const newReq: DeletionRequest = {
        id: uid('delreq'),
        userId: currentUser.id,
        username: currentUser.username,
        email: currentUser.email,
        status: 'pending',
        reason,
        createdAt: now,
      };
      setStore((prev) => ({
        ...prev,
        deletionRequests: [newReq, ...prev.deletionRequests],
        profiles: prev.profiles.map((p) =>
          p.id === currentUser.id ? { ...p, status: 'deletion_requested', updatedAt: now } : p
        ),
      }));
      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: currentUser.role,
        action: 'account.deletion_requested',
        targetType: 'deletion_request',
        targetId: newReq.id,
        metadata: { reason },
      });
      pushToast({
        title: 'Permintaan penghapusan akun dicatat',
        description: 'Admin akan memproses permintaan Anda sesuai prosedur retensi data.',
        variant: 'warning',
      });
    },
    [currentUser, appendAuditLog, pushToast]
  );

  // STRICT ISOLATION: Admin gets empty arrays for private domain entities (BR-12)
  const isActiveRegularUser = Boolean(currentUser && currentUser.role === 'user' && currentUser.status === 'active');

  const meters = useMemo(
    () =>
      isActiveRegularUser && currentUser
        ? store.meters.filter((m) => m.userId === currentUser.id && !m.deletedAt)
        : [],
    [isActiveRegularUser, currentUser, store.meters]
  );

  const appliances = useMemo(
    () =>
      isActiveRegularUser && currentUser
        ? store.appliances.filter((a) => a.userId === currentUser.id && !a.deletedAt)
        : [],
    [isActiveRegularUser, currentUser, store.appliances]
  );

  const meterReadings = useMemo(
    () =>
      isActiveRegularUser && currentUser
        ? store.meterReadings
            .filter((r) => r.userId === currentUser.id && !r.deletedAt)
            .sort((a, b) => new Date(b.readingAt).getTime() - new Date(a.readingAt).getTime())
        : [],
    [isActiveRegularUser, currentUser, store.meterReadings]
  );

  const calculations = useMemo(
    () =>
      isActiveRegularUser && currentUser
        ? store.calculations
            .filter((c) => c.userId === currentUser.id && !c.deletedAt)
            .sort((a, b) => new Date(b.calculatedAt).getTime() - new Date(a.calculatedAt).getTime())
        : [],
    [isActiveRegularUser, currentUser, store.calculations]
  );

  const reminders = useMemo(
    () =>
      isActiveRegularUser && currentUser
        ? store.reminders.filter((r) => r.userId === currentUser.id)
        : [],
    [isActiveRegularUser, currentUser, store.reminders]
  );

  const notifications = useMemo(
    () =>
      isActiveRegularUser && currentUser
        ? store.notifications
            .filter((n) => n.userId === currentUser.id)
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        : [],
    [isActiveRegularUser, currentUser, store.notifications]
  );

  const trashRecords = useMemo(
    () =>
      isActiveRegularUser && currentUser
        ? store.trashRecords
            .filter((t) => t.userId === currentUser.id && !t.restoredAt)
            .sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime())
        : [],
    [isActiveRegularUser, currentUser, store.trashRecords]
  );

  const tariffs = useMemo(() => {
    if (!currentUser) return [];
    return store.tariffs.filter(
      (t) => !t.isCustom || (currentUser.role === 'user' && t.ownerUserId === currentUser.id)
    );
  }, [currentUser, store.tariffs]);

  const userAuditLogs = useMemo(() => {
    if (!currentUser) return [];
    return store.auditLogs.filter((l) => l.actorId === currentUser.id || l.targetId === currentUser.id);
  }, [currentUser, store.auditLogs]);

  // Helper to push trash record
  const createTrashEntry = (
    userId: string,
    entityType: TrashRecord['entityType'],
    entityId: string,
    entityLabel: string
  ): TrashRecord => {
    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 86_400_000);
    return {
      id: uid('trash'),
      userId,
      entityType,
      entityId,
      entityLabel,
      deletedAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    };
  };

  // USER CRUD
  const addHouse = useCallback(
    (input: { name: string; address?: string; notes?: string; isDefault?: boolean }) => {
      if (!currentUser || currentUser.role !== 'user') throw new Error('Akses ditolak');
      const now = new Date().toISOString();
      const newHouse: House = {
        id: uid('h'),
        userId: currentUser.id,
        name: input.name.trim(),
        address: input.address?.trim(),
        notes: input.notes?.trim(),
        isDefault: Boolean(input.isDefault) || userHouses.length === 0,
        createdAt: now,
        updatedAt: now,
      };
      setStore((prev) => ({
        ...prev,
        houses: [
          ...prev.houses.map((h) =>
            h.userId === currentUser.id && newHouse.isDefault ? { ...h, isDefault: false } : h
          ),
          newHouse,
        ],
      }));
      setActiveHouseId(newHouse.id);
      pushToast({ title: `Rumah "${newHouse.name}" ditambahkan`, variant: 'success' });
      return newHouse;
    },
    [currentUser, userHouses.length, pushToast]
  );

  const updateHouse = useCallback(
    (id: string, patch: Partial<Pick<House, 'name' | 'address' | 'notes' | 'isDefault'>>) => {
      if (!currentUser || currentUser.role !== 'user') return;
      const now = new Date().toISOString();
      setStore((prev) => ({
        ...prev,
        houses: prev.houses.map((h) => {
          if (h.userId !== currentUser.id) return h;
          if (h.id === id) return { ...h, ...patch, updatedAt: now };
          if (patch.isDefault) return { ...h, isDefault: false };
          return h;
        }),
      }));
      pushToast({ title: 'Data rumah diperbarui', variant: 'success' });
    },
    [currentUser, pushToast]
  );

  const softDeleteHouse = useCallback(
    (id: string) => {
      if (!currentUser || currentUser.role !== 'user') return;
      const target = store.houses.find((h) => h.id === id && h.userId === currentUser.id);
      if (!target) return;
      const now = new Date().toISOString();
      setStore((prev) => ({
        ...prev,
        houses: prev.houses.map((h) =>
          h.id === id && h.userId === currentUser.id
            ? { ...h, deletedAt: now, deletedBy: currentUser.id, isDefault: false }
            : h
        ),
        trashRecords: [
          createTrashEntry(currentUser.id, 'house', target.id, `Rumah: ${target.name}`),
          ...prev.trashRecords,
        ],
      }));
      pushToast({
        title: `Rumah "${target.name}" dipindahkan ke Tempat Sampah`,
        description: 'Dapat dipulihkan dalam 30 hari. Histori terkait tetap aman.',
        variant: 'warning',
      });
    },
    [currentUser, store.houses, pushToast]
  );

  const addMeter = useCallback(
    (input: {
      houseId: string;
      meterIdentifier: string;
      label: string;
      customerType: CustomerType;
      powerGroupId: string;
      maxDigits?: number;
    }) => {
      if (!currentUser || currentUser.role !== 'user') throw new Error('Akses ditolak');
      const now = new Date().toISOString();
      const meter: ElectricityMeter = {
        id: uid('m'),
        houseId: input.houseId,
        userId: currentUser.id,
        meterIdentifier: input.meterIdentifier.trim(),
        label: input.label.trim(),
        customerType: input.customerType,
        powerGroupId: input.powerGroupId,
        maxDigits: input.maxDigits ?? 6,
        createdAt: now,
        updatedAt: now,
      };
      setStore((prev) => ({ ...prev, meters: [...prev.meters, meter] }));
      pushToast({ title: `Meter "${meter.label}" ditambahkan`, variant: 'success' });
      return meter;
    },
    [currentUser, pushToast]
  );

  const updateMeter = useCallback(
    (id: string, patch: Partial<ElectricityMeter>) => {
      if (!currentUser || currentUser.role !== 'user') return;
      setStore((prev) => ({
        ...prev,
        meters: prev.meters.map((m) =>
          m.id === id && m.userId === currentUser.id
            ? { ...m, ...patch, updatedAt: new Date().toISOString() }
            : m
        ),
      }));
      pushToast({ title: 'Data meter diperbarui', variant: 'success' });
    },
    [currentUser, pushToast]
  );

  const softDeleteMeter = useCallback(
    (id: string) => {
      if (!currentUser || currentUser.role !== 'user') return;
      const target = store.meters.find((m) => m.id === id && m.userId === currentUser.id);
      if (!target) return;
      const now = new Date().toISOString();
      setStore((prev) => ({
        ...prev,
        meters: prev.meters.map((m) =>
          m.id === id && m.userId === currentUser.id ? { ...m, deletedAt: now } : m
        ),
        trashRecords: [
          createTrashEntry(currentUser.id, 'meter', target.id, `Meter: ${target.label}`),
          ...prev.trashRecords,
        ],
      }));
      pushToast({ title: `Meter "${target.label}" dipindahkan ke Tempat Sampah`, variant: 'warning' });
    },
    [currentUser, store.meters, pushToast]
  );

  const addMeterReading = useCallback(
    (input: {
      meterId: string;
      readingValue: number;
      readingAt: string;
      source: ReadingSource;
      ocrConfidence?: number | null;
      confirmedByUser: boolean;
      isRollover?: boolean;
      notes?: string;
    }) => {
      if (!currentUser || currentUser.role !== 'user') throw new Error('Akses ditolak');
      const now = new Date().toISOString();
      const reading: MeterReading = {
        id: uid('mr'),
        userId: currentUser.id,
        meterId: input.meterId,
        readingValue: input.readingValue,
        readingAt: input.readingAt,
        source: input.source,
        ocrConfidence: input.ocrConfidence ?? null,
        confirmedByUser: input.confirmedByUser,
        isRollover: input.isRollover,
        notes: input.notes,
        correctionHistory: [],
        createdAt: now,
      };
      setStore((prev) => ({ ...prev, meterReadings: [reading, ...prev.meterReadings] }));
      pushToast({ title: 'Pembacaan meter disimpan', variant: 'success' });
      return reading;
    },
    [currentUser, pushToast]
  );

  const correctMeterReading = useCallback(
    (id: string, newValue: number, reason: string) => {
      if (!currentUser || currentUser.role !== 'user') return;
      setStore((prev) => ({
        ...prev,
        meterReadings: prev.meterReadings.map((r) => {
          if (r.id !== id || r.userId !== currentUser.id) return r;
          return {
            ...r,
            readingValue: newValue,
            correctionHistory: [
              ...r.correctionHistory,
              {
                previousValue: r.readingValue,
                newValue,
                reason,
                correctedAt: new Date().toISOString(),
              },
            ],
          };
        }),
      }));
      pushToast({ title: 'Catatan meter dikoreksi (histori tercatat)', variant: 'success' });
    },
    [currentUser, pushToast]
  );

  const softDeleteMeterReading = useCallback(
    (id: string) => {
      if (!currentUser || currentUser.role !== 'user') return;
      const target = store.meterReadings.find((r) => r.id === id && r.userId === currentUser.id);
      if (!target) return;
      const now = new Date().toISOString();
      setStore((prev) => ({
        ...prev,
        meterReadings: prev.meterReadings.map((r) =>
          r.id === id && r.userId === currentUser.id ? { ...r, deletedAt: now } : r
        ),
        trashRecords: [
          createTrashEntry(
            currentUser.id,
            'meter_reading',
            target.id,
            `Catatan Meter (${target.readingValue} kWh)`
          ),
          ...prev.trashRecords,
        ],
      }));
      pushToast({ title: 'Catatan meter dipindahkan ke Tempat Sampah', variant: 'warning' });
    },
    [currentUser, store.meterReadings, pushToast]
  );

  const addAppliance = useCallback(
    (input: Omit<Appliance, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'deletedAt'>) => {
      if (!currentUser || currentUser.role !== 'user') throw new Error('Akses ditolak');
      const now = new Date().toISOString();
      const app: Appliance = {
        ...input,
        id: uid('app'),
        userId: currentUser.id,
        createdAt: now,
        updatedAt: now,
      };
      setStore((prev) => ({ ...prev, appliances: [app, ...prev.appliances] }));
      pushToast({ title: `Perangkat "${app.name}" ditambahkan`, variant: 'success' });
      return app;
    },
    [currentUser, pushToast]
  );

  const updateAppliance = useCallback(
    (id: string, patch: Partial<Appliance>) => {
      if (!currentUser || currentUser.role !== 'user') return;
      setStore((prev) => ({
        ...prev,
        appliances: prev.appliances.map((a) =>
          a.id === id && a.userId === currentUser.id
            ? { ...a, ...patch, updatedAt: new Date().toISOString() }
            : a
        ),
      }));
    },
    [currentUser]
  );

  const softDeleteAppliance = useCallback(
    (id: string) => {
      if (!currentUser || currentUser.role !== 'user') return;
      const target = store.appliances.find((a) => a.id === id && a.userId === currentUser.id);
      if (!target) return;
      const now = new Date().toISOString();
      setStore((prev) => ({
        ...prev,
        appliances: prev.appliances.map((a) =>
          a.id === id && a.userId === currentUser.id ? { ...a, deletedAt: now } : a
        ),
        trashRecords: [
          createTrashEntry(currentUser.id, 'appliance', target.id, `Perangkat: ${target.name}`),
          ...prev.trashRecords,
        ],
      }));
      pushToast({ title: `Perangkat "${target.name}" masuk Tempat Sampah`, variant: 'warning' });
    },
    [currentUser, store.appliances, pushToast]
  );

  const saveCalculation = useCallback(
    (input: {
      houseId: string;
      meterId?: string | null;
      calculationType: CalculationType;
      title: string;
      isEstimate: boolean;
      inputSnapshot: Record<string, unknown>;
      resultSnapshot: Calculation['resultSnapshot'];
      tariffSnapshot: TariffSnapshot;
      items?: CalculationItem[];
      formulaVersion: string;
    }) => {
      if (!currentUser || currentUser.role !== 'user') throw new Error('Akses ditolak');
      const now = new Date().toISOString();
      const calc: Calculation = {
        id: uid('calc'),
        userId: currentUser.id,
        houseId: input.houseId,
        meterId: input.meterId ?? null,
        calculationType: input.calculationType,
        title: input.title,
        isEstimate: input.isEstimate,
        inputSnapshot: input.inputSnapshot,
        resultSnapshot: input.resultSnapshot,
        tariffSnapshot: input.tariffSnapshot,
        items: input.items,
        formulaVersion: input.formulaVersion,
        calculatedAt: now,
        createdAt: now,
      };
      setStore((prev) => ({ ...prev, calculations: [calc, ...prev.calculations] }));
      pushToast({ title: 'Kalkulasi & snapshot tarif disimpan ke riwayat', variant: 'success' });
      return calc;
    },
    [currentUser, pushToast]
  );

  const softDeleteCalculation = useCallback(
    (id: string) => {
      if (!currentUser || currentUser.role !== 'user') return;
      const target = store.calculations.find((c) => c.id === id && c.userId === currentUser.id);
      if (!target) return;
      const now = new Date().toISOString();
      setStore((prev) => ({
        ...prev,
        calculations: prev.calculations.map((c) =>
          c.id === id && c.userId === currentUser.id ? { ...c, deletedAt: now } : c
        ),
        trashRecords: [
          createTrashEntry(currentUser.id, 'calculation', target.id, `Kalkulasi: ${target.title}`),
          ...prev.trashRecords,
        ],
      }));
      pushToast({ title: 'Riwayat kalkulasi masuk Tempat Sampah', variant: 'warning' });
    },
    [currentUser, store.calculations, pushToast]
  );

  const createCustomTariff = useCallback(
    (input: {
      powerGroupId: string;
      customerType: CustomerType;
      name: string;
      ratePerKwh: number;
      notes?: string;
      components?: Omit<TariffComponent, 'id'>[];
    }) => {
      if (!currentUser || currentUser.role !== 'user') throw new Error('Akses ditolak');
      const now = new Date().toISOString();
      const tariffId = uid('tar-custom');
      const newTariff: Tariff = {
        id: tariffId,
        powerGroupId: input.powerGroupId,
        customerType: input.customerType,
        name: input.name.trim(),
        isCustom: true,
        ownerUserId: currentUser.id,
        status: 'active',
        versions: [
          {
            id: uid('tv'),
            tariffId,
            versionNumber: 1,
            ratePerKwh: input.ratePerKwh,
            effectiveFrom: now,
            sourceReference: 'Tarif Khusus Simulasi Pribadi',
            notes: input.notes,
            createdAt: now,
            components: (input.components ?? []).map((c) => ({ ...c, id: uid('tc') })),
          },
        ],
      };
      setStore((prev) => ({ ...prev, tariffs: [newTariff, ...prev.tariffs] }));
      pushToast({ title: `Tarif khusus "${newTariff.name}" dibuat`, variant: 'success' });
      return newTariff;
    },
    [currentUser, pushToast]
  );

  // REMINDERS & NOTIFICATIONS
  const addReminder = useCallback(
    (input: Omit<Reminder, 'id' | 'userId' | 'createdAt'>) => {
      if (!currentUser) return;
      const rem: Reminder = {
        ...input,
        id: uid('rem'),
        userId: currentUser.id,
        createdAt: new Date().toISOString(),
      };
      setStore((prev) => ({ ...prev, reminders: [rem, ...prev.reminders] }));
      pushToast({ title: 'Pengingat pencatatan meter disimpan', variant: 'success' });
    },
    [currentUser, pushToast]
  );

  const toggleReminder = useCallback(
    (id: string) => {
      if (!currentUser) return;
      setStore((prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) =>
          r.id === id && r.userId === currentUser.id ? { ...r, enabled: !r.enabled } : r
        ),
      }));
    },
    [currentUser]
  );

  const deleteReminder = useCallback(
    (id: string) => {
      if (!currentUser) return;
      setStore((prev) => ({
        ...prev,
        reminders: prev.reminders.filter((r) => !(r.id === id && r.userId === currentUser.id)),
      }));
    },
    [currentUser]
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      if (!currentUser) return;
      setStore((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === id && n.userId === currentUser.id ? { ...n, readAt: new Date().toISOString() } : n
        ),
      }));
    },
    [currentUser]
  );

  const markAllNotificationsRead = useCallback(() => {
    if (!currentUser) return;
    const now = new Date().toISOString();
    setStore((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.userId === currentUser.id && !n.readAt ? { ...n, readAt: now } : n
      ),
    }));
  }, [currentUser]);

  // TRASH
  const restoreTrashRecord = useCallback(
    (trashId: string) => {
      if (!currentUser) return;
      const rec = store.trashRecords.find((t) => t.id === trashId && t.userId === currentUser.id);
      if (!rec) return;
      const now = new Date().toISOString();

      setStore((prev) => ({
        ...prev,
        houses:
          rec.entityType === 'house'
            ? prev.houses.map((x) =>
                x.id === rec.entityId && x.userId === currentUser.id
                  ? { ...x, deletedAt: null, deletedBy: null }
                  : x
              )
            : prev.houses,
        meters:
          rec.entityType === 'meter'
            ? prev.meters.map((x) =>
                x.id === rec.entityId && x.userId === currentUser.id ? { ...x, deletedAt: null } : x
              )
            : prev.meters,
        meterReadings:
          rec.entityType === 'meter_reading'
            ? prev.meterReadings.map((x) =>
                x.id === rec.entityId && x.userId === currentUser.id ? { ...x, deletedAt: null } : x
              )
            : prev.meterReadings,
        appliances:
          rec.entityType === 'appliance'
            ? prev.appliances.map((x) =>
                x.id === rec.entityId && x.userId === currentUser.id ? { ...x, deletedAt: null } : x
              )
            : prev.appliances,
        calculations:
          rec.entityType === 'calculation'
            ? prev.calculations.map((x) =>
                x.id === rec.entityId && x.userId === currentUser.id ? { ...x, deletedAt: null } : x
              )
            : prev.calculations,
        trashRecords: prev.trashRecords.map((t) =>
          t.id === trashId ? { ...t, restoredAt: now } : t
        ),
      }));

      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: currentUser.role,
        action: 'trash.restored',
        targetType: rec.entityType,
        targetId: rec.entityId,
        metadata: { label: rec.entityLabel },
      });
      pushToast({ title: `"${rec.entityLabel}" berhasil dipulihkan`, variant: 'success' });
    },
    [currentUser, store.trashRecords, appendAuditLog, pushToast]
  );

  const permanentDeleteTrashRecord = useCallback(
    (trashId: string) => {
      if (!currentUser) return;
      const rec = store.trashRecords.find((t) => t.id === trashId && t.userId === currentUser.id);
      if (!rec) return;

      setStore((prev) => ({
        ...prev,
        houses:
          rec.entityType === 'house'
            ? prev.houses.filter((x) => !(x.id === rec.entityId && x.userId === currentUser.id))
            : prev.houses,
        meters:
          rec.entityType === 'meter'
            ? prev.meters.filter((x) => !(x.id === rec.entityId && x.userId === currentUser.id))
            : prev.meters,
        meterReadings:
          rec.entityType === 'meter_reading'
            ? prev.meterReadings.filter((x) => !(x.id === rec.entityId && x.userId === currentUser.id))
            : prev.meterReadings,
        appliances:
          rec.entityType === 'appliance'
            ? prev.appliances.filter((x) => !(x.id === rec.entityId && x.userId === currentUser.id))
            : prev.appliances,
        calculations:
          rec.entityType === 'calculation'
            ? prev.calculations.filter((x) => !(x.id === rec.entityId && x.userId === currentUser.id))
            : prev.calculations,
        trashRecords: prev.trashRecords.filter((t) => t.id !== trashId),
      }));

      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: currentUser.role,
        action: 'trash.permanent_delete',
        targetType: rec.entityType,
        targetId: rec.entityId,
        metadata: { label: rec.entityLabel },
      });
      pushToast({ title: `"${rec.entityLabel}" dihapus permanen`, variant: 'warning' });
    },
    [currentUser, store.trashRecords, appendAuditLog, pushToast]
  );

  const purgeExpiredTrashNow = useCallback(() => {
    const nowTs = Date.now();
    const expired = store.trashRecords.filter(
      (t) => !t.restoredAt && new Date(t.expiresAt).getTime() < nowTs
    );
    if (expired.length === 0) return 0;

    const expiredIds = new Set(expired.map((e) => e.entityId));
    setStore((prev) => ({
      ...prev,
      houses: prev.houses.filter((h) => !(h.deletedAt && expiredIds.has(h.id))),
      meters: prev.meters.filter((m) => !(m.deletedAt && expiredIds.has(m.id))),
      meterReadings: prev.meterReadings.filter((r) => !(r.deletedAt && expiredIds.has(r.id))),
      appliances: prev.appliances.filter((a) => !(a.deletedAt && expiredIds.has(a.id))),
      calculations: prev.calculations.filter((c) => !(c.deletedAt && expiredIds.has(c.id))),
      trashRecords: prev.trashRecords.filter(
        (t) => t.restoredAt || new Date(t.expiresAt).getTime() >= nowTs
      ),
    }));
    return expired.length;
  }, [store.trashRecords]);

  // BACKUP RESTORE
  const applyBackupRestore = useCallback(
    (payload: BackupPayload) => {
      if (!currentUser || payload.ownerUserId !== currentUser.id) {
        throw new Error('Pemilik backup tidak cocok dengan akun yang sedang login.');
      }
      let added = 0;
      let updated = 0;

      const mergeCollection = <T extends { id: string }>(current: T[], incoming: T[]): T[] => {
        const map = new Map(current.map((item) => [item.id, item]));
        for (const item of incoming) {
          if (map.has(item.id)) updated++;
          else added++;
          map.set(item.id, item);
        }
        return Array.from(map.values());
      };

      setStore((prev) => ({
        ...prev,
        houses: mergeCollection(prev.houses, payload.data.houses ?? []),
        meters: mergeCollection(prev.meters, payload.data.meters ?? []),
        appliances: mergeCollection(prev.appliances, payload.data.appliances ?? []),
        meterReadings: mergeCollection(prev.meterReadings, payload.data.meterReadings ?? []),
        calculations: mergeCollection(prev.calculations, payload.data.calculations ?? []),
        reminders: mergeCollection(prev.reminders, payload.data.reminders ?? []),
        tariffs: mergeCollection(prev.tariffs, payload.data.customTariffs ?? []),
      }));

      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: currentUser.role,
        action: 'backup.restored',
        targetType: 'backup',
        metadata: { added, updated, schemaVersion: payload.schemaVersion },
      });
      pushToast({
        title: 'Backup berhasil dipulihkan',
        description: `${added} data baru ditambahkan, ${updated} data diperbarui.`,
        variant: 'success',
      });
      return { added, updated };
    },
    [currentUser, appendAuditLog, pushToast]
  );

  // ADMIN OPERATIONS (Strictly aggregate & operational — zero private user entity exposure)
  const isAdmin = currentUser?.role === 'admin' && currentUser?.status === 'active';

  const adminUsers: Profile[] = useMemo(() => {
    if (!isAdmin) return [];
    return store.profiles.map(({ passwordHash: _pw, ...safe }) => safe);
  }, [isAdmin, store.profiles]);

  const adminDeletionRequests = useMemo(() => {
    if (!isAdmin) return [];
    return store.deletionRequests;
  }, [isAdmin, store.deletionRequests]);

  const adminAuditLogs = useMemo(() => {
    if (!isAdmin) return [];
    return store.auditLogs;
  }, [isAdmin, store.auditLogs]);

  const adminAggregateStats: AdminAggregateStats = useMemo(() => {
    if (!isAdmin) {
      return {
        totalAccounts: 0,
        activeAccounts: 0,
        pendingApproval: 0,
        pendingEmailVerification: 0,
        suspendedAccounts: 0,
        deletionRequestsPending: 0,
        totalHouses: 0,
        totalCalculations: 0,
        dailyCalculationsLast14d: [],
      };
    }

    const activeCalcs = store.calculations.filter((c) => !c.deletedAt);
    const byDay = new Map<string, number>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      byDay.set(d, 0);
    }
    for (const calc of activeCalcs) {
      const dayKey = calc.createdAt.slice(0, 10);
      if (byDay.has(dayKey)) {
        byDay.set(dayKey, (byDay.get(dayKey) ?? 0) + 1);
      }
    }

    return {
      totalAccounts: store.profiles.length,
      activeAccounts: store.profiles.filter((p) => p.status === 'active').length,
      pendingApproval: store.profiles.filter((p) => p.status === 'pending_approval').length,
      pendingEmailVerification: store.profiles.filter((p) => p.status === 'pending_email_verification').length,
      suspendedAccounts: store.profiles.filter((p) => p.status === 'suspended').length,
      deletionRequestsPending: store.deletionRequests.filter((d) => d.status === 'pending').length,
      totalHouses: store.houses.filter((h) => !h.deletedAt).length,
      totalCalculations: activeCalcs.length,
      dailyCalculationsLast14d: Array.from(byDay.entries()).map(([date, count]) => ({ date, count })),
    };
  }, [isAdmin, store.profiles, store.houses, store.calculations, store.deletionRequests]);

  const adminApproveUser = useCallback(
    (targetUserId: string, reason = 'Disetujui Admin') => {
      if (!isAdmin || !currentUser) return;
      const now = new Date().toISOString();
      setStore((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) =>
          p.id === targetUserId
            ? { ...p, status: 'active', approvedAt: now, statusReason: reason, updatedAt: now }
            : p
        ),
      }));
      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: 'admin',
        action: 'admin.approve_user',
        targetType: 'account',
        targetId: targetUserId,
        metadata: { reason },
      });
      pushToast({ title: 'Pendaftaran pengguna disetujui', variant: 'success' });
    },
    [isAdmin, currentUser, appendAuditLog, pushToast]
  );

  const adminRejectUser = useCallback(
    (targetUserId: string, reason: string) => {
      if (!isAdmin || !currentUser) return;
      setStore((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) =>
          p.id === targetUserId
            ? { ...p, status: 'rejected', statusReason: reason, updatedAt: new Date().toISOString() }
            : p
        ),
      }));
      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: 'admin',
        action: 'admin.reject_user',
        targetType: 'account',
        targetId: targetUserId,
        metadata: { reason },
      });
      pushToast({ title: 'Pendaftaran pengguna ditolak', variant: 'warning' });
    },
    [isAdmin, currentUser, appendAuditLog, pushToast]
  );

  const adminToggleSuspendUser = useCallback(
    (targetUserId: string, suspend: boolean, reason: string) => {
      if (!isAdmin || !currentUser || targetUserId === currentUser.id) return;
      setStore((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) =>
          p.id === targetUserId
            ? {
                ...p,
                status: suspend ? 'suspended' : 'active',
                statusReason: reason,
                updatedAt: new Date().toISOString(),
              }
            : p
        ),
      }));
      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: 'admin',
        action: suspend ? 'admin.suspend_user' : 'admin.activate_user',
        targetType: 'account',
        targetId: targetUserId,
        metadata: { reason },
      });
      pushToast({
        title: suspend ? 'Akun dinonaktifkan' : 'Akun diaktifkan kembali',
        variant: suspend ? 'warning' : 'success',
      });
    },
    [isAdmin, currentUser, appendAuditLog, pushToast]
  );

  const adminProcessDeletionRequest = useCallback(
    (requestId: string, notes: string) => {
      if (!isAdmin || !currentUser) return;
      const req = store.deletionRequests.find((r) => r.id === requestId);
      if (!req) return;
      const now = new Date().toISOString();
      setStore((prev) => ({
        ...prev,
        deletionRequests: prev.deletionRequests.map((d) =>
          d.id === requestId
            ? { ...d, status: 'completed', processedBy: currentUser.id, processedNotes: notes, processedAt: now }
            : d
        ),
        profiles: prev.profiles.map((p) =>
          p.id === req.userId
            ? { ...p, status: 'closed', statusReason: 'Akun ditutup atas permintaan pemilik', updatedAt: now }
            : p
        ),
      }));
      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: 'admin',
        action: 'admin.process_deletion_request',
        targetType: 'deletion_request',
        targetId: requestId,
        metadata: { userId: req.userId, notes },
      });
      pushToast({ title: 'Permintaan penghapusan akun selesai diproses', variant: 'success' });
    },
    [isAdmin, currentUser, store.deletionRequests, appendAuditLog, pushToast]
  );

  const adminCreatePowerGroup = useCallback(
    (input: Omit<PowerGroup, 'id'>) => {
      if (!isAdmin || !currentUser) return;
      const pg: PowerGroup = { ...input, id: uid('pg') };
      setStore((prev) => ({ ...prev, powerGroups: [...prev.powerGroups, pg] }));
      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: 'admin',
        action: 'admin.create_power_group',
        targetType: 'power_group',
        targetId: pg.id,
        metadata: { code: pg.code },
      });
      pushToast({ title: `Golongan daya ${pg.code} ditambahkan`, variant: 'success' });
    },
    [isAdmin, currentUser, appendAuditLog, pushToast]
  );

  const adminCreateTariffWithVersion = useCallback(
    (input: {
      powerGroupId: string;
      customerType: CustomerType;
      name: string;
      ratePerKwh: number;
      effectiveFrom: string;
      sourceReference: string;
      notes?: string;
      components: Omit<TariffComponent, 'id'>[];
    }) => {
      if (!isAdmin || !currentUser) return;
      const now = new Date().toISOString();
      const tariffId = uid('tar');
      const tariff: Tariff = {
        id: tariffId,
        powerGroupId: input.powerGroupId,
        customerType: input.customerType,
        name: input.name.trim(),
        isCustom: false,
        status: 'active',
        versions: [
          {
            id: uid('tv'),
            tariffId,
            versionNumber: 1,
            ratePerKwh: input.ratePerKwh,
            effectiveFrom: input.effectiveFrom,
            sourceReference: input.sourceReference.trim(),
            verifiedAt: now,
            notes: input.notes,
            createdAt: now,
            components: input.components.map((c) => ({ ...c, id: uid('tc') })),
          },
        ],
      };
      setStore((prev) => ({ ...prev, tariffs: [tariff, ...prev.tariffs] }));
      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: 'admin',
        action: 'admin.create_tariff',
        targetType: 'tariff',
        targetId: tariff.id,
        metadata: { name: tariff.name, ratePerKwh: input.ratePerKwh },
      });
      pushToast({ title: `Tarif "${tariff.name}" dibuat`, variant: 'success' });
    },
    [isAdmin, currentUser, appendAuditLog, pushToast]
  );

  const adminAddTariffVersion = useCallback(
    (
      tariffId: string,
      input: {
        ratePerKwh: number;
        effectiveFrom: string;
        sourceReference: string;
        notes?: string;
        components: Omit<TariffComponent, 'id'>[];
      }
    ) => {
      if (!isAdmin || !currentUser) return;
      const now = new Date().toISOString();
      setStore((prev) => ({
        ...prev,
        tariffs: prev.tariffs.map((t) => {
          if (t.id !== tariffId) return t;
          const nextVerNum =
            t.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
          const updatedVersions = t.versions.map((v) =>
            !v.effectiveTo ? { ...v, effectiveTo: input.effectiveFrom } : v
          );
          return {
            ...t,
            versions: [
              {
                id: uid('tv'),
                tariffId,
                versionNumber: nextVerNum,
                ratePerKwh: input.ratePerKwh,
                effectiveFrom: input.effectiveFrom,
                sourceReference: input.sourceReference.trim(),
                verifiedAt: now,
                notes: input.notes,
                createdAt: now,
                components: input.components.map((c) => ({ ...c, id: uid('tc') })),
              },
              ...updatedVersions,
            ],
          };
        }),
      }));
      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: 'admin',
        action: 'admin.add_tariff_version',
        targetType: 'tariff',
        targetId: tariffId,
        metadata: { ratePerKwh: input.ratePerKwh, effectiveFrom: input.effectiveFrom },
      });
      pushToast({
        title: 'Versi tarif baru ditambahkan',
        description: 'Kalkulasi historis lama tetap menggunakan snapshot versi sebelumnya.',
        variant: 'success',
      });
    },
    [isAdmin, currentUser, appendAuditLog, pushToast]
  );

  const adminUpdateAppConfig = useCallback(
    (key: string, value: string | number | boolean) => {
      if (!isAdmin || !currentUser) return;
      const now = new Date().toISOString();
      setStore((prev) => ({
        ...prev,
        appConfig: prev.appConfig.map((c) => (c.key === key ? { ...c, value, updatedAt: now } : c)),
      }));
      appendAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: 'admin',
        action: 'admin.update_config',
        targetType: 'app_config',
        targetId: key,
        metadata: { value },
      });
      pushToast({ title: `Konfigurasi ${key} diperbarui`, variant: 'success' });
    },
    [isAdmin, currentUser, appendAuditLog, pushToast]
  );

  const resetDemoSandbox = useCallback(() => {
    const fresh = createInitialDemoState();
    setStore(fresh);
    setCurrentUserId(null);
    setActiveHouseId(null);
    localStorage.removeItem(DEMO_SESSION_KEY);
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(fresh));
    pushToast({ title: 'Data demo lokal direset ke kondisi awal', variant: 'default' });
  }, [pushToast]);

  const value: AppContextValue = {
    backendMode,
    isReady,
    currentUser,
    preferences,
    toasts,
    pushToast,
    dismissToast,
    login,
    register,
    logout,
    requestPasswordReset,
    simulateEmailVerifyDemo,
    toggleMfa,
    sessions,
    revokeSession,
    loginGuard,
    updateProfile,
    updatePreferences,
    requestAccountDeletion,
    activeHouseId,
    setActiveHouseId,
    houses: userHouses,
    meters,
    appliances,
    meterReadings,
    calculations,
    reminders,
    notifications,
    trashRecords,
    powerGroups: store.powerGroups,
    tariffs,
    applianceCatalog: store.applianceCatalog,
    userAuditLogs,
    addHouse,
    updateHouse,
    softDeleteHouse,
    addMeter,
    updateMeter,
    softDeleteMeter,
    addMeterReading,
    correctMeterReading,
    softDeleteMeterReading,
    addAppliance,
    updateAppliance,
    softDeleteAppliance,
    saveCalculation,
    softDeleteCalculation,
    createCustomTariff,
    addReminder,
    toggleReminder,
    deleteReminder,
    markNotificationRead,
    markAllNotificationsRead,
    restoreTrashRecord,
    permanentDeleteTrashRecord,
    purgeExpiredTrashNow,
    applyBackupRestore,
    adminUsers,
    adminDeletionRequests,
    adminAggregateStats,
    adminAuditLogs,
    appConfig: store.appConfig,
    adminApproveUser,
    adminRejectUser,
    adminToggleSuspendUser,
    adminProcessDeletionRequest,
    adminCreatePowerGroup,
    adminCreateTariffWithVersion,
    adminAddTariffVersion,
    adminUpdateAppConfig,
    resetDemoSandbox,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
