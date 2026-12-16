import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileSpreadsheet,
  Home,
  History,
  Layers,
  LogOut,
  Menu,
  Moon,
  ScrollText,
  Settings,
  Shield,
  Sliders,
  Sun,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Badge, Button, Select } from '@/components/ui/primitives';
import { cn, formatDateTime } from '@/lib/format';

export type AppRouteKey =
  | 'dashboard'
  | 'houses'
  | 'appliances'
  | 'calculator'
  | 'history'
  | 'analytics'
  | 'reports'
  | 'reminders'
  | 'trash'
  | 'settings'
  | 'admin-dashboard'
  | 'admin-users'
  | 'admin-tariffs'
  | 'admin-config'
  | 'admin-audit';

interface NavItem {
  key: AppRouteKey;
  label: string;
  icon: React.ReactNode;
  primaryMobile?: boolean;
}

const USER_NAV: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: <Activity className="h-4 w-4" />, primaryMobile: true },
  { key: 'houses', label: 'Rumah & Meter', icon: <Home className="h-4 w-4" />, primaryMobile: true },
  { key: 'appliances', label: 'Peralatan', icon: <Cpu className="h-4 w-4" /> },
  { key: 'calculator', label: 'Kalkulasi', icon: <Calculator className="h-4 w-4" />, primaryMobile: true },
  { key: 'history', label: 'Riwayat', icon: <History className="h-4 w-4" /> },
  { key: 'analytics', label: 'Grafik & Analisis', icon: <BarChart3 className="h-4 w-4" />, primaryMobile: true },
  { key: 'reports', label: 'Laporan & Backup', icon: <FileSpreadsheet className="h-4 w-4" /> },
  { key: 'reminders', label: 'Pengingat', icon: <Bell className="h-4 w-4" /> },
  { key: 'trash', label: 'Tempat Sampah', icon: <Trash2 className="h-4 w-4" /> },
  { key: 'settings', label: 'Pengaturan', icon: <Settings className="h-4 w-4" /> },
];

const ADMIN_NAV: NavItem[] = [
  { key: 'admin-dashboard', label: 'Dashboard Admin', icon: <Shield className="h-4 w-4" />, primaryMobile: true },
  { key: 'admin-users', label: 'Pengguna & Approval', icon: <Users className="h-4 w-4" />, primaryMobile: true },
  { key: 'admin-tariffs', label: 'Tarif & Golongan', icon: <Layers className="h-4 w-4" />, primaryMobile: true },
  { key: 'admin-config', label: 'Konfigurasi Global', icon: <Sliders className="h-4 w-4" /> },
  { key: 'admin-audit', label: 'Audit Log', icon: <ScrollText className="h-4 w-4" />, primaryMobile: true },
  { key: 'settings', label: 'Pengaturan Akun', icon: <Settings className="h-4 w-4" /> },
];

