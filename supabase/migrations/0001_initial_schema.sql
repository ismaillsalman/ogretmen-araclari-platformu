-- ============================================================================
-- Birlesik Ogretmen Araclari Platformu - Supabase PostgreSQL Baslangic Semasi
-- Ortak (Core) + Uygulama 1 (exam_*) + Uygulama 2 (maarif_*) + Istatistik/Iletisim
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Ortak Profil ve Ayarlar
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'light',
  active_school_id text,
  active_class_id text,
  teacher_name text not null default '',
  school_manager text not null default '',
  education_year text not null default '2025-2026',
  dismissed_announcements jsonb not null default '[]'::jsonb,
  ui_prefs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. Ortak Okul -> Sinif -> Ogrenci Hiyerarsisi
create table if not exists public.schools (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists idx_schools_user on public.schools(user_id);

create table if not exists public.classes (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  school_id text not null,
  name text not null,
  grade_level text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, school_id) references public.schools(user_id, id) on delete cascade
);
create index if not exists idx_classes_user_school on public.classes(user_id, school_id);

create table if not exists public.students (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  class_id text not null,
  student_no text not null default '',
  full_name text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, class_id) references public.classes(user_id, id) on delete cascade
);
create index if not exists idx_students_user_class on public.students(user_id, class_id);

-- 3. Genel Istatistikler ve Iletisim Mesajlari
create table if not exists public.app_stats (
  id uuid primary key default gen_random_uuid(),
  module_key text not null,
  metric_name text not null,
  count bigint not null default 0,
  updated_at timestamptz not null default now(),
  unique (module_key, metric_name)
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  sender_name text not null,
  contact_info text not null default '',
  message text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now()
);

-- 4. Uygulama 1: Sinav Analizim (exam_*)
create table if not exists public.exam_sessions (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  class_id text not null,
  course_name text not null default '',
  term text not null default '1. Dönem',
  exam_no text not null default '1. Yazılı',
  upload_format text not null default 'ortaokul',
  imported_headers jsonb not null default '[]'::jsonb,
  question_count integer not null default 5,
  show_manager_sign boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, class_id) references public.classes(user_id, id) on delete cascade
);
create index if not exists idx_exam_sessions_user_class on public.exam_sessions(user_id, class_id);

create table if not exists public.exam_questions (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  exam_session_id text not null,
  question_index integer not null,
  max_score numeric not null default 10,
  outcome_text text not null default '',
  primary key (user_id, id),
  foreign key (user_id, exam_session_id) references public.exam_sessions(user_id, id) on delete cascade,
  unique (user_id, exam_session_id, question_index)
);
create index if not exists idx_exam_questions_session on public.exam_questions(user_id, exam_session_id);

create table if not exists public.exam_student_scores (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  exam_session_id text not null,
  student_id text not null,
  scores jsonb not null default '[]'::jsonb,
  total_score numeric not null default 0,
  is_absent boolean not null default false,
  raw_scores jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, exam_session_id) references public.exam_sessions(user_id, id) on delete cascade,
  foreign key (user_id, student_id) references public.students(user_id, id) on delete cascade,
  unique (user_id, exam_session_id, student_id)
);
create index if not exists idx_exam_scores_session on public.exam_student_scores(user_id, exam_session_id);

create table if not exists public.exam_rubric_forms (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  class_id text not null,
  form_type text not null, -- participation | performance_high | project | listening
  mode text not null default 'default',
  header_meta jsonb not null default '{}'::jsonb,
  criteria_json jsonb not null default '[]'::jsonb,
  scores_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, class_id) references public.classes(user_id, id) on delete cascade,
  unique (user_id, class_id, form_type)
);

create table if not exists public.exam_outcome_pools (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  course_name text not null,
  outcomes jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  unique (user_id, course_name)
);

-- 5. Uygulama 2: Maarif Degerlendirme Olcekleri (maarif_*)
create table if not exists public.maarif_scales (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  subtitle text not null default '',
  scale_type text not null check (scale_type in ('analytic_6x3', 'holistic_5')),
  rubric_json jsonb not null,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists idx_maarif_scales_user on public.maarif_scales(user_id);

create table if not exists public.maarif_scale_class_settings (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  scale_id text not null,
  class_id text not null,
  custom_title text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, scale_id) references public.maarif_scales(user_id, id) on delete cascade,
  foreign key (user_id, class_id) references public.classes(user_id, id) on delete cascade,
  unique (user_id, scale_id, class_id)
);

create table if not exists public.maarif_evaluations (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  scale_id text not null,
  class_id text not null,
  student_id text not null,
  scores jsonb,
  holistic_score integer,
  is_locked boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, scale_id) references public.maarif_scales(user_id, id) on delete cascade,
  foreign key (user_id, class_id) references public.classes(user_id, id) on delete cascade,
  foreign key (user_id, student_id) references public.students(user_id, id) on delete cascade,
  unique (user_id, scale_id, class_id, student_id)
);
create index if not exists idx_maarif_eval_scale_class on public.maarif_evaluations(user_id, scale_id, class_id);

-- ============================================================================
-- RLS (Row Level Security) Politikalari
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.schools enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.app_stats enable row level security;
alter table public.contact_messages enable row level security;
alter table public.exam_sessions enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_student_scores enable row level security;
alter table public.exam_rubric_forms enable row level security;
alter table public.exam_outcome_pools enable row level security;
alter table public.maarif_scales enable row level security;
alter table public.maarif_scale_class_settings enable row level security;
alter table public.maarif_evaluations enable row level security;

create policy "profiles_own" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "user_settings_own" on public.user_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "schools_own" on public.schools for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "classes_own" on public.classes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "students_own" on public.students for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "exam_sessions_own" on public.exam_sessions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "exam_questions_own" on public.exam_questions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "exam_student_scores_own" on public.exam_student_scores for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "exam_rubric_forms_own" on public.exam_rubric_forms for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "exam_outcome_pools_own" on public.exam_outcome_pools for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "maarif_scales_own" on public.maarif_scales for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "maarif_scale_class_settings_own" on public.maarif_scale_class_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "maarif_evaluations_own" on public.maarif_evaluations for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Istatistikler herkes tarafindan okunabilir; guncelleme RPC uzerinden yapilir
create policy "app_stats_read_all" on public.app_stats for select using (true);

-- Iletisim mesajlari herkes tarafindan gonderilebilir, sadece kendi mesajini okuyabilir
create policy "contact_messages_insert_any" on public.contact_messages for insert with check (true);
create policy "contact_messages_select_own" on public.contact_messages for select using (auth.uid() = user_id);

-- Guvenli atomik sayac artirma RPC fonksiyonu
create or replace function public.increment_app_stat(p_module_key text, p_metric_name text)
returns bigint
language plpgsql
security definer
as $$
declare
  new_count bigint;
begin
  insert into public.app_stats (module_key, metric_name, count, updated_at)
  values (p_module_key, p_metric_name, 1, now())
  on conflict (module_key, metric_name)
  do update set count = public.app_stats.count + 1, updated_at = now()
  returning count into new_count;
  return new_count;
end;
$$;
