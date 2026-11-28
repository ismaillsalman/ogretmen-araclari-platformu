import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { env } from './config/env';
import { WorkspaceProvider } from './core/context/WorkspaceContext';
import { AppShell } from './core/shell/AppShell';
import { ToastProvider } from './core/ui/ToastProvider';
import { DashboardPage } from './modules/dashboard/DashboardPage';
import { RosterPage } from './modules/roster/RosterPage';
import { SettingsPage } from './modules/settings/SettingsPage';

const Uygulama1Routes = lazy(() =>
  import('./modules/uygulama1/routes').then((m) => ({ default: m.Uygulama1Routes }))
);
const Uygulama2Routes = lazy(() =>
  import('./modules/uygulama2/routes').then((m) => ({ default: m.Uygulama2Routes }))
);
const Uygulama3Routes = lazy(() =>
  import('./modules/uygulama3/routes').then((m) => ({ default: m.Uygulama3Routes }))
);

const ModuleFallback: React.FC = () => (
  <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
    Modül yükleniyor...
  </div>
);

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <WorkspaceProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route path="siniflar" element={<RosterPage />} />
              <Route path="ayarlar" element={<SettingsPage />} />

              {env.enableApp1 && (
                <Route
                  path="uygulama1/*"
                  element={
                    <Suspense fallback={<ModuleFallback />}>
                      <Uygulama1Routes />
                    </Suspense>
                  }
                />
              )}

              {env.enableApp2 && (
                <Route
                  path="uygulama2/*"
                  element={
                    <Suspense fallback={<ModuleFallback />}>
                      <Uygulama2Routes />
                    </Suspense>
                  }
                />
              )}

              {env.enableApp3 && (
                <Route
                  path="uygulama3/*"
                  element={
                    <Suspense fallback={<ModuleFallback />}>
                      <Uygulama3Routes />
                    </Suspense>
                  }
                />
              )}

              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </WorkspaceProvider>
    </ToastProvider>
  );
};

export default App;
