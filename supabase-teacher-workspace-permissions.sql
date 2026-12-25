-- Teacher workspace permissions and learning-content management.
-- Safe additive migration: preserves existing questions, exams, attempts and results.
begin;

-- Reuse the existing materials table and extend it for lesson text and lesson classification.
alter table public.materials
  add column if not exists unit_name text,
  add column if not exists lesson_name text,
  add column if not exists content_text text;

-- Teachers can read their own assignments; only admins can change assignments.
alter table public.teacher_subjects enable row level security;
drop policy if exists "admins manage teacher subject assignments" on public.teacher_subjects;
create policy "admins manage teacher subject assignments"
  on public.teacher_subjects for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');
drop policy if exists "teachers read own subject assignments" on public.teacher_subjects;
create policy "teachers read own subject assignments"
  on public.teacher_subjects for select to authenticated
  using (teacher_id = auth.uid());

-- Question-bank access: teachers read questions in assigned subjects, but can
-- insert/update/delete only questions they created. Admins retain full control.
alter table public.questions enable row level security;
drop policy if exists "teachers manage questions" on public.questions;
drop policy if exists "teachers read assigned questions" on public.questions;
drop policy if exists "teachers insert assigned questions" on public.questions;
drop policy if exists "teachers update assigned questions" on public.questions;
drop policy if exists "teachers delete assigned questions" on public.questions;
drop policy if exists "admins manage all questions" on public.questions;
create policy "admins manage all questions" on public.questions
  for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');
create policy "teachers read assigned questions" on public.questions
  for select to authenticated
  using (exists (
    select 1 from public.teacher_subjects ts
    where ts.teacher_id = auth.uid() and ts.subject_id = questions.subject_id
  ));
create policy "teachers insert own questions in assigned subjects" on public.questions
  for insert to authenticated
  with check (
    public.current_role() = 'teacher'
    and created_by = auth.uid()
    and exists (
      select 1 from public.teacher_subjects ts
      where ts.teacher_id = auth.uid() and ts.subject_id = questions.subject_id
    )
  );
create policy "teachers update own questions in assigned subjects" on public.questions
  for update to authenticated
  using (
    public.current_role() = 'teacher'
    and created_by = auth.uid()
    and exists (
      select 1 from public.teacher_subjects ts
      where ts.teacher_id = auth.uid() and ts.subject_id = questions.subject_id
    )
  )
  with check (
    public.current_role() = 'teacher'
    and created_by = auth.uid()
    and exists (
      select 1 from public.teacher_subjects ts
      where ts.teacher_id = auth.uid() and ts.subject_id = questions.subject_id
    )
  );
create policy "teachers delete own questions in assigned subjects" on public.questions
  for delete to authenticated
  using (
    public.current_role() = 'teacher'
    and created_by = auth.uid()
    and exists (
      select 1 from public.teacher_subjects ts
      where ts.teacher_id = auth.uid() and ts.subject_id = questions.subject_id
    )
  );

-- Learning materials are visible when published, or to assigned teachers/admins.
alter table public.materials enable row level security;
drop policy if exists "published materials are public" on public.materials;
drop policy if exists "teachers manage materials" on public.materials;
drop policy if exists "public read published learning materials" on public.materials;
drop policy if exists "teachers read assigned learning materials" on public.materials;
drop policy if exists "teachers insert assigned learning materials" on public.materials;
drop policy if exists "teachers update assigned learning materials" on public.materials;
drop policy if exists "teachers delete assigned learning materials" on public.materials;
create policy "public read published learning materials" on public.materials
  for select to anon, authenticated using (is_published = true);
create policy "teachers read assigned learning materials" on public.materials
  for select to authenticated using (
    public.current_role() = 'admin'
    or exists (
      select 1 from public.teacher_subjects ts
      where ts.teacher_id = auth.uid() and ts.subject_id = materials.subject_id
    )
  );
create policy "teachers insert assigned learning materials" on public.materials
  for insert to authenticated with check (
    public.current_role() = 'admin'
    or (
      public.current_role() = 'teacher'
      and created_by = auth.uid()
      and exists (
        select 1 from public.teacher_subjects ts
        where ts.teacher_id = auth.uid() and ts.subject_id = materials.subject_id
      )
    )
  );
create policy "teachers update assigned learning materials" on public.materials
  for update to authenticated using (
    public.current_role() = 'admin'
    or (
      public.current_role() = 'teacher'
      and exists (
        select 1 from public.teacher_subjects ts
        where ts.teacher_id = auth.uid() and ts.subject_id = materials.subject_id
      )
    )
  ) with check (
    public.current_role() = 'admin'
    or (
      public.current_role() = 'teacher'
      and exists (
        select 1 from public.teacher_subjects ts
        where ts.teacher_id = auth.uid() and ts.subject_id = materials.subject_id
      )
    )
  );
