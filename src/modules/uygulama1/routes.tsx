import React, { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  Dices,
  FileSpreadsheet,
  FileType2,
  HelpCircle,
  ListChecks,
  PenLine,
  Plus,
  Printer,
  RotateCcw,
  Send,
  Settings2,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { env } from '../../config/env';
import { useWorkspace } from '../../core/context/WorkspaceContext';
import { incrementStat, sendContactMessage } from '../../core/db/syncService';
import { useToast } from '../../core/ui/ToastProvider';
import { AnalysisReportTab } from './components/AnalysisReportTab';
import { EokulImportTab } from './components/EokulImportTab';
import { OtherScalesTab } from './components/OtherScalesTab';
import { OutcomeManagerModal } from './components/OutcomeManagerModal';
import { calculateTymmLevel, getPassThreshold } from './services/examCalculations';
import { exportRawScoresToExcel, exportTymmReportToDocx } from './services/examExports';
import { useExamStore } from './store/useExamStore';

const APP1_NAV = [
  { to: '/uygulama1/ogrenciler', label: '1. e-Okul Liste', icon: FileSpreadsheet },
  { to: '/uygulama1/sorular', label: '2. Soru Ayarları', icon: Settings2 },
  { to: '/uygulama1/dagitim', label: '3. Otomatik Dağıtım', icon: Dices },
  { to: '/uygulama1/puanlama', label: '4. Puanlama (Elle)', icon: PenLine },
  { to: '/uygulama1/analiz', label: '5. Yazılı Analizi', icon: BarChart3 },
  { to: '/uygulama1/tymm', label: '6. TYMM Raporu', icon: ListChecks },
  { to: '/uygulama1/olcekler', label: '7–10. Diğer Ölçekler', icon: ClipboardList },
  { to: '/uygulama1/yardim', label: 'Yardım & İletişim', icon: HelpCircle },
];

export const Uygulama1Routes: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { activeSchool, activeClass, settings, user, clearClassStudents } = useWorkspace();
  const store = useExamStore();

  const [outcomeModalOpen, setOutcomeModalOpen] = useState(false);
  const [selectedPoolCourse, setSelectedPoolCourse] = useState('');
  const [bulkQIdx, setBulkQIdx] = useState(0);
  const [bulkScore, setBulkScore] = useState('');
  const [customTotals, setCustomTotals] = useState<Record<string, number>>({});

  // Yardım & İletişim Formu
  const [contactName, setContactName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [contactMsg, setContactMsg] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  useEffect(() => {
    const map: Record<string, number> = {};
    for (const s of store.joinedStudents) {
      map[s.studentId] = s.targetTotal;
    }
    setCustomTotals(map);
  }, [store.joinedStudents]);

  useEffect(() => {
    if (store.questions.length > 0 && bulkQIdx >= store.questions.length) {
      setBulkQIdx(store.questions.length - 1);
    }
  }, [store.questions.length, bulkQIdx]);

  if (store.loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Sınav Analizim verileri hazırlanıyor...
      </div>
    );
  }

  if (!store.activeSession) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center text-sm text-amber-900 space-y-3">
        <div>Aktif bir sınıf veya sınav oturumu bulunamadı.</div>
        <Link
          to="/siniflar"
          className="inline-flex items-center rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
        >
          Okul, Sınıf &amp; Öğrenci Yönetimine Git
        </Link>
      </div>
    );
  }

  const sess = store.activeSession;
  const passThreshold = getPassThreshold(sess.courseName);
  const singleSignMode = !sess.showManagerSign;
  const activePoolOutcomes = selectedPoolCourse ? store.outcomePools[selectedPoolCourse] || [] : [];

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      {/* Üst Sınav Oturumu ve Sınav Bilgileri Çubuğu */}
      <div className="no-print rounded-2xl border border-violet-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-violet-100 px-2.5 py-1 text-xs font-bold text-violet-800">
              Sınav Analizim
            </span>
            <select
              value={sess.id}
              onChange={(e) => void store.selectSession(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
              aria-label="Aktif Sınav Oturumu"
            >
              {store.sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.courseName || 'İsimsiz Ders'} — {s.term} {s.examNo}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void store.createSession('Yeni Ders', '1. Dönem', '1. Yazılı')}
              className="inline-flex items-center gap-1 rounded-xl border border-violet-300 bg-violet-50 px-2.5 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100"
            >
              <Plus className="h-3.5 w-3.5" /> Yeni Sınav
            </button>
            {store.sessions.length > 1 && (
              <button
                type="button"
                onClick={async () => {
                  if (
                    !window.confirm(
                      `"${sess.courseName || 'İsimsiz Ders'} — ${sess.term} ${sess.examNo}" sınav oturumu silinecek. Emin misiniz?`
                    )
                  ) {
                    return;
                  }
                  const deleted = await store.deleteSession(sess.id);
                  if (deleted) {
                    showToast('Sınav oturumu silindi.', 'info');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                title="Aktif sınav oturumunu sil"
              >
                <Trash2 className="h-3.5 w-3.5" /> Sınavı Sil
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void store.updateSession({ showManagerSign: !sess.showManagerSign })}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              sess.showManagerSign
                ? 'border-violet-600 bg-violet-600 text-white'
                : 'border-dashed border-violet-400 text-violet-700 hover:bg-violet-50'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            {sess.showManagerSign ? 'Müdür İmzasını Kaldır' : 'Müdür İmzası Ekle'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Ders Adı</label>
            <input
              type="text"
              value={sess.courseName}
              onChange={(e) => void store.updateSession({ courseName: e.target.value })}
              placeholder="Örn: Fen Bilimleri"
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium outline-none focus:border-violet-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Dönem</label>
            <select
              value={sess.term}
              onChange={(e) => void store.updateSession({ term: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium outline-none focus:border-violet-500"
            >
              <option value="1. Dönem">1. Dönem</option>
              <option value="2. Dönem">2. Dönem</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Kaçıncı Yazılı
            </label>
            <input
              type="text"
              value={sess.examNo}
              onChange={(e) => void store.updateSession({ examNo: e.target.value })}
              placeholder="Örn: 1. Yazılı"
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium outline-none focus:border-violet-500"
            />
          </div>
        </div>

        {passThreshold === 70 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
            ℹ️ Ders adı &quot;Türkçe&quot; içerdiği için başarı barajı otomatik olarak{' '}
            <strong>70 Puan</strong> ayarlandı.
          </div>
        )}
      </div>

      {/* Alt Sekme Navigasyonu */}
      <nav className="no-print flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
        {APP1_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-violet-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      {/* Modül Alt Rotaları */}
      <Routes>
        <Route index element={<Navigate to="ogrenciler" replace />} />

        {/* 1. e-Okul Listesi */}
        <Route
          path="ogrenciler"
          element={
            <EokulImportTab
              initialFormat={sess.uploadFormat}
              targetLabel={`${activeSchool?.name || ''} · ${activeClass?.name || ''}`}
              onSaveToClass={store.importEokulGridStudents}
              onClearClassStudents={clearClassStudents}
              onAfterSave={() => navigate('/uygulama1/sorular')}
            />
          }
        />

        {/* 2. Soru ve Kazanım Ayarları */}
        <Route
          path="sorular"
          element={
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
              <div className="flex flex-wrap items-end gap-3 rounded-xl border border-violet-200 bg-violet-50/70 p-4">
                <div className="flex-1 min-w-[200px]">
                  <label className="mb-1 block text-xs font-bold text-violet-800">
                    Otomatik Kazanım Havuzu Seç
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={selectedPoolCourse}
                      onChange={(e) => setSelectedPoolCourse(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none"
                    >
                      <option value="">-- Ders Seçiniz --</option>
                      {Object.keys(store.outcomePools)
                        .sort((a, b) => a.localeCompare(b, 'tr-TR'))
                        .map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setOutcomeModalOpen(true)}
                      className="rounded-xl border border-violet-400 bg-white px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-50"
                    >
                      ⚙️ Havuzu Yönet
                    </button>
                  </div>
                </div>

                <div className="w-28">
                  <label className="mb-1 block text-xs font-bold text-violet-800">
                    Soru Sayısı
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={sess.questionCount}
                    onChange={(e) => void store.setQuestionCount(Number(e.target.value) || 1)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-center text-sm font-bold outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void store.resetQuestionSettings();
                    showToast('Soru ayarları varsayılana sıfırlandı.', 'info');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Sıfırla
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/uygulama1/puanlama')}
                  className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
                >
                  Puanlamaya Geç →
                </button>
              </div>

              <datalist id="app1-outcomes-datalist">
                {activePoolOutcomes.map((o, idx) => (
                  <option key={idx} value={o} />
                ))}
              </datalist>

              <div className="text-xs text-slate-500">
                Toplam Sınav Puanı:{' '}
                <strong className="text-slate-900">
                  {store.questions.reduce((s, q) => s + (Number(q.maxScore) || 0), 0)}
                </strong>{' '}
                (100 olmasına dikkat ediniz)
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {store.questions.map((q) => (
                  <div
                    key={q.questionIndex}
                    className="rounded-xl border border-violet-200 bg-violet-50/40 p-3 space-y-2"
                  >
                    <div className="text-xs font-bold text-violet-800">
                      Soru {q.questionIndex + 1}
                    </div>
                    <input
                      type="number"
                      min={1}
                      value={q.maxScore}
                      onChange={(e) =>
                        void store.updateQuestion(q.questionIndex, {
                          maxScore: parseInt(e.target.value, 10) || 0,
                        })
                      }
                      placeholder="Puan"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-violet-500"
                    />
                    <input
                      type="text"
                      list="app1-outcomes-datalist"
                      value={q.outcomeText}
                      onChange={(e) =>
                        void store.updateQuestion(q.questionIndex, { outcomeText: e.target.value })
                      }
                      placeholder="Kazanım yazın veya seçin..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-violet-500"
                    />
                  </div>
                ))}
              </div>
            </div>
          }
        />

        {/* 3. Otomatik Puan Dağıtımı */}
        <Route
          path="dagitim"
          element={
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-violet-800">
                  Otomatik Soru Puanı Dağıtımı
                </h2>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await store.distributeAllTotals(customTotals);
                      showToast('Tüm puanlar sorulara rastgele dağıtıldı.', 'success');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
                  >
                    <Dices className="h-3.5 w-3.5" /> Puanları Dağıt ve Kaydet
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void exportRawScoresToExcel({
                        className: activeClass?.name || 'Sinif',
                        headers: sess.importedHeaders,
                        students: store.joinedStudents,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" /> Listeyi Excel İndir (.xlsx)
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[600px] border-collapse text-xs">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="border border-slate-200 px-2 py-2 w-16">No</th>
                      <th className="border border-slate-200 px-3 py-2 text-left">Ad Soyad</th>
                      <th className="border border-slate-200 bg-violet-50 px-2 py-2 w-32 text-violet-900">
                        Dağıtılacak Puan
                      </th>
                      {sess.importedHeaders.length > 0 ? (
                        sess.importedHeaders.map((h) => (
                          <th key={h} className="border border-slate-200 px-2 py-2 text-center">
                            <div className="mb-1 text-[11px]">{h}</div>
                            {h.toLocaleLowerCase('tr-TR').includes('yazılı') && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const cnt = await store.applyRawColumnToTotals(h);
                                  showToast(`${cnt} öğrencinin "${h}" puanı seçildi.`, 'success');
                                }}
                                className="rounded-lg bg-violet-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-violet-700"
                              >
                                Bu Notları Seç
                              </button>
                            )}
                          </th>
                        ))
                      ) : (
                        <th className="border border-slate-200 px-2 py-2 text-slate-400">
                          Kayıtlı e-Okul Sütunu Yok
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {store.joinedStudents.map((st) => (
                      <tr key={st.studentId} className={st.isAbsent ? 'bg-slate-50 text-slate-400' : ''}>
                        <td className="border border-slate-200 px-2 py-1.5 text-center">
                          {st.studentNo}
                        </td>
                        <td className="border border-slate-200 px-3 py-1.5 font-medium">
                          {st.fullName}
                        </td>
                        <td className="border border-slate-200 bg-violet-50/40 p-1">
                          <input
                            type="number"
                            disabled={st.isAbsent}
                            value={customTotals[st.studentId] ?? st.targetTotal}
                            onChange={(e) =>
                              setCustomTotals((p) => ({
                                ...p,
                                [st.studentId]: parseFloat(e.target.value) || 0,
                              }))
                            }
                            className="w-full rounded border border-violet-200 bg-white py-1 text-center font-bold text-violet-700 outline-none"
                          />
                        </td>
                        {sess.importedHeaders.length > 0 ? (
                          sess.importedHeaders.map((h) => (
                            <td
                              key={h}
                              className="border border-slate-200 px-2 py-1.5 text-center text-slate-600"
                            >
                              {st.rawScores[h] ?? '-'}
                            </td>
                          ))
                        ) : (
                          <td className="border border-slate-200 text-center text-slate-400">-</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          }
        />

        {/* 4. Manuel Puanlama */}
        <Route
          path="puanlama"
          element={
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-violet-800">Not Girişi (Manuel)</h2>
                <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500">Soru Seç</label>
                    <select
                      value={bulkQIdx}
                      onChange={(e) => setBulkQIdx(Number(e.target.value))}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      {store.questions.map((q) => (
                        <option key={q.questionIndex} value={q.questionIndex}>
                          Soru {q.questionIndex + 1} (max {q.maxScore})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500">Puan</label>
                    <input
                      type="number"
                      min={0}
                      value={bulkScore}
                      onChange={(e) => setBulkScore(e.target.value)}
                      placeholder="0"
                      className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await store.bulkSetQuestionScore(bulkQIdx, parseFloat(bulkScore) || 0);
                      showToast(`Soru ${bulkQIdx + 1} puanı tüm sınıfa uygulandı.`, 'success');
                    }}
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
                  >
                    Tüm Sınıfa Uygula
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full border-collapse text-xs">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="border border-slate-200 px-2 py-2 w-14">No</th>
                      <th className="border border-slate-200 px-3 py-2 min-w-[160px] text-left">
                        Ad Soyad
                      </th>
                      {store.questions.map((q) => (
                        <th
                          key={q.questionIndex}
                          title={q.outcomeText}
                          className="border border-slate-200 px-2 py-2 text-center"
                        >
                          S{q.questionIndex + 1}
                          <div className="text-[10px] font-normal text-slate-500">
                            ({q.maxScore}p)
                          </div>
                        </th>
                      ))}
                      <th className="border border-slate-200 px-2 py-2 w-16">Top</th>
                      <th className="border border-slate-200 px-2 py-2 w-20">Durum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {store.joinedStudents.map((st) => (
                      <tr key={st.studentId} className={st.isAbsent ? 'bg-slate-50 text-slate-400' : ''}>
                        <td className="border border-slate-200 px-2 py-1.5 text-center">
                          {st.studentNo}
                        </td>
                        <td className="border border-slate-200 px-3 py-1.5 font-semibold">
                          {st.fullName}
                        </td>
                        {store.questions.map((q) => (
                          <td key={q.questionIndex} className="border border-slate-200 p-0">
                            <input
                              type="number"
                              min={0}
                              max={q.maxScore}
                              disabled={st.isAbsent}
                              value={st.isAbsent ? '' : (st.scores[q.questionIndex] ?? 0)}
                              onChange={(e) => {
                                const raw = Math.max(
                                  0,
                                  Math.min(q.maxScore, parseFloat(e.target.value) || 0)
                                );
                                void store.updateStudentScore(st.studentId, (prev) => {
                                  const next = prev.scores.slice();
                                  next[q.questionIndex] = raw;
                                  return { scores: next };
                                });
                              }}
                              className="w-full min-w-[48px] bg-transparent py-1.5 text-center outline-none focus:bg-violet-50"
                            />
                          </td>
                        ))}
                        <td className="border border-slate-200 px-2 py-1.5 text-center font-bold text-violet-700">
                          {st.isAbsent ? '-' : st.totalScore}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-center">
                          <label className="inline-flex cursor-pointer items-center gap-1 text-[11px]">
                            <input
                              type="checkbox"
                              checked={st.isAbsent}
                              onChange={(e) => {
                                const absent = e.target.checked;
                                void store.updateStudentScore(st.studentId, () => ({
                                  isAbsent: absent,
                                }));
                              }}
                            />
                            Grmd
                          </label>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          }
        />

        {/* 5. Yazılı Analizi ve Rapor */}
        <Route
          path="analiz"
          element={
            <AnalysisReportTab
              schoolName={activeSchool?.name || ''}
              educationYear={settings.educationYear}
              className={activeClass?.name || ''}
              courseName={sess.courseName}
              term={sess.term}
              examNo={sess.examNo}
              teacherName={settings.teacherName}
              managerName={settings.schoolManager}
              singleSignMode={singleSignMode}
              questions={store.questions}
              students={store.joinedStudents}
            />
          }
        />

        {/* 6. TYMM Gelişim Düzeyi Raporu */}
        <Route
          path="tymm"
          element={
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 print-card">
              <div className="no-print flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-violet-800">
                    Gelişim Düzeyi Raporu (TYMM — 1–4 Ölçeği)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Ölçek: 1 (%0–24), 2 (%25–49), 3 (%50–74), 4 (%75–100)
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (store.joinedStudents.length === 0) {
                        showToast('Önce öğrenci ve puan girişi yapınız.', 'error');
                        return;
                      }
                      await incrementStat('uygulama1', 'count_word_outcome');
                      await exportTymmReportToDocx({
                        header1: `${settings.educationYear} Eğitim Öğretim Yılı ${activeSchool?.name || ''}`.trim(),
                        header2: `${activeClass?.name || ''} Sınıfı ${sess.term} ${sess.courseName} Gelişim Düzeyi Raporu`.trim(),
                        teacherSign: settings.teacherName,
                        managerSign: settings.schoolManager,
                        singleSignMode,
                        filename: `${activeClass?.name || 'Sinif'}_${sess.courseName}_TYMM_Raporu.docx`.replace(
                          / /g,
                          '_'
                        ),
                        questions: store.questions,
                        students: store.joinedStudents,
                      });
                      showToast('TYMM Word (.docx) raporu indirildi.', 'success');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <FileType2 className="h-3.5 w-3.5" /> Word İndir (.docx)
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await incrementStat('uygulama1', 'count_print_outcome');
                      window.print();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    <Printer className="h-3.5 w-3.5" /> Yazdır
                  </button>
                </div>
              </div>

              <div className="text-center">
                <div className="text-sm font-bold text-slate-900">
                  {settings.educationYear} Eğitim Öğretim Yılı {activeSchool?.name}
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  {activeClass?.name} Sınıfı {sess.term} {sess.courseName} Gelişim Düzeyi Raporu
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th rowSpan={2} className="border border-slate-400 px-2 py-2 w-12">
                        NO
                      </th>
                      <th rowSpan={2} className="border border-slate-400 px-2 py-2 min-w-[180px] text-left">
                        ADI SOYADI
                      </th>
                      {store.questions
                        .filter((q) => q.maxScore > 0)
                        .map((q) => (
                          <th
                            key={q.questionIndex}
                            className="border border-slate-400 p-1 align-bottom"
                            style={{ height: '160px', width: '44px' }}
                          >
                            <div className="vertical-header-text max-h-[145px] text-[10px]">
                              {q.outcomeText || 'Kazanım Yok'}
                            </div>
                          </th>
                        ))}
                    </tr>
                    <tr className="bg-slate-50">
                      {store.questions
                        .filter((q) => q.maxScore > 0)
                        .map((q) => (
                          <th key={q.questionIndex} className="border border-slate-400 py-1 text-[10px]">
                            S{q.questionIndex + 1}
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody>
                    {store.joinedStudents.map((st) => (
                      <tr key={st.studentId} className={st.isAbsent ? 'text-slate-400' : ''}>
                        <td className="border border-slate-400 px-2 py-1 text-center">
                          {st.studentNo}
                        </td>
                        <td className="border border-slate-400 px-2 py-1">
                          {st.fullName} {st.isAbsent ? '(GİRMEDİ)' : ''}
                        </td>
                        {store.questions
                          .filter((q) => q.maxScore > 0)
                          .map((q) => {
                            if (st.isAbsent) {
                              return (
                                <td key={q.questionIndex} className="border border-slate-400 text-center">
                                  -
                                </td>
                              );
                            }
                            const lvl = calculateTymmLevel(
                              st.scores[q.questionIndex] ?? 0,
                              q.maxScore
                            );
                            const bg =
                              lvl === 1
                                ? 'bg-red-100'
                                : lvl === 2
                                  ? 'bg-amber-100'
                                  : lvl === 3
                                    ? 'bg-blue-100'
                                    : lvl === 4
                                      ? 'bg-emerald-100'
                                      : '';
                            return (
                              <td
                                key={q.questionIndex}
                                className={`border border-slate-400 text-center font-bold ${bg}`}
                              >
                                {lvl}
                              </td>
                            );
                          })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-8 flex justify-around text-center text-xs">
                {!singleSignMode && (
                  <div className="w-48">
                    <div className="font-bold">{settings.teacherName}</div>
                    <div className="mt-1 border-t border-slate-800 pt-1">Ders Öğretmeni</div>
                  </div>
                )}
                <div className="w-48">
                  <div className="font-bold">
                    {singleSignMode ? settings.teacherName : settings.schoolManager}
                  </div>
                  <div className="mt-1 border-t border-slate-800 pt-1">
                    {singleSignMode ? 'Ders Öğretmeni' : 'Okul Müdürü'}
                  </div>
                </div>
              </div>
            </div>
          }
        />

        {/* 7-10. Diğer Ölçekler */}
        <Route
          path="olcekler"
          element={
            <OtherScalesTab
              classId={activeClass?.id || ''}
              schoolName={activeSchool?.name || ''}
              educationYear={settings.educationYear}
              className={activeClass?.name || ''}
              courseName={sess.courseName}
              term={sess.term}
              teacherName={settings.teacherName}
              managerName={settings.schoolManager}
              singleSignMode={singleSignMode}
              importedHeaders={sess.importedHeaders}
              students={store.joinedStudents}
              loadRubricForm={store.loadRubricForm}
              saveRubricForm={store.saveRubricForm}
            />
          }
        />

        {/* Yardım & İletişim */}
        <Route
          path="yardim"
          element={
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center gap-2 text-base font-bold text-violet-800">
                  <BookOpen className="h-5 w-5" /> Nasıl Kullanılır?
                </div>
                <div className="aspect-video overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                  <iframe
                    src={env.guideYoutubeUrl}
                    title="Sınav Analizim Kullanım Videosu"
                    className="h-full w-full"
                    allowFullScreen
                  />
                </div>
                <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600">
                  <li>
                    <strong>1. e-Okul Liste:</strong> Formatı seçip e-Okul not listesini yapıştırın
                    veya <code>.xlsx</code> dosyası yükleyin. Kaydedilen öğrenciler Maarif modülüyle
                    de ortak paylaşılır.
                  </li>
                  <li>
                    <strong>2. Soru Ayarları:</strong> Soru sayısını, puanlarını ve kazanımları
                    tanımlayın.
                  </li>
                  <li>
                    <strong>3–4. Puanlama:</strong> İsterseniz toplam yazılı puanını sorulara
                    otomatik dağıtın, isterseniz manuel girin.
                  </li>
                  <li>
                    <strong>5–6. Analiz & TYMM:</strong> Grafikler eşliğinde PDF, Word ve yazıcı
                    çıktısı alın.
                  </li>
                </ul>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!contactName.trim() || !contactMsg.trim()) {
                    showToast('Lütfen adınızı ve mesajınızı giriniz.', 'error');
                    return;
                  }
                  setSendingMsg(true);
                  const res = await sendContactMessage({
                    senderName: contactName,
                    contactInfo,
                    message: contactMsg,
                    userId: user?.id,
                  });
                  setSendingMsg(false);
                  if (res.ok) {
                    setContactName('');
                    setContactInfo('');
                    setContactMsg('');
                    showToast(
                      res.savedToCloud
                        ? 'Mesajınız buluta iletildi. Teşekkürler!'
                        : 'Mesajınız yerel kayda alındı.',
                      'success'
                    );
                  }
                }}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                <h3 className="text-base font-bold text-slate-900">İletişim & Destek</h3>
                <p className="text-xs text-slate-500">
                  Kazanım talepleri, hata bildirimleri veya önerileriniz için mesaj bırakabilirsiniz.
                </p>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Adınız Soyadınız
                  </label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-violet-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    İletişim (E-posta)
                  </label>
                  <input
                    type="text"
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-violet-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Mesajınız
                  </label>
                  <textarea
                    rows={4}
                    value={contactMsg}
                    onChange={(e) => setContactMsg(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-violet-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sendingMsg}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {sendingMsg ? 'Gönderiliyor...' : 'Mesajı Gönder'}
                </button>
              </form>
            </div>
          }
        />
      </Routes>

      <OutcomeManagerModal
        open={outcomeModalOpen}
        onClose={() => setOutcomeModalOpen(false)}
        outcomePools={store.outcomePools}
        onSaveCourse={store.saveOutcomePoolCourse}
        onDeleteCourse={store.deleteOutcomePoolCourse}
      />
    </div>
  );
};
