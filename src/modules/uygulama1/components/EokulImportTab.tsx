import React, { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, Merge, Plus, Save, Trash2 } from 'lucide-react';
import type { UploadFormat } from '../../../core/db/types';
import { useToast } from '../../../core/ui/ToastProvider';
import {
  UPLOAD_FORMATS,
  getHeadersForFormat,
  matrixToGridRows,
  mergeSplitGridRows,
  parseExamExcelBuffer,
  processComplexHtmlToGrid,
  processPlainTextToGrid,
  processSimpleHtmlToGrid,
  type GridPasteRow,
} from '../services/eokulParser';

interface EokulImportTabProps {
  initialFormat: UploadFormat;
  targetLabel?: string;
  onSaveToClass: (
    rows: Array<{ studentNo: string; fullName: string; rawScores: Record<string, string> }>,
    headers: string[],
    format: UploadFormat
  ) => Promise<number>;
  onClearClassStudents: () => Promise<void>;
  onAfterSave?: () => void;
}

function createEmptyGridRows(count: number, colCount: number): GridPasteRow[] {
  return Array.from({ length: count }, () => ({
    studentNo: '',
    fullName: '',
    values: new Array<string>(colCount).fill(''),
  }));
}

export const EokulImportTab: React.FC<EokulImportTabProps> = ({
  initialFormat,
  targetLabel,
  onSaveToClass,
  onClearClassStudents,
  onAfterSave,
}) => {
  const { showToast } = useToast();
  const [format, setFormat] = useState<UploadFormat>(initialFormat);
  const headers = getHeadersForFormat(format);
  const [gridRows, setGridRows] = useState<GridPasteRow[]>(() =>
    createEmptyGridRows(15, getHeadersForFormat(initialFormat).length)
  );
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFormat(initialFormat);
    const nextCols = getHeadersForFormat(initialFormat).length;
    setGridRows((prev) =>
      prev.map((row) => ({
        ...row,
        values: Array.from({ length: nextCols }, (_, i) => row.values[i] ?? ''),
      }))
    );
  }, [initialFormat]);

  const handleFormatChange = (nextFormat: UploadFormat) => {
    setFormat(nextFormat);
    const nextCols = getHeadersForFormat(nextFormat).length;
    setGridRows(createEmptyGridRows(15, nextCols));
  };

  const applyMatrix = (matrix: string[][]) => {
    const parsed = matrixToGridRows(matrix, headers.length);
    if (parsed.length === 0) {
      showToast('Yapıştırılan veya yüklenen veride uygun tablo bulunamadı.', 'error');
      return;
    }
    setGridRows([...parsed, ...createEmptyGridRows(5, headers.length)]);
    showToast(`${parsed.length} satır tabloya yerleştirildi.`, 'success');
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTableElement>) => {
    const html = e.clipboardData.getData('text/html');
    const text = e.clipboardData.getData('text');
    const hasHtmlTable = Boolean(html && /<table[\s>]|<tr[\s>]/i.test(html));
    const hasTabularText = /[\t\r\n]/.test(text);
    if (!hasHtmlTable && !hasTabularText) {
      return;
    }

    e.preventDefault();
    let matrix: string[][] = [];

    if (hasHtmlTable) {
      if (format === 'tr_ing_lise' || format === 'tr_ing_orta') {
        matrix = processComplexHtmlToGrid(html);
      } else {
        matrix = processSimpleHtmlToGrid(html);
      }
    } else {
      matrix = processPlainTextToGrid(text);
    }
    applyMatrix(matrix);
  };

  const handleExcelFile = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const matrix = await parseExamExcelBuffer(buf, format);
      applyMatrix(matrix);
    } catch {
      showToast('Excel (.xlsx) dosyası okunamadı. Lütfen geçerli bir .xlsx dosyası seçin.', 'error');
    }
  };

  const handleOrganizeRows = () => {
    const nonEmpty = gridRows.filter(
      (r) => r.studentNo.trim() || r.fullName.trim() || r.values.some((v) => v.trim())
    );
    if (nonEmpty.length < 2) {
      showToast('Birleştirilecek uygun satır bulunamadı.', 'info');
      return;
    }
    const { rows, mergeCount } = mergeSplitGridRows(nonEmpty, headers.length);
    setGridRows([...rows, ...createEmptyGridRows(5, headers.length)]);
    showToast(`${mergeCount} çift satır birleştirildi.`, 'success');
  };

  const handleSave = async () => {
    const validRows = gridRows
      .filter((r) => r.fullName.trim())
      .map((r) => {
        const rawScores: Record<string, string> = {};
        headers.forEach((h, idx) => {
          const val = r.values[idx]?.trim();
          if (val) rawScores[h] = val;
        });
        return {
          studentNo: r.studentNo.trim(),
          fullName: r.fullName.trim(),
          rawScores,
        };
      });

    if (validRows.length === 0) {
      showToast('Kaydedilecek geçerli öğrenci (en az Ad Soyad) bulunamadı.', 'error');
      return;
    }

    const added = await onSaveToClass(validRows, headers, format);
    showToast(`${validRows.length} öğrenci işlendi (${added} yeni eklendi).`, 'success');
    onAfterSave?.();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-violet-800">
              e-Okul Öğrenci Listesi & Not Aktarımı
            </h2>
            {targetLabel && (
              <p className="mt-0.5 text-xs font-medium text-slate-500">
                Hedef Sınıf: <span className="font-semibold text-slate-700">{targetLabel}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setGridRows((p) => [...p, ...createEmptyGridRows(5, headers.length)])}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" /> +5 Satır Ekle
          </button>
        </div>

        {/* Format Seçici */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="mb-2 text-center text-xs font-bold text-violet-700">
            Listeyi Yapıştırmadan Önce E-Okul Liste Türünü Seçiniz
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {UPLOAD_FORMATS.map((opt) => (
              <label
                key={opt.value}
                className={`cursor-pointer rounded-xl border p-2.5 text-center transition ${
                  format === opt.value
                    ? 'border-violet-500 bg-violet-50 text-violet-900 shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="exam-upload-format"
                  value={opt.value}
                  checked={format === opt.value}
                  onChange={() => handleFormatChange(opt.value)}
                  className="sr-only"
                />
                <div className="text-xs font-bold">{opt.label}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">{opt.subtitle}</div>
              </label>
            ))}
          </div>
        </div>

        {/* Aksiyon Çubuğu */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOrganizeRows}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <Merge className="h-3.5 w-3.5" /> Listeyi Düzenle (Kaymış Satırlar)
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleExcelFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel (.xlsx) Yükle
          </button>

          <button
            type="button"
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
          >
            <Save className="h-3.5 w-3.5" /> Listeyi ve Tüm Notları Kaydet
          </button>

          <div className="ml-auto flex gap-2">
            <button
              type="button"
              onClick={() => setGridRows(createEmptyGridRows(15, headers.length))}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Tabloyu Temizle
            </button>
            <button
              type="button"
              onClick={async () => {
                if (window.confirm('Aktif sınıftaki tüm öğrenci kayıtları silinecek. Onaylıyor musunuz?')) {
                  await onClearClassStudents();
                  showToast('Sınıf listesi temizlendi.', 'info');
                }
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" /> Sınıf Kayıtlarını Sil
            </button>
          </div>
        </div>

        {/* Yapıştırma ve Sürükle-Bırak Alanı */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void handleExcelFile(f);
          }}
          className={`relative max-h-[380px] overflow-auto rounded-xl border-2 border-dashed ${
            dragActive ? 'border-violet-500 bg-violet-50/40' : 'border-slate-300'
          }`}
        >
          <table className="w-full min-w-[640px] border-collapse text-xs" onPaste={handlePaste}>
            <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
              <tr>
                <th className="border border-slate-200 px-2 py-2 w-10">#</th>
                <th className="border border-slate-200 px-2 py-2 w-24">Okul No</th>
                <th className="border border-slate-200 px-2 py-2 min-w-[180px] text-left">
                  Adı Soyadı
                </th>
                {headers.map((h) => (
                  <th key={h} className="border border-slate-200 px-2 py-2 min-w-[75px]">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {gridRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50">
                  <td className="border border-slate-200 text-center text-slate-400">{rIdx + 1}</td>
                  <td className="border border-slate-200 p-0">
                    <input
                      type="text"
                      value={row.studentNo}
                      onChange={(e) => {
                        const val = e.target.value;
                        setGridRows((prev) =>
                          prev.map((r, i) => (i === rIdx ? { ...r, studentNo: val } : r))
                        );
                      }}
                      placeholder={rIdx === 0 ? 'Yapıştır...' : ''}
                      className="w-full bg-transparent px-2 py-1.5 text-center outline-none focus:bg-violet-50"
                    />
                  </td>
                  <td className="border border-slate-200 p-0">
                    <input
                      type="text"
                      value={row.fullName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setGridRows((prev) =>
                          prev.map((r, i) => (i === rIdx ? { ...r, fullName: val } : r))
                        );
                      }}
                      className="w-full bg-transparent px-2 py-1.5 outline-none focus:bg-violet-50"
                    />
                  </td>
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="border border-slate-200 p-0">
                      <input
                        type="text"
                        value={row.values[cIdx] ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setGridRows((prev) =>
                            prev.map((r, i) => {
                              if (i !== rIdx) return r;
                              const nextVals = r.values.slice();
                              nextVals[cIdx] = val;
                              return { ...r, values: nextVals };
                            })
                          );
                        }}
                        className="w-full bg-transparent px-1.5 py-1.5 text-center outline-none focus:bg-violet-50"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-slate-400">
          İpucu: e-Okul not listesini kopyalayıp yukarıdaki tablodaki herhangi bir hücreye{' '}
          <kbd className="rounded border px-1">Ctrl+V</kbd> ile yapıştırabilir veya `.xlsx` dosyasını
          sürükleyip bırakabilirsiniz.
        </p>
      </div>
    </div>
  );
};
