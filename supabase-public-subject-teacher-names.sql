-- Public, read-only teacher names for the public subject cards.
-- Exposes teacher display names only; never exposes email addresses or account IDs.
create or replace function public.public_subject_teacher_names()
returns table(subject_name text, teacher_names text[])
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.name,
         array_agg(distinct p.full_name order by p.full_name) as teacher_names
  from public.teacher_subjects ts
  join public.profiles p on p.id = ts.teacher_id and p.role = 'teacher'
  join public.subjects s on s.id = ts.subject_id
  where s.branch = 'أدبي'
    and s.is_published = true
    and nullif(btrim(p.full_name), '') is not null
  group by s.id, s.name
  order by s.name;
$$;

alter function public.public_subject_teacher_names() owner to postgres;
revoke all on function public.public_subject_teacher_names() from public;
grant execute on function public.public_subject_teacher_names() to anon, authenticated;
