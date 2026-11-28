import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { isCloudConfigured } from '../../config/env';
import { ensureInitialLocalData, localDb, resetAllLocalData } from '../db/localDb';
import { getSupabaseClient } from '../db/supabaseClient';
import { pullAllFromCloud, pushAllToCloud } from '../db/syncService';
import type {
  ClassRecord,
  SchoolRecord,
  StudentRecord,
  UserSettingsRecord,
} from '../db/types';
import { compareStudentNo } from '../utils/studentParser';
import {
  DEFAULT_CLASS_ID,
  DEFAULT_SCALE_ID,
  DEFAULT_SCHOOL_ID,
  generateId,
} from '../../modules/uygulama2/services/maarifDefaults';

export type SyncStatus = 'local' | 'pending' | 'syncing' | 'synced' | 'error';

interface WorkspaceContextValue {
  ready: boolean;
  user: User | null;
  cloudConfigured: boolean;
  syncStatus: SyncStatus;
  lastSyncError: string | null;
  schools: SchoolRecord[];
  classes: ClassRecord[];
  activeSchoolClasses: ClassRecord[];
  activeSchool: SchoolRecord | null;
  activeClass: ClassRecord | null;
  activeClassStudents: StudentRecord[];
  settings: UserSettingsRecord;
  refreshWorkspace: () => Promise<void>;
  setActiveSchool: (schoolId: string) => Promise<void>;
  setActiveClass: (classId: string) => Promise<void>;
  updateSettings: (patch: Partial<UserSettingsRecord>) => Promise<void>;
  addSchool: (name: string) => Promise<SchoolRecord>;
  renameSchool: (schoolId: string, name: string) => Promise<void>;
  deleteSchool: (schoolId: string) => Promise<boolean>;
  addClass: (name: string, schoolId?: string) => Promise<ClassRecord>;
  renameClass: (classId: string, name: string) => Promise<void>;
  moveClassToSchool: (classId: string, targetSchoolId: string) => Promise<boolean>;
  deleteClass: (classId: string) => Promise<boolean>;
  addStudent: (studentNo: string, fullName: string, classId?: string) => Promise<StudentRecord>;
  updateStudent: (studentId: string, patch: { studentNo?: string; fullName?: string }) => Promise<void>;
  deleteStudent: (studentId: string) => Promise<void>;
  clearClassStudents: (classId?: string) => Promise<void>;
  bulkAddOrReplaceStudents: (
    rows: Array<{ studentNo: string; fullName: string }>,
    mode: 'append' | 'replace',
    classId?: string
  ) => Promise<number>;
  sortClassStudents: (by: 'no' | 'name', classId?: string) => Promise<void>;
  syncPush: () => Promise<{ ok: boolean; error?: string }>;
  syncPull: () => Promise<{ ok: boolean; emptyCloud?: boolean; error?: string }>;
  markLocalDirty: () => void;
  signOut: () => Promise<void>;
  resetWorkspace: () => Promise<void>;
}

