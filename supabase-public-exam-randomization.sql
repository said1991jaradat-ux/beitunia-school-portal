-- توزيع أسئلة الامتحان العام على جميع الدروس عشوائياً
-- شغّل هذا الملف مرة واحدة في Supabase SQL Editor.
begin;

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

  select count(*) into v_total
  from public.questions
  where subject_id=p_subject_id and is_active=true and question_type='mcq';

  if p_question_count > v_total then
    raise exception 'عدد الأسئلة المطلوب أكبر من عدد الأسئلة المتاحة (%).', v_total;
  end if;

  -- نرتب الدروس عشوائياً، ثم نأخذ سؤالاً عشوائياً من كل درس بالتناوب.
  -- هذا يضمن التوزيع المتوازن قدر الإمكان، مع إعطاء فرصة لكل درس عندما يسمح العدد.
  insert into public.public_exam_attempts(
    subject_id, question_ids, duration_seconds, student_name, teacher_name, student_key_hash
  )
  with eligible as (
    select
      q.id,
      coalesce(
        nullif(concat_ws(' / ', nullif(btrim(q.unit_name), ''), nullif(btrim(q.lesson_name), '')), ''),
        'غير مصنف'
      ) as lesson_key
    from public.questions q
    where q.subject_id=p_subject_id
      and q.is_active=true
      and q.question_type='mcq'
  ),
  lesson_order as (
    select lesson_key, row_number() over (order by random()) as lesson_no
    from (select distinct lesson_key from eligible) lessons
  ),
  ranked as (
    select
      e.id,
      lo.lesson_no,
      row_number() over (partition by e.lesson_key order by random()) as lesson_question_no
    from eligible e
    join lesson_order lo using (lesson_key)
  ),
  chosen as (
    select id, lesson_no, lesson_question_no
    from ranked
    order by lesson_question_no, lesson_no
    limit p_question_count
  )
  select
    p_subject_id,
    array_agg(id order by lesson_question_no, lesson_no),
    p_question_count * 60,
    btrim(p_student_name),
    coalesce(nullif(btrim(p_teacher_name), ''), 'لم يُحدد اسم المعلم بعد'),
    extensions.digest(convert_to(p_student_key, 'UTF8'), 'sha256')
  from chosen
  returning * into v_attempt;

  -- لا نكشف الإجابة الصحيحة للمتصفح؛ التصحيح يبقى على الخادم.
  -- يحافظ ترتيب الأسئلة هنا على ترتيب الاختيار المخزن في المحاولة.
  select jsonb_agg(jsonb_build_object(
    'id', q.id,
    'question_text', q.question_text,
    'options', q.options,
    'points', q.points
  ) order by array_position(v_attempt.question_ids, q.id))
  into v_questions
  from public.questions q
  where q.id=any(v_attempt.question_ids);

  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'subject_id', p_subject_id,
    'started_at', v_attempt.started_at,
    'duration_seconds', v_attempt.duration_seconds,
    'questions', coalesce(v_questions, '[]'::jsonb)
  );
end;
$$;

alter function public.public_exam_start(uuid, integer, text, text, text) owner to postgres;
revoke all on function public.public_exam_start(uuid, integer, text, text, text) from public;
grant execute on function public.public_exam_start(uuid, integer, text, text, text) to anon, authenticated;

commit;
