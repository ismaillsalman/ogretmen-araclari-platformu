import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  ClipboardCheck,
  Cloud,
  CloudOff,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Puzzle,
  RefreshCw,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { env } from '../../config/env';
import { getEnabledModules, type AppModuleDefinition } from '../../config/modules';
import { useWorkspace } from '../context/WorkspaceContext';
import { AuthModal } from '../ui/AuthModal';

function getModuleIcon(id: AppModuleDefinition['id']) {
  if (id === 'uygulama1') return BarChart3;
  if (id === 'uygulama2') return ClipboardCheck;
  return Puzzle;
}

export const AppShell: React.FC = () => {
  const {
    ready,
    user,
    cloudConfigured,
    syncStatus,
    schools,
    activeSchoolClasses,
    settings,
    setActiveSchool,
    setActiveClass,
    updateSettings,
    activeClassStudents,
  } = useWorkspace();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const collapsed = Boolean(settings.uiPrefs?.shellSidebarCollapsed);
  const enabledModules = getEnabledModules();

  const toggleSidebar = () => {
    void updateSettings({
      uiPrefs: {
        ...settings.uiPrefs,
        shellSidebarCollapsed: !collapsed,
      },
    });
  };

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-sm">
          <RefreshCw className="h-5 w-5 animate-spin text-indigo-600" />
          <span className="text-sm font-medium">Çalışma alanı yükleniyor...</span>
        </div>
      </div>
    );
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
      isActive
        ? 'bg-indigo-50 text-indigo-700 font-semibold shadow-xs'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <div className="maarif-shell-root flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobil Arka Plan */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sol Ana Navigasyon (Shell Sidebar) */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200 bg-white transition-all duration-200 lg:static ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'lg:w-[72px]' : 'w-64'}`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-slate-900">{env.appName}</div>
                <div className="truncate text-[11px] text-slate-500">Birleşik Öğretmen Paneli</div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Menüyü kapat"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={toggleSidebar}
            className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:inline-flex"
            title={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {!collapsed && (
            <div className="px-3 pb-1 pt-2 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Genel
            </div>
          )}
          <NavLink to="/" end className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Ana Panel</span>}
          </NavLink>
          <NavLink to="/siniflar" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
            <Users className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Okul, Sınıf & Öğrenciler</span>}
          </NavLink>

          {!collapsed && (
            <div className="px-3 pb-1 pt-4 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Uygulamalar
            </div>
          )}
          {enabledModules.map((mod) => {
            const Icon = getModuleIcon(mod.id);
            return (
              <NavLink
                key={mod.id}
                to={mod.path}
                className={navLinkClass}
                onClick={() => setMobileMenuOpen(false)}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{mod.title}</span>}
              </NavLink>
            );
          })}

          {!collapsed && (
            <div className="px-3 pb-1 pt-4 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Sistem
            </div>
          )}
          <NavLink to="/ayarlar" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
            <Settings className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Ayarlar & Yedekleme</span>}
          </NavLink>
        </nav>

        {!collapsed && (
          <div className="border-t border-slate-200 p-3 text-xs text-slate-500">
            <div className="rounded-xl bg-slate-50 p-2.5">
              <div className="font-semibold text-slate-700">Ortak Öğrenci Havuzu</div>
              <div className="mt-0.5">
                Aktif Sınıfta <strong>{activeClassStudents.length}</strong> öğrenci kayıtlı
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Sağ Ana Sütun */}
      <div className="maarif-shell-col flex min-w-0 flex-1 flex-col">
        {/* Üst Kontrol Çubuğu */}
        <header className="no-print sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-2 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Menüyü aç"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Ortak Okul & Sınıf Seçici */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <span className="text-[11px] font-semibold text-slate-500">Okul:</span>
                <select
                  value={settings.activeSchoolId}
                  onChange={(e) => void setActiveSchool(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-800 outline-none"
                  aria-label="Aktif Okul"
                >
                  {schools.map((sch) => (
                    <option key={sch.id} value={sch.id}>
                      {sch.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <span className="text-[11px] font-semibold text-slate-500">Sınıf:</span>
                <select
                  value={settings.activeClassId}
                  onChange={(e) => void setActiveClass(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-800 outline-none"
                  aria-label="Aktif Sınıf"
                >
                  {activeSchoolClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void updateSettings({
                  theme: settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 transition hover:bg-slate-100"
              title={settings.theme === 'dark' ? 'Açık Temaya Geç' : 'Koyu Temaya Geç'}
              aria-label={settings.theme === 'dark' ? 'Açık tema' : 'Koyu tema'}
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-500" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                user
                  ? syncStatus === 'error'
                    ? 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                    : syncStatus === 'pending'
                      ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : cloudConfigured
                    ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                    : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {user ? (
                <>
                  <Cloud className="h-3.5 w-3.5" />
                  <span>
                    {syncStatus === 'syncing'
                      ? 'Senkronize Ediliyor...'
                      : syncStatus === 'error'
                        ? 'Senkronizasyon Hatası'
                        : syncStatus === 'pending'
                          ? `${user.email} · Bekliyor`
                          : `${user.email} · Senkron`}
                  </span>
                </>
              ) : cloudConfigured ? (
                <>
                  <Cloud className="h-3.5 w-3.5" />
                  <span>Giriş Yap / Senkronize Et</span>
                </>
              ) : (
                <>
                  <CloudOff className="h-3.5 w-3.5" />
                  <span>Yerel Mod (IndexedDB)</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Sayfa İçeriği */}
        <main className="print-container flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
};
