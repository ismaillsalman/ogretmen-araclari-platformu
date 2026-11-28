import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart,
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Title,
  Tooltip,
  Filler,
} from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';
import { FileText, FileType2, Play, Printer } from 'lucide-react';
import { incrementStat } from '../../../core/db/syncService';
import { useToast } from '../../../core/ui/ToastProvider';
import {
  computeExamAnalysis,
  type ExamQuestionInput,
  type ExamStudentInput,
} from '../services/examCalculations';
import { exportAnalysisToDocx, exportAnalysisToPdf } from '../services/examExports';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Title,
  Tooltip,
  Filler,
  ChartDataLabels
);

interface AnalysisReportTabProps {
  schoolName: string;
  educationYear: string;
  className: string;
  courseName: string;
  term: string;
  examNo: string;
  teacherName: string;
  managerName: string;
  singleSignMode: boolean;
  questions: ExamQuestionInput[];
  students: ExamStudentInput[];
}

export const AnalysisReportTab: React.FC<AnalysisReportTabProps> = ({
  schoolName,
  educationYear,
  className,
  courseName,
  term,
  examNo,
  teacherName,
  managerName,
  singleSignMode,
  questions,
  students,
}) => {
  const { showToast } = useToast();
  const [header1, setHeader1] = useState(`${educationYear} Eğitim Öğretim Yılı ${schoolName}`);
  const [header2, setHeader2] = useState(
    `${className} Sınıfı ${courseName} Dersi ${term} ${examNo} Sınav Analiz Raporu`
  );
  const [teacherSign, setTeacherSign] = useState(teacherName);
  const [managerSign, setManagerSign] = useState(managerName);

  useEffect(() => {
    setHeader1(`${educationYear} Eğitim Öğretim Yılı ${schoolName}`.trim());
    setHeader2(
      `${className} Sınıfı ${courseName} Dersi ${term} ${examNo} Sınav Analiz Raporu`.trim()
    );
    setTeacherSign(teacherName);
    setManagerSign(managerName);
  }, [educationYear, schoolName, className, courseName, term, examNo, teacherName, managerName]);

  const summary = useMemo(
    () => computeExamAnalysis(students, questions, courseName),
    [students, questions, courseName]
  );

  const barCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lineCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const chart1Instance = useRef<Chart | null>(null);
  const chart2Instance = useRef<Chart | null>(null);

  useEffect(() => {
    if (summary.attendingCount === 0) return;

    if (chart1Instance.current) chart1Instance.current.destroy();
    if (chart2Instance.current) chart2Instance.current.destroy();

    if (barCanvasRef.current) {
      chart1Instance.current = new Chart(barCanvasRef.current, {
        type: 'bar',
        data: {
          labels: summary.distributionBuckets.labels,
          datasets: [
            {
              label: 'Öğrenci Sayısı',
              data: summary.distributionBuckets.counts,
              backgroundColor: summary.distributionBuckets.colors,
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          plugins: {
            title: { display: true, text: 'Puan Dağılım Grafiği', font: { size: 15 } },
            legend: { display: false },
            datalabels: {
              color: '#111827',
              anchor: 'end',
              align: 'top',
              formatter: (v) => Math.round(Number(v)),
              font: { weight: 'bold' },
            },
          },
          scales: {
            y: { beginAtZero: true, ticks: { stepSize: 1 } },
          },
        },
      });
    }

    if (lineCanvasRef.current) {
      chart2Instance.current = new Chart(lineCanvasRef.current, {
        type: 'line',
        data: {
          labels: summary.questionStats.map((q) => `S${q.questionIndex + 1}`),
          datasets: [
            {
              label: 'Başarı %',
              data: summary.questionStats.map((q) => Number(q.percentage.toFixed(1))),
              borderColor: '#7c3aed',
              backgroundColor: 'rgba(124, 58, 237, 0.12)',
              fill: true,
              tension: 0.3,
              pointBackgroundColor: '#ffffff',
              pointBorderColor: '#7c3aed',
              pointRadius: 5,
            },
          ],
        },
        options: {
          responsive: true,
          plugins: {
            title: { display: true, text: 'Soru Bazlı Başarı Grafiği', font: { size: 15 } },
            legend: { display: false },
            datalabels: {
              align: 'top',
              backgroundColor: '#ffffff',
              borderRadius: 4,
              color: '#7c3aed',
              font: { weight: 'bold' },
              formatter: (v) => `%${Number(v).toFixed(0)}`,
            },
          },
          scales: {
            y: { beginAtZero: true, max: 100 },
          },
        },
      });
    }

    return () => {
      chart1Instance.current?.destroy();
      chart2Instance.current?.destroy();
    };
  }, [summary]);

  const handlePdf = async () => {
    if (students.length === 0) {
      showToast('Önce öğrenci ve puan girişi yapınız.', 'error');
      return;
    }
    await incrementStat('uygulama1', 'count_pdf_analysis');
    await exportAnalysisToPdf({
      header1,
      header2,
      teacherSign,
      managerSign,
      singleSignMode,
      filename: `${className} ${courseName} ${term} ${examNo}_Analiz.pdf`.trim(),
      summary,
      questions,
      students,
      chart1DataUrl: barCanvasRef.current?.toDataURL('image/png') || null,
      chart2DataUrl: lineCanvasRef.current?.toDataURL('image/png') || null,
    });
    showToast('PDF raporu indirildi.', 'success');
  };

  const handleDocx = async () => {
    if (students.length === 0) {
      showToast('Önce öğrenci ve puan girişi yapınız.', 'error');
      return;
    }
    await incrementStat('uygulama1', 'count_word_analysis');
    await exportAnalysisToDocx({
      header1,
      header2,
      teacherSign,
      managerSign,
      singleSignMode,
      filename: `${className} ${courseName} ${term} ${examNo}_Analizi.docx`.trim(),
      summary,
      questions,
      students,
      chart1DataUrl: barCanvasRef.current?.toDataURL('image/png') || null,
      chart2DataUrl: lineCanvasRef.current?.toDataURL('image/png') || null,
    });
    showToast('Word (.docx) raporu indirildi.', 'success');
  };

  const handlePrint = async () => {
    await incrementStat('uygulama1', 'count_print_analysis');
    window.print();
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-700">
            <Play className="h-3.5 w-3.5" /> Canlı Analiz (Baraj: {summary.passThreshold})
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handlePdf()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <FileText className="h-3.5 w-3.5" /> PDF İndir
          </button>
          <button
            type="button"
            onClick={() => void handleDocx()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <FileType2 className="h-3.5 w-3.5" /> Word İndir (.docx)
          </button>
          <button
            type="button"
            onClick={() => void handlePrint()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
          >
            <Printer className="h-3.5 w-3.5" /> Yazdır
          </button>
        </div>
      </div>

      {/* Düzenlenebilir Başlıklar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2 text-center print-card">
        <input
          type="text"
          value={header1}
          onChange={(e) => setHeader1(e.target.value)}
          className="w-full text-center text-sm font-bold text-slate-900 outline-none focus:bg-slate-50"
        />
        <input
          type="text"
          value={header2}
          onChange={(e) => setHeader2(e.target.value)}
          className="w-full text-center text-xs font-semibold text-slate-600 outline-none focus:bg-slate-50"
        />
      </div>

      {students.length === 0 ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
          Veri yok: Lütfen önce öğrenci ekleyin ve puanları girin.
        </div>
      ) : summary.attendingCount === 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-800">
          Tüm öğrenciler &apos;Girmedi&apos; olarak işaretlenmiş.
        </div>
      ) : (
        <>
          {/* İstatistik Kartları */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Sınav Katılımı</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {summary.attendingCount} / {summary.totalStudents}
              </div>
              <div className="text-xs text-slate-400">Katılmayan: {summary.absentCount}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Sınıf Ortalaması</div>
              <div className="mt-1 text-2xl font-bold text-violet-700">
                {summary.averageScore.toFixed(2)}
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full ${
                    summary.averagePercentage >= summary.passThreshold
                      ? 'bg-violet-600'
                      : 'bg-red-500'
                  }`}
                  style={{ width: `${Math.min(100, summary.averagePercentage)}%` }}
                />
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">
                Başarı (Baraj: {summary.passThreshold})
              </div>
              <div className="mt-1 text-2xl font-bold text-emerald-700">
                %{summary.successPercentage.toFixed(1)}
              </div>
              <div className="text-xs text-slate-500">{summary.successCount} Öğrenci Başarılı</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500">Puan Aralığı</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {summary.minScore} – {summary.maxScore}
              </div>
              <div className="text-xs text-slate-400">Min – Max (Toplam: {summary.maxTotalScore})</div>
            </div>
          </div>

          {/* Kazanım Analiz Tablosu */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs print-card">
            <h3 className="mb-3 text-sm font-bold text-violet-800">Kazanım Detayları</h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="border border-slate-200 px-3 py-2 w-14">Soru</th>
                    <th className="border border-slate-200 px-3 py-2 text-left">Kazanım</th>
                    <th className="border border-slate-200 px-3 py-2 w-16">Max</th>
                    <th className="border border-slate-200 px-3 py-2 w-20">Ort.</th>
                    <th className="border border-slate-200 px-3 py-2 w-24">Başarı %</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.questionStats
                    .filter((q) => q.maxScore > 0)
                    .map((q) => (
                      <tr key={q.questionIndex}>
                        <td className="border border-slate-200 px-3 py-1.5 text-center font-bold">
                          {q.questionIndex + 1}
                        </td>
                        <td className="border border-slate-200 px-3 py-1.5">
                          {q.outcomeText || '-'}
                        </td>
                        <td className="border border-slate-200 px-3 py-1.5 text-center">
                          {q.maxScore}
                        </td>
                        <td className="border border-slate-200 px-3 py-1.5 text-center">
                          {q.average.toFixed(2)}
                        </td>
                        <td
                          className={`border border-slate-200 px-3 py-1.5 text-center font-bold ${
                            q.percentage >= summary.passThreshold
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          %{q.percentage.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Grafikler */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs print-card">
              <canvas ref={barCanvasRef} />
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs print-card">
              <canvas ref={lineCanvasRef} />
            </div>
          </div>

          {/* Öğrenci Sonuç Listesi */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs print-card">
            <h3 className="mb-3 text-sm font-bold text-violet-800">Öğrenci Sonuç Listesi</h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="border border-slate-200 px-2 py-2">No</th>
                    <th className="border border-slate-200 px-3 py-2 text-left">Ad Soyad</th>
                    {questions.map((q) => (
                      <th key={q.questionIndex} className="border border-slate-200 px-2 py-2">
                        S{q.questionIndex + 1}
                      </th>
                    ))}
                    <th className="border border-slate-200 px-2 py-2">Toplam</th>
                    <th className="border border-slate-200 px-2 py-2">Durum</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => {
                    const pct =
                      summary.maxTotalScore > 0 ? (s.totalScore / summary.maxTotalScore) * 100 : 0;
                    const isSuccess = pct >= summary.passThreshold;
                    return (
                      <tr
                        key={s.studentId}
                        className={s.isAbsent ? 'bg-slate-50 text-slate-400' : ''}
                      >
                        <td className="border border-slate-200 px-2 py-1.5 text-center">
                          {s.studentNo}
                        </td>
                        <td className="border border-slate-200 px-3 py-1.5 font-medium">
                          {s.fullName}
                        </td>
                        {questions.map((q) => (
                          <td
                            key={q.questionIndex}
                            className="border border-slate-200 px-2 py-1.5 text-center"
                          >
                            {s.isAbsent ? '-' : s.scores[q.questionIndex] ?? 0}
                          </td>
                        ))}
                        <td className="border border-slate-200 px-2 py-1.5 text-center font-bold">
                          {s.isAbsent ? '-' : s.totalScore}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-center font-bold">
                          {s.isAbsent ? (
                            <span className="text-amber-600">GİRMEDİ</span>
                          ) : isSuccess ? (
                            <span className="text-emerald-700">BAŞARILI</span>
                          ) : (
                            <span className="text-red-600">BAŞARISIZ</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* İmza Satırı */}
          <div className="flex justify-around pt-6 text-center text-xs">
            {!singleSignMode && (
              <div className="w-48">
                <input
                  type="text"
                  value={teacherSign}
                  onChange={(e) => setTeacherSign(e.target.value)}
                  className="w-full text-center font-bold outline-none"
                />
                <div className="mt-1 border-t border-slate-800 pt-1">Ders Öğretmeni</div>
              </div>
            )}
            <div className="w-48">
              <input
                type="text"
                value={singleSignMode ? teacherSign : managerSign}
                onChange={(e) =>
                  singleSignMode ? setTeacherSign(e.target.value) : setManagerSign(e.target.value)
                }
                className="w-full text-center font-bold outline-none"
              />
              <div className="mt-1 border-t border-slate-800 pt-1">
                {singleSignMode ? 'Ders Öğretmeni' : 'Okul Müdürü'}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
