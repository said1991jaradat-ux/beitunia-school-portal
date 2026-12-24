-- نظام الامتحانات الإلكتروني الآمن - مدرسة ذكور بيتونيا الثانوية
-- شغّل هذا الملف مرة واحدة في Supabase SQL Editor بعد إعداد schema وبنك الأسئلة.

begin;

-- الطالب يقرأ ملفه الشخصي فقط، والمدير يقرأ جميع الملفات.
drop policy if exists "read own profile or admin" on public.profiles;
create policy "read own profile or admin" on public.profiles
for select to authenticated
using (id = auth.uid() or public.current_role() = 'admin');

-- سياسات الامتحانات: المعلم/المدير يدير، والطالب لا يحصل على مفاتيح الإجابات.
drop policy if exists "teachers manage exams" on public.exams;
create policy "teachers manage exams" on public.exams
for all to authenticated
using (public.current_role() in ('teacher','admin'))
with check (public.current_role() in ('teacher','admin'));

drop policy if exists "teachers manage exam questions" on public.exam_questions;
create policy "teachers manage exam questions" on public.exam_questions
for all to authenticated
using (public.current_role() in ('teacher','admin'))
with check (public.current_role() in ('teacher','admin'));

drop policy if exists "students read own attempts" on public.exam_attempts;
create policy "students read own attempts" on public.exam_attempts
for select to authenticated
using (student_id = auth.uid() or public.current_role() = 'admin');

drop policy if exists "students read own answers" on public.exam_answers;
create policy "students read own answers" on public.exam_answers
for select to authenticated
using (
  exists (select 1 from public.exam_attempts a
          where a.id = attempt_id and a.student_id = auth.uid())
  or public.current_role() = 'admin'
);

-- لا نمنح الطالب وصولاً مباشراً إلى أسئلة الامتحان أو الإجابات الصحيحة.
-- جلب قائمة الامتحانات المتاحة يتم عبر دالة آمنة.
create or replace function public.student_available_exams()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare result jsonb;
begin
  if auth.uid() is null or public.current_role() <> 'student' then
    raise exception 'يجب تسجيل الدخول بحساب طالب.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id,
    'title', e.title,
    'instructions', e.instructions,
    'duration_minutes', e.duration_minutes,
    'subject_name', s.name,
    'question_count', (select count(*) from public.exam_questions eq where eq.exam_id=e.id),
    'attempt_status', (select a.status from public.exam_attempts a where a.exam_id=e.id and a.student_id=auth.uid()),
    'attempt_id', (select a.id from public.exam_attempts a where a.exam_id=e.id and a.student_id=auth.uid())
  ) order by e.created_at desc), '[]'::jsonb)
  into result
  from public.exams e
  join public.subjects s on s.id=e.subject_id
  where e.is_published = true
    and (e.opens_at is null or e.opens_at <= now())
    and (e.closes_at is null or e.closes_at >= now());

  return result;
end;
$$;

-- بدء الامتحان: يعيد نص السؤال والخيارات فقط، ولا يعيد الإجابة الصحيحة.
create or replace function public.student_start_exam(p_exam_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exam public.exams%rowtype;
  v_attempt public.exam_attempts%rowtype;
  v_questions jsonb;
begin
  if auth.uid() is null or public.current_role() <> 'student' then
    raise exception 'يجب تسجيل الدخول بحساب طالب.';
  end if;

  select * into v_exam from public.exams
  where id=p_exam_id and is_published=true
    and (opens_at is null or opens_at<=now())
    and (closes_at is null or closes_at>=now());
  if not found then raise exception 'الامتحان غير متاح حالياً.'; end if;

  select * into v_attempt from public.exam_attempts
  where exam_id=p_exam_id and student_id=auth.uid();

  if not found then
    insert into public.exam_attempts(exam_id,student_id)
    values(p_exam_id,auth.uid()) returning * into v_attempt;
  elsif v_attempt.status <> 'in_progress' then
    raise exception 'لقد سلّمت هذا الامتحان مسبقاً.';
  end if;

  if v_attempt.started_at + make_interval(mins=>v_exam.duration_minutes) <= now() then
    update public.exam_attempts set status='submitted',submitted_at=now()
    where id=v_attempt.id;
    raise exception 'انتهى وقت الامتحان.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id,
    'question_text', q.question_text,
    'options', q.options,
    'points', coalesce(eq.points_override,q.points),
    'question_order', eq.question_order
  ) order by case when v_exam.shuffle_questions then random() end, eq.question_order), '[]'::jsonb)
  into v_questions
  from public.exam_questions eq
  join public.questions q on q.id=eq.question_id
  where eq.exam_id=p_exam_id and q.is_active=true;

  return jsonb_build_object(
    'attempt_id',v_attempt.id,
    'exam_id',v_exam.id,
    'title',v_exam.title,
    'instructions',v_exam.instructions,
    'duration_minutes',v_exam.duration_minutes,
    'started_at',v_attempt.started_at,
    'server_now',now(),
    'questions',v_questions
  );
