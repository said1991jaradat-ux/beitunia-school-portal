-- تحديث نظام الامتحانات العامة: اسم الطالب، المعلم، وسجل النتائج الخاص بالطالب
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
begin;

alter table public.public_exam_attempts
  add column if not exists student_name text,
  add column if not exists teacher_name text,
  add column if not exists student_key_hash bytea;

create index if not exists public_exam_attempts_student_key_idx
  on public.public_exam_attempts(student_key_hash, submitted_at desc);

create or replace function public.public_exam_start(
  p_subject_id uuid,
  p_question_count integer,
  p_student_name text,
  p_student_key text,
  p_teacher_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_attempt public.public_exam_attempts%rowtype;
  v_total integer;
  v_questions jsonb;
begin
  if p_student_name is null or length(btrim(p_student_name)) < 3 or length(p_student_name) > 100 then
    raise exception 'يرجى إدخال اسم الطالب كاملاً.';
  end if;
  if p_student_key is null or length(p_student_key) < 20 or length(p_student_key) > 200 then
    raise exception 'تعذر التحقق من جهاز الطالب. حدّث الصفحة وحاول مجدداً.';
  end if;
  if p_question_count is null or p_question_count < 1 or p_question_count > 200 then
    raise exception 'عدد الأسئلة غير صحيح.';
  end if;
  if not exists (select 1 from public.subjects s where s.id=p_subject_id) then
    raise exception 'المادة غير متاحة حالياً.';
  end if;

  select count(*) into v_total from public.questions
    where subject_id=p_subject_id and is_active=true and question_type='mcq';
  if p_question_count > v_total then
    raise exception 'عدد الأسئلة المطلوب أكبر من عدد الأسئلة المتاحة (%).', v_total;
  end if;

  insert into public.public_exam_attempts(
    subject_id,question_ids,duration_seconds,student_name,teacher_name,student_key_hash
  )
  select p_subject_id,array_agg(id),p_question_count*60,btrim(p_student_name),
         coalesce(nullif(btrim(p_teacher_name),''),'لم يُحدد اسم المعلم بعد'),
         extensions.digest(convert_to(p_student_key,'UTF8'),'sha256')
  from (
    select id from public.questions
    where subject_id=p_subject_id and is_active=true and question_type='mcq'
    order by random() limit p_question_count
  ) chosen
  returning * into v_attempt;

  select jsonb_agg(jsonb_build_object(
    'id',q.id,'question_text',q.question_text,'options',q.options,'points',q.points
  ) order by array_position(v_attempt.question_ids,q.id))
  into v_questions
  from public.questions q where q.id=any(v_attempt.question_ids);

  return jsonb_build_object(
    'attempt_id',v_attempt.id,'subject_id',p_subject_id,
    'started_at',v_attempt.started_at,'duration_seconds',v_attempt.duration_seconds,
    'questions',coalesce(v_questions,'[]'::jsonb)
  );
end;
$$;

create or replace function public.public_exam_history(p_student_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_hash bytea;
  v_rows jsonb;
begin
  if p_student_key is null or length(p_student_key) < 20 or length(p_student_key) > 200 then
    raise exception 'تعذر التحقق من سجل الطالب.';
  end if;
  v_hash := extensions.digest(convert_to(p_student_key,'UTF8'),'sha256');

  select coalesce(jsonb_agg(jsonb_build_object(
    'student_name',a.student_name,
    'teacher_name',a.teacher_name,
    'subject_name',s.name,
    'started_at',a.started_at,
    'submitted_at',a.submitted_at,
    'score',coalesce(a.result->>'score','0'),
    'total',coalesce(a.result->>'total','0'),
    'correct_count',coalesce(a.result->>'correct_count','0'),
    'wrong_count',coalesce(a.result->>'wrong_count','0')
  ) order by a.submitted_at desc),'[]'::jsonb)
  into v_rows
  from public.public_exam_attempts a
  join public.subjects s on s.id=a.subject_id
  where a.student_key_hash=v_hash and a.submitted_at is not null;

  return v_rows;
end;
$$;

alter function public.public_exam_start(uuid,integer,text,text,text) owner to postgres;
alter function public.public_exam_history(text) owner to postgres;
revoke all on function public.public_exam_start(uuid,integer,text,text,text) from public;
revoke all on function public.public_exam_history(text) from public;
grant execute on function public.public_exam_start(uuid,integer,text,text,text) to anon,authenticated;
grant execute on function public.public_exam_history(text) to anon,authenticated;


-- نتائج المعلمين والمدير: المعلم يرى نتائجه المسندة إليه، والمدير يرى الجميع.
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

  select full_name,role::text into v_name,v_role
  from public.profiles where id=auth.uid();

  if v_role not in ('teacher','admin') then
    raise exception 'هذه الصفحة مخصصة للمعلمين والمدير.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'student_name',a.student_name,
    'teacher_name',a.teacher_name,
    'subject_name',s.name,
    'started_at',a.started_at,
    'submitted_at',a.submitted_at,
    'score',coalesce(a.result->>'score','0'),
    'total',coalesce(a.result->>'total','0'),
    'correct_count',coalesce(a.result->>'correct_count','0'),
    'wrong_count',coalesce(a.result->>'wrong_count','0')
  ) order by a.submitted_at desc),'[]'::jsonb)
  into v_rows
  from public.public_exam_attempts a
  join public.subjects s on s.id=a.subject_id
  where a.submitted_at is not null
    and (v_role='admin' or a.teacher_name=v_name);

  return v_rows;
end;
$$;

alter function public.public_exam_staff_results() owner to postgres;
revoke all on function public.public_exam_staff_results() from public;
grant execute on function public.public_exam_staff_results() to authenticated;


commit;