export const AppShell: React.FC<{
  route: AppRouteKey;
  onNavigate: (r: AppRouteKey) => void;
  children: React.ReactNode;
}> = ({ route, onNavigate, children }) => {
  const {
    currentUser,
    preferences,
    updatePreferences,
    houses,
    activeHouseId,
    setActiveHouseId,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    logout,
    backendMode,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  if (!currentUser) return null;

  const navItems = currentUser.role === 'admin' ? ADMIN_NAV : USER_NAV;
  const primaryMobileItems = navItems.filter((n) => n.primaryMobile);
  const activeNav = navItems.find((n) => n.key === route);
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div className="min-h-screen flex bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* Desktop Collapsible Sidebar (PRD 11.2) */}
      <aside
        className={cn(
          'hidden md:flex flex-col border-r border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-950 transition-all duration-200 shrink-0',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-zinc-200 dark:border-zinc-800/80">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="h-9 w-9 shrink-0 rounded-xl bg-violet-600 text-white flex items-center justify-center shadow-md shadow-violet-600/25">
              <Zap className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <p className="text-sm font-semibold tracking-tight truncate">Kalkulasi Listrik</p>
                <p className="text-[11px] text-zinc-500">
                  {currentUser.role === 'admin' ? 'Panel Admin' : 'Panel Pengguna'}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Navigasi Utama">
          {navItems.map((item) => {
            const isActive = route === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.key)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition cursor-pointer',
                  isActive
                    ? 'bg-violet-600/15 text-violet-700 dark:text-violet-300 border border-violet-500/30'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100'
                )}
              >
                <span className="shrink-0">{item.icon}</span>
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-zinc-200 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 h-16 flex items-center justify-between gap-3 px-4 sm:px-6 border-b border-zinc-200 dark:border-zinc-800/80 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="md:hidden p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold tracking-tight truncate">
                {activeNav?.label ?? 'Kalkulasi Listrik'}
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                <span>{backendMode === 'supabase' ? 'Supabase' : 'Mode Demo Lokal'}</span>
                <span>•</span>
                <span className="truncate">@{currentUser.username}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Active House Switcher (FR-USR-07, only for non-admin users) */}
            {currentUser.role === 'user' && houses.length > 0 && (
              <div className="hidden sm:block w-48">
                <Select
                  aria-label="Pilih Rumah Aktif"
                  value={activeHouseId ?? ''}
                  onChange={(e) => setActiveHouseId(e.target.value)}
                  className="min-h-[36px] text-xs py-1"
                >
                  {houses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} {h.isDefault ? '(Utama)' : ''}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {/* Notifications */}
            {currentUser.role === 'user' && (
              <div className="relative">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label="Notifikasi"
                  className="relative px-2.5"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] px-1 rounded-full bg-violet-600 text-[10px] font-bold text-white flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </Button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl p-3 z-50">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-200 dark:border-zinc-800">
                      <span className="text-xs font-semibold">Notifikasi</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-[11px] text-violet-400 hover:underline cursor-pointer"
                        >
                          Tandai semua dibaca
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto space-y-2">
                      {notifications.length === 0 ? (
                        <p className="text-xs text-zinc-500 py-4 text-center">
                          Belum ada notifikasi.
                        </p>
                      ) : (
                        notifications.slice(0, 10).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => markNotificationRead(n.id)}
                            className={cn(
                              'w-full text-left rounded-xl p-2.5 text-xs border transition cursor-pointer',
                              n.readAt
                                ? 'border-transparent bg-zinc-100/50 dark:bg-zinc-950/40 text-zinc-500'
                                : 'border-violet-500/30 bg-violet-500/5 text-zinc-900 dark:text-zinc-100'
                            )}
                          >
                            <p className="font-semibold">{n.title}</p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {n.message}
                            </p>
                            <p className="text-[10px] text-zinc-500 mt-1">
                              {formatDateTime(n.createdAt, preferences.timezone)}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Theme Toggle */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })
              }
              aria-label="Ganti tema dark atau light"
              className="px-2.5"
            >
              {preferences.theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            {/* Role Badge */}
            <Badge tone={currentUser.role === 'admin' ? 'amber' : 'violet'} className="hidden sm:inline-flex">
              {currentUser.role === 'admin' ? 'Admin' : 'Pengguna'}
            </Badge>
          </div>
        </header>

        {/* Mobile Active House Switcher */}
        {currentUser.role === 'user' && houses.length > 0 && (
          <div className="sm:hidden px-4 py-2 border-b border-zinc-200 dark:border-zinc-800/70 bg-white/60 dark:bg-zinc-900/40">
            <Select
              aria-label="Pilih Rumah Aktif Mobile"
              value={activeHouseId ?? ''}
              onChange={(e) => setActiveHouseId(e.target.value)}
              className="min-h-[36px] text-xs"
            >
              {houses.map((h) => (
                <option key={h.id} value={h.id}>
                  Rumah Aktif: {h.name}
                </option>
              ))}
            </Select>
          </div>
        )}

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 pb-24 md:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (PRD 11.3) */}
      <nav
        aria-label="Navigasi Mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md grid grid-cols-4 h-16"
      >
        {primaryMobileItems.slice(0, 4).map((item) => {
          const active = route === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onNavigate(item.key)}
              className={cn(
                'flex flex-col items-center justify-center gap-1 text-[11px] font-medium',
                active ? 'text-violet-500' : 'text-zinc-500'
              )}
            >
              {item.icon}
              <span className="truncate max-w-[76px]">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Over Secondary Menu Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-zinc-950 border-r border-zinc-200 dark:border-zinc-800 p-4 flex flex-col z-10">
            <div className="flex items-center justify-between pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-violet-500" />
                <span className="font-semibold text-sm">Kalkulasi Listrik</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="p-1.5 rounded-lg text-zinc-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 py-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    onNavigate(item.key);
                    setMobileMenuOpen(false);
                  }}
                  className={cn(
                    'w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                    route === item.key
                      ? 'bg-violet-600/15 text-violet-400'
                      : 'text-zinc-600 dark:text-zinc-300'
                  )}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
            <Button
              variant="outline"
              onClick={() => {
                setMobileMenuOpen(false);
                logout();
              }}
              className="w-full text-rose-400 border-rose-500/30"
            >
              <LogOut className="h-4 w-4" /> Keluar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