end;
$$;

-- تسليم وتصحيح تلقائي على الخادم، وليس في المتصفح.
create or replace function public.student_submit_exam(p_attempt_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.exam_attempts%rowtype;
  v_exam public.exams%rowtype;
  v_total numeric(7,2) := 0;
  v_score numeric(7,2) := 0;
  v_item record;
  v_answer jsonb;
  v_correct text;
begin
  if auth.uid() is null or public.current_role() <> 'student' then
    raise exception 'يجب تسجيل الدخول بحساب طالب.';
  end if;
  if jsonb_typeof(coalesce(p_answers,'{}'::jsonb)) <> 'object' then
    raise exception 'صيغة الإجابات غير صحيحة.';
  end if;

  select * into v_attempt from public.exam_attempts
  where id=p_attempt_id and student_id=auth.uid() for update;
  if not found then raise exception 'محاولة الامتحان غير موجودة.'; end if;
  if v_attempt.status <> 'in_progress' then raise exception 'تم تسليم هذا الامتحان مسبقاً.'; end if;

  select * into v_exam from public.exams where id=v_attempt.exam_id;
  if v_attempt.started_at + make_interval(mins=>v_exam.duration_minutes) < now() then
    update public.exam_attempts set status='submitted',submitted_at=now() where id=v_attempt.id;
    raise exception 'انتهى وقت الامتحان وتم إغلاق المحاولة.';
  end if;

  for v_item in
    select q.id, q.correct_answer, coalesce(eq.points_override,q.points) as points
    from public.exam_questions eq join public.questions q on q.id=eq.question_id
    where eq.exam_id=v_exam.id
  loop
    v_total := v_total + v_item.points;
    v_answer := p_answers -> v_item.id::text;
    v_correct := case
      when jsonb_typeof(v_item.correct_answer)='string' then trim(both '"' from v_item.correct_answer::text)
      else coalesce(v_item.correct_answer->>'text',v_item.correct_answer::text)
    end;

    insert into public.exam_answers(attempt_id,question_id,answer,awarded_points)
    values(v_attempt.id,v_item.id,coalesce(v_answer,'null'::jsonb),
      case when v_answer is not null and lower(btrim(v_answer #>> '{}'))=lower(btrim(v_correct))
           then v_item.points else 0 end)
    on conflict (attempt_id,question_id) do update
      set answer=excluded.answer,awarded_points=excluded.awarded_points;

    if v_answer is not null and lower(btrim(v_answer #>> '{}'))=lower(btrim(v_correct)) then
      v_score := v_score + v_item.points;
    end if;
  end loop;

  update public.exam_attempts
  set submitted_at=now(),score=v_score,status='graded'
  where id=v_attempt.id;

  if v_exam.show_result_immediately then
    return jsonb_build_object('submitted',true,'show_result',true,'score',v_score,'total',v_total);
  end if;
  return jsonb_build_object('submitted',true,'show_result',false,'message','تم تسليم الامتحان بنجاح.');
end;
$$;

revoke all on function public.student_available_exams() from public;
revoke all on function public.student_start_exam(uuid) from public;
revoke all on function public.student_submit_exam(uuid,jsonb) from public;
grant execute on function public.student_available_exams() to authenticated;
grant execute on function public.student_start_exam(uuid) to authenticated;
grant execute on function public.student_submit_exam(uuid,jsonb) to authenticated;

commit;
