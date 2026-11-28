import Dexie, { type Table } from 'dexie';
import { env } from '../../config/env';
import {
  DEFAULT_CLASS_ID,
  DEFAULT_SCALE_ID,
  DEFAULT_SCHOOL_ID,
  DEFAULT_SCHOOL_NAME,
  createDefaultMaarifSeed,
} from '../../modules/uygulama2/services/maarifDefaults';
import type {
  AppStatRecord,
  ClassRecord,
  ContactMessageRecord,
  ExamOutcomePoolRecord,
  ExamQuestionRecord,
  ExamRubricFormRecord,
  ExamSessionRecord,
  ExamStudentScoreRecord,
  MaarifEvaluationRecord,
  MaarifScaleClassSettingRecord,
  MaarifScaleRecord,
  SchoolRecord,
  StudentRecord,
  UserSettingsRecord,
} from './types';

export class BirlesmeDB extends Dexie {
  userSettings!: Table<UserSettingsRecord, string>;
  schools!: Table<SchoolRecord, string>;
  classes!: Table<ClassRecord, string>;
  students!: Table<StudentRecord, string>;
  examSessions!: Table<ExamSessionRecord, string>;
  examQuestions!: Table<ExamQuestionRecord, string>;
  examStudentScores!: Table<ExamStudentScoreRecord, string>;
  examRubricForms!: Table<ExamRubricFormRecord, string>;
  examOutcomePools!: Table<ExamOutcomePoolRecord, string>;
  maarifScales!: Table<MaarifScaleRecord, string>;
  maarifScaleClassSettings!: Table<MaarifScaleClassSettingRecord, string>;
  maarifEvaluations!: Table<MaarifEvaluationRecord, string>;
  appStats!: Table<AppStatRecord, string>;
  contactMessages!: Table<ContactMessageRecord, string>;

  constructor(dbName = env.localDbName) {
    super(dbName);
    this.version(1).stores({
      userSettings: 'id',
      schools: 'id, sortOrder',
      classes: 'id, schoolId, sortOrder',
      students: 'id, classId, studentNo, sortOrder',
      examSessions: 'id, classId, updatedAt',
      examQuestions: 'id, examSessionId, questionIndex',
      examStudentScores: 'id, examSessionId, studentId',
      examRubricForms: 'id, classId, formType',
      examOutcomePools: 'id, courseName',
      maarifScales: 'id, sortOrder',
      maarifScaleClassSettings: 'id, scaleId, classId',
      maarifEvaluations: 'id, scaleId, classId, studentId',
      appStats: 'id, moduleKey, metricName',
      contactMessages: 'id, createdAt',
    });
  }
}

export const localDb = new BirlesmeDB();

let seedPromise: Promise<void> | null = null;

export async function ensureInitialLocalData(db: BirlesmeDB = localDb): Promise<void> {
  if (db === localDb && seedPromise) {
    return seedPromise;
  }

  const run = async () => {
    const schoolCount = await db.schools.count();
    if (schoolCount > 0) {
      const existingSettings = await db.userSettings.get('local_settings');
      if (!existingSettings) {
        const firstSchool = await db.schools.orderBy('sortOrder').first();
        const firstClass = firstSchool
          ? await db.classes.where('schoolId').equals(firstSchool.id).first()
          : await db.classes.orderBy('sortOrder').first();
        const firstScale = await db.maarifScales.orderBy('sortOrder').first();
        await db.userSettings.put({
          id: 'local_settings',
          theme: 'light',
          activeSchoolId: firstSchool?.id || DEFAULT_SCHOOL_ID,
          activeClassId: firstClass?.id || DEFAULT_CLASS_ID,
          activeMaarifScaleId: firstScale?.id || DEFAULT_SCALE_ID,
          activeExamSessionId: '',
          teacherName: '',
          schoolManager: '',
          educationYear: '2025-2026',
          dismissedAnnouncements: [],
          uiPrefs: {},
          updatedAt: new Date().toISOString(),
        });
      }
      return;
    }

    const now = new Date().toISOString();
    const seed = createDefaultMaarifSeed();
    const defaultSessionId = 'exam_default_6a';

    await db.transaction(
      'rw',
      [
        db.userSettings,
        db.schools,
        db.classes,
        db.students,
        db.examSessions,
        db.examQuestions,
        db.maarifScales,
        db.maarifScaleClassSettings,
        db.maarifEvaluations,
      ],
      async () => {
        await db.schools.put({
          id: DEFAULT_SCHOOL_ID,
          name: DEFAULT_SCHOOL_NAME,
          sortOrder: 0,
          createdAt: now,
          updatedAt: now,
        });

        await db.classes.put({
          id: DEFAULT_CLASS_ID,
          schoolId: DEFAULT_SCHOOL_ID,
          name: '6-A',
          gradeLevel: '6',
          sortOrder: 0,
          createdAt: now,
          updatedAt: now,
        });

        await db.students.bulkPut(
          seed.sampleStudents.map((st) => ({
            ...st,
            createdAt: now,
            updatedAt: now,
          }))
        );

        await db.examSessions.put({
          id: defaultSessionId,
          classId: DEFAULT_CLASS_ID,
          courseName: 'Fen Bilimleri',
          term: '1. Dönem',
          examNo: '1. Yazılı',
          uploadFormat: 'ortaokul',
          importedHeaders: [],
          questionCount: 5,
          showManagerSign: false,
          createdAt: now,
          updatedAt: now,
        });

        const defaultQuestions: ExamQuestionRecord[] = Array.from({ length: 5 }, (_, idx) => ({
          id: `${defaultSessionId}__q${idx}`,
          examSessionId: defaultSessionId,
          questionIndex: idx,
          maxScore: 20,
          outcomeText: '',
        }));
        await db.examQuestions.bulkPut(defaultQuestions);

        await db.maarifScales.bulkPut(seed.scales);
        await db.maarifScaleClassSettings.bulkPut(seed.classSettings);
        await db.maarifEvaluations.bulkPut(seed.evaluations);

        await db.userSettings.put({
          id: 'local_settings',
          theme: 'light',
          activeSchoolId: DEFAULT_SCHOOL_ID,
          activeClassId: DEFAULT_CLASS_ID,
          activeMaarifScaleId: DEFAULT_SCALE_ID,
          activeExamSessionId: defaultSessionId,
          teacherName: '',
          schoolManager: '',
          educationYear: '2025-2026',
          dismissedAnnouncements: [],
          uiPrefs: {},
          updatedAt: now,
        });
      }
    );
  };

  const p = run().finally(() => {
    if (db === localDb) seedPromise = null;
  });
  if (db === localDb) {
    seedPromise = p;
  }
  return p;
}

export async function resetAllLocalData(db: BirlesmeDB = localDb): Promise<void> {
  if (db === localDb) {
    seedPromise = null;
  }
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
      db.appStats,
      db.contactMessages,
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
        db.appStats.clear(),
        db.contactMessages.clear(),
      ]);
    }
  );
  await ensureInitialLocalData(db);
}
