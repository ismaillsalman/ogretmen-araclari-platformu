import { useCallback, useEffect, useMemo, useState } from 'react';
import { useWorkspace } from '../../../core/context/WorkspaceContext';
import { localDb } from '../../../core/db/localDb';
import type {
  ExamQuestionRecord,
  ExamRubricFormRecord,
  ExamSessionRecord,
  ExamStudentScoreRecord,
  RubricFormType,
  UploadFormat,
} from '../../../core/db/types';
import { generateId } from '../../uygulama2/services/maarifDefaults';
import { distributeExamScores } from '../services/examCalculations';

export interface JoinedExamStudent {
  studentId: string;
  studentNo: string;
  fullName: string;
  scores: number[];
  totalScore: number;
  targetTotal: number;
  isAbsent: boolean;
  rawScores: Record<string, string>;
}

export function useExamStore() {
  const {
    activeClass,
    activeClassStudents,
    settings,
    updateSettings,
    refreshWorkspace,
    markLocalDirty,
  } = useWorkspace();

  const [sessions, setSessions] = useState<ExamSessionRecord[]>([]);
  const [questions, setQuestions] = useState<ExamQuestionRecord[]>([]);
  const [scoreRecords, setScoreRecords] = useState<ExamStudentScoreRecord[]>([]);
  const [outcomePools, setOutcomePools] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);

  const loadPools = useCallback(async () => {
    const defaultJson = (await import('../data/defaultOutcomes.json')).default as Record<
      string,
      string[]
    >;
    const customRows = await localDb.examOutcomePools.toArray();
    const merged: Record<string, string[]> = { ...defaultJson };
    for (const row of customRows) {
      if (row.outcomes.length === 0 && row.courseName in merged) {
        delete merged[row.courseName];
      } else {
        merged[row.courseName] = row.outcomes;
      }
    }
    setOutcomePools(merged);
  }, []);

  const loadClassExams = useCallback(async () => {
    if (!activeClass) {
      setSessions([]);
      setQuestions([]);
      setScoreRecords([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    let classSessions = await localDb.examSessions
      .where('classId')
      .equals(activeClass.id)
      .toArray();

    if (classSessions.length === 0) {
      const now = new Date().toISOString();
      const newSession: ExamSessionRecord = {
        id: generateId('exam'),
        classId: activeClass.id,
        courseName: 'Fen Bilimleri',
        term: '1. Dönem',
        examNo: '1. Yazılı',
        uploadFormat: 'ortaokul',
        importedHeaders: [],
        questionCount: 5,
        showManagerSign: false,
        createdAt: now,
        updatedAt: now,
      };
      const defaultQs: ExamQuestionRecord[] = Array.from({ length: 5 }, (_, idx) => ({
        id: `${newSession.id}__q${idx}`,
        examSessionId: newSession.id,
        questionIndex: idx,
        maxScore: 20,
        outcomeText: '',
      }));
      await localDb.transaction('rw', [localDb.examSessions, localDb.examQuestions], async () => {
        await localDb.examSessions.put(newSession);
        await localDb.examQuestions.bulkPut(defaultQs);
      });
      classSessions = [newSession];
    }

    const activeSess =
      classSessions.find((s) => s.id === settings.activeExamSessionId) || classSessions[0];
    if (activeSess.id !== settings.activeExamSessionId) {
      await updateSettings({ activeExamSessionId: activeSess.id });
    }

    const [qs, scores] = await Promise.all([
      localDb.examQuestions
        .where('examSessionId')
        .equals(activeSess.id)
        .sortBy('questionIndex'),
      localDb.examStudentScores.where('examSessionId').equals(activeSess.id).toArray(),
    ]);

    setSessions(classSessions);
    setQuestions(qs);
    setScoreRecords(scores);
    setLoading(false);
  }, [activeClass, settings.activeExamSessionId, updateSettings]);

  useEffect(() => {
    void loadPools();
  }, [loadPools]);

  useEffect(() => {
    void loadClassExams();
  }, [loadClassExams]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === settings.activeExamSessionId) || sessions[0] || null,
    [sessions, settings.activeExamSessionId]
  );

  const joinedStudents: JoinedExamStudent[] = useMemo(() => {
    const scoreMap = new Map(scoreRecords.map((r) => [r.studentId, r]));
    const qCount = activeSession?.questionCount || questions.length || 5;
    return activeClassStudents.map((st) => {
      const rec = scoreMap.get(st.id);
      const rawArr = rec?.scores || [];
      const normalized = Array.from({ length: qCount }, (_, i) => Number(rawArr[i]) || 0);
      const questionSum = normalized.reduce((a, b) => a + b, 0);
      const targetTotal =
        rec && Number.isFinite(rec.totalScore) ? rec.totalScore : questionSum;
      return {
        studentId: st.id,
        studentNo: st.studentNo,
        fullName: st.fullName,
        scores: normalized,
        totalScore: rec ? questionSum : 0,
        targetTotal,
        isAbsent: Boolean(rec?.isAbsent),
        rawScores: rec?.rawScores || {},
      };
    });
  }, [activeClassStudents, scoreRecords, activeSession, questions.length]);

  const selectSession = useCallback(
    async (sessionId: string) => {
      await updateSettings({ activeExamSessionId: sessionId });
    },
    [updateSettings]
  );

  const createSession = useCallback(
    async (courseName = 'Yeni Sınav', term = '1. Dönem', examNo = '1. Yazılı') => {
      if (!activeClass) return;
      const now = new Date().toISOString();
      const newSession: ExamSessionRecord = {
        id: generateId('exam'),
        classId: activeClass.id,
        courseName,
        term,
        examNo,
        uploadFormat: 'ortaokul',
        importedHeaders: [],
        questionCount: 5,
        showManagerSign: false,
        createdAt: now,
        updatedAt: now,
      };
      const defaultQs: ExamQuestionRecord[] = Array.from({ length: 5 }, (_, idx) => ({
        id: `${newSession.id}__q${idx}`,
        examSessionId: newSession.id,
        questionIndex: idx,
        maxScore: 20,
        outcomeText: '',
      }));
      await localDb.transaction('rw', [localDb.examSessions, localDb.examQuestions], async () => {
        await localDb.examSessions.put(newSession);
        await localDb.examQuestions.bulkPut(defaultQs);
      });
      await updateSettings({ activeExamSessionId: newSession.id });
      await loadClassExams();
      markLocalDirty();
    },
    [activeClass, updateSettings, loadClassExams, markLocalDirty]
  );

  const updateSession = useCallback(
    async (patch: Partial<ExamSessionRecord>) => {
      if (!activeSession) return;
      const updated: ExamSessionRecord = {
        ...activeSession,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      await localDb.examSessions.put(updated);
      setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      markLocalDirty();
    },
    [activeSession, markLocalDirty]
  );

  const deleteSession = useCallback(
    async (sessionId: string): Promise<boolean> => {
      if (sessions.length <= 1) return false;
      const remaining = sessions.filter((s) => s.id !== sessionId);
      if (remaining.length === sessions.length) return false;

      await localDb.transaction(
        'rw',
        [localDb.examSessions, localDb.examQuestions, localDb.examStudentScores],
        async () => {
          await localDb.examSessions.delete(sessionId);
          await localDb.examQuestions.where('examSessionId').equals(sessionId).delete();
          await localDb.examStudentScores.where('examSessionId').equals(sessionId).delete();
        }
      );

      if (settings.activeExamSessionId === sessionId) {
        await updateSettings({ activeExamSessionId: remaining[0].id });
      }
      await loadClassExams();
      markLocalDirty();
      return true;
    },
    [sessions, settings.activeExamSessionId, updateSettings, loadClassExams, markLocalDirty]
  );

  const setQuestionCount = useCallback(
    async (newCount: number) => {
      if (!activeSession) return;
      const count = Math.max(1, Math.min(50, Math.round(newCount)));
      const nextQs: ExamQuestionRecord[] = Array.from({ length: count }, (_, idx) => {
        const existing = questions.find((q) => q.questionIndex === idx);
        return (
          existing || {
            id: `${activeSession.id}__q${idx}`,
            examSessionId: activeSession.id,
            questionIndex: idx,
            maxScore: 10,
            outcomeText: '',
          }
        );
      });

      await localDb.transaction(
        'rw',
        [localDb.examSessions, localDb.examQuestions, localDb.examStudentScores],
        async () => {
          await localDb.examQuestions.where('examSessionId').equals(activeSession.id).delete();
          await localDb.examQuestions.bulkPut(nextQs);
          await localDb.examSessions.put({
            ...activeSession,
            questionCount: count,
            updatedAt: new Date().toISOString(),
          });

          const existingScores = await localDb.examStudentScores
            .where('examSessionId')
            .equals(activeSession.id)
            .toArray();
          const adjusted = existingScores.map((sc) => {
            const arr = Array.from({ length: count }, (_, i) => Number(sc.scores[i]) || 0);
            return {
              ...sc,
              scores: arr,
              totalScore: arr.reduce((a, b) => a + b, 0),
              updatedAt: new Date().toISOString(),
            };
          });
          if (adjusted.length) await localDb.examStudentScores.bulkPut(adjusted);
        }
      );

      await loadClassExams();
      markLocalDirty();
    },
    [activeSession, questions, loadClassExams, markLocalDirty]
  );

  const updateQuestion = useCallback(
    async (questionIndex: number, patch: { maxScore?: number; outcomeText?: string }) => {
      if (!activeSession) return;
      const existing = questions.find((q) => q.questionIndex === questionIndex);
      const next: ExamQuestionRecord = {
        id: existing?.id || `${activeSession.id}__q${questionIndex}`,
        examSessionId: activeSession.id,
        questionIndex,
        maxScore: patch.maxScore !== undefined ? patch.maxScore : existing?.maxScore ?? 10,
        outcomeText:
          patch.outcomeText !== undefined ? patch.outcomeText : existing?.outcomeText ?? '',
      };
      await localDb.examQuestions.put(next);
      setQuestions((prev) => {
        const idx = prev.findIndex((q) => q.questionIndex === questionIndex);
        if (idx === -1) return [...prev, next].sort((a, b) => a.questionIndex - b.questionIndex);
        const copy = prev.slice();
        copy[idx] = next;
        return copy;
      });
      markLocalDirty();
    },
    [activeSession, questions, markLocalDirty]
  );

  const resetQuestionSettings = useCallback(async () => {
    if (!activeSession) return;
    const defaultQs: ExamQuestionRecord[] = Array.from({ length: 5 }, (_, idx) => ({
      id: `${activeSession.id}__q${idx}`,
      examSessionId: activeSession.id,
      questionIndex: idx,
      maxScore: 20,
      outcomeText: '',
    }));
    const now = new Date().toISOString();
    await localDb.transaction(
      'rw',
      [localDb.examSessions, localDb.examQuestions, localDb.examStudentScores],
      async () => {
        await localDb.examQuestions.where('examSessionId').equals(activeSession.id).delete();
        await localDb.examQuestions.bulkPut(defaultQs);
        await localDb.examSessions.put({
          ...activeSession,
          questionCount: 5,
          updatedAt: now,
        });
        const existingScores = await localDb.examStudentScores
          .where('examSessionId')
          .equals(activeSession.id)
          .toArray();
        if (existingScores.length > 0) {
          const resized = existingScores.map((sc) => {
            const arr = Array.from({ length: 5 }, (_, i) =>
              Math.max(0, Math.min(20, Number(sc.scores[i]) || 0))
            );
            return {
              ...sc,
              scores: arr,
              totalScore: arr.reduce((a, b) => a + b, 0),
              updatedAt: now,
            };
          });
          await localDb.examStudentScores.bulkPut(resized);
        }
      }
    );
    await loadClassExams();
    markLocalDirty();
  }, [activeSession, loadClassExams, markLocalDirty]);

  const updateStudentScore = useCallback(
    async (
      studentId: string,
      updater: (prev: ExamStudentScoreRecord) => Partial<ExamStudentScoreRecord>
    ) => {
      if (!activeSession) return;
      const qCount = activeSession.questionCount || questions.length || 5;
      const existing = scoreRecords.find((r) => r.studentId === studentId) || {
        id: `${activeSession.id}__${studentId}`,
        examSessionId: activeSession.id,
        studentId,
        scores: new Array<number>(qCount).fill(0),
        totalScore: 0,
        isAbsent: false,
        rawScores: {},
        updatedAt: new Date().toISOString(),
      };
      const patch = updater(existing);
      const nextScores = patch.scores ?? existing.scores;
      const next: ExamStudentScoreRecord = {
        ...existing,
        ...patch,
        scores: nextScores,
        totalScore:
          patch.totalScore !== undefined
            ? patch.totalScore
            : nextScores.reduce((a, b) => a + b, 0),
        updatedAt: new Date().toISOString(),
      };
      await localDb.examStudentScores.put(next);
      setScoreRecords((prev) => {
        const idx = prev.findIndex((r) => r.studentId === studentId);
        if (idx === -1) return [...prev, next];
        const copy = prev.slice();
        copy[idx] = next;
        return copy;
      });
      markLocalDirty();
    },
    [activeSession, questions.length, scoreRecords, markLocalDirty]
  );

  const bulkSetQuestionScore = useCallback(
    async (questionIndex: number, score: number) => {
      if (!activeSession) return;
      const qCount = activeSession.questionCount || questions.length || 5;
      if (questionIndex < 0 || questionIndex >= qCount) return;
      const qMax = questions.find((q) => q.questionIndex === questionIndex)?.maxScore ?? 10;
      const clamped = Math.max(0, Math.min(score, qMax));
      const now = new Date().toISOString();

      const updatedList: ExamStudentScoreRecord[] = joinedStudents.map((st) => {
        const nextArr = st.scores.slice(0, qCount);
        while (nextArr.length < qCount) nextArr.push(0);
        if (!st.isAbsent) {
          nextArr[questionIndex] = clamped;
        }
        return {
          id: `${activeSession.id}__${st.studentId}`,
          examSessionId: activeSession.id,
          studentId: st.studentId,
          scores: nextArr,
          totalScore: st.isAbsent ? 0 : nextArr.reduce((a, b) => a + b, 0),
          isAbsent: st.isAbsent,
          rawScores: st.rawScores,
          updatedAt: now,
        };
      });

      await localDb.examStudentScores.bulkPut(updatedList);
      setScoreRecords(updatedList);
      markLocalDirty();
    },
    [activeSession, questions, joinedStudents, markLocalDirty]
  );

  const applyRawColumnToTotals = useCallback(
    async (headerName: string) => {
      if (!activeSession) return 0;
      const now = new Date().toISOString();
      let count = 0;
      const updates: ExamStudentScoreRecord[] = [];
      for (const st of joinedStudents) {
        if (!st.isAbsent && st.rawScores[headerName] !== undefined) {
          const raw = String(st.rawScores[headerName]).trim();
          const val =
            raw === '' || raw.toUpperCase() === 'G' || raw === '-'
              ? 0
              : parseFloat(raw.replace(',', '.')) || 0;
          updates.push({
            id: `${activeSession.id}__${st.studentId}`,
            examSessionId: activeSession.id,
            studentId: st.studentId,
            scores: st.scores,
            totalScore: val,
            isAbsent: st.isAbsent,
            rawScores: st.rawScores,
            updatedAt: now,
          });
          count++;
        }
      }
      if (updates.length) {
        await localDb.examStudentScores.bulkPut(updates);
        setScoreRecords((prev) => {
          const map = new Map(prev.map((r) => [r.studentId, r]));
          for (const u of updates) map.set(u.studentId, u);
          return Array.from(map.values());
        });
        markLocalDirty();
      }
      return count;
    },
    [activeSession, joinedStudents, markLocalDirty]
  );

  const distributeAllTotals = useCallback(
    async (customTotals: Record<string, number>) => {
      if (!activeSession) return;
      const maxScores = questions.map((q) => Number(q.maxScore) || 0);
      const now = new Date().toISOString();
      const updates: ExamStudentScoreRecord[] = joinedStudents.map((st) => {
        if (st.isAbsent) {
          return {
            id: `${activeSession.id}__${st.studentId}`,
            examSessionId: activeSession.id,
            studentId: st.studentId,
            scores: st.scores,
            totalScore: st.totalScore,
            isAbsent: true,
            rawScores: st.rawScores,
            updatedAt: now,
          };
        }
        const target = customTotals[st.studentId] ?? st.targetTotal;
        const distributed = distributeExamScores(target, maxScores);
        return {
          id: `${activeSession.id}__${st.studentId}`,
          examSessionId: activeSession.id,
          studentId: st.studentId,
          scores: distributed,
          totalScore: distributed.reduce((a, b) => a + b, 0),
          isAbsent: false,
          rawScores: st.rawScores,
          updatedAt: now,
        };
      });
      await localDb.examStudentScores.bulkPut(updates);
      setScoreRecords(updates);
      markLocalDirty();
    },
    [activeSession, questions, joinedStudents, markLocalDirty]
  );

  const importEokulGridStudents = useCallback(
    async (
      rows: Array<{ studentNo: string; fullName: string; rawScores: Record<string, string> }>,
      headers: string[],
      format: UploadFormat
    ) => {
      if (!activeClass || !activeSession) return 0;
      const now = new Date().toISOString();
      let addedCount = 0;
      const qCount = activeSession.questionCount || questions.length || 5;

      const normName = (s: string) =>
        s.replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');

      const existingStudents = await localDb.students
        .where('classId')
        .equals(activeClass.id)
        .toArray();
      const byNo = new Map(
        existingStudents
          .filter((s) => s.studentNo.trim() !== '')
          .map((s) => [s.studentNo.trim(), s])
      );
      const byNameNoNumber = new Map(
        existingStudents
          .filter((s) => s.studentNo.trim() === '' && s.fullName.trim() !== '')
          .map((s) => [normName(s.fullName), s])
      );
      const byNameAll = new Map(
        existingStudents
          .filter((s) => s.fullName.trim() !== '')
          .map((s) => [normName(s.fullName), s])
      );
      const existingScores = await localDb.examStudentScores
        .where('examSessionId')
        .equals(activeSession.id)
        .toArray();
      const scoreByStuId = new Map(existingScores.map((sc) => [sc.studentId, sc]));

      const studentsToSave = [...existingStudents];
      const scoresToSave: ExamStudentScoreRecord[] = [];

      for (const row of rows) {
        const no = row.studentNo.trim();
        const name = row.fullName.trim();
        if (!name) continue;
        const nameKey = normName(name);

        let stu = no
          ? byNo.get(no) || byNameNoNumber.get(nameKey)
          : byNameAll.get(nameKey);
        if (!stu) {
          stu = {
            id: generateId('stu'),
            classId: activeClass.id,
            studentNo: no,
            fullName: name,
            sortOrder: studentsToSave.length,
            createdAt: now,
            updatedAt: now,
          };
          studentsToSave.push(stu);
          if (no) {
            byNo.set(no, stu);
          } else {
            byNameNoNumber.set(nameKey, stu);
          }
          byNameAll.set(nameKey, stu);
          addedCount++;
        } else {
          const prevNameKey = normName(stu.fullName);
          stu = {
            ...stu,
            studentNo: no || stu.studentNo,
            fullName: name,
            updatedAt: now,
          };
          const idx = studentsToSave.findIndex((s) => s.id === stu!.id);
          if (idx !== -1) studentsToSave[idx] = stu;
          if (stu.studentNo) {
            byNo.set(stu.studentNo, stu);
            byNameNoNumber.delete(prevNameKey);
            byNameNoNumber.delete(nameKey);
          } else {
            byNameNoNumber.set(nameKey, stu);
          }
          byNameAll.set(nameKey, stu);
        }

        const prevScore = scoreByStuId.get(stu.id);
        scoresToSave.push({
          id: prevScore?.id || `${activeSession.id}__${stu.id}`,
          examSessionId: activeSession.id,
          studentId: stu.id,
          scores: prevScore?.scores || new Array<number>(qCount).fill(0),
          totalScore: prevScore?.totalScore ?? 0,
          isAbsent: prevScore?.isAbsent ?? false,
          rawScores: { ...(prevScore?.rawScores || {}), ...row.rawScores },
          updatedAt: now,
        });
      }

      await localDb.transaction(
        'rw',
        [localDb.students, localDb.examSessions, localDb.examStudentScores],
        async () => {
          if (studentsToSave.length) await localDb.students.bulkPut(studentsToSave);
          if (scoresToSave.length) await localDb.examStudentScores.bulkPut(scoresToSave);
          await localDb.examSessions.put({
            ...activeSession,
            uploadFormat: format,
            importedHeaders: headers,
            updatedAt: now,
          });
        }
      );

      await refreshWorkspace();
      await loadClassExams();
      markLocalDirty();
      return addedCount;
    },
    [activeClass, activeSession, questions.length, refreshWorkspace, loadClassExams, markLocalDirty]
  );

  const saveOutcomePoolCourse = useCallback(
    async (courseName: string, outcomes: string[]) => {
      const clean = courseName.trim();
      if (!clean) return;
      const now = new Date().toISOString();
      await localDb.examOutcomePools.put({
        id: `pool_${clean}`,
        courseName: clean,
        outcomes,
        updatedAt: now,
      });
      await loadPools();
      markLocalDirty();
    },
    [loadPools, markLocalDirty]
  );

  const deleteOutcomePoolCourse = useCallback(
    async (courseName: string) => {
      const now = new Date().toISOString();
      await localDb.examOutcomePools.put({
        id: `pool_${courseName}`,
        courseName,
        outcomes: [],
        updatedAt: now,
      });
      await loadPools();
      markLocalDirty();
    },
    [loadPools, markLocalDirty]
  );

  const loadRubricForm = useCallback(
    async (formType: RubricFormType): Promise<ExamRubricFormRecord | null> => {
      if (!activeClass) return null;
      return (await localDb.examRubricForms.get(`${activeClass.id}__${formType}`)) || null;
    },
    [activeClass]
  );

  const saveRubricForm = useCallback(
    async (record: Omit<ExamRubricFormRecord, 'id' | 'classId' | 'updatedAt'>) => {
      if (!activeClass) return;
      const full: ExamRubricFormRecord = {
        id: `${activeClass.id}__${record.formType}`,
        classId: activeClass.id,
        ...record,
        updatedAt: new Date().toISOString(),
      };
      await localDb.examRubricForms.put(full);
      markLocalDirty();
    },
    [activeClass, markLocalDirty]
  );

  return {
    loading,
    sessions,
    activeSession,
    questions,
    joinedStudents,
    outcomePools,
    selectSession,
    createSession,
    updateSession,
    deleteSession,
    setQuestionCount,
    updateQuestion,
    resetQuestionSettings,
    updateStudentScore,
    bulkSetQuestionScore,
    applyRawColumnToTotals,
    distributeAllTotals,
    importEokulGridStudents,
    saveOutcomePoolCourse,
    deleteOutcomePoolCourse,
    loadRubricForm,
    saveRubricForm,
  };
}
