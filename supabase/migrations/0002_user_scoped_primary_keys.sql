-- ============================================================================
-- Migration 0002: User-Scoped Composite Primary Keys & Foreign Keys
-- Mevcut veritabanlarinda farkli kullanicilarin varsayilan ID'lerinin
-- (sch_default, cls_6a, scale_tasarim_istasyonu vb.) cakismasini onler.
-- ============================================================================

-- 1. Mevcut foreign key ve unique kisitlamalarini guvenli sekilde kaldir
alter table if exists public.maarif_evaluations
  drop constraint if exists maarif_evaluations_scale_id_fkey,
  drop constraint if exists maarif_evaluations_class_id_fkey,
  drop constraint if exists maarif_evaluations_student_id_fkey,
  drop constraint if exists maarif_evaluations_scale_id_class_id_student_id_key;

alter table if exists public.maarif_scale_class_settings
  drop constraint if exists maarif_scale_class_settings_scale_id_fkey,
  drop constraint if exists maarif_scale_class_settings_class_id_fkey,
  drop constraint if exists maarif_scale_class_settings_scale_id_class_id_key;

alter table if exists public.exam_student_scores
  drop constraint if exists exam_student_scores_exam_session_id_fkey,
  drop constraint if exists exam_student_scores_student_id_fkey,
  drop constraint if exists exam_student_scores_exam_session_id_student_id_key;

alter table if exists public.exam_questions
  drop constraint if exists exam_questions_exam_session_id_fkey,
  drop constraint if exists exam_questions_exam_session_id_question_index_key;

alter table if exists public.exam_rubric_forms
  drop constraint if exists exam_rubric_forms_class_id_fkey;

alter table if exists public.exam_sessions
  drop constraint if exists exam_sessions_class_id_fkey;

alter table if exists public.students
  drop constraint if exists students_class_id_fkey;

alter table if exists public.classes
  drop constraint if exists classes_school_id_fkey;

-- 2. Tekil id primary key'lerini (user_id, id) olarak guncelle
alter table if exists public.schools drop constraint if exists schools_pkey cascade;
alter table if exists public.schools add primary key (user_id, id);

alter table if exists public.classes drop constraint if exists classes_pkey cascade;
alter table if exists public.classes add primary key (user_id, id);

alter table if exists public.students drop constraint if exists students_pkey cascade;
alter table if exists public.students add primary key (user_id, id);

alter table if exists public.exam_sessions drop constraint if exists exam_sessions_pkey cascade;
alter table if exists public.exam_sessions add primary key (user_id, id);

alter table if exists public.exam_questions drop constraint if exists exam_questions_pkey cascade;
alter table if exists public.exam_questions add primary key (user_id, id);

alter table if exists public.exam_student_scores drop constraint if exists exam_student_scores_pkey cascade;
alter table if exists public.exam_student_scores add primary key (user_id, id);

alter table if exists public.exam_rubric_forms drop constraint if exists exam_rubric_forms_pkey cascade;
alter table if exists public.exam_rubric_forms add primary key (user_id, id);

alter table if exists public.exam_outcome_pools drop constraint if exists exam_outcome_pools_pkey cascade;
alter table if exists public.exam_outcome_pools add primary key (user_id, id);

alter table if exists public.maarif_scales drop constraint if exists maarif_scales_pkey cascade;
alter table if exists public.maarif_scales add primary key (user_id, id);

alter table if exists public.maarif_scale_class_settings drop constraint if exists maarif_scale_class_settings_pkey cascade;
alter table if exists public.maarif_scale_class_settings add primary key (user_id, id);

alter table if exists public.maarif_evaluations drop constraint if exists maarif_evaluations_pkey cascade;
alter table if exists public.maarif_evaluations add primary key (user_id, id);

-- 3. Composite foreign key ve user_id bazli unique kisitlamalarini ekle
alter table if exists public.classes
  add constraint classes_user_school_fkey
  foreign key (user_id, school_id) references public.schools(user_id, id) on delete cascade;

alter table if exists public.students
  add constraint students_user_class_fkey
  foreign key (user_id, class_id) references public.classes(user_id, id) on delete cascade;

alter table if exists public.exam_sessions
  add constraint exam_sessions_user_class_fkey
  foreign key (user_id, class_id) references public.classes(user_id, id) on delete cascade;

alter table if exists public.exam_questions
  add constraint exam_questions_user_session_fkey
  foreign key (user_id, exam_session_id) references public.exam_sessions(user_id, id) on delete cascade,
  add constraint exam_questions_user_session_qidx_key
  unique (user_id, exam_session_id, question_index);

alter table if exists public.exam_student_scores
  add constraint exam_student_scores_user_session_fkey
  foreign key (user_id, exam_session_id) references public.exam_sessions(user_id, id) on delete cascade,
  add constraint exam_student_scores_user_student_fkey
  foreign key (user_id, student_id) references public.students(user_id, id) on delete cascade,
  add constraint exam_student_scores_user_session_student_key
  unique (user_id, exam_session_id, student_id);

alter table if exists public.exam_rubric_forms
  add constraint exam_rubric_forms_user_class_fkey
  foreign key (user_id, class_id) references public.classes(user_id, id) on delete cascade;

alter table if exists public.maarif_scale_class_settings
  add constraint maarif_scale_class_settings_user_scale_fkey
  foreign key (user_id, scale_id) references public.maarif_scales(user_id, id) on delete cascade,
  add constraint maarif_scale_class_settings_user_class_fkey
  foreign key (user_id, class_id) references public.classes(user_id, id) on delete cascade,
  add constraint maarif_scale_class_settings_user_scale_class_key
  unique (user_id, scale_id, class_id);

alter table if exists public.maarif_evaluations
  add constraint maarif_evaluations_user_scale_fkey
  foreign key (user_id, scale_id) references public.maarif_scales(user_id, id) on delete cascade,
  add constraint maarif_evaluations_user_class_fkey
  foreign key (user_id, class_id) references public.classes(user_id, id) on delete cascade,
  add constraint maarif_evaluations_user_student_fkey
  foreign key (user_id, student_id) references public.students(user_id, id) on delete cascade,
  add constraint maarif_evaluations_user_scale_class_student_key
  unique (user_id, scale_id, class_id, student_id);
