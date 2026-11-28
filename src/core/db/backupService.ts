import { localDb, type BirlesmeDB } from './localDb';
import {
  DEFAULT_CLASS_ID,
  DEFAULT_HOLISTIC_RUBRIC,
  DEFAULT_RUBRIC,
  DEFAULT_SCALE_ID,
  DEFAULT_SCALE_NAME,
  DEFAULT_SCHOOL_ID,
  DEFAULT_SCHOOL_NAME,
  HOLISTIC_SCALE_ID,
  buildScaleDefaultTitle,
  cloneDeep,
  createMaarifScale,
  generateId,
} from '../../modules/uygulama2/services/maarifDefaults';
import type {
  AnalyticRubric,
  ClassRecord,
  ExamOutcomePoolRecord,
  ExamQuestionRecord,
  ExamRubricFormRecord,
  ExamSessionRecord,
  ExamStudentScoreRecord,
  HolisticRubric,
  MaarifEvaluationRecord,
  MaarifScaleClassSettingRecord,
  MaarifScaleRecord,
  SchoolRecord,
  StudentRecord,
  UploadFormat,
  UserSettingsRecord,
} from './types';

export interface UnifiedBackupPayload {
  app: 'birlesme-unified';
  version: 1;
  exportedAt: string;
  data: {
    userSettings?: UserSettingsRecord | null;
    schools: SchoolRecord[];
    classes: ClassRecord[];
    students: StudentRecord[];
    examSessions: ExamSessionRecord[];
    examQuestions: ExamQuestionRecord[];
    examStudentScores: ExamStudentScoreRecord[];
    examRubricForms: ExamRubricFormRecord[];
    examOutcomePools: ExamOutcomePoolRecord[];
    maarifScales: MaarifScaleRecord[];
    maarifScaleClassSettings: MaarifScaleClassSettingRecord[];
    maarifEvaluations: MaarifEvaluationRecord[];
  };
}

export interface RestoreResult {
  ok: boolean;
  sourceFormat?: 'unified' | 'app1-legacy' | 'app2-legacy';
  error?: string;
  stats?: {
    schools: number;
    classes: number;
    students: number;
    examSessions: number;
    maarifScales: number;
  };
}

export async function exportUnifiedBackupJson(db: BirlesmeDB = localDb): Promise<string> {
  const [
    userSettings,
    schools,
    classes,
    students,
    examSessions,
    examQuestions,
    examStudentScores,
    examRubricForms,
    examOutcomePools,
    maarifScales,
    maarifScaleClassSettings,
    maarifEvaluations,
  ] = await Promise.all([
    db.userSettings.get('local_settings'),
    db.schools.orderBy('sortOrder').toArray(),
    db.classes.orderBy('sortOrder').toArray(),
    db.students.orderBy('sortOrder').toArray(),
    db.examSessions.toArray(),
    db.examQuestions.toArray(),
    db.examStudentScores.toArray(),
    db.examRubricForms.toArray(),
    db.examOutcomePools.toArray(),
    db.maarifScales.orderBy('sortOrder').toArray(),
    db.maarifScaleClassSettings.toArray(),
    db.maarifEvaluations.toArray(),
  ]);

  const payload: UnifiedBackupPayload = {
    app: 'birlesme-unified',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      userSettings: userSettings || null,
      schools,
      classes,
      students,
      examSessions,
      examQuestions,
      examStudentScores,
      examRubricForms,
      examOutcomePools,
      maarifScales,
      maarifScaleClassSettings,
      maarifEvaluations,
    },
  };

  return JSON.stringify(payload, null, 2);
}

function sanitizeAnalyticScore(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 3 ? n : null;
}

function sanitizeHolisticScore(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}

const VALID_UPLOAD_FORMATS: UploadFormat[] = [
  'ortaokul',
  'tr_ing_orta',
  'lise',
  'tr_ing_lise',
  'sadece_isim',
];

function resolveLegacyUploadFormat(rawFormat: unknown, headers: string[]): UploadFormat {
  if (typeof rawFormat === 'string' && VALID_UPLOAD_FORMATS.includes(rawFormat as UploadFormat)) {
    return rawFormat as UploadFormat;
  }
  if (headers.length === 0) return 'sadece_isim';
  const joined = headers.join(' ').toLocaleLowerCase('tr-TR');
  const hasListening = joined.includes('dinleme');
  const hasPerf = joined.includes('perf');
  if (hasListening && hasPerf) return 'tr_ing_lise';
  if (hasListening) return 'tr_ing_orta';
  if (hasPerf) return 'lise';
  return 'ortaokul';
}

