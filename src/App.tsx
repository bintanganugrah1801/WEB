import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from '@/context/AppContext';
import { AppShell, type AppRouteKey } from '@/components/layout/AppShell';
import { ToastContainer } from '@/components/ui/primitives';
import { AccountGateView, AuthView } from '@/pages/AuthPages';
import { UserDashboardPage } from '@/pages/UserDashboardPage';
import { HousesAndMetersPage } from '@/pages/HousesAndMetersPage';
import { AppliancesPage } from '@/pages/AppliancesPage';
import { CalculatorsPage } from '@/pages/CalculatorsPage';
import { AnalyticsPage, HistoryPage } from '@/pages/HistoryAndAnalyticsPage';
import { ReportsAndBackupPage } from '@/pages/ReportsAndBackupPage';
import { RemindersPage, TrashPage } from '@/pages/RemindersAndTrashPage';
import { SettingsPage } from '@/pages/SettingsPage';
import {
  AdminConfigAndAuditPage,
  AdminDashboardPage,
  AdminTariffsPage,
  AdminUsersPage,
} from '@/pages/AdminPages';

const AppRouter: React.FC = () => {
  const { isReady, currentUser, toasts, dismissToast } = useApp();
  const [route, setRoute] = useState<AppRouteKey>('dashboard');

  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role === 'admin' && !route.startsWith('admin-') && route !== 'settings') {
      setRoute('admin-dashboard');
    } else if (currentUser.role === 'user' && route.startsWith('admin-')) {
      setRoute('dashboard');
    }
  }, [currentUser, route]);

  if (!isReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-400 text-sm">
        Memuat Kalkulasi Listrik...
      </div>
    );
  }

  return (
    <>
      {!currentUser ? (
        <AuthView />
      ) : currentUser.status !== 'active' ? (
        <AccountGateView />
      ) : (
        <AppShell route={route} onNavigate={setRoute}>
          {currentUser.role === 'admin' ? (
            <>
              {route === 'admin-dashboard' && <AdminDashboardPage />}
              {route === 'admin-users' && <AdminUsersPage />}
              {route === 'admin-tariffs' && <AdminTariffsPage />}
              {route === 'admin-config' && <AdminConfigAndAuditPage mode="config" />}
              {route === 'admin-audit' && <AdminConfigAndAuditPage mode="audit" />}
              {route === 'settings' && <SettingsPage />}
            </>
          ) : (
            <>
              {route === 'dashboard' && <UserDashboardPage onNavigate={setRoute} />}
              {route === 'houses' && <HousesAndMetersPage />}
              {route === 'appliances' && <AppliancesPage />}
              {route === 'calculator' && <CalculatorsPage />}
              {route === 'history' && <HistoryPage />}
              {route === 'analytics' && <AnalyticsPage />}
              {route === 'reports' && <ReportsAndBackupPage />}
              {route === 'reminders' && <RemindersPage />}
              {route === 'trash' && <TrashPage />}
              {route === 'settings' && <SettingsPage />}
            </>
          )}
        </AppShell>
      )}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
};

export function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}

export default App;
