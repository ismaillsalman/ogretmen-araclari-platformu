import 'fake-indexeddb/auto';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WorkspaceProvider } from '../core/context/WorkspaceContext';
import { exportUnifiedBackupJson, importBackupJson } from '../core/db/backupService';
import { BirlesmeDB, ensureInitialLocalData, localDb, resetAllLocalData } from '../core/db/localDb';
import { pullAllFromCloud, pushAllToCloud } from '../core/db/syncService';
import { ToastProvider } from '../core/ui/ToastProvider';
import { RosterPage } from '../modules/roster/RosterPage';

let mockSupabaseClient: unknown = null;

vi.mock('../core/db/supabaseClient', () => ({
  getSupabaseClient: () => mockSupabaseClient,
}));

afterEach(() => {
  cleanup();
  mockSupabaseClient = null;
  vi.restoreAllMocks();
});

describe('Section 3: Sync, Backup, and Architecture regression suite', () => {
  it('pushAllToCloud reconciles deleted remote rows in child-to-parent order and upserts profiles', async () => {
    const db = new BirlesmeDB(`sync_del_${Math.random().toString(36).slice(2)}`);
    await ensureInitialLocalData(db);

    const deleteOrder: string[] = [];
    const deletedByTable: Record<string, string[]> = {};
    const profileUpserts: unknown[] = [];

    mockSupabaseClient = {
      from: (table: string) => ({
        upsert: async (rows: unknown) => {
          if (table === 'profiles') profileUpserts.push(rows);
          return { error: null };
        },
        select: () => ({
          eq: async () => {
            if (table === 'students') {
              return { data: [{ id: 'stu_sample_1' }, { id: 'stu_orphan' }], error: null };
            }
            if (table === 'exam_sessions') {
              return { data: [{ id: 'exam_orphan' }], error: null };
            }
            return { data: [], error: null };
          },
        }),
        delete: () => ({
          eq: () => ({
            in: async (_col: string, ids: string[]) => {
              deleteOrder.push(table);
              deletedByTable[table] = ids;
              return { error: null };
            },
          }),
        }),
      }),
    };

    const res = await pushAllToCloud('user-abc', db, {
      email: 'hoca@okul.edu.tr',
      fullName: 'Ali Hoca',
    });

    expect(res.ok).toBe(true);
    expect(profileUpserts).toHaveLength(1);
    expect(deletedByTable.exam_sessions).toEqual(['exam_orphan']);
    expect(deletedByTable.students).toEqual(['stu_orphan']);
    expect(deleteOrder.indexOf('exam_sessions')).toBeLessThan(deleteOrder.indexOf('students'));
  });

  it('pullAllFromCloud preserves local data when cloud is empty and replaces local seed when cloud has data', async () => {
    const db = new BirlesmeDB(`sync_pull_${Math.random().toString(36).slice(2)}`);
    await ensureInitialLocalData(db);

    mockSupabaseClient = {
      from: (table: string) => ({
        select: () => ({
          eq: () => {
            if (table === 'user_settings') {
              return { maybeSingle: async () => ({ data: null, error: null }) };
            }
            return Promise.resolve({ data: [], error: null });
          },
        }),
      }),
    };

    const emptyRes = await pullAllFromCloud('user-abc', db);
    expect(emptyRes.ok).toBe(true);
    expect(emptyRes.emptyCloud).toBe(true);
    expect(await db.schools.count()).toBe(1);
    expect(await db.students.count()).toBe(8);

    const now = new Date().toISOString();
    mockSupabaseClient = {
      from: (table: string) => ({
        select: () => ({
          eq: () => {
            if (table === 'user_settings') {
              return {
                maybeSingle: async () => ({
                  data: {
                    user_id: 'user-abc',
                    theme: 'light',
                    active_school_id: 'sch_cloud',
                    active_class_id: 'cls_cloud',
                    teacher_name: 'Bulut Öğretmen',
                    school_manager: '',
                    education_year: '2025-2026',
                    dismissed_announcements: [],
                    ui_prefs: {},
                    updated_at: now,
                  },
                  error: null,
                }),
              };
            }
            if (table === 'schools') {
              return Promise.resolve({
                data: [
                  {
                    id: 'sch_cloud',
                    name: 'Bulut Okulu',
                    sort_order: 0,
                    created_at: now,
                    updated_at: now,
                  },
                ],
                error: null,
              });
            }
            if (table === 'classes') {
              return Promise.resolve({
                data: [
                  {
                    id: 'cls_cloud',
                    school_id: 'sch_cloud',
                    name: '8-A',
                    sort_order: 0,
                    created_at: now,
                    updated_at: now,
                  },
                ],
                error: null,
              });
            }
            if (table === 'students') {
              return Promise.resolve({
                data: [
                  {
                    id: 'stu_cloud_1',
                    class_id: 'cls_cloud',
                    student_no: '999',
                    fullName: 'Bulut Öğrenci',
                    full_name: 'Bulut Öğrenci',
                    sort_order: 0,
                    created_at: now,
                    updated_at: now,
                  },
                ],
                error: null,
              });
            }
            return Promise.resolve({ data: [], error: null });
          },
        }),
      }),
    };

    const pullRes = await pullAllFromCloud('user-abc', db);
    expect(pullRes.ok).toBe(true);
    expect(pullRes.emptyCloud).toBeUndefined();
    const schools = await db.schools.toArray();
    const students = await db.students.toArray();
    expect(schools.map((s) => s.id)).toEqual(['sch_cloud']);
    expect(students.map((s) => s.id)).toEqual(['stu_cloud_1']);
  });

  it('backupService synthesizes settings on unified restore without userSettings, infers legacy App 1 format, and isolates colliding App 2 classes', async () => {
    await resetAllLocalData();
    const exportedJson = await exportUnifiedBackupJson(localDb);
    const parsed = JSON.parse(exportedJson);
    delete parsed.data.userSettings;

    const unifiedRes = await importBackupJson(JSON.stringify(parsed), localDb);
    expect(unifiedRes.ok).toBe(true);
    const restoredSettings = await localDb.userSettings.get('local_settings');
    expect(restoredSettings).toBeDefined();
    expect(restoredSettings?.activeSchoolId).toBeTruthy();

    await ensureInitialLocalData(localDb);
    expect(await localDb.schools.count()).toBe(1);

    const legacyLise = JSON.stringify({
      meta: {
        schoolName: 'Anadolu Lisesi',
        classInfo: '10-A',
        courseName: 'Fizik',
        questionCount: 1,
      },
      settings: [{ max: 100, desc: 'Kazanım' }],
      students: [{ number: '10', name: 'Deneme Öğrenci', scores: [80], absent: false }],
      headers: ['1. Yazılı', '1. Perf', 'Proje'],
    });
    const liseRes = await importBackupJson(legacyLise, localDb);
    expect(liseRes.ok).toBe(true);
    const liseSession = (await localDb.examSessions.toArray()).find(
      (s) => s.courseName === 'Fizik'
    );
    expect(liseSession?.uploadFormat).toBe('lise');

    const collidingApp2 = JSON.stringify({
      app: 'maarif-degerlendirme',
      data: {
        version: 4,
        activeSchoolId: 'sch_default',
        activeClassId: 'cls_6a',
        schools: [{ id: 'sch_default', name: 'Varsayılan Okul' }],
        classes: [
          {
            id: 'cls_6a',
            schoolId: 'sch_default',
            name: '6-A',
            students: [{ id: 'stu_new_1', studentNo: '501', fullName: 'Yeni Liste Öğrencisi' }],
          },
        ],
        scales: [],
      },
    });
    const app2Res = await importBackupJson(collidingApp2, localDb);
    expect(app2Res.ok).toBe(true);
    const cls6aStudents = await localDb.students.where('classId').equals('cls_6a').toArray();
    expect(cls6aStudents).toHaveLength(1);
    expect(cls6aStudents[0].fullName).toBe('Yeni Liste Öğrencisi');
  });

  it('RosterPage standalone single-student form adds a student directly to the active class', async () => {
    await resetAllLocalData();

    render(
      <MemoryRouter>
        <ToastProvider>
          <WorkspaceProvider>
            <RosterPage />
          </WorkspaceProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Yeni öğrenci adı soyadı...')).toBeTruthy();
    });

    fireEvent.change(screen.getByPlaceholderText('Okul No'), { target: { value: '777' } });
    fireEvent.change(screen.getByPlaceholderText('Yeni öğrenci adı soyadı...'), {
      target: { value: 'Tekil Eklenen Öğrenci' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Tekil Öğrenci Ekle/i }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Tekil Eklenen Öğrenci')).toBeTruthy();
    });
  });
});