/**
 * Uygulama 1, Uygulama 2 (v1..v4) ve Birleşik Yedek JSON dosyalarını otomatik tanıyıp içe aktarır.
 */
export async function importBackupJson(
  jsonText: string,
  db: BirlesmeDB = localDb
): Promise<RestoreResult> {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonText) as Record<string, unknown>;
  } catch {
    return { ok: false, error: 'JSON dosyası okunamadı. Geçerli bir yedek dosyası seçin.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Geçersiz yedek formatı.' };
  }

  // 1) Birleşik Format
  if (parsed.app === 'birlesme-unified' && parsed.data && typeof parsed.data === 'object') {
    const d = parsed.data as UnifiedBackupPayload['data'];
    if (!Array.isArray(d.classes) || d.classes.length === 0) {
      return { ok: false, error: 'Birleşik yedek dosyasında sınıf verisi bulunamadı.' };
    }

    const now = new Date().toISOString();
    const restoredSchools: SchoolRecord[] =
      Array.isArray(d.schools) && d.schools.length > 0
        ? d.schools
        : [
            {
              id: d.classes[0]?.schoolId || DEFAULT_SCHOOL_ID,
              name: DEFAULT_SCHOOL_NAME,
              sortOrder: 0,
              createdAt: now,
              updatedAt: now,
            },
          ];

    const fallbackSettings: UserSettingsRecord = {
      id: 'local_settings',
      theme: 'light',
      activeSchoolId: restoredSchools[0]?.id || DEFAULT_SCHOOL_ID,
      activeClassId: d.classes[0]?.id || DEFAULT_CLASS_ID,
      activeMaarifScaleId: d.maarifScales?.[0]?.id || DEFAULT_SCALE_ID,
      activeExamSessionId: d.examSessions?.[0]?.id || '',
      teacherName: '',
      schoolManager: '',
      educationYear: '2025-2026',
      dismissedAnnouncements: [],
      uiPrefs: {},
      updatedAt: now,
    };

    await db.transaction(
      'rw',
      [
        db.userSettings,
        db.schools,
        db.classes,
        db.students,
        db.examSessions,
        db.examQuestions,
        db.examStudentScores,
        db.examRubricForms,
        db.examOutcomePools,
        db.maarifScales,
        db.maarifScaleClassSettings,
        db.maarifEvaluations,
      ],
      async () => {
        await Promise.all([
          db.userSettings.clear(),
          db.schools.clear(),
          db.classes.clear(),
          db.students.clear(),
          db.examSessions.clear(),
          db.examQuestions.clear(),
          db.examStudentScores.clear(),
          db.examRubricForms.clear(),
          db.examOutcomePools.clear(),
          db.maarifScales.clear(),
          db.maarifScaleClassSettings.clear(),
          db.maarifEvaluations.clear(),
        ]);

        await db.schools.bulkPut(restoredSchools);
        if (d.classes?.length) await db.classes.bulkPut(d.classes);
        if (d.students?.length) await db.students.bulkPut(d.students);
        if (d.examSessions?.length) await db.examSessions.bulkPut(d.examSessions);
        if (d.examQuestions?.length) await db.examQuestions.bulkPut(d.examQuestions);
        if (d.examStudentScores?.length) await db.examStudentScores.bulkPut(d.examStudentScores);
        if (d.examRubricForms?.length) await db.examRubricForms.bulkPut(d.examRubricForms);
        if (d.examOutcomePools?.length) await db.examOutcomePools.bulkPut(d.examOutcomePools);
        if (d.maarifScales?.length) await db.maarifScales.bulkPut(d.maarifScales);
        if (d.maarifScaleClassSettings?.length)
          await db.maarifScaleClassSettings.bulkPut(d.maarifScaleClassSettings);
        if (d.maarifEvaluations?.length) await db.maarifEvaluations.bulkPut(d.maarifEvaluations);
        await db.userSettings.put(d.userSettings || fallbackSettings);
      }
    );

    return {
      ok: true,
      sourceFormat: 'unified',
      stats: {
        schools: restoredSchools.length,
        classes: d.classes?.length || 0,
        students: d.students?.length || 0,
        examSessions: d.examSessions?.length || 0,
        maarifScales: d.maarifScales?.length || 0,
      },
    };
  }

  // 2) Eski Uygulama 1 Yedeği ({ meta, settings, students, headers })
  if (parsed.meta && Array.isArray(parsed.students)) {
    const now = new Date().toISOString();
    const meta = parsed.meta as Record<string, unknown>;
    const legacyStudents = parsed.students as Array<Record<string, unknown>>;
    const legacySettings = Array.isArray(parsed.settings)
      ? (parsed.settings as Array<Record<string, unknown>>)
      : [];
    const legacyHeaders = Array.isArray(parsed.headers)
      ? parsed.headers.map((h) => String(h))
      : [];

    const schoolName = String(meta.schoolName || DEFAULT_SCHOOL_NAME).trim() || DEFAULT_SCHOOL_NAME;
    const className = String(meta.classInfo || '8-A').trim() || '8-A';

    const schoolId = generateId('sch');
    const classId = generateId('cls');
    const sessionId = generateId('exam');

    const schoolRec: SchoolRecord = {
      id: schoolId,
      name: schoolName,
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
    };

    const classRec: ClassRecord = {
      id: classId,
      schoolId,
      name: className,
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
    };

    const studentRecords: StudentRecord[] = [];
    const scoreRecords: ExamStudentScoreRecord[] = [];

    legacyStudents.forEach((st, idx) => {
      const stuId = generateId(`stu_${idx}`);
      const stuScores = Array.isArray(st.scores)
        ? st.scores.map((v) => Number(v) || 0)
        : [];
      const total = stuScores.reduce((a, b) => a + b, 0);
      studentRecords.push({
        id: stuId,
        classId,
        studentNo: String(st.number ?? '').trim(),
        fullName: String(st.name ?? '').trim(),
        sortOrder: idx,
        createdAt: now,
        updatedAt: now,
      });
      scoreRecords.push({
        id: `${sessionId}__${stuId}`,
        examSessionId: sessionId,
        studentId: stuId,
        scores: stuScores,
        totalScore: total,
        isAbsent: Boolean(st.absent),
        rawScores:
          st.rawScores && typeof st.rawScores === 'object'
            ? (st.rawScores as Record<string, string>)
            : {},
        updatedAt: now,
      });
    });

    const qCount = Number(meta.questionCount) || legacySettings.length || 1;
    const sessionRec: ExamSessionRecord = {
      id: sessionId,
      classId,
      courseName: String(meta.courseName || meta.examName || ''),
      term: String(meta.term || '1. Dönem'),
      examNo: String(meta.examNo || ''),
      uploadFormat: resolveLegacyUploadFormat(meta.uploadFormat, legacyHeaders),
      importedHeaders: legacyHeaders,
      questionCount: qCount,
      showManagerSign: false,
      createdAt: now,
      updatedAt: now,
    };

    const questionRecords: ExamQuestionRecord[] = Array.from({ length: qCount }, (_, idx) => {
      const q = legacySettings[idx] || {};
      return {
        id: `${sessionId}__q${idx}`,
        examSessionId: sessionId,
        questionIndex: idx,
        maxScore: Number(q.max) || 10,
        outcomeText: String(q.desc || ''),
      };
    });

    await db.transaction(
      'rw',
      [db.schools, db.classes, db.students, db.examSessions, db.examQuestions, db.examStudentScores, db.userSettings],
      async () => {
        await db.schools.put(schoolRec);
        await db.classes.put(classRec);
        if (studentRecords.length) await db.students.bulkPut(studentRecords);
        await db.examSessions.put(sessionRec);
        if (questionRecords.length) await db.examQuestions.bulkPut(questionRecords);
        if (scoreRecords.length) await db.examStudentScores.bulkPut(scoreRecords);

        const currentSettings = await db.userSettings.get('local_settings');
        await db.userSettings.put({
          id: 'local_settings',
          theme: currentSettings?.theme || 'light',
          activeSchoolId: schoolId,
          activeClassId: classId,
          activeMaarifScaleId: currentSettings?.activeMaarifScaleId || DEFAULT_SCALE_ID,
          activeExamSessionId: sessionId,
          teacherName: String(meta.teacherName || currentSettings?.teacherName || ''),
          schoolManager: String(meta.schoolManager || currentSettings?.schoolManager || ''),
          educationYear: String(meta.educationYear || currentSettings?.educationYear || '2025-2026'),
          dismissedAnnouncements: currentSettings?.dismissedAnnouncements || [],
          uiPrefs: currentSettings?.uiPrefs || {},
          updatedAt: now,
        });
      }
    );

    return {
      ok: true,
      sourceFormat: 'app1-legacy',
      stats: {
        schools: 1,
        classes: 1,
        students: studentRecords.length,
        examSessions: 1,
        maarifScales: 0,
      },
    };
  }

  // 3) Eski Uygulama 2 Yedeği (v1..v4: { app: 'maarif-degerlendirme', data: ... } veya direkt state)
  const candidate = (parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed) as Record<
    string,
    unknown
  >;
  if (Array.isArray(candidate.classes) && candidate.classes.length > 0) {
    const now = new Date().toISOString();
    const rawSchools = Array.isArray(candidate.schools)
      ? (candidate.schools as Array<Record<string, unknown>>)
      : [{ id: DEFAULT_SCHOOL_ID, name: DEFAULT_SCHOOL_NAME }];
    const rawClasses = candidate.classes as Array<Record<string, unknown>>;
    const rawScales = Array.isArray(candidate.scales)
      ? (candidate.scales as Array<Record<string, unknown>>)
      : [];

    const schools: SchoolRecord[] = rawSchools.map((s, idx) => ({
      id: String(s.id || generateId('sch')),
      name: String(s.name || `Okul ${idx + 1}`).trim(),
      sortOrder: idx,
      createdAt: now,
      updatedAt: now,
    }));
    const schoolById = new Map(schools.map((s) => [s.id, s]));

    const classes: ClassRecord[] = [];
    const students: StudentRecord[] = [];
    const legacyEvalsByClass = new Map<
      string,
      { title: string; evals: Record<string, { scores: (number | null)[]; locked: boolean }> }
    >();

    rawClasses.forEach((cls, cIdx) => {
      const clsId = String(cls.id || generateId('cls'));
      const rawSchId = String(cls.schoolId || '');
      const schoolId = schoolById.has(rawSchId) ? rawSchId : schools[0].id;
      const clsName = String(cls.name || `Sınıf ${cIdx + 1}`).trim();
      classes.push({
        id: clsId,
        schoolId,
        name: clsName,
        sortOrder: cIdx,
        createdAt: now,
        updatedAt: now,
      });

      const stuList = Array.isArray(cls.students)
        ? (cls.students as Array<Record<string, unknown>>)
        : [];
      const evals: Record<string, { scores: (number | null)[]; locked: boolean }> = {};
      stuList.forEach((st, sIdx) => {
        const stuId = String(st.id || generateId(`stu_${sIdx}`));
        students.push({
          id: stuId,
          classId: clsId,
          studentNo: String(st.studentNo ?? '').trim(),
          fullName: String(st.fullName ?? '').trim(),
          sortOrder: sIdx,
          createdAt: now,
          updatedAt: now,
        });
        if (Array.isArray(st.scores) || st.locked) {
          evals[stuId] = {
            scores: Array.from({ length: 6 }, (_, i) =>
              sanitizeAnalyticScore((st.scores as unknown[])?.[i])
            ),
            locked: Boolean(st.locked),
          };
        }
      });
      legacyEvalsByClass.set(clsId, {
        title: String(cls.title || buildScaleDefaultTitle(DEFAULT_SCALE_NAME, clsName, 'analytic_6x3', schoolById.get(schoolId)?.name)),
        evals,
      });
    });

    const scales: MaarifScaleRecord[] = [];
    const scaleClassSettings: MaarifScaleClassSettingRecord[] = [];
    const evaluations: MaarifEvaluationRecord[] = [];

    if (rawScales.length > 0) {
      rawScales.forEach((sc, idx) => {
        const scaleType = sc.type === 'holistic_5' ? 'holistic_5' : 'analytic_6x3';
        const scaleId = String(sc.id || generateId('scale'));
        const scaleName = String(sc.name || `Ölçek ${idx + 1}`).trim();
        scales.push(
          createMaarifScale({
            id: scaleId,
            name: scaleName,
            subtitle: sc.subtitle ? String(sc.subtitle) : undefined,
            scaleType,
            rubricJson: (sc.rubric as AnalyticRubric | HolisticRubric) ||
              (scaleType === 'holistic_5' ? cloneDeep(DEFAULT_HOLISTIC_RUBRIC) : cloneDeep(DEFAULT_RUBRIC)),
            sortOrder: idx,
          })
        );

        const classData = (sc.classData && typeof sc.classData === 'object'
          ? sc.classData
          : {}) as Record<string, Record<string, unknown>>;

        classes.forEach((cls) => {
          const cd = classData[cls.id];
          if (!cd) return;
          if (typeof cd.title === 'string' && cd.title.trim()) {
            scaleClassSettings.push({
              id: `${scaleId}__${cls.id}`,
              scaleId,
              classId: cls.id,
              customTitle: cd.title.trim(),
              updatedAt: now,
            });
          }
          const evMap = (cd.evaluations && typeof cd.evaluations === 'object'
            ? cd.evaluations
            : {}) as Record<string, Record<string, unknown>>;
          Object.entries(evMap).forEach(([stuId, ev]) => {
            if (scaleType === 'holistic_5') {
              evaluations.push({
                id: `${scaleId}__${cls.id}__${stuId}`,
                scaleId,
                classId: cls.id,
                studentId: stuId,
                scores: null,
                holisticScore: sanitizeHolisticScore(ev.holisticScore),
                isLocked: Boolean(ev.locked),
                updatedAt: now,
              });
            } else {
              evaluations.push({
                id: `${scaleId}__${cls.id}__${stuId}`,
                scaleId,
                classId: cls.id,
                studentId: stuId,
                scores: Array.from({ length: 6 }, (_, i) =>
                  sanitizeAnalyticScore((ev.scores as unknown[])?.[i])
                ),
                holisticScore: null,
                isLocked: Boolean(ev.locked),
                updatedAt: now,
              });
            }
          });
        });
      });
    } else {
      // v1 legacy migration
      const v1Scale = createMaarifScale({
        id: DEFAULT_SCALE_ID,
        name: DEFAULT_SCALE_NAME,
        scaleType: 'analytic_6x3',
        rubricJson: (candidate.rubric as AnalyticRubric) || cloneDeep(DEFAULT_RUBRIC),
        sortOrder: 0,
      });
      scales.push(v1Scale);
      legacyEvalsByClass.forEach((data, clsId) => {
        scaleClassSettings.push({
          id: `${v1Scale.id}__${clsId}`,
          scaleId: v1Scale.id,
          classId: clsId,
          customTitle: data.title,
          updatedAt: now,
        });
        Object.entries(data.evals).forEach(([stuId, ev]) => {
          evaluations.push({
            id: `${v1Scale.id}__${clsId}__${stuId}`,
            scaleId: v1Scale.id,
            classId: clsId,
            studentId: stuId,
            scores: ev.scores,
            holisticScore: null,
            isLocked: ev.locked,
            updatedAt: now,
          });
        });
      });
    }

    if (!scales.some((s) => s.id === HOLISTIC_SCALE_ID) && Number(candidate.version || 1) < 3) {
      scales.push(
        createMaarifScale({
          id: HOLISTIC_SCALE_ID,
          name: 'Kendi Dinamometremizi Yapıyoruz',
          scaleType: 'holistic_5',
          sortOrder: scales.length,
        })
      );
    }

    await db.transaction(
      'rw',
      [
        db.schools,
        db.classes,
        db.students,
        db.maarifScales,
        db.maarifScaleClassSettings,
        db.maarifEvaluations,
        db.userSettings,
      ],
      async () => {
        for (const cls of classes) {
          await db.students.where('classId').equals(cls.id).delete();
          await db.maarifEvaluations.where('classId').equals(cls.id).delete();
          await db.maarifScaleClassSettings.where('classId').equals(cls.id).delete();
        }
        await db.schools.bulkPut(schools);
        await db.classes.bulkPut(classes);
        if (students.length) await db.students.bulkPut(students);
        if (scales.length) await db.maarifScales.bulkPut(scales);
        if (scaleClassSettings.length) await db.maarifScaleClassSettings.bulkPut(scaleClassSettings);
        if (evaluations.length) await db.maarifEvaluations.bulkPut(evaluations);

        const current = await db.userSettings.get('local_settings');
        const candSchool = String(candidate.activeSchoolId || '');
        const candClass = String(candidate.activeClassId || '');
        const candScale = String(candidate.activeScaleId || '');
        await db.userSettings.put({
          id: 'local_settings',
          theme: current?.theme || 'light',
          activeSchoolId: schools.some((s) => s.id === candSchool) ? candSchool : schools[0].id,
          activeClassId: classes.some((c) => c.id === candClass) ? candClass : classes[0].id,
          activeMaarifScaleId: scales.some((s) => s.id === candScale) ? candScale : scales[0].id,
          activeExamSessionId: current?.activeExamSessionId || '',
          teacherName: current?.teacherName || '',
          schoolManager: current?.schoolManager || '',
          educationYear: current?.educationYear || '2025-2026',
          dismissedAnnouncements: current?.dismissedAnnouncements || [],
          uiPrefs: current?.uiPrefs || {},
          updatedAt: now,
        });
      }
    );

    return {
      ok: true,
      sourceFormat: 'app2-legacy',
      stats: {
        schools: schools.length,
        classes: classes.length,
        students: students.length,
        examSessions: 0,
        maarifScales: scales.length,
      },
    };
  }

  return { ok: false, error: 'Desteklenmeyen yedek dosyası formatı.' };
}
