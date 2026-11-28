import React, { Suspense, lazy, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUp01,
  Building2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { env } from '../../config/env';
import { useWorkspace } from '../../core/context/WorkspaceContext';
import { Modal } from '../../core/ui/Modal';
import { useToast } from '../../core/ui/ToastProvider';
import { BulkStudentImportCard } from './BulkStudentImportCard';

const RosterEokulBridge = lazy(() =>
  import('./RosterEokulBridge').then((m) => ({ default: m.RosterEokulBridge }))
);

export const RosterPage: React.FC = () => {
  const {
    schools,
    activeSchool,
    activeClass,
    activeSchoolClasses,
    activeClassStudents,
    setActiveSchool,
    setActiveClass,
    addSchool,
    renameSchool,
    deleteSchool,
    addClass,
    renameClass,
    moveClassToSchool,
    deleteClass,
    addStudent,
    updateStudent,
    deleteStudent,
    clearClassStudents,
    bulkAddOrReplaceStudents,
    sortClassStudents,
  } = useWorkspace();
  const { showToast } = useToast();

  const [newSchoolName, setNewSchoolName] = useState('');
  const [newClassName, setNewClassName] = useState('');
  const [moveTargetSchoolId, setMoveTargetSchoolId] = useState('');
  const [newStudentNo, setNewStudentNo] = useState('');
  const [newStudentName, setNewStudentName] = useState('');
  const [importMode, setImportMode] = useState<'eokul' | 'bulk'>(env.enableApp1 ? 'eokul' : 'bulk');

  const [renameModal, setRenameModal] = useState<{
    open: boolean;
    type: 'school' | 'class';
    id: string;
    value: string;
  }>({ open: false, type: 'school', id: '', value: '' });

  const handleAddSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSchoolName.trim()) return;
    await addSchool(newSchoolName);
    setNewSchoolName('');
    showToast('Yeni okul eklendi.', 'success');
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    await addClass(newClassName);
    setNewClassName('');
    showToast('Yeni sınıf eklendi.', 'success');
  };

  const targetLabel = `${activeSchool?.name || ''} · ${activeClass?.name || ''}`;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Ortak Okul, Sınıf ve Öğrenci Yönetimi</h1>
        <p className="mt-1 text-sm text-slate-500">
          Öğrenci ekleme işlemi tüm platformda yalnızca Sınav Analizim e-Okul aktarım arayüzü
          üzerinden yapılır ve tüm modüllerle ortak paylaşılır.
        </p>
      </div>

      {/* Okul & Sınıf Yönetimi */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <Building2 className="h-4 w-4 text-indigo-600" />
            Okullar
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {schools.map((sch) => (
              <div
                key={sch.id}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  sch.id === activeSchool?.id
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <button type="button" onClick={() => void setActiveSchool(sch.id)}>
                  {sch.name}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRenameModal({ open: true, type: 'school', id: sch.id, value: sch.name })
                  }
                  className="text-slate-400 hover:text-slate-700"
                  title="Yeniden adlandır"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                {schools.length > 1 && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (
                        !window.confirm(
                          `"${sch.name}" okulunu silmek istediğinize emin misiniz? Bu okula bağlı tüm sınıflar, öğrenciler, sınav analizleri ve ölçek verileri kalıcı olarak silinecektir.`
                        )
                      ) {
                        return;
                      }
                      const deleted = await deleteSchool(sch.id);
                      if (deleted) {
                        showToast(`"${sch.name}" okulu silindi.`, 'info');
                      }
                    }}
                    className="text-slate-400 hover:text-red-600"
                    title="Okulu sil"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={(e) => void handleAddSchool(e)} className="mt-4 flex gap-2">
            <input
              type="text"
              value={newSchoolName}
              onChange={(e) => setNewSchoolName(e.target.value)}
              placeholder="Yeni okul adı..."
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Ekle
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-800">
              Sınıflar ({activeSchool?.name})
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {activeSchoolClasses.map((cls) => (
              <div
                key={cls.id}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  cls.id === activeClass?.id
                    ? 'border-violet-300 bg-violet-50 text-violet-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <button type="button" onClick={() => void setActiveClass(cls.id)}>
                  {cls.name}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRenameModal({ open: true, type: 'class', id: cls.id, value: cls.name })
                  }
                  className="text-slate-400 hover:text-slate-700"
                  title="Yeniden adlandır"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                {activeSchoolClasses.length > 1 && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (
                        !window.confirm(
                          `"${cls.name}" sınıfını silmek istediğinize emin misiniz? Bu sınıftaki tüm öğrenciler, sınav analizleri ve ölçek değerlendirmeleri kalıcı olarak silinecektir.`
                        )
                      ) {
                        return;
                      }
                      const deleted = await deleteClass(cls.id);
                      if (deleted) {
                        showToast(`"${cls.name}" sınıfı silindi.`, 'info');
                      }
                    }}
                    className="text-slate-400 hover:text-red-600"
                    title="Sınıfı sil"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={(e) => void handleAddClass(e)} className="mt-4 flex gap-2">
            <input
              type="text"
              value={newClassName}
              onChange={(e) => setNewClassName(e.target.value)}
              placeholder="Yeni sınıf adı (ör. 7-B)..."
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-700"
            >
              <Plus className="h-4 w-4" /> Ekle
            </button>
          </form>

          {schools.length > 1 && activeClass && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
              <span className="text-slate-500">Sınıfı taşı:</span>
              <select
                value={moveTargetSchoolId}
                disabled={activeSchoolClasses.length <= 1}
                onChange={(e) => setMoveTargetSchoolId(e.target.value)}
                title={
                  activeSchoolClasses.length <= 1
                    ? 'Bir okulun son sınıfı taşınamaz'
                    : 'Hedef okulu seçin'
                }
                className="rounded-lg border border-slate-300 px-2 py-1 text-xs disabled:bg-slate-100 disabled:text-slate-400"
              >
                <option value="">-- Okul Seç --</option>
                {schools
                  .filter((s) => s.id !== activeSchool?.id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                disabled={!moveTargetSchoolId || activeSchoolClasses.length <= 1}
                onClick={async () => {
                  if (!moveTargetSchoolId) return;
                  const moved = await moveClassToSchool(activeClass.id, moveTargetSchoolId);
                  if (moved) {
                    setMoveTargetSchoolId('');
                    showToast('Sınıf taşındı.', 'success');
                  } else {
                    showToast('Okulun son sınıfı başka okula taşınamaz.', 'error');
                  }
                }}
                className="rounded-lg border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Taşı
              </button>
              {activeSchoolClasses.length <= 1 && (
                <span className="text-[11px] text-slate-400">(Okulun son sınıfı taşınamaz)</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Öğrenci İçe Aktarım Modu (e-Okul veya Toplu Metin / CSV / Excel) */}
      {env.enableApp1 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setImportMode('eokul')}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              importMode === 'eokul'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            e-Okul Not Tablosu
          </button>
          <button
            type="button"
            onClick={() => setImportMode('bulk')}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              importMode === 'bulk'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Toplu Metin / CSV / Excel
          </button>
        </div>
      )}

      {env.enableApp1 && importMode === 'eokul' ? (
        <Suspense
          fallback={
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              e-Okul aktarım tablosu yükleniyor...
            </div>
          }
        >
          <RosterEokulBridge targetLabel={targetLabel} onClearClassStudents={clearClassStudents} />
        </Suspense>
      ) : (
        <BulkStudentImportCard
          targetLabel={targetLabel}
          existingStudentNos={activeClassStudents.map((s) => s.studentNo)}
          onBulkImport={(rows, mode) => bulkAddOrReplaceStudents(rows, mode)}
        />
      )}

      {/* Kayıtlı Öğrenci Listesi */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">
            {activeClass?.name} Kayıtlı Öğrenci Listesi ({activeClassStudents.length})
          </h2>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => void sortClassStudents('no')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowUp01 className="h-3.5 w-3.5" /> No Sırala
            </button>
            <button
              type="button"
              onClick={() => void sortClassStudents('name')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowDownAZ className="h-3.5 w-3.5" /> A–Z Sırala
            </button>
            {activeClassStudents.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  if (
                    !window.confirm(
                      `"${activeClass?.name}" sınıfındaki tüm öğrenci kayıtlarını ve puanlarını silmek istediğinize emin misiniz?`
                    )
                  ) {
                    return;
                  }
                  await clearClassStudents();
                  showToast('Sınıf öğrenci listesi boşaltıldı.', 'info');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
              >
                Listeyi Boşalt
              </button>
            )}
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newStudentName.trim()) {
              showToast('Lütfen öğrenci adı soyadı giriniz.', 'error');
              return;
            }
            await addStudent(newStudentNo, newStudentName);
            setNewStudentNo('');
            setNewStudentName('');
            showToast('Öğrenci eklendi.', 'success');
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            type="text"
            value={newStudentNo}
            onChange={(e) => setNewStudentNo(e.target.value)}
            placeholder="Okul No"
            className="w-28 rounded-xl border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
          />
          <input
            type="text"
            value={newStudentName}
            onChange={(e) => setNewStudentName(e.target.value)}
            placeholder="Yeni öğrenci adı soyadı..."
            className="flex-1 min-w-[200px] rounded-xl border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" /> Tekil Öğrenci Ekle
          </button>
        </form>

        <div className="max-h-[420px] overflow-y-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2 w-12">Sıra</th>
                <th className="px-3 py-2 w-24">No</th>
                <th className="px-3 py-2">Adı Soyadı</th>
                <th className="px-3 py-2 w-12 text-right">Sil</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeClassStudents.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-400">
                    Bu sınıfta henüz öğrenci yok. Yukarıdaki e-Okul tablosundan öğrenci
                    ekleyebilirsiniz.
                  </td>
                </tr>
              ) : (
                activeClassStudents.map((st, idx) => (
                  <tr key={st.id} className="hover:bg-slate-50">
                    <td className="px-3 py-1.5 text-xs text-slate-400">{idx + 1}</td>
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        defaultValue={st.studentNo}
                        onBlur={(e) => {
                          if (e.target.value !== st.studentNo) {
                            void updateStudent(st.id, { studentNo: e.target.value });
                          }
                        }}
                        className="w-full rounded border border-transparent px-1.5 py-0.5 text-xs font-medium hover:border-slate-300 focus:border-indigo-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        defaultValue={st.fullName}
                        onBlur={(e) => {
                          const trimmed = e.target.value.trim();
                          if (!trimmed) {
                            e.target.value = st.fullName;
                            showToast('Öğrenci adı boş bırakılamaz.', 'error');
                            return;
                          }
                          if (trimmed !== st.fullName) {
                            void updateStudent(st.id, { fullName: trimmed });
                          }
                        }}
                        className="w-full rounded border border-transparent px-1.5 py-0.5 text-sm font-medium hover:border-slate-300 focus:border-indigo-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          if (
                            !window.confirm(
                              `"${st.fullName}" öğrencisini ve tüm modüllerdeki puanlarını silmek istediğinize emin misiniz?`
                            )
                          ) {
                            return;
                          }
                          await deleteStudent(st.id);
                          showToast(`"${st.fullName}" silindi.`, 'info');
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Öğrenciyi sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Yeniden Adlandırma Modalı */}
      <Modal
        open={renameModal.open}
        title={renameModal.type === 'school' ? 'Okulu Yeniden Adlandır' : 'Sınıfı Yeniden Adlandır'}
        onClose={() => setRenameModal((p) => ({ ...p, open: false }))}
        footer={
          <>
            <button
              type="button"
              onClick={() => setRenameModal((p) => ({ ...p, open: false }))}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              İptal
            </button>
            <button
              type="submit"
              form="rename-entity-form"
              className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Kaydet
            </button>
          </>
        }
      >
        <form
          id="rename-entity-form"
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = renameModal.value.trim();
            if (!trimmed) {
              showToast('İsim boş olamaz.', 'error');
              return;
            }
            if (renameModal.type === 'school') {
              void renameSchool(renameModal.id, trimmed);
            } else {
              void renameClass(renameModal.id, trimmed);
            }
            setRenameModal((p) => ({ ...p, open: false }));
            showToast('İsim güncellendi.', 'success');
          }}
        >
          <input
            type="text"
            value={renameModal.value}
            onChange={(e) => setRenameModal((p) => ({ ...p, value: e.target.value }))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </form>
      </Modal>
    </div>
  );
};
