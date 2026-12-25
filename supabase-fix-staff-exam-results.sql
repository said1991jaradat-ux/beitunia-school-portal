-- إصلاح عرض نتائج الامتحانات المسلّمة للمعلمين والمدير
create or replace function public.public_exam_staff_results()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
  v_role text;
  v_rows jsonb;
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول بحساب معلم أو مدير.';
  end if;

  select full_name, role::text
    into v_name, v_role
  from public.profiles
  where id = auth.uid();

  if not found then
    raise exception 'لم يتم العثور على ملف المستخدم في profiles.';
  end if;

  if coalesce(lower(btrim(v_role)), '') not in ('teacher', 'admin') then
    raise exception 'هذه الصفحة مخصصة للمعلمين والمدير. الدور الحالي: %', coalesce(v_role, 'غير محدد');
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'student_name', a.student_name,
        'teacher_name', a.teacher_name,
        'subject_name', s.name,
        'started_at', a.started_at,
        'submitted_at', coalesce(a.submitted_at, a.started_at),
        'score', coalesce(a.result->>'score', '0'),
        'total', coalesce(a.result->>'total', '0'),
        'correct_count', coalesce(a.result->>'correct_count', '0'),
        'wrong_count', coalesce(a.result->>'wrong_count', '0')
      )
      order by coalesce(a.submitted_at, a.started_at) desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from public.public_exam_attempts a
  join public.subjects s on s.id = a.subject_id
  where a.result is not null
    and (
      lower(btrim(v_role)) = 'admin'
      or regexp_replace(lower(btrim(coalesce(a.teacher_name, ''))), '[[:space:]]+', '', 'g')
         = regexp_replace(lower(btrim(coalesce(v_name, ''))), '[[:space:]]+', '', 'g')
    );

  return v_rows;
end;
$$;

alter function public.public_exam_staff_results() owner to postgres;
revoke all on function public.public_exam_staff_results() from public;
grant execute on function public.public_exam_staff_results() to authenticated;
