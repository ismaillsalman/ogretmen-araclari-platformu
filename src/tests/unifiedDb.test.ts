import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportUnifiedBackupJson, importBackupJson } from '../core/db/backupService';
import { BirlesmeDB, ensureInitialLocalData, resetAllLocalData } from '../core/db/localDb';

describe('Unified DB & Backup Migration', () => {
  let db: BirlesmeDB;

  beforeEach(async () => {
    db = new BirlesmeDB(`test_db_${Math.random().toString(36).slice(2)}`);
    await ensureInitialLocalData(db);
  });

  it('seeds initial school, class, 8 sample students, exam session, and 2 Maarif scales', async () => {
    const schools = await db.schools.toArray();
    const classes = await db.classes.toArray();
    const students = await db.students.toArray();
    const sessions = await db.examSessions.toArray();
    const scales = await db.maarifScales.toArray();

    expect(schools).toHaveLength(1);
    expect(classes).toHaveLength(1);
    expect(students).toHaveLength(8);
    expect(sessions).toHaveLength(1);
    expect(scales).toHaveLength(2);
  });

  it('exports and restores unified JSON backup cleanly', async () => {
    const exported = await exportUnifiedBackupJson(db);
    await resetAllLocalData(db);
    const res = await importBackupJson(exported, db);
    expect(res.ok).toBe(true);
    expect(res.sourceFormat).toBe('unified');
    expect(res.stats?.students).toBe(8);
  });

  it('migrates legacy App 1 backup JSON into unified schema', async () => {
    const legacyApp1 = JSON.stringify({
      meta: {
        schoolName: 'Atatürk Ortaokulu',
        teacherName: 'Ahmet Hoca',
        courseName: 'Türkçe',
        term: '2. Dönem',
        examNo: '1. Yazılı',
        educationYear: '2025-2026',
        classInfo: '7-C',
        questionCount: 2,
      },
      settings: [
        { max: 50, desc: 'Okuduğunu anlama' },
        { max: 50, desc: 'Yazma' },
      ],
      students: [
        { number: '101', name: 'Zeynep Kaya', scores: [40, 45], absent: false, rawScores: { '1. Yazılı': '85' } },
      ],
      headers: ['1. Yazılı'],
    });

    const res = await importBackupJson(legacyApp1, db);
    expect(res.ok).toBe(true);
    expect(res.sourceFormat).toBe('app1-legacy');

    const schools = await db.schools.toArray();
    expect(schools.some((s) => s.name === 'Atatürk Ortaokulu')).toBe(true);
    const sessions = await db.examSessions.toArray();
    expect(sessions.some((s) => s.courseName === 'Türkçe')).toBe(true);
  });

  it('migrates legacy App 2 v4 backup JSON into unified schema', async () => {
    const legacyApp2 = JSON.stringify({
      app: 'maarif-degerlendirme',
      data: {
        version: 4,
        activeSchoolId: 'sch_x',
        activeClassId: 'cls_x',
        activeScaleId: 'scale_x',
        schools: [{ id: 'sch_x', name: 'Cumhuriyet OO' }],
        classes: [
          {
            id: 'cls_x',
            schoolId: 'sch_x',
            name: '5-B',
            students: [{ id: 'st_1', studentNo: '201', fullName: 'Ali Demir' }],
          },
        ],
        scales: [
          {
            id: 'scale_x',
            name: 'Özel Ölçek',
            type: 'analytic_6x3',
            classData: {
              cls_x: {
                title: 'Özel Başlık',
                evaluations: {
                  st_1: { scores: [3, 3, 2, 3, 2, 3], locked: true },
                },
              },
            },
          },
        ],
      },
    });

    const res = await importBackupJson(legacyApp2, db);
    expect(res.ok).toBe(true);
    expect(res.sourceFormat).toBe('app2-legacy');

    const evals = await db.maarifEvaluations.where('classId').equals('cls_x').toArray();
    expect(evals).toHaveLength(1);
    expect(evals[0].isLocked).toBe(true);
    expect(evals[0].scores).toEqual([3, 3, 2, 3, 2, 3]);
  });
});
