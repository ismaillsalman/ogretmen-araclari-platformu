import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { Modal } from '../../../core/ui/Modal';
import { useToast } from '../../../core/ui/ToastProvider';

interface OutcomeManagerModalProps {
  open: boolean;
  onClose: () => void;
  outcomePools: Record<string, string[]>;
  onSaveCourse: (courseName: string, outcomes: string[]) => Promise<void>;
  onDeleteCourse: (courseName: string) => Promise<void>;
}

export const OutcomeManagerModal: React.FC<OutcomeManagerModalProps> = ({
  open,
  onClose,
  outcomePools,
  onSaveCourse,
  onDeleteCourse,
}) => {
  const { showToast } = useToast();
  const courses = useMemo(
    () => Object.keys(outcomePools).sort((a, b) => a.localeCompare(b, 'tr-TR')),
    [outcomePools]
  );
  const [selectedCourse, setSelectedCourse] = useState('');
  const [newCourseName, setNewCourseName] = useState('');
  const [editorText, setEditorText] = useState('');

  useEffect(() => {
    if (!open) return;
    if (!selectedCourse || !outcomePools[selectedCourse]) {
      const first = courses[0] || '';
      setSelectedCourse(first);
      setEditorText((outcomePools[first] || []).join('\n'));
    } else {
      setEditorText((outcomePools[selectedCourse] || []).join('\n'));
    }
  }, [open, outcomePools, selectedCourse, courses]);

  const handleCourseChange = (name: string) => {
    setSelectedCourse(name);
    setEditorText((outcomePools[name] || []).join('\n'));
  };

  const handleAddCourse = async () => {
    const clean = newCourseName.trim();
    if (!clean) {
      showToast('Lütfen yeni bir ders ismi giriniz.', 'error');
      return;
    }
    if (outcomePools[clean]) {
      showToast('Bu isimde bir ders zaten havuzda mevcut.', 'error');
      return;
    }
    await onSaveCourse(clean, []);
    setNewCourseName('');
    setSelectedCourse(clean);
    setEditorText('');
    showToast(`"${clean}" dersi havuza eklendi.`, 'success');
  };

  const handleDeleteCourse = async () => {
    if (!selectedCourse) return;
    if (!window.confirm(`"${selectedCourse}" dersini ve tüm kazanımlarını silmek istiyor musunuz?`)) {
      return;
    }
    await onDeleteCourse(selectedCourse);
    setSelectedCourse('');
    showToast('Ders havuzdan kaldırıldı.', 'info');
  };

  const handleSaveContent = async () => {
    if (!selectedCourse) {
      showToast('Lütfen önce bir ders seçin.', 'error');
      return;
    }
    const lines = editorText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    await onSaveCourse(selectedCourse, lines);
    showToast(`${selectedCourse} için ${lines.length} kazanım kaydedildi.`, 'success');
  };

  const lineCount = editorText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean).length;

  return (
    <Modal open={open} title="Kazanım Havuzunu Yönet" onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[200px]">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mevcut Dersler
              </label>
              <select
                value={selectedCourse}
                onChange={(e) => handleCourseChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-violet-500"
              >
                {courses.length === 0 && <option value="">-- Ders Yok --</option>}
                {courses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={!selectedCourse}
              onClick={() => void handleDeleteCourse()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" /> Dersi Sil
            </button>
          </div>

          <div className="flex gap-2 border-t border-dashed border-slate-300 pt-3">
            <input
              type="text"
              value={newCourseName}
              onChange={(e) => setNewCourseName(e.target.value)}
              placeholder="Yeni ders adı girin (Örn: Fen Bilimleri)"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-violet-500"
            />
            <button
              type="button"
              onClick={() => void handleAddCourse()}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" /> Ders Ekle
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Kazanımlar <span className="font-normal text-slate-400">(Her satır bir kazanım)</span>
            </span>
            <button
              type="button"
              onClick={() => void handleSaveContent()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
            >
              <Save className="h-3.5 w-3.5" /> Kaydet
            </button>
          </div>
          <textarea
            rows={10}
            value={editorText}
            onChange={(e) => setEditorText(e.target.value)}
            placeholder="Her satıra bir kazanım yazın..."
            className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs leading-relaxed outline-none focus:border-violet-500"
          />
          <div className="text-right text-[11px] text-slate-400">{lineCount} kazanım</div>
        </div>
      </div>
    </Modal>
  );
};
