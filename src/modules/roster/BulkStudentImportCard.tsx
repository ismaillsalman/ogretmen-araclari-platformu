import React, { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, FileText, Sparkles, Upload } from 'lucide-react';
import { useToast } from '../../core/ui/ToastProvider';
import { decodeCsvBuffer, parseStudentLines } from '../../core/utils/studentParser';

interface BulkStudentImportCardProps {
  targetLabel: string;
  existingStudentNos: string[];
  onBulkImport: (
    rows: Array<{ studentNo: string; fullName: string }>,
    mode: 'append' | 'replace'
  ) => Promise<number>;
}

const SAMPLE_BULK_TEXT = `104\tAyşe Yılmaz
108\tMehmet Kaya
112\tZeynep Şahin
115\tEmirhan Çelik`;

export const BulkStudentImportCard: React.FC<BulkStudentImportCardProps> = ({
  targetLabel,
  existingStudentNos,
  onBulkImport,
}) => {
  const { showToast } = useToast();
  const [rawText, setRawText] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsed = useMemo(
    () => parseStudentLines(rawText, existingStudentNos),
    [rawText, existingStudentNos]
  );

  const appendableRows = useMemo(
    () =>
      parsed.rows
        .filter((r) => r.status === 'valid')
        .map((r) => ({ studentNo: r.studentNo, fullName: r.fullName })),
    [parsed.rows]
  );

  const replaceableRows = useMemo(
    () =>
      parsed.rows
        .filter((r) => r.status !== 'error' && !r.dupBatch)
        .map((r) => ({ studentNo: r.studentNo, fullName: r.fullName })),
    [parsed.rows]
  );

  const handleFileUpload = async (file: File) => {
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.xlsx')) {
        const buf = await file.arrayBuffer();
        const { importStudentsFromXlsxBuffer } = await import(
          '../uygulama2/services/maarifExcel'
        );
        const res = await importStudentsFromXlsxBuffer(buf, existingStudentNos, 0);
        const lines = res.rows.map((r) =>
          r.studentNo ? `${r.studentNo}\t${r.fullName}` : r.fullName
        );
        setRawText(lines.join('\n'));
        showToast(`${res.rows.length} satır Excel dosyasından okundu.`, 'success');
      } else {
        const buf = await file.arrayBuffer();
        const decoded = decodeCsvBuffer(buf);
        setRawText(decoded);
        showToast('Metin/CSV dosyası okundu.', 'success');
      }
    } catch {
      showToast('Dosya okunamadı. Lütfen geçerli bir .csv, .txt veya .xlsx dosyası seçin.', 'error');
    }
  };

  const handleAppend = async () => {
    if (appendableRows.length === 0) return;
    setBusy(true);
    try {
      const count = await onBulkImport(appendableRows, 'append');
      setRawText('');
      showToast(`${count} yeni öğrenci sınıfa eklendi.`, 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleReplace = async () => {
    if (replaceableRows.length === 0) return;
    if (
      !window.confirm(
        `Sınıftaki mevcut tüm öğrenciler silinip yerine listedeki ${replaceableRows.length} öğrenci kaydedilecek. Onaylıyor musunuz?`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const count = await onBulkImport(replaceableRows, 'replace');
      setRawText('');
      showToast(`Sınıf listesi ${count} öğrenci ile değiştirildi.`, 'success');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-indigo-800">
            Toplu Öğrenci Aktarımı (Metin, CSV veya Excel)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Hedef Sınıf: <span className="font-semibold text-slate-700">{targetLabel}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRawText(SAMPLE_BULK_TEXT)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Örnek Veri Doldur
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt,.xlsx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileUpload(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Dosya Seç (.csv / .txt / .xlsx)
          </button>
        </div>
      </div>

      <textarea
        rows={6}
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
        placeholder="Her satıra bir öğrenci gelecek şekilde yapıştırın (ör. 104  Ayşe Yılmaz veya 104;Ayşe Yılmaz)..."
        className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs outline-none focus:border-indigo-500"
      />

      {parsed.rows.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
              Toplam: {parsed.summary.total}
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
              Geçerli: {parsed.summary.valid}
            </span>
            <span className="rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-700">
              Tekrar: {parsed.summary.duplicate}
            </span>
            <span className="rounded-full bg-red-50 px-2.5 py-1 font-semibold text-red-700">
              Hatalı: {parsed.summary.error}
            </span>
            {parsed.skippedHeader && (
              <span className="text-[11px] text-slate-400">(Başlık satırı otomatik atlandı)</span>
            )}
          </div>

          <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-2.5 py-1.5 w-12">Satır</th>
                  <th className="px-2.5 py-1.5 w-24">No</th>
                  <th className="px-2.5 py-1.5">Adı Soyadı</th>
                  <th className="px-2.5 py-1.5">Durum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parsed.rows.slice(0, 50).map((row) => (
                  <tr key={row.lineNumber}>
                    <td className="px-2.5 py-1 text-slate-400">{row.lineNumber}</td>
                    <td className="px-2.5 py-1 font-medium">{row.studentNo || '-'}</td>
                    <td className="px-2.5 py-1">{row.fullName || '-'}</td>
                    <td className="px-2.5 py-1">
                      {row.status === 'valid' ? (
                        <span className="font-semibold text-emerald-700">Geçerli</span>
                      ) : row.status === 'duplicate' ? (
                        <span className="font-semibold text-amber-700">
                          {row.messages.join(', ')}
                        </span>
                      ) : (
                        <span className="font-semibold text-red-600">{row.messages.join(', ')}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy || appendableRows.length === 0}
          onClick={() => void handleAppend()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
        >
          <Upload className="h-3.5 w-3.5" /> Seçili Sınıfa Ekle ({appendableRows.length})
        </button>
        <button
          type="button"
          disabled={busy || replaceableRows.length === 0}
          onClick={() => void handleReplace()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40"
        >
          <FileText className="h-3.5 w-3.5" /> Mevcut Listeyi Değiştir ({replaceableRows.length})
        </button>
      </div>
    </div>
  );
};
