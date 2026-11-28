import { localDb, type BirlesmeDB } from './localDb';
import { getSupabaseClient } from './supabaseClient';
import type {
  AnalyticRubric,
  ClassRecord,
  ContactMessageRecord,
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
  UserSettingsRecord,
} from './types';

export interface SyncResult {
  ok: boolean;
  emptyCloud?: boolean;
  error?: string;
  syncedCounts?: {
    schools: number;
    classes: number;
    students: number;
    examSessions: number;
    maarifScales: number;
  };
}

export async function pushAllToCloud(
  userId: string,
  db: BirlesmeDB = localDb,
  profile?: { email?: string | null; fullName?: string | null }
): Promise<SyncResult> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, error: 'Supabase bağlantısı yapılandırılmamış.' };
  }

  try {
    if (profile && (profile.email || profile.fullName)) {
      const { error: profileErr } = await supabase.from('profiles').upsert(
        {
          id: userId,
          email: profile.email ?? null,
          full_name: profile.fullName ?? null,
        },
        { onConflict: 'id' }
      );
      if (profileErr) throw profileErr;
    }
    const [
      settings,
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
      db.schools.toArray(),
      db.classes.toArray(),
      db.students.toArray(),
      db.examSessions.toArray(),
      db.examQuestions.toArray(),
      db.examStudentScores.toArray(),
      db.examRubricForms.toArray(),
      db.examOutcomePools.toArray(),
      db.maarifScales.toArray(),
      db.maarifScaleClassSettings.toArray(),
      db.maarifEvaluations.toArray(),
    ]);

    if (schools.length > 0) {
      const { error } = await supabase.from('schools').upsert(
        schools.map((s) => ({
          id: s.id,
          user_id: userId,
          name: s.name,
          sort_order: s.sortOrder,
          created_at: s.createdAt,
          updated_at: s.updatedAt,
        })),
        { onConflict: 'user_id,id' }
      );
      if (error) throw error;
    }

    if (classes.length > 0) {
      const { error } = await supabase.from('classes').upsert(
        classes.map((c) => ({
          id: c.id,
          user_id: userId,
          school_id: c.schoolId,
          name: c.name,
          grade_level: c.gradeLevel || null,
          sort_order: c.sortOrder,
          created_at: c.createdAt,
          updated_at: c.updatedAt,
        })),
        { onConflict: 'user_id,id' }
      );
      if (error) throw error;
    }

    if (students.length > 0) {
      const { error } = await supabase.from('students').upsert(
        students.map((st) => ({
          id: st.id,
          user_id: userId,
          class_id: st.classId,
          student_no: st.studentNo,
          full_name: st.fullName,
          sort_order: st.sortOrder,
          created_at: st.createdAt,
          updated_at: st.updatedAt,
        })),
        { onConflict: 'user_id,id' }
      );
      if (error) throw error;
    }

    if (settings) {
      const { error } = await supabase.from('user_settings').upsert(
        {
          user_id: userId,
          theme: settings.theme,
          active_school_id: settings.activeSchoolId || null,
          active_class_id: settings.activeClassId || null,
          teacher_name: settings.teacherName,
          school_manager: settings.schoolManager,
          education_year: settings.educationYear,
          dismissed_announcements: settings.dismissedAnnouncements,
          ui_prefs: {
            ...settings.uiPrefs,
            activeMaarifScaleId: settings.activeMaarifScaleId,
            activeExamSessionId: settings.activeExamSessionId,
          },
          updated_at: settings.updatedAt,
        },
        { onConflict: 'user_id' }
      );
      if (error) throw error;
    }

    if (examSessions.length > 0) {
      const { error } = await supabase.from('exam_sessions').upsert(
        examSessions.map((es) => ({
          id: es.id,
          user_id: userId,
          class_id: es.classId,
          course_name: es.courseName,
          term: es.term,
          exam_no: es.examNo,
          upload_format: es.uploadFormat,
          imported_headers: es.importedHeaders,
          question_count: es.questionCount,
          show_manager_sign: es.showManagerSign,
          created_at: es.createdAt,
          updated_at: es.updatedAt,
        })),
        { onConflict: 'user_id,id' }
      );
      if (error) throw error;
    }

    if (examQuestions.length > 0) {
      const { error } = await supabase.from('exam_questions').upsert(
        examQuestions.map((eq) => ({
          id: eq.id,
          user_id: userId,
          exam_session_id: eq.examSessionId,
          question_index: eq.questionIndex,
          max_score: eq.maxScore,
          outcome_text: eq.outcomeText,
        })),
        { onConflict: 'user_id,id' }
      );
      if (error) throw error;
    }

    if (examStudentScores.length > 0) {
      const { error } = await supabase.from('exam_student_scores').upsert(
        examStudentScores.map((sc) => ({
          id: sc.id,
          user_id: userId,
          exam_session_id: sc.examSessionId,
          student_id: sc.studentId,
          scores: sc.scores,
          total_score: sc.totalScore,
          is_absent: sc.isAbsent,
          raw_scores: sc.rawScores,
          updated_at: sc.updatedAt,
        })),
        { onConflict: 'user_id,id' }
      );
      if (error) throw error;
    }

    if (examRubricForms.length > 0) {
      const { error } = await supabase.from('exam_rubric_forms').upsert(
        examRubricForms.map((rf) => ({
          id: rf.id,
          user_id: userId,
          class_id: rf.classId,
          form_type: rf.formType,
          mode: rf.mode,
          header_meta: rf.headerMeta,
          criteria_json: rf.criteriaJson,
          scores_json: rf.scoresJson,
          updated_at: rf.updatedAt,
        })),
        { onConflict: 'user_id,id' }
      );
      if (error) throw error;
    }

    if (examOutcomePools.length > 0) {
      const { error } = await supabase.from('exam_outcome_pools').upsert(
        examOutcomePools.map((op) => ({
          id: op.id,
          user_id: userId,
          course_name: op.courseName,
          outcomes: op.outcomes,
          updated_at: op.updatedAt,
        })),
        { onConflict: 'user_id,id' }
      );
      if (error) throw error;
    }

    if (maarifScales.length > 0) {
      const { error } = await supabase.from('maarif_scales').upsert(
        maarifScales.map((ms) => ({
          id: ms.id,
          user_id: userId,
          name: ms.name,
          subtitle: ms.subtitle,
          scale_type: ms.scaleType,
          rubric_json: ms.rubricJson,
          sort_order: ms.sortOrder,
          updated_at: ms.updatedAt,
        })),
        { onConflict: 'user_id,id' }
      );
      if (error) throw error;
    }

    if (maarifScaleClassSettings.length > 0) {
      const { error } = await supabase.from('maarif_scale_class_settings').upsert(
        maarifScaleClassSettings.map((cs) => ({
          id: cs.id,
          user_id: userId,
          scale_id: cs.scaleId,
          class_id: cs.classId,
          custom_title: cs.customTitle,
          updated_at: cs.updatedAt,
        })),
        { onConflict: 'user_id,id' }
      );
      if (error) throw error;
    }

    if (maarifEvaluations.length > 0) {
      const { error } = await supabase.from('maarif_evaluations').upsert(
        maarifEvaluations.map((ev) => ({
          id: ev.id,
          user_id: userId,
          scale_id: ev.scaleId,
          class_id: ev.classId,
          student_id: ev.studentId,
          scores: ev.scores,
          holistic_score: ev.holisticScore,
          is_locked: ev.isLocked,
          updated_at: ev.updatedAt,
        })),
        { onConflict: 'user_id,id' }
      );
      if (error) throw error;
    }

    // Yerelde silinmis kayitlari buluttan cocuk -> ebeveyn sirasiyla kaldir
    const deletionTargets: Array<{ table: string; localIds: Set<string> }> = [
      { table: 'maarif_evaluations', localIds: new Set(maarifEvaluations.map((r) => r.id)) },
      {
        table: 'maarif_scale_class_settings',
        localIds: new Set(maarifScaleClassSettings.map((r) => r.id)),
      },
      { table: 'maarif_scales', localIds: new Set(maarifScales.map((r) => r.id)) },
      { table: 'exam_outcome_pools', localIds: new Set(examOutcomePools.map((r) => r.id)) },
      { table: 'exam_rubric_forms', localIds: new Set(examRubricForms.map((r) => r.id)) },
      { table: 'exam_student_scores', localIds: new Set(examStudentScores.map((r) => r.id)) },
      { table: 'exam_questions', localIds: new Set(examQuestions.map((r) => r.id)) },
      { table: 'exam_sessions', localIds: new Set(examSessions.map((r) => r.id)) },
      { table: 'students', localIds: new Set(students.map((r) => r.id)) },
      { table: 'classes', localIds: new Set(classes.map((r) => r.id)) },
      { table: 'schools', localIds: new Set(schools.map((r) => r.id)) },
    ];

    for (const target of deletionTargets) {
      const { data: remoteRows, error: selErr } = await supabase
        .from(target.table)
        .select('id')
        .eq('user_id', userId);
      if (selErr) throw selErr;
      const staleIds = (remoteRows || [])
        .map((r) => String((r as { id: string }).id))
        .filter((id) => !target.localIds.has(id));
      if (staleIds.length > 0) {
        const { error: delErr } = await supabase
          .from(target.table)
          .delete()
          .eq('user_id', userId)
          .in('id', staleIds);
        if (delErr) throw delErr;
      }
    }

    return {
      ok: true,
      syncedCounts: {
        schools: schools.length,
        classes: classes.length,
        students: students.length,
        examSessions: examSessions.length,
        maarifScales: maarifScales.length,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Bulut senkronizasyonu başarısız.',
    };
  }
}

