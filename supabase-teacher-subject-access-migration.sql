-- Teacher access is limited to assigned subjects. Managers retain full access.
begin;
create table if not exists public.teacher_subjects (
 teacher_id uuid not null references public.profiles(id) on delete cascade,
 subject_id uuid not null references public.subjects(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key (teacher_id,subject_id)
);
create index if not exists teacher_subjects_subject_id_idx on public.teacher_subjects(subject_id);
alter table public.teacher_subjects enable row level security;
drop policy if exists "admins manage teacher subject assignments" on public.teacher_subjects;
create policy "admins manage teacher subject assignments" on public.teacher_subjects for all to authenticated
 using (public.current_role()='admin') with check (public.current_role()='admin');
drop policy if exists "teachers read own subject assignments" on public.teacher_subjects;
create policy "teachers read own subject assignments" on public.teacher_subjects for select to authenticated using (teacher_id=auth.uid());
grant select,insert,update,delete on public.teacher_subjects to authenticated;

drop policy if exists "teachers manage questions" on public.questions;
drop policy if exists "teachers read assigned questions" on public.questions;
drop policy if exists "teachers insert assigned questions" on public.questions;
drop policy if exists "teachers update assigned questions" on public.questions;
drop policy if exists "teachers delete assigned questions" on public.questions;
create policy "teachers read assigned questions" on public.questions for select to authenticated using (
 public.current_role()='admin' or exists(select 1 from public.teacher_subjects ts where ts.teacher_id=auth.uid() and ts.subject_id=questions.subject_id)
);
create policy "teachers insert assigned questions" on public.questions for insert to authenticated with check (
 public.current_role()='admin' or (public.current_role()='teacher' and created_by=auth.uid() and exists(select 1 from public.teacher_subjects ts where ts.teacher_id=auth.uid() and ts.subject_id=questions.subject_id))
);
create policy "teachers update assigned questions" on public.questions for update to authenticated using (
 public.current_role()='admin' or exists(select 1 from public.teacher_subjects ts where ts.teacher_id=auth.uid() and ts.subject_id=questions.subject_id)
) with check (
 public.current_role()='admin' or exists(select 1 from public.teacher_subjects ts where ts.teacher_id=auth.uid() and ts.subject_id=questions.subject_id)
);
create policy "teachers delete assigned questions" on public.questions for delete to authenticated using (
 public.current_role()='admin' or exists(select 1 from public.teacher_subjects ts where ts.teacher_id=auth.uid() and ts.subject_id=questions.subject_id)
);

drop policy if exists "teachers manage exams" on public.exams;
create policy "teachers manage assigned exams" on public.exams for all to authenticated using (
 public.current_role()='admin' or exists(select 1 from public.teacher_subjects ts where ts.teacher_id=auth.uid() and ts.subject_id=exams.subject_id)
) with check (
 public.current_role()='admin' or exists(select 1 from public.teacher_subjects ts where ts.teacher_id=auth.uid() and ts.subject_id=exams.subject_id)
);
drop policy if exists "teachers manage exam questions" on public.exam_questions;
create policy "teachers manage assigned exam questions" on public.exam_questions for all to authenticated using (
 public.current_role()='admin' or exists(select 1 from public.exams e join public.teacher_subjects ts on ts.subject_id=e.subject_id where e.id=exam_questions.exam_id and ts.teacher_id=auth.uid())
) with check (
 public.current_role()='admin' or exists(select 1 from public.exams e join public.teacher_subjects ts on ts.subject_id=e.subject_id where e.id=exam_questions.exam_id and ts.teacher_id=auth.uid())
);

create or replace function public.public_exam_staff_results()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp
as $$
declare v_role text; v_rows jsonb;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول بحساب معلم أو مدير.'; end if;
 select role::text into v_role from public.profiles where id=auth.uid();
 if v_role not in ('teacher','admin') then raise exception 'هذه الصفحة مخصصة للمعلمين والمدير.'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',a.id,'student_name',a.student_name,'teacher_name',a.teacher_name,'subject_name',s.name,
  'started_at',a.started_at,'submitted_at',coalesce(a.submitted_at,a.started_at),
  'score',coalesce(a.result->>'score','0'),'total',coalesce(a.result->>'total','0'),
  'correct_count',coalesce(a.result->>'correct_count','0'),'wrong_count',coalesce(a.result->>'wrong_count','0')
 ) order by coalesce(a.submitted_at,a.started_at) desc),'[]'::jsonb)
 into v_rows from public.public_exam_attempts a join public.subjects s on s.id=a.subject_id
 where a.result is not null and (v_role='admin' or exists(select 1 from public.teacher_subjects ts where ts.teacher_id=auth.uid() and ts.subject_id=a.subject_id));
 return v_rows;
end;
$$;
alter function public.public_exam_staff_results() owner to postgres;
revoke all on function public.public_exam_staff_results() from public;
grant execute on function public.public_exam_staff_results() to authenticated;
commit;