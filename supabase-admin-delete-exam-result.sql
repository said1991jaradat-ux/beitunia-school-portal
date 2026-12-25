-- إضافة حذف نتيجة امتحان من لوحة المدير فقط
begin;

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

  select full_name, role::text into v_name, v_role
  from public.profiles where id = auth.uid();

  if not found then
    raise exception 'لم يتم العثور على ملف المستخدم في profiles.';
  end if;

  if coalesce(lower(btrim(v_role)), '') not in ('teacher', 'admin') then
    raise exception 'هذه الصفحة مخصصة للمعلمين والمدير.';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', a.id,
      'student_name', a.student_name,
      'teacher_name', a.teacher_name,
      'subject_name', s.name,
      'started_at', a.started_at,
      'submitted_at', coalesce(a.submitted_at, a.started_at),
      'score', coalesce(a.result->>'score', '0'),
      'total', coalesce(a.result->>'total', '0'),
      'correct_count', coalesce(a.result->>'correct_count', '0'),
      'wrong_count', coalesce(a.result->>'wrong_count', '0')
    ) order by coalesce(a.submitted_at, a.started_at) desc
  ), '[]'::jsonb)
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

create or replace function public.public_exam_delete_result(p_attempt_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
  v_deleted integer;
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول بحساب المدير.';
  end if;

  select role::text into v_role
  from public.profiles where id = auth.uid();

  if coalesce(lower(btrim(v_role)), '') <> 'admin' then
    raise exception 'حذف النتائج متاح للمدير فقط.';
  end if;

  delete from public.public_exam_attempts
  where id = p_attempt_id and result is not null;

  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    raise exception 'النتيجة غير موجودة أو سبق حذفها.';
  end if;

  return true;
end;
$$;

alter function public.public_exam_staff_results() owner to postgres;
alter function public.public_exam_delete_result(uuid) owner to postgres;
revoke all on function public.public_exam_staff_results() from public;
revoke all on function public.public_exam_delete_result(uuid) from public;
grant execute on function public.public_exam_staff_results() to authenticated;
grant execute on function public.public_exam_delete_result(uuid) to authenticated;

commit;