const FALLBACK_SETTINGS: UserSettingsRecord = {
  id: 'local_settings',
  theme: 'light',
  activeSchoolId: DEFAULT_SCHOOL_ID,
  activeClassId: DEFAULT_CLASS_ID,
  activeMaarifScaleId: DEFAULT_SCALE_ID,
  activeExamSessionId: '',
  teacherName: '',
  schoolManager: '',
  educationYear: '2025-2026',
  dismissedAnnouncements: [],
  uiPrefs: {},
  updatedAt: new Date().toISOString(),
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);

  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [settings, setSettings] = useState<UserSettingsRecord>(FALLBACK_SETTINGS);

  const loadFromDb = useCallback(async () => {
    await ensureInitialLocalData();
    const [loadedSchools, loadedClasses, loadedStudents, loadedSettings] = await Promise.all([
      localDb.schools.orderBy('sortOrder').toArray(),
      localDb.classes.orderBy('sortOrder').toArray(),
      localDb.students.orderBy('sortOrder').toArray(),
      localDb.userSettings.get('local_settings'),
    ]);

    const currentSettings = loadedSettings || FALLBACK_SETTINGS;
    let activeSchoolId = currentSettings.activeSchoolId;
    if (!loadedSchools.some((s) => s.id === activeSchoolId)) {
      activeSchoolId = loadedSchools[0]?.id || '';
    }

    let activeClassId = currentSettings.activeClassId;
    const activeClsObj = loadedClasses.find((c) => c.id === activeClassId);
    if (!activeClsObj || activeClsObj.schoolId !== activeSchoolId) {
      const firstForSchool = loadedClasses.find((c) => c.schoolId === activeSchoolId);
      activeClassId = firstForSchool?.id || loadedClasses[0]?.id || '';
      if (firstForSchool == null && loadedClasses[0]) {
        activeSchoolId = loadedClasses[0].schoolId;
      }
    }

    const normalizedSettings: UserSettingsRecord = {
      ...currentSettings,
      activeSchoolId,
      activeClassId,
    };

    if (
      normalizedSettings.activeSchoolId !== currentSettings.activeSchoolId ||
      normalizedSettings.activeClassId !== currentSettings.activeClassId
    ) {
      await localDb.userSettings.put(normalizedSettings);
    }

    setSchools(loadedSchools);
    setClasses(loadedClasses);
    setStudents(loadedStudents);
    setSettings(normalizedSettings);
    setReady(true);
  }, []);

  useEffect(() => {
    void loadFromDb();
  }, [loadFromDb]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    }
  }, [settings.theme]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      const sessionUser = data.session?.user ?? null;
      setUser(sessionUser);
      if (sessionUser) {
        setSyncStatus('pending');
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setSyncStatus(nextUser ? 'pending' : 'local');
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const markPendingIfSignedIn = useCallback(() => {
    if (user) {
      setSyncStatus('pending');
    }
  }, [user]);

  const refreshAndMarkDirty = useCallback(async () => {
    await loadFromDb();
    markPendingIfSignedIn();
  }, [loadFromDb, markPendingIfSignedIn]);

  const updateSettings = useCallback(async (patch: Partial<UserSettingsRecord>) => {
    const current = (await localDb.userSettings.get('local_settings')) || FALLBACK_SETTINGS;
    const next: UserSettingsRecord = {
      ...current,
      ...patch,
      uiPrefs: {
        ...current.uiPrefs,
        ...(patch.uiPrefs || {}),
      },
      updatedAt: new Date().toISOString(),
    };
    await localDb.userSettings.put(next);
    setSettings(next);
    markPendingIfSignedIn();
  }, [markPendingIfSignedIn]);

  const setActiveSchool = useCallback(
    async (schoolId: string) => {
      const firstClass = classes.find((c) => c.schoolId === schoolId);
      await updateSettings({
        activeSchoolId: schoolId,
        activeClassId: firstClass?.id || '',
      });
    },
    [classes, updateSettings]
  );

  const setActiveClass = useCallback(
    async (classId: string) => {
      const target = classes.find((c) => c.id === classId);
      if (!target) return;
      await updateSettings({
        activeSchoolId: target.schoolId,
        activeClassId: target.id,
      });
    },
    [classes, updateSettings]
  );

  const addSchool = useCallback(
    async (name: string) => {
      const now = new Date().toISOString();
      const newSchool: SchoolRecord = {
        id: generateId('sch'),
        name: name.trim() || 'Yeni Okul',
        sortOrder: schools.length,
        createdAt: now,
        updatedAt: now,
      };
      const defaultCls: ClassRecord = {
        id: generateId('cls'),
        schoolId: newSchool.id,
        name: '1. Sınıf',
        sortOrder: classes.length,
        createdAt: now,
        updatedAt: now,
      };
      await localDb.transaction('rw', [localDb.schools, localDb.classes], async () => {
        await localDb.schools.put(newSchool);
        await localDb.classes.put(defaultCls);
      });
      await updateSettings({
        activeSchoolId: newSchool.id,
        activeClassId: defaultCls.id,
      });
      await refreshAndMarkDirty();
      return newSchool;
    },
    [schools.length, classes.length, updateSettings, refreshAndMarkDirty]
  );

  const renameSchool = useCallback(
    async (schoolId: string, name: string) => {
      const existing = await localDb.schools.get(schoolId);
      if (!existing) return;
      await localDb.schools.put({
        ...existing,
        name: name.trim() || existing.name,
        updatedAt: new Date().toISOString(),
      });
      await refreshAndMarkDirty();
    },
    [refreshAndMarkDirty]
  );

  const deleteSchool = useCallback(
    async (schoolId: string) => {
      if (schools.length <= 1) return false;
      const clsIds = classes.filter((c) => c.schoolId === schoolId).map((c) => c.id);
      await localDb.transaction(
        'rw',
        [
          localDb.schools,
          localDb.classes,
          localDb.students,
          localDb.examSessions,
          localDb.examQuestions,
          localDb.examStudentScores,
          localDb.examRubricForms,
          localDb.maarifScaleClassSettings,
          localDb.maarifEvaluations,
        ],
        async () => {
          await localDb.schools.delete(schoolId);
          for (const cid of clsIds) {
            await localDb.classes.delete(cid);
            await localDb.students.where('classId').equals(cid).delete();
            const sessIds = (await localDb.examSessions.where('classId').equals(cid).toArray()).map(
              (s) => s.id
            );
            await localDb.examSessions.where('classId').equals(cid).delete();
            for (const sid of sessIds) {
              await localDb.examQuestions.where('examSessionId').equals(sid).delete();
              await localDb.examStudentScores.where('examSessionId').equals(sid).delete();
            }
            await localDb.examRubricForms.where('classId').equals(cid).delete();
            await localDb.maarifScaleClassSettings.where('classId').equals(cid).delete();
            await localDb.maarifEvaluations.where('classId').equals(cid).delete();
          }
        }
      );
      await refreshAndMarkDirty();
      return true;
    },
    [schools.length, classes, refreshAndMarkDirty]
  );

  const addClass = useCallback(
    async (name: string, schoolId?: string) => {
      const targetSchoolId = schoolId || settings.activeSchoolId || schools[0]?.id;
      const now = new Date().toISOString();
      const newCls: ClassRecord = {
        id: generateId('cls'),
        schoolId: targetSchoolId,
        name: name.trim() || 'Yeni Sınıf',
        sortOrder: classes.length,
        createdAt: now,
        updatedAt: now,
      };
      await localDb.classes.put(newCls);
      await updateSettings({
        activeSchoolId: targetSchoolId,
        activeClassId: newCls.id,
      });
      await refreshAndMarkDirty();
      return newCls;
    },
    [settings.activeSchoolId, schools, classes.length, updateSettings, refreshAndMarkDirty]
  );

  const renameClass = useCallback(
    async (classId: string, name: string) => {
      const existing = await localDb.classes.get(classId);
      if (!existing) return;
      await localDb.classes.put({
        ...existing,
        name: name.trim() || existing.name,
        updatedAt: new Date().toISOString(),
      });
      await refreshAndMarkDirty();
    },
    [refreshAndMarkDirty]
  );

  const moveClassToSchool = useCallback(
    async (classId: string, targetSchoolId: string): Promise<boolean> => {
      const existing = await localDb.classes.get(classId);
      if (!existing || existing.schoolId === targetSchoolId) return false;
      const siblingCount = await localDb.classes
        .where('schoolId')
        .equals(existing.schoolId)
        .count();
      if (siblingCount <= 1) return false;
      await localDb.classes.put({
        ...existing,
        schoolId: targetSchoolId,
        updatedAt: new Date().toISOString(),
      });
      if (settings.activeClassId === classId) {
        await updateSettings({ activeSchoolId: targetSchoolId });
      }
      await refreshAndMarkDirty();
      return true;
    },
    [settings.activeClassId, updateSettings, refreshAndMarkDirty]
  );

  const deleteClass = useCallback(
    async (classId: string) => {
      const target = classes.find((c) => c.id === classId);
      if (!target) return false;
      const siblingCount = classes.filter((c) => c.schoolId === target.schoolId).length;
      if (siblingCount <= 1) return false;

      await localDb.transaction(
        'rw',
        [
          localDb.classes,
          localDb.students,
          localDb.examSessions,
          localDb.examQuestions,
          localDb.examStudentScores,
          localDb.examRubricForms,
          localDb.maarifScaleClassSettings,
          localDb.maarifEvaluations,
        ],
        async () => {
          await localDb.classes.delete(classId);
          await localDb.students.where('classId').equals(classId).delete();
          const sessIds = (await localDb.examSessions.where('classId').equals(classId).toArray()).map(
            (s) => s.id
          );
          await localDb.examSessions.where('classId').equals(classId).delete();
          for (const sid of sessIds) {
            await localDb.examQuestions.where('examSessionId').equals(sid).delete();
            await localDb.examStudentScores.where('examSessionId').equals(sid).delete();
          }
          await localDb.examRubricForms.where('classId').equals(classId).delete();
          await localDb.maarifScaleClassSettings.where('classId').equals(classId).delete();
          await localDb.maarifEvaluations.where('classId').equals(classId).delete();
        }
      );
      await refreshAndMarkDirty();
      return true;
    },
    [classes, refreshAndMarkDirty]
  );

  const addStudent = useCallback(
    async (studentNo: string, fullName: string, classId?: string) => {
      const targetClassId = classId || settings.activeClassId;
      const existingCount = await localDb.students.where('classId').equals(targetClassId).count();
      const now = new Date().toISOString();
      const rec: StudentRecord = {
        id: generateId('stu'),
        classId: targetClassId,
        studentNo: studentNo.trim(),
        fullName: fullName.trim(),
        sortOrder: existingCount,
        createdAt: now,
        updatedAt: now,
      };
      await localDb.students.put(rec);
      await refreshAndMarkDirty();
      return rec;
    },
    [settings.activeClassId, refreshAndMarkDirty]
  );

  const updateStudent = useCallback(
    async (studentId: string, patch: { studentNo?: string; fullName?: string }) => {
      const existing = await localDb.students.get(studentId);
      if (!existing) return;
      await localDb.students.put({
        ...existing,
        studentNo: patch.studentNo !== undefined ? patch.studentNo.trim() : existing.studentNo,
        fullName: patch.fullName !== undefined ? patch.fullName.trim() : existing.fullName,
        updatedAt: new Date().toISOString(),
      });
      await refreshAndMarkDirty();
    },
    [refreshAndMarkDirty]
  );

  const deleteStudent = useCallback(
    async (studentId: string) => {
      const now = new Date().toISOString();
      await localDb.transaction(
        'rw',
        [
          localDb.students,
          localDb.examStudentScores,
          localDb.maarifEvaluations,
          localDb.examRubricForms,
        ],
        async () => {
          const existingStu = await localDb.students.get(studentId);
          await localDb.students.delete(studentId);
          await localDb.examStudentScores.where('studentId').equals(studentId).delete();
          await localDb.maarifEvaluations.where('studentId').equals(studentId).delete();
          if (existingStu) {
            const forms = await localDb.examRubricForms
              .where('classId')
              .equals(existingStu.classId)
              .toArray();
            const updatedForms = forms
              .filter((f) => f.scoresJson && studentId in f.scoresJson)
              .map((f) => {
                const nextScores = { ...f.scoresJson };
                delete nextScores[studentId];
                return { ...f, scoresJson: nextScores, updatedAt: now };
              });
            if (updatedForms.length > 0) {
              await localDb.examRubricForms.bulkPut(updatedForms);
            }
          }
        }
      );
      await refreshAndMarkDirty();
    },
    [refreshAndMarkDirty]
  );

  const clearClassStudents = useCallback(
    async (classId?: string) => {
      const targetClassId = classId || settings.activeClassId;
      const now = new Date().toISOString();
      const stuIds = (await localDb.students.where('classId').equals(targetClassId).toArray()).map(
        (s) => s.id
      );
      await localDb.transaction(
        'rw',
        [
          localDb.students,
          localDb.examStudentScores,
          localDb.maarifEvaluations,
          localDb.examRubricForms,
        ],
        async () => {
          await localDb.students.where('classId').equals(targetClassId).delete();
          for (const sid of stuIds) {
            await localDb.examStudentScores.where('studentId').equals(sid).delete();
            await localDb.maarifEvaluations.where('studentId').equals(sid).delete();
          }
          const forms = await localDb.examRubricForms
            .where('classId')
            .equals(targetClassId)
            .toArray();
          if (forms.length > 0) {
            await localDb.examRubricForms.bulkPut(
              forms.map((f) => ({ ...f, scoresJson: {}, updatedAt: now }))
            );
          }
        }
      );
      await refreshAndMarkDirty();
    },
    [settings.activeClassId, refreshAndMarkDirty]
  );

  const bulkAddOrReplaceStudents = useCallback(
    async (
      rows: Array<{ studentNo: string; fullName: string }>,
      mode: 'append' | 'replace',
      classId?: string
    ) => {
      const targetClassId = classId || settings.activeClassId;
      const now = new Date().toISOString();
      let inserted = 0;

      await localDb.transaction(
        'rw',
        [
          localDb.students,
          localDb.examStudentScores,
          localDb.maarifEvaluations,
          localDb.examRubricForms,
        ],
        async () => {
          if (mode === 'replace') {
            const oldIds = (
              await localDb.students.where('classId').equals(targetClassId).toArray()
            ).map((s) => s.id);
            await localDb.students.where('classId').equals(targetClassId).delete();
            for (const oid of oldIds) {
              await localDb.examStudentScores.where('studentId').equals(oid).delete();
              await localDb.maarifEvaluations.where('studentId').equals(oid).delete();
            }
            const forms = await localDb.examRubricForms
              .where('classId')
              .equals(targetClassId)
              .toArray();
            if (forms.length > 0) {
              await localDb.examRubricForms.bulkPut(
                forms.map((f) => ({ ...f, scoresJson: {}, updatedAt: now }))
              );
            }
          }

          const currentCount = await localDb.students.where('classId').equals(targetClassId).count();
          const newRecords: StudentRecord[] = rows
            .filter((r) => r.fullName.trim())
            .map((r, idx) => ({
              id: generateId(`stu_${idx}`),
              classId: targetClassId,
              studentNo: r.studentNo.trim(),
              fullName: r.fullName.trim(),
              sortOrder: currentCount + idx,
              createdAt: now,
              updatedAt: now,
            }));

          if (newRecords.length > 0) {
            await localDb.students.bulkPut(newRecords);
          }
          inserted = newRecords.length;
        }
      );

      await refreshAndMarkDirty();
      return inserted;
    },
    [settings.activeClassId, refreshAndMarkDirty]
  );

  const sortClassStudents = useCallback(
    async (by: 'no' | 'name', classId?: string) => {
      const targetClassId = classId || settings.activeClassId;
      const list = await localDb.students.where('classId').equals(targetClassId).toArray();
      const sorted = [...list].sort((a, b) => {
        if (by === 'no') {
          if (!a.studentNo && !b.studentNo) return a.fullName.localeCompare(b.fullName, 'tr-TR');
          if (!a.studentNo) return 1;
          if (!b.studentNo) return -1;
          return compareStudentNo(a.studentNo, b.studentNo);
        }
        return a.fullName.localeCompare(b.fullName, 'tr-TR');
      });
      await localDb.students.bulkPut(
        sorted.map((s, idx) => ({
          ...s,
          sortOrder: idx,
        }))
      );
      await refreshAndMarkDirty();
    },
    [settings.activeClassId, refreshAndMarkDirty]
  );

  const syncPush = useCallback(async () => {
    if (!user) return { ok: false, error: 'Senkronizasyon için giriş yapmalısınız.' };
    setSyncStatus('syncing');
    setLastSyncError(null);
    const res = await pushAllToCloud(user.id, localDb, {
      email: user.email,
      fullName: settings.teacherName || undefined,
    });
    if (res.ok) {
      setSyncStatus('synced');
    } else {
      setSyncStatus('error');
      setLastSyncError(res.error || 'Bilinmeyen hata');
    }
    return res;
  }, [user, settings.teacherName]);

  const syncPull = useCallback(async () => {
    if (!user) return { ok: false, error: 'Senkronizasyon için giriş yapmalısınız.' };
    setSyncStatus('syncing');
    setLastSyncError(null);
    const res = await pullAllFromCloud(user.id);
    if (res.ok) {
      if (res.emptyCloud) {
        setSyncStatus('pending');
      } else {
        await loadFromDb();
        setSyncStatus('synced');
      }
    } else {
      setSyncStatus('error');
      setLastSyncError(res.error || 'Bilinmeyen hata');
    }
    return res;
  }, [user, loadFromDb]);

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setSyncStatus('local');
  }, []);

  const resetWorkspace = useCallback(async () => {
    await resetAllLocalData();
    await loadFromDb();
    markPendingIfSignedIn();
  }, [loadFromDb, markPendingIfSignedIn]);

  const activeSchoolClasses = useMemo(
    () => classes.filter((c) => c.schoolId === settings.activeSchoolId),
    [classes, settings.activeSchoolId]
  );

  const activeSchool = useMemo(
    () => schools.find((s) => s.id === settings.activeSchoolId) || null,
    [schools, settings.activeSchoolId]
  );

  const activeClass = useMemo(
    () => classes.find((c) => c.id === settings.activeClassId) || null,
    [classes, settings.activeClassId]
  );

  const activeClassStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === settings.activeClassId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [students, settings.activeClassId]
  );

  const value: WorkspaceContextValue = {
    ready,
    user,
    cloudConfigured: isCloudConfigured,
    syncStatus,
    lastSyncError,
    schools,
    classes,
    activeSchoolClasses,
    activeSchool,
    activeClass,
    activeClassStudents,
    settings,
    refreshWorkspace: loadFromDb,
    setActiveSchool,
    setActiveClass,
    updateSettings,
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
    syncPush,
    syncPull,
    markLocalDirty: markPendingIfSignedIn,
    signOut,
    resetWorkspace,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within WorkspaceProvider');
  }
  return ctx;
}