export async function pullAllFromCloud(
  userId: string,
  db: BirlesmeDB = localDb
): Promise<SyncResult> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, error: 'Supabase bağlantısı yapılandırılmamış.' };
  }

  try {
    const [
      settingsRes,
      schoolsRes,
      classesRes,
      studentsRes,
      sessionsRes,
      questionsRes,
      scoresRes,
      formsRes,
      poolsRes,
      scalesRes,
      scaleSettingsRes,
      evalsRes,
    ] = await Promise.all([
      supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('schools').select('*').eq('user_id', userId),
      supabase.from('classes').select('*').eq('user_id', userId),
      supabase.from('students').select('*').eq('user_id', userId),
      supabase.from('exam_sessions').select('*').eq('user_id', userId),
      supabase.from('exam_questions').select('*').eq('user_id', userId),
      supabase.from('exam_student_scores').select('*').eq('user_id', userId),
      supabase.from('exam_rubric_forms').select('*').eq('user_id', userId),
      supabase.from('exam_outcome_pools').select('*').eq('user_id', userId),
      supabase.from('maarif_scales').select('*').eq('user_id', userId),
      supabase.from('maarif_scale_class_settings').select('*').eq('user_id', userId),
      supabase.from('maarif_evaluations').select('*').eq('user_id', userId),
    ]);

    if (settingsRes.error) throw settingsRes.error;
    if (schoolsRes.error) throw schoolsRes.error;
    if (classesRes.error) throw classesRes.error;
    if (studentsRes.error) throw studentsRes.error;
    if (sessionsRes.error) throw sessionsRes.error;
    if (questionsRes.error) throw questionsRes.error;
    if (scoresRes.error) throw scoresRes.error;
    if (formsRes.error) throw formsRes.error;
    if (poolsRes.error) throw poolsRes.error;
    if (scalesRes.error) throw scalesRes.error;
    if (scaleSettingsRes.error) throw scaleSettingsRes.error;
    if (evalsRes.error) throw evalsRes.error;

    const remoteSchools: SchoolRecord[] = (schoolsRes.data || []).map((r) => ({
      id: r.id,
      name: r.name,
      sortOrder: r.sort_order ?? 0,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    const remoteClasses: ClassRecord[] = (classesRes.data || []).map((r) => ({
      id: r.id,
      schoolId: r.school_id,
      name: r.name,
      gradeLevel: r.grade_level ?? undefined,
      sortOrder: r.sort_order ?? 0,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    const remoteStudents: StudentRecord[] = (studentsRes.data || []).map((r) => ({
      id: r.id,
      classId: r.class_id,
      studentNo: r.student_no,
      fullName: r.full_name,
      sortOrder: r.sort_order ?? 0,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    const remoteSessions: ExamSessionRecord[] = (sessionsRes.data || []).map((r) => ({
      id: r.id,
      classId: r.class_id,
      courseName: r.course_name,
      term: r.term,
      examNo: r.exam_no,
      uploadFormat: r.upload_format,
      importedHeaders: r.imported_headers || [],
      questionCount: r.question_count ?? 5,
      showManagerSign: Boolean(r.show_manager_sign),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    const remoteQuestions: ExamQuestionRecord[] = (questionsRes.data || []).map((r) => ({
      id: r.id,
      examSessionId: r.exam_session_id,
      questionIndex: r.question_index,
      maxScore: Number(r.max_score) || 0,
      outcomeText: r.outcome_text || '',
    }));

    const remoteScores: ExamStudentScoreRecord[] = (scoresRes.data || []).map((r) => ({
      id: r.id,
      examSessionId: r.exam_session_id,
      studentId: r.student_id,
      scores: r.scores || [],
      totalScore: Number(r.total_score) || 0,
      isAbsent: Boolean(r.is_absent),
      rawScores: r.raw_scores || {},
      updatedAt: r.updated_at,
    }));

    const remoteForms: ExamRubricFormRecord[] = (formsRes.data || []).map((r) => ({
      id: r.id,
      classId: r.class_id,
      formType: r.form_type,
      mode: r.mode,
      headerMeta: r.header_meta || {},
      criteriaJson: r.criteria_json || [],
      scoresJson: r.scores_json || {},
      updatedAt: r.updated_at,
    }));

    const remotePools: ExamOutcomePoolRecord[] = (poolsRes.data || []).map((r) => ({
      id: r.id,
      courseName: r.course_name,
      outcomes: r.outcomes || [],
      updatedAt: r.updated_at,
    }));

    const remoteScales: MaarifScaleRecord[] = (scalesRes.data || []).map((r) => ({
      id: r.id,
      name: r.name,
      subtitle: r.subtitle || '',
      scaleType: r.scale_type,
      rubricJson: r.rubric_json as AnalyticRubric | HolisticRubric,
      sortOrder: r.sort_order ?? 0,
      updatedAt: r.updated_at,
    }));

    const remoteScaleSettings: MaarifScaleClassSettingRecord[] = (scaleSettingsRes.data || []).map(
      (r) => ({
        id: r.id,
        scaleId: r.scale_id,
        classId: r.class_id,
        customTitle: r.custom_title || '',
        updatedAt: r.updated_at,
      })
    );

    const remoteEvals: MaarifEvaluationRecord[] = (evalsRes.data || []).map((r) => ({
      id: r.id,
      scaleId: r.scale_id,
      classId: r.class_id,
      studentId: r.student_id,
      scores: r.scores ?? null,
      holisticScore: r.holistic_score ?? null,
      isLocked: Boolean(r.is_locked),
      updatedAt: r.updated_at,
    }));

    const hasDatasetPayload =
      remoteSchools.length > 0 ||
      remoteClasses.length > 0 ||
      remoteStudents.length > 0 ||
      remoteSessions.length > 0 ||
      remoteScales.length > 0;
    const hasRemoteData = Boolean(settingsRes.data) || hasDatasetPayload;

    if (!hasRemoteData) {
      return {
        ok: true,
        emptyCloud: true,
        syncedCounts: {
          schools: 0,
          classes: 0,
          students: 0,
          examSessions: 0,
          maarifScales: 0,
        },
      };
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
      ],
      async () => {
        if (hasDatasetPayload) {
          await Promise.all([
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
        }

        if (remoteSchools.length > 0) await db.schools.bulkPut(remoteSchools);
        if (remoteClasses.length > 0) await db.classes.bulkPut(remoteClasses);
        if (remoteStudents.length > 0) await db.students.bulkPut(remoteStudents);
        if (remoteSessions.length > 0) await db.examSessions.bulkPut(remoteSessions);
        if (remoteQuestions.length > 0) await db.examQuestions.bulkPut(remoteQuestions);
        if (remoteScores.length > 0) await db.examStudentScores.bulkPut(remoteScores);
        if (remoteForms.length > 0) await db.examRubricForms.bulkPut(remoteForms);
        if (remotePools.length > 0) await db.examOutcomePools.bulkPut(remotePools);
        if (remoteScales.length > 0) await db.maarifScales.bulkPut(remoteScales);
        if (remoteScaleSettings.length > 0)
          await db.maarifScaleClassSettings.bulkPut(remoteScaleSettings);
        if (remoteEvals.length > 0) await db.maarifEvaluations.bulkPut(remoteEvals);

        if (settingsRes.data) {
          const s = settingsRes.data;
          const uiPrefs = (s.ui_prefs || {}) as Record<string, unknown>;
          const current = await db.userSettings.get('local_settings');
          const nextSettings: UserSettingsRecord = {
            id: 'local_settings',
            theme: s.theme === 'dark' ? 'dark' : 'light',
            activeSchoolId: s.active_school_id || current?.activeSchoolId || '',
            activeClassId: s.active_class_id || current?.activeClassId || '',
            activeMaarifScaleId:
              (uiPrefs.activeMaarifScaleId as string) || current?.activeMaarifScaleId || '',
            activeExamSessionId:
              (uiPrefs.activeExamSessionId as string) || current?.activeExamSessionId || '',
            teacherName: s.teacher_name || '',
            schoolManager: s.school_manager || '',
            educationYear: s.education_year || '2025-2026',
            dismissedAnnouncements: s.dismissed_announcements || [],
            uiPrefs: {
              rubricCollapsed: Boolean(uiPrefs.rubricCollapsed),
              maarifSidebarCollapsed: Boolean(uiPrefs.maarifSidebarCollapsed),
              shellSidebarCollapsed: Boolean(uiPrefs.shellSidebarCollapsed),
            },
            updatedAt: s.updated_at || new Date().toISOString(),
          };
          await db.userSettings.put(nextSettings);
        }
      }
    );

    return {
      ok: true,
      syncedCounts: {
        schools: remoteSchools.length,
        classes: remoteClasses.length,
        students: remoteStudents.length,
        examSessions: remoteSessions.length,
        maarifScales: remoteScales.length,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Buluttan veri çekilemedi.',
    };
  }
}

export async function incrementStat(
  moduleKey: string,
  metricName: string,
  db: BirlesmeDB = localDb
): Promise<number> {
  const id = `${moduleKey}__${metricName}`;
  const now = new Date().toISOString();
  const existing = await db.appStats.get(id);
  const nextCount = (existing?.count || 0) + 1;
  await db.appStats.put({
    id,
    moduleKey,
    metricName,
    count: nextCount,
    updatedAt: now,
  });

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data } = await supabase.rpc('increment_app_stat', {
        p_module_key: moduleKey,
        p_metric_name: metricName,
      });
      if (typeof data === 'number') {
        await db.appStats.put({
          id,
          moduleKey,
          metricName,
          count: data,
          updatedAt: now,
        });
        return data;
      }
    } catch {
      // Yerel sayaç zaten güncellendi
    }
  }
  return nextCount;
}

export async function sendContactMessage(
  payload: {
    senderName: string;
    contactInfo: string;
    message: string;
    userId?: string | null;
  },
  db: BirlesmeDB = localDb
): Promise<{ ok: boolean; savedToCloud: boolean; error?: string }> {
  const record: ContactMessageRecord = {
    id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    senderName: payload.senderName.trim(),
    contactInfo: payload.contactInfo.trim(),
    message: payload.message.trim(),
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    createdAt: new Date().toISOString(),
  };

  await db.contactMessages.put(record);

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { error } = await supabase.from('contact_messages').insert({
        user_id: payload.userId || null,
        sender_name: record.senderName,
        contact_info: record.contactInfo,
        message: record.message,
        user_agent: record.userAgent,
      });
      if (error) {
        return { ok: true, savedToCloud: false, error: error.message };
      }
      return { ok: true, savedToCloud: true };
    } catch (err) {
      return {
        ok: true,
        savedToCloud: false,
        error: err instanceof Error ? err.message : 'Mesaj buluta gönderilemedi.',
      };
    }
  }

  return { ok: true, savedToCloud: false };
}
