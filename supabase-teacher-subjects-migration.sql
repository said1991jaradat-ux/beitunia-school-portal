-- Teacher-to-subject many-to-many assignments.
begin;

create table if not exists public.teacher_subjects (
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (teacher_id, subject_id)
);

create index if not exists teacher_subjects_subject_id_idx on public.teacher_subjects(subject_id);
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

-- Preserve the three existing known teacher/material mappings when matching accounts exist.
insert into public.teacher_subjects (teacher_id, subject_id)
select p.id, s.id
from public.profiles p
join (values
  ('عبد الرحمن انجاص', 'اللغة العربية'),
  ('تيسير ابو العجين', 'اللغة الإنجليزية'),
  ('سعيد جرادات', 'التكنولوجيا')
) as mapping(full_name, subject_name) on btrim(p.full_name) = mapping.full_name
join public.subjects s on s.name = mapping.subject_name and s.branch = 'أدبي'
where p.role = 'teacher'
on conflict (teacher_id, subject_id) do nothing;

grant select, insert, update, delete on public.teacher_subjects to authenticated;
commit;
