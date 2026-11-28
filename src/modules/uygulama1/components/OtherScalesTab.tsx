import React, { useEffect, useMemo, useState } from 'react';
import { FileType2, Pencil, Printer, RefreshCw, Shuffle } from 'lucide-react';
import type { ExamRubricFormRecord, RubricFormType } from '../../../core/db/types';
import { incrementStat } from '../../../core/db/syncService';
import { Modal } from '../../../core/ui/Modal';
import { useToast } from '../../../core/ui/ToastProvider';
import {
  LISTENING_SPEAKING_CRITERIA,
  PARTICIPATION_CRITERIA_GROUPS,
  PERFORMANCE_MODES,
  PROJECT_GROUPS,
  distributeRubricCriteriaScores,
} from '../services/examCalculations';
import { exportScaleFormToDocx } from '../services/examExports';
import type { JoinedExamStudent } from '../store/useExamStore';

interface OtherScalesTabProps {
  classId: string;
  schoolName: string;
  educationYear: string;
  className: string;
  courseName: string;
  term: string;
  teacherName: string;
  managerName: string;
  singleSignMode: boolean;
  importedHeaders: string[];
  students: JoinedExamStudent[];
  loadRubricForm: (formType: RubricFormType) => Promise<ExamRubricFormRecord | null>;
  saveRubricForm: (
    record: Omit<ExamRubricFormRecord, 'id' | 'classId' | 'updatedAt'>
  ) => Promise<void>;
}

function getDefaultCriteriaFor(formType: RubricFormType, mode: string): string[] {
  if (formType === 'participation') {
    return PARTICIPATION_CRITERIA_GROUPS.flatMap((g) => g.items);
  }
  if (formType === 'performance_high') {
    const resolved = mode === 'mode7' ? 'mode7' : 'mode5';
    return PERFORMANCE_MODES[resolved].headers;
  }
  if (formType === 'project') {
    return PROJECT_GROUPS.flatMap((g) => g.items);
  }
  const resolved = mode === 'speaking' ? 'speaking' : 'listening';
  return LISTENING_SPEAKING_CRITERIA[resolved];
}

const SCALE_SUBTABS: Array<{ id: RubricFormType; label: string }> = [
  { id: 'participation', label: 'Ders İçi Katılım (Ortaokul)' },
  { id: 'performance_high', label: 'Performans Ölçeği (Lise)' },
  { id: 'project', label: 'Proje Değerlendirme' },
  { id: 'listening', label: 'Dinleme / Konuşma' },
];