create policy "teachers delete assigned learning materials" on public.materials
  for delete to authenticated using (
    public.current_role() = 'admin'
    or (
      public.current_role() = 'teacher'
      and exists (
        select 1 from public.teacher_subjects ts
        where ts.teacher_id = auth.uid() and ts.subject_id = materials.subject_id
      )
    )
  );

-- Private teacher uploads. Object names use: subject_uuid/user_uuid/file-name.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'learning-materials',
  'learning-materials',
  false,
  52428800,
  array['application/pdf','video/mp4','video/webm','image/jpeg','image/png','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "teachers upload assigned learning files" on storage.objects;
drop policy if exists "teachers read assigned learning files" on storage.objects;
drop policy if exists "teachers update assigned learning files" on storage.objects;
drop policy if exists "teachers delete assigned learning files" on storage.objects;
create policy "teachers read assigned learning files" on storage.objects
  for select to authenticated using (
    bucket_id = 'learning-materials'
    and (
      public.current_role() = 'admin'
      or (
        (storage.foldername(name))[2] = auth.uid()::text
        and exists (
          select 1 from public.teacher_subjects ts
          where ts.teacher_id = auth.uid()
            and ts.subject_id::text = (storage.foldername(name))[1]
        )
      )
    )
  );
create policy "teachers upload assigned learning files" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'learning-materials'
    and (
      public.current_role() = 'admin'
      or (
        (storage.foldername(name))[2] = auth.uid()::text
        and exists (
          select 1 from public.teacher_subjects ts
          where ts.teacher_id = auth.uid()
            and ts.subject_id::text = (storage.foldername(name))[1]
        )
      )
    )
  );
create policy "teachers update assigned learning files" on storage.objects
  for update to authenticated using (
    bucket_id = 'learning-materials'
    and (
      public.current_role() = 'admin'
      or (
        (storage.foldername(name))[2] = auth.uid()::text
        and exists (
          select 1 from public.teacher_subjects ts
          where ts.teacher_id = auth.uid()
            and ts.subject_id::text = (storage.foldername(name))[1]
        )
      )
    )
  ) with check (
    bucket_id = 'learning-materials'
    and (
      public.current_role() = 'admin'
      or (
        (storage.foldername(name))[2] = auth.uid()::text
        and exists (
          select 1 from public.teacher_subjects ts
          where ts.teacher_id = auth.uid()
            and ts.subject_id::text = (storage.foldername(name))[1]
        )
      )
    )
  );
create policy "teachers delete assigned learning files" on storage.objects
  for delete to authenticated using (
    bucket_id = 'learning-materials'
    and (
      public.current_role() = 'admin'
      or (
        (storage.foldername(name))[2] = auth.uid()::text
        and exists (
          select 1 from public.teacher_subjects ts
          where ts.teacher_id = auth.uid()
            and ts.subject_id::text = (storage.foldername(name))[1]
        )
      )
    )
  );

-- A teacher may edit their own display name only; email remains managed by admin.
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;
drop policy if exists "users update own display name" on public.profiles;
create policy "users update own display name" on public.profiles
  for update to authenticated
  using (id = auth.uid() and public.current_role() = 'teacher')
  with check (id = auth.uid() and public.current_role() = 'teacher');

-- Staff results: administrators see all, teachers see results for assigned subjects.
create or replace function public.public_exam_staff_results()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
  v_rows jsonb;
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول بحساب معلم أو مدير.';
  end if;
  select role::text into v_role from public.profiles where id = auth.uid();
  if v_role not in ('teacher','admin') then
    raise exception 'هذه الصفحة مخصصة للمعلمين والمدير.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'student_name', a.student_name,
    'teacher_name', a.teacher_name,
    'subject_name', s.name,
    'started_at', a.started_at,
    'submitted_at', coalesce(a.submitted_at, a.started_at),
    'score', coalesce(a.result->>'score','0'),
    'total', coalesce(a.result->>'total','0'),
    'correct_count', coalesce(a.result->>'correct_count','0'),
    'wrong_count', coalesce(a.result->>'wrong_count','0')
  ) order by coalesce(a.submitted_at,a.started_at) desc), '[]'::jsonb)
  into v_rows
  from public.public_exam_attempts a
  join public.subjects s on s.id = a.subject_id
  where a.result is not null
    and (
      v_role = 'admin'
      or exists (
        select 1 from public.teacher_subjects ts
        where ts.teacher_id = auth.uid() and ts.subject_id = a.subject_id
      )
    );
  return v_rows;
end;
$$;
alter function public.public_exam_staff_results() owner to postgres;
revoke all on function public.public_exam_staff_results() from public;
grant execute on function public.public_exam_staff_results() to authenticated;

commit;
