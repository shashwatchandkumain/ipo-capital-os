import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ModalHost } from './components/modals/ModalHost';
import { AnalyticsPage } from './features/analytics/AnalyticsPage';
import { ApplicationsPage } from './features/applications/ApplicationsPage';
import { CalendarPage } from './features/calendar/CalendarPage';
import { CapitalRotationPage } from './features/capital-rotation/CapitalRotationPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { DematAccountsPage } from './features/demat/DematAccountsPage';
import { LiveIPOsPage } from './features/ipo-tracker/LiveIPOsPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { AppLayout } from './layouts/AppLayout';
import { useAppStore } from './store/useAppStore';

export default function App() {
  const { hydrate, initialized, settings, syncFromProvider } = useAppStore();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  // Optional configurable polling within provider rate limits (default 0 = manual only)
  useEffect(() => {
    if (
      !initialized ||
      !settings.gmpEnabled ||
      !settings.workerUrl ||
      settings.gmpPollIntervalMinutes <= 0
    ) {
      return;
    }
    const ms = Math.max(60, settings.gmpPollIntervalMinutes) * 60_000;
    const timer = window.setInterval(() => {
      syncFromProvider();
    }, ms);
    return () => window.clearInterval(timer);
  }, [
    initialized,
    settings.gmpEnabled,
    settings.workerUrl,
    settings.gmpPollIntervalMinutes,
    syncFromProvider,
  ]);

  if (!initialized) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: 'var(--bg-canvas)',
          color: 'var(--text-secondary)',
          fontFamily: 'var(--font-sans)',
          fontSize: 13,
        }}
      >
        Initializing IPO CAPITAL OS local database…
      </div>
    );
  }

  return (
    <HashRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="rotation" element={<CapitalRotationPage />} />
          <Route path="applications" element={<ApplicationsPage />} />
          <Route path="accounts" element={<DematAccountsPage />} />
          <Route path="ipos" element={<LiveIPOsPage />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      <ModalHost />
    </HashRouter>
  );
}