export const OtherScalesTab: React.FC<OtherScalesTabProps> = ({
  classId,
  schoolName,
  educationYear,
  className,
  courseName,
  term,
  teacherName,
  managerName,
  singleSignMode,
  importedHeaders,
  students,
  loadRubricForm,
  saveRubricForm,
}) => {
  const { showToast } = useToast();
  const [formType, setFormType] = useState<RubricFormType>('participation');
  const [perfMode, setPerfMode] = useState<'mode5' | 'mode7'>('mode5');
  const [listenMode, setListenMode] = useState<'listening' | 'speaking'>('listening');

  const [schoolYearTitle, setSchoolYearTitle] = useState('');
  const [courseInfoTitle, setCourseInfoTitle] = useState('');
  const [teacherSign, setTeacherSign] = useState(teacherName);
  const [managerSign, setManagerSign] = useState(managerName);

  const [criteriaHeaders, setCriteriaHeaders] = useState<string[]>([]);
  const [criteriaModalOpen, setCriteriaModalOpen] = useState(false);
  const [criteriaDrafts, setCriteriaDrafts] = useState<string[]>([]);
  const [scoresMap, setScoresMap] = useState<
    Record<string, { criteriaScores: number[]; totalScore: number }>
  >({});

  const config = useMemo(() => {
    if (formType === 'participation') {
      return {
        limits: new Array<number>(20).fill(5),
        defaultCriteria: PARTICIPATION_CRITERIA_GROUPS.flatMap((g) => g.items),
        groups: PARTICIPATION_CRITERIA_GROUPS.map((g, i) => ({
          title: g.group,
          colSpan: g.items.length,
          fill: i % 2 === 0 ? 'F3F4F6' : 'E5E7EB',
        })),
        weightedFloor: false,
        copyKeyword: 'ders et.',
        statKey: 'count_word_participation',
        printKey: 'count_print_participation',
        teacherRole: 'Ders Öğretmeni',
      };
    }
    if (formType === 'performance_high') {
      const m = PERFORMANCE_MODES[perfMode];
      return {
        limits: m.limits,
        defaultCriteria: m.headers,
        groups: [
          {
            title:
              perfMode === 'mode5'
                ? 'DERS İÇİ KATILIM / PERFORMANS (Her madde 20p)'
                : 'PERFORMANS GÖREVİ (6. madde 40p, diğerleri 10p)',
            colSpan: m.headers.length,
            fill: 'E0E7FF',
          },
        ],
        weightedFloor: true,
        copyKeyword: 'perf',
        statKey: 'count_word_performance',
        printKey: 'count_print_performance',
        teacherRole: 'Ders Öğretmeni',
      };
    }
    if (formType === 'project') {
      return {
        limits: new Array<number>(10).fill(10),
        defaultCriteria: PROJECT_GROUPS.flatMap((g) => g.items),
        groups: PROJECT_GROUPS.map((g) => ({
          title: g.group,
          colSpan: g.items.length,
          fill: g.fill,
        })),
        weightedFloor: false,
        copyKeyword: 'proje',
        statKey: 'count_word_project',
        printKey: 'count_print_project',
        teacherRole: 'Ders Öğretmeni',
      };
    }
    const lsItems = LISTENING_SPEAKING_CRITERIA[listenMode];
    return {
      limits: new Array<number>(10).fill(10),
      defaultCriteria: lsItems,
      groups: [
        {
          title: 'DEĞERLENDİRME ÖLÇÜTLERİ',
          colSpan: 10,
          fill: 'E0E7FF',
        },
      ],
      weightedFloor: false,
      copyKeyword: listenMode === 'speaking' ? 'konuşma' : 'dinleme',
      statKey: 'count_word_listening',
      printKey: 'count_print_listening',
      teacherRole: 'Türkçe Öğretmeni',
    };
  }, [formType, perfMode, listenMode]);

  const buildDefaultTitles = (overrideMode?: string) => {
    const sy = `${educationYear} EĞİTİM ÖĞRETİM YILI ${schoolName}`.trim().toLocaleUpperCase('tr-TR');
    let sub = '';
    if (formType === 'participation') {
      sub = `${className} SINIFI ${term} ${courseName} 1. DERS VE ETKİNLİKLERE KATILIM ÖLÇEĞİ`;
    } else if (formType === 'performance_high') {
      sub = `${className} SINIFI ${term} ${courseName} DERSİ PERFORMANS DEĞERLENDİRME ÖLÇEĞİ`;
    } else if (formType === 'project') {
      sub = `${className} SINIFI ${term} ${courseName} DERSİ PROJE DEĞERLENDİRME ÖLÇEĞİ`;
    } else {
      const effectiveListen = overrideMode ?? listenMode;
      const typeLabel = effectiveListen === 'speaking' ? 'KONUŞMA' : 'DİNLEME';
      const crs = courseName.toLocaleUpperCase('tr-TR').includes('TÜRKÇE')
        ? courseName
        : 'TÜRKÇE';
      sub = `${className} SINIFI ${term} ${crs} DERSİ ${typeLabel} BECERİSİ DEĞERLENDİRME ÖLÇEĞİ`;
    }
    return { sy, sub: sub.trim().toLocaleUpperCase('tr-TR') };
  };

  useEffect(() => {
    let active = true;
    (async () => {
      const saved = await loadRubricForm(formType);
      if (!active) return;

      let resolvedMode = 'default';
      if (formType === 'performance_high') {
        resolvedMode = saved?.mode === 'mode7' ? 'mode7' : 'mode5';
        setPerfMode(resolvedMode as 'mode5' | 'mode7');
      } else if (formType === 'listening') {
        resolvedMode = saved?.mode === 'speaking' ? 'speaking' : 'listening';
        setListenMode(resolvedMode as 'listening' | 'speaking');
      }

      const expectedCriteria = getDefaultCriteriaFor(formType, resolvedMode);
      const defaults = buildDefaultTitles(resolvedMode);

      if (saved) {
        setSchoolYearTitle(saved.headerMeta.schoolYearTitle || defaults.sy);
        setCourseInfoTitle(saved.headerMeta.courseInfoTitle || defaults.sub);
        setTeacherSign(saved.headerMeta.teacherSign ?? teacherName);
        setManagerSign(saved.headerMeta.managerSign ?? managerName);
        setCriteriaHeaders(
          saved.criteriaJson.length === expectedCriteria.length
            ? saved.criteriaJson
            : expectedCriteria
        );
        setScoresMap(saved.scoresJson || {});
      } else {
        setSchoolYearTitle(defaults.sy);
        setCourseInfoTitle(defaults.sub);
        setTeacherSign(teacherName);
        setManagerSign(managerName);
        setCriteriaHeaders(expectedCriteria);
        setScoresMap({});
      }
    })();
    return () => {
      active = false;
    };
  }, [formType, classId, loadRubricForm]); // eslint-disable-line react-hooks/exhaustive-deps

  const persistForm = async (
    nextScores = scoresMap,
    nextCriteria = criteriaHeaders,
    nextMode = formType === 'performance_high' ? perfMode : formType === 'listening' ? listenMode : 'default',
    nextHeaderMeta?: { sy?: string; sub?: string; teacherSign?: string; managerSign?: string }
  ) => {
    await saveRubricForm({
      formType,
      mode: nextMode,
      headerMeta: {
        schoolYearTitle: nextHeaderMeta?.sy ?? schoolYearTitle,
        courseInfoTitle: nextHeaderMeta?.sub ?? courseInfoTitle,
        teacherSign: nextHeaderMeta?.teacherSign ?? teacherSign,
        managerSign: nextHeaderMeta?.managerSign ?? managerSign,
      },
      criteriaJson: nextCriteria,
      scoresJson: nextScores,
    });
  };

  const handleModeToggle = async () => {
    const hasScores = Object.values(scoresMap).some(
      (entry) =>
        (entry?.totalScore || 0) > 0 || (entry?.criteriaScores || []).some((s) => s > 0)
    );
    if (
      hasScores &&
      !window.confirm(
        'Mod değiştirildiğinde bu ölçekteki mevcut puanlar sıfırlanacaktır. Devam etmek istiyor musunuz?'
      )
    ) {
      return;
    }
    if (formType === 'performance_high') {
      const next = perfMode === 'mode5' ? 'mode7' : 'mode5';
      const nextCriteria = PERFORMANCE_MODES[next].headers;
      setPerfMode(next);
      setCriteriaHeaders(nextCriteria);
      setScoresMap({});
      await persistForm({}, nextCriteria, next);
    } else if (formType === 'listening') {
      const next = listenMode === 'listening' ? 'speaking' : 'listening';
      const nextCriteria = LISTENING_SPEAKING_CRITERIA[next];
      const typeLabel = next === 'speaking' ? 'KONUŞMA' : 'DİNLEME';
      const crs = courseName.toLocaleUpperCase('tr-TR').includes('TÜRKÇE') ? courseName : 'TÜRKÇE';
      const nextSub = `${className} SINIFI ${term} ${crs} DERSİ ${typeLabel} BECERİSİ DEĞERLENDİRME ÖLÇEĞİ`.toLocaleUpperCase('tr-TR');
      setListenMode(next);
      setCriteriaHeaders(nextCriteria);
      setCourseInfoTitle(nextSub);
      setScoresMap({});
      await persistForm({}, nextCriteria, next, { sub: nextSub });
    }
  };

  const handleTotalChange = async (studentId: string, rawVal: string) => {
    const val = Math.max(0, Math.min(100, parseInt(rawVal, 10) || 0));
    const distributed = distributeRubricCriteriaScores(val, config.limits, config.weightedFloor);
    const nextMap = {
      ...scoresMap,
      [studentId]: { criteriaScores: distributed, totalScore: val },
    };
    setScoresMap(nextMap);
    await persistForm(nextMap);
  };

  const handleCriterionChange = async (studentId: string, critIdx: number, rawVal: string) => {
    const limit = config.limits[critIdx] ?? 10;
    const val = Math.max(0, Math.min(limit, parseInt(rawVal, 10) || 0));
    const current = scoresMap[studentId]?.criteriaScores || new Array<number>(config.limits.length).fill(0);
    const nextArr = current.slice();
    nextArr[critIdx] = val;
    const sum = nextArr.reduce((a, b) => a + b, 0);
    const nextMap = {
      ...scoresMap,
      [studentId]: { criteriaScores: nextArr, totalScore: sum },
    };
    setScoresMap(nextMap);
    await persistForm(nextMap);
  };

  const matchingCopyHeaders = importedHeaders.filter((h) =>
    h.toLocaleLowerCase('tr-TR').includes(config.copyKeyword)
  );

  const handleCopyColumn = async (headerName: string) => {
    const nextMap = { ...scoresMap };
    let count = 0;
    for (const st of students) {
      const raw = st.rawScores?.[headerName];
      if (raw !== undefined) {
        const clean = String(raw).trim();
        const val =
          clean === '' || clean.toLowerCase() === 'g' || clean === '-'
            ? 0
            : Math.max(0, Math.min(100, Math.round(parseFloat(clean.replace(',', '.')) || 0)));
        const distributed = distributeRubricCriteriaScores(val, config.limits, config.weightedFloor);
        nextMap[st.studentId] = { criteriaScores: distributed, totalScore: val };
        count++;
      }
    }
    setScoresMap(nextMap);
    await persistForm(nextMap);
    showToast(`${count} öğrencinin "${headerName}" notu kopyalandı ve dağıtıldı.`, 'success');
  };

  const handleDownloadDocx = async () => {
    if (students.length === 0) {
      showToast('Tabloda öğrenci yok.', 'error');
      return;
    }
    await incrementStat('uygulama1', config.statKey);
    const safeCls = className.replace(/ /g, '_');
    const safeCrs = courseName.replace(/ /g, '_');
    const filename =
      formType === 'participation'
        ? `${safeCls}_${safeCrs}_Ders_Et_Katilim_Olcegi.docx`
        : formType === 'performance_high'
          ? `${safeCls}_${safeCrs}_Performans_Olcegi.docx`
          : formType === 'project'
            ? `${safeCls}_${safeCrs}_Proje_Olcegi.docx`
            : `${safeCls}_Turkce_${listenMode === 'speaking' ? 'Konusma' : 'Dinleme'}_Olcegi.docx`;

    await exportScaleFormToDocx({
      mainTitle: schoolYearTitle,
      subTitle: courseInfoTitle,
      teacherSign,
      managerSign,
      teacherRoleLabel: config.teacherRole,
      singleSignMode,
      filename,
      groupHeaders: config.groups,
      criteriaHeaders,
      rows: students.map((s, idx) => {
        const entry = scoresMap[s.studentId];
        return {
          seq: idx + 1,
          studentNo: s.studentNo,
          fullName: s.fullName,
          scores: entry?.criteriaScores || new Array<number>(config.limits.length).fill(0),
          totalScore: entry?.totalScore || 0,
        };
      }),
    });
    showToast('Word (.docx) belgesi indirildi.', 'success');
  };

  return (
    <div className="space-y-4">
      {/* Alt Ölçek Sekmeleri */}
      <div className="no-print flex flex-wrap gap-2">
        {SCALE_SUBTABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFormType(t.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              formType === t.id
                ? 'bg-violet-600 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Araç Çubuğu */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {(formType === 'performance_high' || formType === 'listening') && (
            <button
              type="button"
              onClick={() => void handleModeToggle()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <Shuffle className="h-3.5 w-3.5" />
              {formType === 'performance_high'
                ? perfMode === 'mode5'
                  ? 'Performans Ödevi Moduna Geç (7 Kriter)'
                  : 'Ders İçi Katılım Moduna Geç (5 Kriter)'
                : listenMode === 'listening'
                  ? 'Konuşma Ölçeğine Geç'
                  : 'Dinleme Ölçeğine Dön'}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const d = buildDefaultTitles();
              setSchoolYearTitle(d.sy);
              setCourseInfoTitle(d.sub);
              setTeacherSign(teacherName);
              setManagerSign(managerName);
              void persistForm(scoresMap, criteriaHeaders, undefined, {
                sy: d.sy,
                sub: d.sub,
                teacherSign: teacherName,
                managerSign: managerName,
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Başlıkları Yenile
          </button>

          <button
            type="button"
            onClick={() => {
              setCriteriaDrafts(criteriaHeaders.slice());
              setCriteriaModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Pencil className="h-3.5 w-3.5" /> Kriterleri Düzenle
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleDownloadDocx()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <FileType2 className="h-3.5 w-3.5" /> Word İndir (.docx)
          </button>
          <button
            type="button"
            onClick={async () => {
              await incrementStat('uygulama1', config.printKey);
              window.print();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
          >
            <Printer className="h-3.5 w-3.5" /> Yazdır
          </button>
        </div>
      </div>

      {/* e-Okul Sütun Kopyalama */}
      {matchingCopyHeaders.length > 0 && (
        <div className="no-print flex flex-wrap items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5">
          <span className="text-xs font-bold text-violet-800">e-Okul Notlarından Aktar:</span>
          {matchingCopyHeaders.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => void handleCopyColumn(h)}
              className="rounded-lg border border-violet-300 bg-white px-2.5 py-1 text-xs font-semibold text-violet-800 hover:bg-violet-100"
            >
              {h} Puanlarını Kopyala
            </button>
          ))}
        </div>
      )}

      {/* Yazdırılabilir Ölçek Kartı */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs print-card">
        <div className="mb-4 space-y-1 text-center">
          <input
            type="text"
            value={schoolYearTitle}
            onChange={(e) => setSchoolYearTitle(e.target.value)}
            onBlur={() => void persistForm()}
            className="w-full text-center text-sm font-bold text-slate-900 outline-none focus:bg-slate-50"
          />
          <input
            type="text"
            value={courseInfoTitle}
            onChange={(e) => setCourseInfoTitle(e.target.value)}
            onBlur={() => void persistForm()}
            className="w-full text-center text-xs font-semibold text-slate-700 outline-none focus:bg-slate-50"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-100">
                <th rowSpan={2} className="border border-slate-300 px-1.5 py-2 w-8">
                  SIRA
                </th>
                <th rowSpan={2} className="border border-slate-300 px-1.5 py-2 w-14">
                  NO
                </th>
                <th rowSpan={2} className="border border-slate-300 px-2 py-2 min-w-[160px] text-left">
                  ADI SOYADI
                </th>
                {config.groups.map((g, gi) => (
                  <th
                    key={gi}
                    colSpan={g.colSpan}
                    className="border border-slate-300 px-2 py-1.5 text-center font-bold"
                  >
                    {g.title}
                  </th>
                ))}
                <th rowSpan={2} className="border border-slate-300 bg-amber-100 px-2 py-2 w-14 text-amber-900">
                  PUAN
                </th>
              </tr>
              <tr className="bg-slate-50">
                {criteriaHeaders.map((crit, ci) => (
                  <th
                    key={ci}
                    className="border border-slate-300 p-1 align-bottom"
                    style={{ height: '150px', minWidth: '28px' }}
                  >
                    <div className="vertical-header-text max-h-[125px] text-[10px] font-medium">
                      {crit}
                    </div>
                    <div className="mt-1 text-[9px] text-slate-400">({config.limits[ci]}p)</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.length === 0 ? (
                <tr>
                  <td colSpan={criteriaHeaders.length + 4} className="py-8 text-center text-slate-400">
                    Aktif sınıfta öğrenci bulunamadı.
                  </td>
                </tr>
              ) : (
                students.map((st, sIdx) => {
                  const entry = scoresMap[st.studentId] || {
                    criteriaScores: new Array<number>(config.limits.length).fill(0),
                    totalScore: 0,
                  };
                  const tot = entry.totalScore || 0;
                  const totalBg =
                    tot < 50
                      ? 'bg-red-100 text-red-900'
                      : tot < 70
                        ? 'bg-amber-100 text-amber-900'
                        : tot < 85
                          ? 'bg-blue-100 text-blue-900'
                          : 'bg-emerald-100 text-emerald-900';

                  return (
                    <tr key={st.studentId} className="hover:bg-slate-50">
                      <td className="border border-slate-300 px-1 text-center">{sIdx + 1}</td>
                      <td className="border border-slate-300 px-1 text-center">{st.studentNo}</td>
                      <td className="border border-slate-300 px-2 py-1 font-medium">
                        {st.fullName}
                      </td>
                      {config.limits.map((lim, cIdx) => (
                        <td key={cIdx} className="border border-slate-300 p-0">
                          <input
                            type="number"
                            min={0}
                            max={lim}
                            value={entry.criteriaScores[cIdx] ?? ''}
                            onChange={(e) =>
                              void handleCriterionChange(st.studentId, cIdx, e.target.value)
                            }
                            className="w-full bg-transparent py-1 text-center outline-none focus:bg-violet-50"
                          />
                        </td>
                      ))}
                      <td className={`border border-slate-300 p-0 ${totalBg}`}>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={tot}
                          onChange={(e) => void handleTotalChange(st.studentId, e.target.value)}
                          className="w-full bg-transparent py-1 text-center font-bold outline-none"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* İmza Satırı */}
        <div className="mt-8 flex justify-around text-center text-xs">
          {!singleSignMode && (
            <div className="w-48">
              <input
                type="text"
                value={teacherSign}
                onChange={(e) => setTeacherSign(e.target.value)}
                onBlur={() => void persistForm()}
                className="w-full text-center font-bold outline-none"
              />
              <div className="mt-1 border-t border-slate-800 pt-1">{config.teacherRole}</div>
            </div>
          )}
          <div className="w-48">
            <input
              type="text"
              value={singleSignMode ? teacherSign : managerSign}
              onChange={(e) =>
                singleSignMode ? setTeacherSign(e.target.value) : setManagerSign(e.target.value)
              }
              onBlur={() => void persistForm()}
              className="w-full text-center font-bold outline-none"
            />
            <div className="mt-1 border-t border-slate-800 pt-1">
              {singleSignMode ? config.teacherRole : 'Okul Müdürü'}
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={criteriaModalOpen}
        title="Ölçek Kriter Başlıklarını Düzenle"
        onClose={() => setCriteriaModalOpen(false)}
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCriteriaDrafts(config.defaultCriteria.slice())}
              className="mr-auto rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Varsayılana Sıfırla
            </button>
            <button
              type="button"
              onClick={() => setCriteriaModalOpen(false)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={async () => {
                const nextCriteria = criteriaDrafts.map(
                  (d, idx) => d.trim() || config.defaultCriteria[idx] || `Kriter ${idx + 1}`
                );
                setCriteriaHeaders(nextCriteria);
                await persistForm(scoresMap, nextCriteria);
                setCriteriaModalOpen(false);
                showToast('Kriter başlıkları güncellendi.', 'success');
              }}
              className="rounded-xl bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
            >
              Kaydet
            </button>
          </>
        }
      >
        <div className="space-y-2.5">
          {criteriaDrafts.map((draft, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-xs font-semibold text-slate-500">
                {idx + 1}. ({config.limits[idx]}p)
              </span>
              <input
                type="text"
                value={draft}
                onChange={(e) => {
                  const val = e.target.value;
                  setCriteriaDrafts((prev) => prev.map((c, i) => (i === idx ? val : c)));
                }}
                className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs outline-none focus:border-violet-500"
              />
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
};
