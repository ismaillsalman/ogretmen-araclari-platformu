import { useCallback, useEffect, useMemo, useState } from 'react';
import { useWorkspace } from '../../../core/context/WorkspaceContext';
import { localDb } from '../../../core/db/localDb';
import type {
  AnalyticRubric,
  HolisticRubric,
  MaarifEvaluationRecord,
  MaarifScaleClassSettingRecord,
  MaarifScaleRecord,
  MaarifScaleType,
} from '../../../core/db/types';
import { distributeScore, sumScores, validateTotalScore } from '../services/distribution';
import {
  DEFAULT_HOLISTIC_RUBRIC,
  DEFAULT_RUBRIC,
  buildScaleDefaultTitle,
  cloneDeep,
  createMaarifScale,
} from '../services/maarifDefaults';
import type { ResolvedMaarifClass } from '../services/maarifExcel';

export interface MaarifStudentRow {
  studentId: string;
  studentNo: string;
  fullName: string;
  scores: (number | null)[];
  totalSum: number | null;
  holisticScore: number | null;
  isLocked: boolean;
}

export function useMaarifStore() {
  const {
    schools,
    classes,
    activeSchool,
    activeClass,
    activeClassStudents,
    settings,
    updateSettings,
    markLocalDirty,
  } = useWorkspace();

  const [scales, setScales] = useState<MaarifScaleRecord[]>([]);
  const [classSettings, setClassSettings] = useState<MaarifScaleClassSettingRecord[]>([]);
  const [evaluations, setEvaluations] = useState<MaarifEvaluationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadMaarifData = useCallback(async () => {
    setLoading(true);
    const [loadedScales, loadedClassSettings, loadedEvals] = await Promise.all([
      localDb.maarifScales.orderBy('sortOrder').toArray(),
      localDb.maarifScaleClassSettings.toArray(),
      localDb.maarifEvaluations.toArray(),
    ]);

    setScales(loadedScales);
    setClassSettings(loadedClassSettings);
    setEvaluations(loadedEvals);

    if (
      loadedScales.length > 0 &&
      !loadedScales.some((s) => s.id === settings.activeMaarifScaleId)
    ) {
      await updateSettings({ activeMaarifScaleId: loadedScales[0].id });
    }
    setLoading(false);
  }, [settings.activeMaarifScaleId, updateSettings]);

  useEffect(() => {
    void loadMaarifData();
  }, [loadMaarifData]);

  const activeScale = useMemo(
    () => scales.find((s) => s.id === settings.activeMaarifScaleId) || scales[0] || null,
    [scales, settings.activeMaarifScaleId]
  );

  const activeClassTitle = useMemo(() => {
    if (!activeScale || !activeClass) return '';
    const custom = classSettings.find(
      (cs) => cs.scaleId === activeScale.id && cs.classId === activeClass.id
    );
    if (custom?.customTitle?.trim()) return custom.customTitle.trim();
    return buildScaleDefaultTitle(
      activeScale.name,
      activeClass.name,
      activeScale.scaleType,
      activeSchool?.name
    );
  }, [activeScale, activeClass, activeSchool, classSettings]);

  const studentRows: MaarifStudentRow[] = useMemo(() => {
    if (!activeScale || !activeClass) return [];
    const evalMap = new Map(
      evaluations
        .filter((ev) => ev.scaleId === activeScale.id && ev.classId === activeClass.id)
        .map((ev) => [ev.studentId, ev])
    );

    return activeClassStudents.map((st) => {
      const ev = evalMap.get(st.id);
      const scores = Array.isArray(ev?.scores)
        ? Array.from({ length: 6 }, (_, i) => ev!.scores![i] ?? null)
        : [null, null, null, null, null, null];
      const { sum } = sumScores(scores);
      return {
        studentId: st.id,
        studentNo: st.studentNo,
        fullName: st.fullName,
        scores,
        totalSum: sum,
        holisticScore: ev?.holisticScore ?? null,
        isLocked: Boolean(ev?.isLocked),
      };
    });
  }, [activeScale, activeClass, activeClassStudents, evaluations]);

  const selectScale = useCallback(
    async (scaleId: string) => {
      await updateSettings({ activeMaarifScaleId: scaleId });
    },
    [updateSettings]
  );

  const addScale = useCallback(
    async (name: string, scaleType: MaarifScaleType, subtitle?: string) => {
      const newScale = createMaarifScale({
        name,
        scaleType,
        subtitle,
        sortOrder: scales.length,
      });
      await localDb.maarifScales.put(newScale);
      await updateSettings({ activeMaarifScaleId: newScale.id });
      await loadMaarifData();
      markLocalDirty();
      return newScale;
    },
    [scales.length, updateSettings, loadMaarifData, markLocalDirty]
  );

  const deleteScale = useCallback(
    async (scaleId: string) => {
      if (scales.length <= 1) return false;
      await localDb.transaction(
        'rw',
        [localDb.maarifScales, localDb.maarifScaleClassSettings, localDb.maarifEvaluations],
        async () => {
          await localDb.maarifScales.delete(scaleId);
          await localDb.maarifScaleClassSettings.where('scaleId').equals(scaleId).delete();
          await localDb.maarifEvaluations.where('scaleId').equals(scaleId).delete();
        }
      );
      await loadMaarifData();
      markLocalDirty();
      return true;
    },
    [scales.length, loadMaarifData, markLocalDirty]
  );

  const updateScaleMetaAndRubric = useCallback(
    async (
      scaleId: string,
      patch: {
        name?: string;
        subtitle?: string;
        rubricJson?: AnalyticRubric | HolisticRubric;
      }
    ) => {
      const existing = await localDb.maarifScales.get(scaleId);
      if (!existing) return;
      const updated: MaarifScaleRecord = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      await localDb.maarifScales.put(updated);
      setScales((prev) => prev.map((s) => (s.id === scaleId ? updated : s)));
      markLocalDirty();
    },
    [markLocalDirty]
  );

  const resetScaleRubric = useCallback(
    async (scaleId: string) => {
      const existing = await localDb.maarifScales.get(scaleId);
      if (!existing) return;
      const defaultRubric =
        existing.scaleType === 'holistic_5'
          ? cloneDeep(DEFAULT_HOLISTIC_RUBRIC)
          : cloneDeep(DEFAULT_RUBRIC);
      await updateScaleMetaAndRubric(scaleId, { rubricJson: defaultRubric });
    },
    [updateScaleMetaAndRubric]
  );

  const updateCustomTitle = useCallback(
    async (title: string) => {
      if (!activeScale || !activeClass) return;
      const rec: MaarifScaleClassSettingRecord = {
        id: `${activeScale.id}__${activeClass.id}`,
        scaleId: activeScale.id,
        classId: activeClass.id,
        customTitle: title.trim(),
        updatedAt: new Date().toISOString(),
      };
      await localDb.maarifScaleClassSettings.put(rec);
      setClassSettings((prev) => {
        const idx = prev.findIndex((x) => x.id === rec.id);
        if (idx === -1) return [...prev, rec];
        const copy = prev.slice();
        copy[idx] = rec;
        return copy;
      });
      markLocalDirty();
    },
    [activeScale, activeClass, markLocalDirty]
  );

  const upsertEvaluation = useCallback(
    async (
      studentId: string,
      updater: (prev: MaarifEvaluationRecord) => Partial<MaarifEvaluationRecord>
    ) => {
      if (!activeScale || !activeClass) return;
      const id = `${activeScale.id}__${activeClass.id}__${studentId}`;
      const existing = evaluations.find((e) => e.id === id) || {
        id,
        scaleId: activeScale.id,
        classId: activeClass.id,
        studentId,
        scores: activeScale.scaleType === 'analytic_6x3' ? [null, null, null, null, null, null] : null,
        holisticScore: null,
        isLocked: false,
        updatedAt: new Date().toISOString(),
      };
      const next: MaarifEvaluationRecord = {
        ...existing,
        ...updater(existing),
        updatedAt: new Date().toISOString(),
      };
      await localDb.maarifEvaluations.put(next);
      setEvaluations((prev) => {
        const idx = prev.findIndex((e) => e.id === id);
        if (idx === -1) return [...prev, next];
        const copy = prev.slice();
        copy[idx] = next;
        return copy;
      });
      markLocalDirty();
    },
    [activeScale, activeClass, evaluations, markLocalDirty]
  );

  const setCriterionScore = useCallback(
    async (studentId: string, criterionIdx: number, val: number | null) => {
      await upsertEvaluation(studentId, (prev) => {
        const arr = Array.isArray(prev.scores)
          ? prev.scores.slice(0, 6)
          : [null, null, null, null, null, null];
        while (arr.length < 6) arr.push(null);
        arr[criterionIdx] = val;
        return { scores: arr };
      });
    },
    [upsertEvaluation]
  );

  const distributeFromTotal = useCallback(
    async (studentId: string, rawTotal: string | number): Promise<{ ok: boolean; error?: string }> => {
      const check = validateTotalScore(rawTotal);
      if (!check.valid || check.value === null) {
        return { ok: false, error: check.error || 'Toplam puan 6 ile 18 arasında olmalı' };
      }
      const currentRow = studentRows.find((r) => r.studentId === studentId);
      const prevNums =
        currentRow && currentRow.scores.every((s) => typeof s === 'number')
          ? (currentRow.scores as number[])
          : null;
      const distributed = distributeScore(check.value, { previous: prevNums });
      await upsertEvaluation(studentId, () => ({ scores: distributed }));
      return { ok: true };
    },
    [studentRows, upsertEvaluation]
  );

  const redistributeStudent = useCallback(
    async (studentId: string): Promise<boolean> => {
      const row = studentRows.find((r) => r.studentId === studentId);
      if (!row || row.isLocked || row.totalSum === null) return false;
      const check = validateTotalScore(row.totalSum);
      if (!check.valid || check.value === null) return false;
      const prevNums = row.scores.every((s) => typeof s === 'number')
        ? (row.scores as number[])
        : null;
      const distributed = distributeScore(check.value, { previous: prevNums });
      await upsertEvaluation(studentId, () => ({ scores: distributed }));
      return true;
    },
    [studentRows, upsertEvaluation]
  );

  const redistributeAllUnlocked = useCallback(async (): Promise<number> => {
    if (!activeScale || !activeClass) return 0;
    const updates: MaarifEvaluationRecord[] = [];
    const now = new Date().toISOString();
    for (const row of studentRows) {
      if (row.isLocked || row.totalSum === null) continue;
      const check = validateTotalScore(row.totalSum);
      if (!check.valid || check.value === null) continue;
      const prevNums = row.scores.every((s) => typeof s === 'number')
        ? (row.scores as number[])
        : null;
      const distributed = distributeScore(check.value, { previous: prevNums });
      updates.push({
        id: `${activeScale.id}__${activeClass.id}__${row.studentId}`,
        scaleId: activeScale.id,
        classId: activeClass.id,
        studentId: row.studentId,
        scores: distributed,
        holisticScore: null,
        isLocked: false,
        updatedAt: now,
      });
    }
    if (updates.length > 0) {
      await localDb.maarifEvaluations.bulkPut(updates);
      await loadMaarifData();
      markLocalDirty();
    }
    return updates.length;
  }, [activeScale, activeClass, studentRows, loadMaarifData, markLocalDirty]);

  const setHolisticScore = useCallback(
    async (studentId: string, score: number | null) => {
      await upsertEvaluation(studentId, () => ({ holisticScore: score }));
    },
    [upsertEvaluation]
  );

  const toggleLock = useCallback(
    async (studentId: string) => {
      await upsertEvaluation(studentId, (prev) => ({ isLocked: !prev.isLocked }));
    },
    [upsertEvaluation]
  );

  const clearScaleScoresForClass = useCallback(async () => {
    if (!activeScale || !activeClass) return;
    const toDelete = evaluations
      .filter((e) => e.scaleId === activeScale.id && e.classId === activeClass.id)
      .map((e) => e.id);
    if (toDelete.length) {
      await localDb.maarifEvaluations.bulkDelete(toDelete);
      await loadMaarifData();
      markLocalDirty();
    }
  }, [activeScale, activeClass, evaluations, loadMaarifData, markLocalDirty]);

  const buildResolvedClass = useCallback(
    async (clsId: string): Promise<ResolvedMaarifClass | null> => {
      if (!activeScale) return null;
      const cls = classes.find((c) => c.id === clsId);
      if (!cls) return null;
      const sch = schools.find((s) => s.id === cls.schoolId);
      const clsStudents = (await localDb.students.where('classId').equals(cls.id).toArray()).sort(
        (a, b) => a.sortOrder - b.sortOrder
      );
      const clsEvals = new Map(
        evaluations
          .filter((e) => e.scaleId === activeScale.id && e.classId === cls.id)
          .map((e) => [e.studentId, e])
      );
      const custom = classSettings.find(
        (cs) => cs.scaleId === activeScale.id && cs.classId === cls.id
      );

      return {
        id: cls.id,
        schoolId: cls.schoolId,
        schoolName: sch?.name || '',
        name: cls.name,
        title:
          custom?.customTitle?.trim() ||
          buildScaleDefaultTitle(activeScale.name, cls.name, activeScale.scaleType, sch?.name),
        students: clsStudents.map((st) => {
          const ev = clsEvals.get(st.id);
          return {
            id: st.id,
            studentNo: st.studentNo,
            fullName: st.fullName,
            scores: ev?.scores || [null, null, null, null, null, null],
            holisticScore: ev?.holisticScore ?? null,
            locked: Boolean(ev?.isLocked),
          };
        }),
      };
    },
    [activeScale, classes, schools, evaluations, classSettings]
  );

  const buildAllResolvedClasses = useCallback(async (): Promise<ResolvedMaarifClass[]> => {
    const out: ResolvedMaarifClass[] = [];
    for (const cls of classes) {
      const resolved = await buildResolvedClass(cls.id);
      if (resolved) out.push(resolved);
    }
    return out;
  }, [classes, buildResolvedClass]);

  return {
    loading,
    scales,
    activeScale,
    activeClassTitle,
    studentRows,
    selectScale,
    addScale,
    deleteScale,
    updateScaleMetaAndRubric,
    resetScaleRubric,
    updateCustomTitle,
    setCriterionScore,
    distributeFromTotal,
    redistributeStudent,
    redistributeAllUnlocked,
    setHolisticScore,
    toggleLock,
    clearScaleScoresForClass,
    buildResolvedClass,
    buildAllResolvedClasses,
  };
}
