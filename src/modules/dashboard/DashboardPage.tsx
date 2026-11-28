import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  Cloud,
  CloudOff,
  Database,
  GraduationCap,
  Users,
} from 'lucide-react';
import { getEnabledModules } from '../../config/modules';
import { useWorkspace } from '../../core/context/WorkspaceContext';
import { localDb } from '../../core/db/localDb';
import type { AppStatRecord } from '../../core/db/types';

export const DashboardPage: React.FC = () => {
  const {
    schools,
    classes,
    activeSchool,
    activeClass,
    activeClassStudents,
    user,
    cloudConfigured,
  } = useWorkspace();

  const [stats, setStats] = useState<AppStatRecord[]>([]);
  useEffect(() => {
    void localDb.appStats.toArray().then(setStats).catch(() => setStats([]));
  }, []);

  const app1Total = stats
    .filter((s) => s.moduleKey === 'uygulama1')
    .reduce((sum, s) => sum + s.count, 0);
  const app2Total = stats
    .filter((s) => s.moduleKey === 'uygulama2')
    .reduce((sum, s) => sum + s.count, 0);
  const overallTotal = app1Total + app2Total;

  const modules = getEnabledModules();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Hoş Geldin Başlığı */}
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 p-6 text-white shadow-md">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
              <GraduationCap className="h-3.5 w-3.5" />
              Birleşik Öğretmen Çalışma Alanı
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight md:text-3xl">
              Tüm Değerlendirme ve Sınav Analiz Araçları Tek Çatıda
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-indigo-100">
              Okul, sınıf ve öğrenci listelerinizi bir kez ekleyin; Sınav Analizim, Maarif Ölçekleri
              ve yeni modüller arasında anında ortak kullanın.
            </p>
          </div>

          <Link
            to="/siniflar"
            className="inline-flex shrink-0 items-center gap-2 self-start rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-50 md:self-center"
          >
            <Users className="h-4 w-4" />
            Sınıf & Öğrenci Yönetimi
          </Link>
        </div>
      </div>

      {/* Özet İstatistik Kartları */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>AKTİF OKUL</span>
            <Building2 className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 truncate text-lg font-bold text-slate-900">
            {activeSchool?.name || 'Seçilmedi'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Toplam {schools.length} okul</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>AKTİF SINIF / ŞUBE</span>
            <GraduationCap className="h-4 w-4 text-violet-500" />
          </div>
          <div className="mt-2 truncate text-lg font-bold text-slate-900">
            {activeClass?.name || 'Seçilmedi'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Toplam {classes.length} sınıf</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>ÖĞRENCİ SAYISI</span>
            <Users className="h-4 w-4 text-blue-500" />
          </div>
          <div className="mt-2 text-lg font-bold text-slate-900">{activeClassStudents.length}</div>
          <div className="mt-0.5 text-xs text-slate-500">Aktif sınıftaki kayıtlı öğrenci</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>VERİTABANI DURUMU</span>
            {user ? (
              <Cloud className="h-4 w-4 text-emerald-500" />
            ) : cloudConfigured ? (
              <Database className="h-4 w-4 text-amber-500" />
            ) : (
              <CloudOff className="h-4 w-4 text-slate-400" />
            )}
          </div>
          <div className="mt-2 text-lg font-bold text-slate-900">
            {user ? 'Bulut + Yerel' : 'Yerel IndexedDB'}
          </div>
          <div className="mt-0.5 truncate text-xs text-slate-500">
            {user ? user.email : 'Misafir modu (çevrimdışı hazır)'}
          </div>
        </div>
      </div>

      {/* Modül Kartları */}
      <div>
        <h2 className="mb-3 text-base font-bold text-slate-800">Uygulama Modülleri</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {modules.map((mod) => {
            const badgeColor =
              mod.accentColor === 'violet'
                ? 'bg-violet-100 text-violet-700'
                : mod.accentColor === 'blue'
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-emerald-100 text-emerald-700';
            const btnColor =
              mod.accentColor === 'violet'
                ? 'bg-violet-600 hover:bg-violet-700'
                : mod.accentColor === 'blue'
                  ? 'bg-blue-700 hover:bg-blue-800'
                  : 'bg-emerald-600 hover:bg-emerald-700';

            return (
              <div
                key={mod.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badgeColor}`}>
                      {mod.badge}
                    </span>
                    <code className="text-[11px] text-slate-400">{mod.path}</code>
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-slate-900">{mod.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{mod.description}</p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <span className="text-xs text-slate-400">
                    Tablo öneki: <code>{mod.dbPrefix}*</code>
                  </span>
                  <Link
                    to={mod.path}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition ${btnColor}`}
                  >
                    Aç
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Kullanım İstatistikleri */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Activity className="h-4 w-4 text-indigo-600" />
          Kullanım İstatistikleri (Çıktı &amp; Rapor Sayacı)
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">SINAV ANALİZİM</div>
            <div className="mt-1 text-xl font-bold text-violet-700">{app1Total}</div>
            <div className="text-[11px] text-slate-400">PDF, Word ve yazdırma işlemi</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">MAARİF ÖLÇEKLERİ</div>
            <div className="mt-1 text-xl font-bold text-blue-700">{app2Total}</div>
            <div className="text-[11px] text-slate-400">Excel ve yazdırma işlemi</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">TOPLAM İŞLEM</div>
            <div className="mt-1 text-xl font-bold text-slate-900">{overallTotal}</div>
            <div className="text-[11px] text-slate-400">Yerel kayıtlı toplam çıktı</div>
          </div>
        </div>
      </div>
    </div>
  );
};
