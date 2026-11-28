import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import {
  ArrowDownAZ,
  ArrowUp01,
  ChevronDown,
  ChevronUp,
  Dices,
  Download,
  Eraser,
  FileSpreadsheet,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Printer,
  Search,
  Trash2,
  Unlock,
  UserPlus,
} from 'lucide-react';
import { env } from '../../config/env';
import { useWorkspace } from '../../core/context/WorkspaceContext';
import { incrementStat } from '../../core/db/syncService';
import type { AnalyticRubric, HolisticRubric, MaarifScaleType } from '../../core/db/types';
import { Modal } from '../../core/ui/Modal';
import { useToast } from '../../core/ui/ToastProvider';
import { MaarifSettingsTab } from './components/MaarifSettingsTab';
import { RubricHeaderCard } from './components/RubricHeaderCard';
import {
  buildAllClassesWorkbook,
  buildSingleClassWorkbook,
  downloadWorkbook,
  sanitizeFileName,
} from './services/maarifExcel';
import { useMaarifStore } from './store/useMaarifStore';

export const Uygulama2Routes: React.FC = () => {
  const { showToast } = useToast();
  const {
    activeClass,
    settings,
    updateSettings,
    deleteStudent,
    sortClassStudents,
  } = useWorkspace();
  const store = useMaarifStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [addScaleOpen, setAddScaleOpen] = useState(false);
  const [newScaleName, setNewScaleName] = useState('');
  const [newScaleSubtitle, setNewScaleSubtitle] = useState('');
  const [newScaleType, setNewScaleType] = useState<MaarifScaleType>('analytic_6x3');

  // Toplam puan input geçici metinleri (kullanıcı yazarken hata göstermeden düzenleyebilsin)
  const [totalDrafts, setTotalDrafts] = useState<Record<string, string>>({});

  const sidebarCollapsed = Boolean(settings.uiPrefs?.maarifSidebarCollapsed);
  const rubricCollapsed = Boolean(settings.uiPrefs?.rubricCollapsed);

  useEffect(() => {
    setTotalDrafts({});
    setValidationError(null);
  }, [store.activeScale?.id, activeClass?.id]);

  const clearDraftFor = (studentId: string) => {
    setTotalDrafts((prev) => {
      if (!(studentId in prev)) return prev;
      const copy = { ...prev };
      delete copy[studentId];
      return copy;
    });
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    if (!q) return store.studentRows;
    return store.studentRows.filter(
      (r) =>
        r.studentNo.toLocaleLowerCase('tr-TR').includes(q) ||
        r.fullName.toLocaleLowerCase('tr-TR').includes(q)
    );
  }, [store.studentRows, searchQuery]);

  if (store.loading || !store.activeScale) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Maarif Değerlendirme ölçekleri yükleniyor...
      </div>
    );
  }

  const activeScale = store.activeScale;

  const handleExportSingle = async () => {
    if (!activeClass) return;
    const resolved = await store.buildResolvedClass(activeClass.id);
    if (!resolved) return;
    const wb = buildSingleClassWorkbook(resolved, activeScale.rubricJson, activeScale.scaleType);
    const filename = `${sanitizeFileName(activeScale.name)}_${sanitizeFileName(activeClass.name)}.xlsx`;
    await incrementStat('uygulama2', 'count_excel_single');
    await downloadWorkbook(wb, filename);
    showToast('Sınıf değerlendirmesi Excel (.xlsx) olarak indirildi.', 'success');
  };

  const handleExportAll = async () => {
    const allResolved = await store.buildAllResolvedClasses();
    if (allResolved.length === 0) return;
    const wb = buildAllClassesWorkbook(
      allResolved,
      activeScale.rubricJson,
      activeScale.scaleType,
      { includeSchoolInTabName: true }
    );
    const filename = `${sanitizeFileName(activeScale.name)}_Tum_Siniflar.xlsx`;
    await incrementStat('uygulama2', 'count_excel_all');
    await downloadWorkbook(wb, filename);
    showToast(`${allResolved.length} sınıf tek Excel dosyasında indirildi.`, 'success');
  };

  const handleTotalCommit = async (studentId: string, rawVal: string) => {
    if (!rawVal.trim()) {
      setValidationError(null);
      clearDraftFor(studentId);
      return;
    }
    const res = await store.distributeFromTotal(studentId, rawVal);
    if (!res.ok) {
      setValidationError(res.error || 'Toplam puan 6 ile 18 arasında olmalı');
    } else {
      setValidationError(null);
      clearDraftFor(studentId);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      {/* Üst Sekmeler ve Dışa Aktarma Çubuğu */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <nav className="flex flex-wrap gap-1.5">
          <NavLink
            to="/uygulama2/tablo"
            className={({ isActive }) =>
              `rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                isActive
                  ? 'bg-[#1f497d] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`
            }
          >
            Değerlendirme Tablosu
          </NavLink>
          <NavLink
            to="/uygulama2/ayarlar"
            className={({ isActive }) =>
              `rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                isActive
                  ? 'bg-[#1f497d] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`
            }
          >
            Ölçek & Rubrik Ayarları
          </NavLink>
        </nav>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExportSingle()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1f497d] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#16365e]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel&apos;e Aktar (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => void handleExportAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Tüm Sınıflar (.xlsx)
          </button>
          <button
            type="button"
            onClick={async () => {
              await incrementStat('uygulama2', 'count_print_maarif');
              window.print();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" /> Yazdır / PDF
          </button>
        </div>
      </div>

      {/* Çalışma Alanı: Sol Ölçek Menüsü + Ana İçerik */}
      <div className="flex flex-col gap-4 lg:flex-row">
        <aside
          className={`no-print shrink-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs transition-all ${
            sidebarCollapsed ? 'lg:w-16' : 'lg:w-64'
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            {!sidebarCollapsed && (
              <span className="text-xs font-bold tracking-wide text-slate-700 uppercase">
                Ölçekler
              </span>
            )}
            <button
              type="button"
              onClick={() =>
                void updateSettings({
                  uiPrefs: { ...settings.uiPrefs, maarifSidebarCollapsed: !sidebarCollapsed },
                })
              }
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              title="Ölçek menüsünü daralt / genişlet"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          <div className="mt-2.5 space-y-1.5">
            {store.scales.map((sc) => {
              const active = sc.id === activeScale.id;
              return (
                <div
                  key={sc.id}
                  className={`group flex items-center justify-between rounded-xl border p-2 transition ${
                    active
                      ? 'border-[#4f81bd] bg-[#dce6f1]/60 text-[#1f497d]'
                      : 'border-transparent hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void store.selectScale(sc.id)}
                    className="flex-1 text-left min-w-0"
                  >
                    {sidebarCollapsed ? (
                      <div className="text-center text-xs font-bold">
                        {sc.scaleType === 'holistic_5' ? 'B5' : 'A6'}
                      </div>
                    ) : (
                      <>
                        <div className="truncate text-xs font-bold">{sc.name}</div>
                        <div className="truncate text-[10px] text-slate-500">{sc.subtitle}</div>
                      </>
                    )}
                  </button>
                  {!sidebarCollapsed && store.scales.length > 1 && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (window.confirm(`"${sc.name}" ölçeğini silmek istiyor musunuz?`)) {
                          await store.deleteScale(sc.id);
                          showToast('Ölçek silindi.', 'info');
                        }
                      }}
                      className="ml-1 inline-flex rounded p-1 text-slate-400 opacity-75 transition hover:text-red-600 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                      title="Ölçeği sil"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setAddScaleOpen(true)}
              className="mt-3 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-[#1f497d] px-3 py-2 text-xs font-semibold text-white hover:bg-[#16365e]"
            >
              <Plus className="h-3.5 w-3.5" /> Yeni Ölçek Ekle
            </button>
          )}
        </aside>

        {/* Ana İçerik */}
        <div className="min-w-0 flex-1">
          <Routes>
            <Route index element={<Navigate to="tablo" replace />} />

            {/* SEKME 1: DEĞERLENDİRME TABLOSU */}
            <Route
              path="tablo"
              element={
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 print-card">
                  {/* Tablo Araç Çubuğu */}
                  <div className="no-print flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        to={env.enableApp1 ? '/uygulama1/ogrenciler' : '/siniflar'}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#1f497d] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#16365e]"
                      >
                        <UserPlus className="h-3.5 w-3.5" />{' '}
                        {env.enableApp1
                          ? 'Öğrenci Ekle (Sınav Analizim)'
                          : 'Öğrenci Ekle (Sınıf Yönetimi)'}
                      </Link>

                      {activeScale.scaleType === 'analytic_6x3' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const cnt = await store.redistributeAllUnlocked();
                            setTotalDrafts({});
                            showToast(
                              cnt > 0
                                ? `${cnt} öğrencinin ölçüt puanları yeniden dağıtıldı.`
                                : 'Yeniden dağıtılacak kilitli olmayan puanlı öğrenci yok.',
                              'info'
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                        >
                          <Dices className="h-3.5 w-3.5" /> Tüm Sınıfı Yeniden Dağıt
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          void updateSettings({
                            uiPrefs: { ...settings.uiPrefs, rubricCollapsed: !rubricCollapsed },
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {rubricCollapsed ? (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" /> Ölçütleri Göster
                          </>
                        ) : (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" /> Ölçütleri Gizle
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void sortClassStudents('no')}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <ArrowUp01 className="h-3.5 w-3.5" /> No Sırala
                      </button>
                      <button
                        type="button"
                        onClick={() => void sortClassStudents('name')}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <ArrowDownAZ className="h-3.5 w-3.5" /> A–Z Sırala
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (
                            window.confirm(
                              'Yalnızca seçili ölçekteki öğrenci puanları temizlenecek; öğrenci listesi korunacaktır. Onaylıyor musunuz?'
                            )
                          ) {
                            await store.clearScaleScoresForClass();
                            setTotalDrafts({});
                            showToast('Ölçek puanları temizlendi.', 'info');
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        <Eraser className="h-3.5 w-3.5" /> Sayfayı Temizle
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="No veya ad ara..."
                          className="rounded-xl border border-slate-300 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-blue-600"
                        />
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {filteredRows.length} öğrenci
                      </span>
                    </div>
                  </div>

                  {validationError && (
                    <div className="no-print rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700">
                      ⚠️ {validationError}
                    </div>
                  )}

                  {/* Rubrik + Başlık */}
                  <RubricHeaderCard
                    title={store.activeClassTitle}
                    scaleType={activeScale.scaleType}
                    rubric={activeScale.rubricJson}
                    rubricCollapsed={rubricCollapsed}
                    onSaveTitle={(t) => {
                      void store.updateCustomTitle(t);
                      showToast('Değerlendirme başlığı güncellendi.', 'success');
                    }}
                  />

                  {/* Öğrenci Puan Tablosu */}
                  <div className="overflow-x-auto border border-[#9eb0c4]">
                    {activeScale.scaleType === 'analytic_6x3' ? (
                      (() => {
                        const ar = activeScale.rubricJson as AnalyticRubric;
                        return (
                          <table className="w-full min-w-[780px] border-collapse text-xs">
                            <thead>
                              <tr className="bg-[#4f81bd] text-white">
                                <th className="border border-[#9eb0c4] px-2 py-2 w-12">Sıra No</th>
                                <th className="border border-[#9eb0c4] px-2 py-2 w-20">Öğrenci No</th>
                                <th className="border border-[#9eb0c4] px-3 py-2 text-left min-w-[180px]">
                                  Öğrencinin Adı Soyadı
                                </th>
                                {ar.criteria.map((c) => (
                                  <th key={c.id} className="border border-[#9eb0c4] px-2 py-2 w-24">
                                    {c.name}
                                  </th>
                                ))}
                                <th className="border border-[#9eb0c4] px-2 py-2 w-24">
                                  Toplam Puan
                                </th>
                                <th className="no-print border border-[#9eb0c4] px-2 py-2 w-28">
                                  İşlem
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredRows.length === 0 ? (
                                <tr>
                                  <td colSpan={11} className="py-8 text-center text-slate-400">
                                    Öğrenci bulunamadı.
                                  </td>
                                </tr>
                              ) : (
                                filteredRows.map((row, idx) => {
                                  const draft = totalDrafts[row.studentId];
                                  const displayTotal =
                                    draft !== undefined
                                      ? draft
                                      : row.totalSum !== null
                                        ? String(row.totalSum)
                                        : '';
                                  return (
                                    <tr key={row.studentId} className="hover:bg-slate-50">
                                      <td className="border border-[#9eb0c4] px-2 py-1.5 text-center">
                                        {idx + 1}
                                      </td>
                                      <td className="border border-[#9eb0c4] px-2 py-1.5 text-center">
                                        {row.studentNo}
                                      </td>
                                      <td className="border border-[#9eb0c4] px-3 py-1.5 font-medium">
                                        {row.fullName}
                                      </td>
                                      {row.scores.map((sc, cIdx) => (
                                        <td
                                          key={cIdx}
                                          className="border border-[#9eb0c4] p-0 text-center"
                                        >
                                          <select
                                            disabled={row.isLocked}
                                            value={sc ?? ''}
                                            onChange={(e) => {
                                              const v = e.target.value
                                                ? Number(e.target.value)
                                                : null;
                                              clearDraftFor(row.studentId);
                                              void store.setCriterionScore(row.studentId, cIdx, v);
                                            }}
                                            className="w-full bg-transparent py-1.5 text-center font-semibold outline-none disabled:bg-slate-100"
                                          >
                                            <option value="">-</option>
                                            <option value="1">1</option>
                                            <option value="2">2</option>
                                            <option value="3">3</option>
                                          </select>
                                        </td>
                                      ))}
                                      <td className="border border-[#9eb0c4] bg-amber-50/60 p-0">
                                        <input
                                          type="text"
                                          disabled={row.isLocked}
                                          value={displayTotal}
                                          placeholder="6–18"
                                          onChange={(e) =>
                                            setTotalDrafts((p) => ({
                                              ...p,
                                              [row.studentId]: e.target.value,
                                            }))
                                          }
                                          onBlur={(e) =>
                                            void handleTotalCommit(row.studentId, e.target.value)
                                          }
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              void handleTotalCommit(
                                                row.studentId,
                                                (e.target as HTMLInputElement).value
                                              );
                                            }
                                          }}
                                          className="w-full bg-transparent py-1.5 text-center font-bold text-[#1f497d] outline-none disabled:bg-slate-100"
                                        />
                                      </td>
                                      <td className="no-print border border-[#9eb0c4] px-1.5 py-1 text-center">
                                        <div className="flex items-center justify-center gap-1">
                                          <button
                                            type="button"
                                            disabled={row.isLocked || row.totalSum === null}
                                            onClick={() => {
                                              clearDraftFor(row.studentId);
                                              void store.redistributeStudent(row.studentId);
                                            }}
                                            title="Yeniden dağıt"
                                            className="rounded p-1 text-slate-500 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-30"
                                          >
                                            <Dices className="h-3.5 w-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => void store.toggleLock(row.studentId)}
                                            title={row.isLocked ? 'Kilidi aç' : 'Satırı kilitle'}
                                            className={`rounded p-1 ${
                                              row.isLocked
                                                ? 'bg-amber-100 text-amber-800'
                                                : 'text-slate-400 hover:bg-slate-100'
                                            }`}
                                          >
                                            {row.isLocked ? (
                                              <Lock className="h-3.5 w-3.5" />
                                            ) : (
                                              <Unlock className="h-3.5 w-3.5" />
                                            )}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={async () => {
                                              if (
                                                !window.confirm(
                                                  `"${row.fullName}" öğrencisini sınıftan silmek istediğinize emin misiniz? Bu işlem Sınav Analizim dahil tüm modüllerdeki kayıtlarını kaldıracaktır.`
                                                )
                                              ) {
                                                return;
                                              }
                                              await deleteStudent(row.studentId);
                                              showToast(`"${row.fullName}" silindi.`, 'info');
                                            }}
                                            title="Öğrenciyi sınıftan sil"
                                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        );
                      })()
                    ) : (
                      (() => {
                        const hr = activeScale.rubricJson as HolisticRubric;
                        return (
                          <table className="w-full min-w-[720px] border-collapse text-xs">
                            <thead>
                              <tr className="bg-[#4f81bd] text-white">
                                <th className="border border-[#9eb0c4] px-2 py-2 w-12">Sıra</th>
                                <th className="border border-[#9eb0c4] px-2 py-2 w-20">Öğrenci No</th>
                                <th className="border border-[#9eb0c4] px-3 py-2 text-left min-w-[180px]">
                                  Öğrencinin Adı Soyadı
                                </th>
                                {hr.levels.map((lvl) => (
                                  <th key={lvl.score} className="border border-[#9eb0c4] px-2 py-2">
                                    {lvl.label}
                                  </th>
                                ))}
                                <th className="border border-[#9eb0c4] px-2 py-2 w-24">
                                  {hr.scoreHeader}
                                </th>
                                <th className="no-print border border-[#9eb0c4] px-2 py-2 w-20">
                                  İşlem
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredRows.length === 0 ? (
                                <tr>
                                  <td
                                    colSpan={hr.levels.length + 5}
                                    className="py-8 text-center text-slate-400"
                                  >
                                    Öğrenci bulunamadı.
                                  </td>
                                </tr>
                              ) : (
                                filteredRows.map((row, idx) => (
                                  <tr key={row.studentId} className="hover:bg-slate-50">
                                    <td className="border border-[#9eb0c4] px-2 py-1.5 text-center">
                                      {idx + 1}
                                    </td>
                                    <td className="border border-[#9eb0c4] px-2 py-1.5 text-center">
                                      {row.studentNo}
                                    </td>
                                    <td className="border border-[#9eb0c4] px-3 py-1.5 font-medium">
                                      {row.fullName}
                                    </td>
                                  {hr.levels.map((lvl) => {
                                    const selected = row.holisticScore === lvl.score;
                                    return (
                                      <td
                                        key={lvl.score}
                                        className="border border-[#9eb0c4] p-1 text-center"
                                      >
                                        <button
                                          type="button"
                                          disabled={row.isLocked}
                                          onClick={() =>
                                            void store.setHolisticScore(
                                              row.studentId,
                                              selected ? null : lvl.score
                                            )
                                          }
                                          className={`h-7 w-full rounded font-bold transition ${
                                            selected
                                              ? 'bg-[#1f497d] text-white'
                                              : 'bg-slate-50 text-slate-400 hover:bg-slate-200'
                                          }`}
                                        >
                                          {selected ? '✓' : '·'}
                                        </button>
                                      </td>
                                    );
                                  })}
                                  <td className="border border-[#9eb0c4] bg-amber-50/60 text-center font-bold text-[#1f497d]">
                                    {row.holisticScore ?? '-'}
                                  </td>
                                  <td className="no-print border border-[#9eb0c4] px-1.5 py-1 text-center">
                                    <div className="flex items-center justify-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => void store.toggleLock(row.studentId)}
                                        className="rounded p-1 text-slate-500 hover:bg-slate-100"
                                      >
                                        {row.isLocked ? (
                                          <Lock className="h-3.5 w-3.5 text-amber-700" />
                                        ) : (
                                          <Unlock className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          if (
                                            !window.confirm(
                                              `"${row.fullName}" öğrencisini sınıftan silmek istediğinize emin misiniz? Bu işlem Sınav Analizim dahil tüm modüllerdeki kayıtlarını kaldıracaktır.`
                                            )
                                          ) {
                                            return;
                                          }
                                          await deleteStudent(row.studentId);
                                          showToast(`"${row.fullName}" silindi.`, 'info');
                                        }}
                                        title="Öğrenciyi sınıftan sil"
                                        className="rounded p-1 text-slate-400 hover:text-red-600"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))
                              )}
                            </tbody>
                          </table>
                        );
                      })()
                    )}
                  </div>

                  {activeScale.scaleType === 'analytic_6x3' && (
                    <div className="no-print rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      <strong>Hızlı Giriş İpucu:</strong> <em>Toplam Puan</em> hücresine 6–18 arası
                      bir puan yazıp <kbd className="rounded border px-1">Enter</kbd> veya dışarı
                      tıkladığınızda 6 ölçüte otomatik ve gerçekçi biçimde dağıtılır.
                    </div>
                  )}
                </div>
              }
            />

            {/* SEKME 2: TOPLU ÖĞRENCİ EKLE (Aktif modüle göre yönlendir) */}
            <Route
              path="toplu-ekle"
              element={
                <Navigate to={env.enableApp1 ? '/uygulama1/ogrenciler' : '/siniflar'} replace />
              }
            />

            {/* SEKME 3: ÖLÇEK & RUBRİK AYARLARI */}
            <Route
              path="ayarlar"
              element={
                <MaarifSettingsTab
                  scale={activeScale}
                  onSaveScale={store.updateScaleMetaAndRubric}
                  onResetRubric={store.resetScaleRubric}
                />
              }
            />
          </Routes>
        </div>
      </div>

      {/* Yeni Ölçek Modalı */}
      <Modal
        open={addScaleOpen}
        title="Yeni Değerlendirme Ölçeği Ekle"
        onClose={() => setAddScaleOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddScaleOpen(false)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!newScaleName.trim()) {
                  showToast('Ölçek adı giriniz.', 'error');
                  return;
                }
                await store.addScale(newScaleName, newScaleType, newScaleSubtitle || undefined);
                setNewScaleName('');
                setNewScaleSubtitle('');
                setAddScaleOpen(false);
                showToast('Yeni ölçek eklendi.', 'success');
              }}
              className="rounded-xl bg-[#1f497d] px-4 py-1.5 text-xs font-semibold text-white"
            >
              Oluştur
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Ölçek Adı</label>
            <input
              type="text"
              value={newScaleName}
              onChange={(e) => setNewScaleName(e.target.value)}
              placeholder="Örn: Laboratuvar Etkinliği Ölçeği"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Ölçek Tipi</label>
            <select
              value={newScaleType}
              onChange={(e) => setNewScaleType(e.target.value as MaarifScaleType)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="analytic_6x3">Analitik (6 Ölçüt × 1–3 Puan)</option>
              <option value="holistic_5">Bütüncül (5 Kademeli 1–5 Puan)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Kısa Alt Başlık (Opsiyonel)
            </label>
            <input
              type="text"
              value={newScaleSubtitle}
              onChange={(e) => setNewScaleSubtitle(e.target.value)}
              placeholder="Örn: 6. Sınıf Fen Bilimleri"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};
