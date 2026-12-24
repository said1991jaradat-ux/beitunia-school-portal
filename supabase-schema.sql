-- منصة مدرسة ذكور بيتونيا الثانوية
-- Supabase PostgreSQL schema starter. Run in Supabase SQL Editor after reviewing.
create extension if not exists pgcrypto;

create type public.app_role as enum ('admin','teacher','student');
create type public.question_type as enum ('mcq','true_false','short_answer','essay');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  username text unique,
  role public.app_role not null default 'student',
  grade smallint not null default 12 check (grade = 12),
  branch text not null default 'أدبي' check (branch in ('علمي','أدبي','مشترك')),
  created_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  branch text not null default 'مشترك' check (branch in ('علمي','أدبي','مشترك')),
  description text,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  description text,
  file_path text,
  external_url text,
  material_type text not null default 'pdf',
  is_published boolean not null default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  unit_name text,
  lesson_name text,
  question_text text not null,
  question_type public.question_type not null,
  options jsonb,
  correct_answer jsonb,
  explanation text,
  points numeric(6,2) not null default 1 check (points > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  created_by uuid not null references public.profiles(id),
  title text not null,
  instructions text,
  duration_minutes integer not null check (duration_minutes > 0),
  opens_at timestamptz,
  closes_at timestamptz,
  shuffle_questions boolean not null default true,
  shuffle_options boolean not null default true,
  show_result_immediately boolean not null default false,
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.exam_questions (
  exam_id uuid not null references public.exams(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  question_order integer not null default 1,
  points_override numeric(6,2),
  primary key (exam_id, question_id)
);

create table public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id),
  student_id uuid not null references public.profiles(id),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score numeric(7,2),
  status text not null default 'in_progress' check (status in ('in_progress','submitted','graded')),
  unique (exam_id, student_id)
);

create table public.exam_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  answer jsonb,
  awarded_points numeric(6,2),
  teacher_feedback text,
  unique (attempt_id, question_id)
);

alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.materials enable row level security;
alter table public.questions enable row level security;
alter table public.exams enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.exam_answers enable row level security;

create or replace function public.current_role()
returns public.app_role language sql stable security definer set search_path=public
as $$ select role from public.profiles where id=auth.uid() $$;

-- Public visitors may read published subjects and learning materials only.
create policy "published subjects are public" on public.subjects for select using (is_published);
create policy "published materials are public" on public.materials for select using (is_published);

-- Authenticated users can read their own profile; admins can read all profiles.
create policy "read own profile or admin" on public.profiles for select to authenticated
using (id=auth.uid() or public.current_role()='admin');

-- Teachers and admins manage learning content and question bank.
create policy "teachers manage materials" on public.materials for all to authenticated
using (public.current_role() in ('teacher','admin'))
with check (public.current_role() in ('teacher','admin'));
create policy "teachers manage questions" on public.questions for all to authenticated
using (public.current_role() in ('teacher','admin'))
with check (public.current_role() in ('teacher','admin'));
create policy "teachers manage exams" on public.exams for all to authenticated
using (public.current_role() in ('teacher','admin'))
with check (public.current_role() in ('teacher','admin'));
create policy "teachers manage exam questions" on public.exam_questions for all to authenticated
using (public.current_role() in ('teacher','admin'))
with check (public.current_role() in ('teacher','admin'));

-- IMPORTANT: exam delivery, grading and student answer policies should be added
-- with server-side functions before enabling real student exams. Never expose
-- correct_answer to student-facing queries. Use a secure RPC/Edge Function
-- that returns question text/options only and grades objective answers server-side.


-- Initial rollout: grade 12 literary branch only.
-- This is an initial data rule, not a permanent restriction on future branches.
update public.profiles set branch='أدبي' where grade=12 and branch is null;
