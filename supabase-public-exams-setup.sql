-- امتحانات عامة دون حسابات للطلبة: مدرسة ذكور بيتونيا الثانوية
begin;

create table if not exists public.public_exam_attempts (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  question_ids uuid[] not null,
  started_at timestamptz not null default now(),
  duration_seconds integer not null check (duration_seconds > 0),
  submitted_at timestamptz,
  result jsonb
);
alter table public.public_exam_attempts enable row level security;
revoke all on public.public_exam_attempts from anon, authenticated, public;

create or replace function public.public_exam_subjects()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'name', s.name,
    'question_count', (select count(*) from public.questions q where q.subject_id=s.id and q.is_active=true and q.question_type='mcq')
  ) order by s.name), '[]'::jsonb)
  from public.subjects s
  where exists(select 1 from public.questions q where q.subject_id=s.id and q.is_active=true and q.question_type='mcq');
$$;

create or replace function public.public_exam_start(p_subject_id uuid, p_question_count integer)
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
  if p_question_count is null or p_question_count < 1 or p_question_count > 200 then
    raise exception 'عدد الأسئلة غير صحيح.';
  end if;
  if not exists (
    select 1 from public.subjects s where s.id=p_subject_id
  ) then raise exception 'المادة غير متاحة حالياً.'; end if;

  select count(*) into v_total from public.questions
    where subject_id=p_subject_id and is_active=true and question_type='mcq';
  if p_question_count > v_total then
    raise exception 'عدد الأسئلة المطلوب أكبر من عدد الأسئلة المتاحة (%).', v_total;
  end if;

  insert into public.public_exam_attempts(subject_id,question_ids,duration_seconds)
  select p_subject_id, array_agg(id), p_question_count*60
  from (select id from public.questions
        where subject_id=p_subject_id and is_active=true and question_type='mcq'
        order by random() limit p_question_count) chosen
  returning * into v_attempt;

  select jsonb_agg(jsonb_build_object(
    'id', q.id, 'question_text', q.question_text, 'options', q.options, 'points', q.points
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

create or replace function public.public_exam_submit(p_attempt_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_attempt public.public_exam_attempts%rowtype;
  v_q public.questions%rowtype;
  v_question_id uuid;
  v_answer jsonb;
  v_correct text;
  v_score numeric(8,2):=0;
  v_total numeric(8,2):=0;
  v_review jsonb:='[]'::jsonb;
  v_is_correct boolean;
  v_result jsonb;
begin
  if jsonb_typeof(coalesce(p_answers,'{}'::jsonb)) <> 'object' then
    raise exception 'صيغة الإجابات غير صحيحة.';
  end if;

  select * into v_attempt from public.public_exam_attempts where id=p_attempt_id for update;
  if not found then raise exception 'محاولة الامتحان غير موجودة.'; end if;
  if v_attempt.result is not null then return v_attempt.result; end if;
  if now() > v_attempt.started_at + make_interval(secs=>v_attempt.duration_seconds) + interval '5 seconds' then
    -- Ignore late submissions; unanswered questions receive zero after the server deadline.
    p_answers := '{}'::jsonb;
  end if;

  foreach v_question_id in array v_attempt.question_ids loop
    select * into v_q from public.questions where id=v_question_id;
    v_answer:=p_answers->v_q.id::text;
    v_correct:=case when jsonb_typeof(v_q.correct_answer)='string'
      then trim(both '"' from v_q.correct_answer::text)
      else coalesce(v_q.correct_answer->>'text',v_q.correct_answer::text) end;
    v_is_correct:=v_answer is not null and lower(btrim(v_answer #>> '{}'))=lower(btrim(v_correct));
    v_total:=v_total+v_q.points;
    if v_is_correct then v_score:=v_score+v_q.points; end if;
    v_review:=v_review||jsonb_build_array(jsonb_build_object(
      'question_id',v_q.id,'question_text',v_q.question_text,'options',v_q.options,
      'your_answer',case when v_answer is null then null else v_answer #>> '{}' end,
      'correct_answer',v_correct,'is_correct',v_is_correct,'points',v_q.points
    ));
  end loop;

  v_result:=jsonb_build_object('submitted',true,'score',v_score,'total',v_total,
    'correct_count',(select count(*) from jsonb_array_elements(v_review) as item(value) where (item.value->>'is_correct')::boolean),
    'wrong_count',(select count(*) from jsonb_array_elements(v_review) as item(value) where not (item.value->>'is_correct')::boolean),
    'review',v_review);
  update public.public_exam_attempts set submitted_at=now(),result=v_result where id=p_attempt_id;
  return v_result;
end;
$$;

-- تأكيد إتاحة مخطط public واستدعاء دوال الامتحانات للزائر دون تسجيل دخول
grant usage on schema public to anon, authenticated;

-- اجعل الدوال تعمل بصلاحيات مالكها لتجاوز سياسات RLS عند قراءة بنك الأسئلة
-- (نفّذ هذا الملف من SQL Editor بحساب postgres في Supabase).
alter function public.public_exam_subjects() owner to postgres;
alter function public.public_exam_start(uuid, integer) owner to postgres;
alter function public.public_exam_submit(uuid, jsonb) owner to postgres;

revoke all on function public.public_exam_subjects() from public;
revoke all on function public.public_exam_start(uuid,integer) from public;
revoke all on function public.public_exam_submit(uuid,jsonb) from public;
grant execute on function public.public_exam_subjects() to anon, authenticated;
grant execute on function public.public_exam_start(uuid,integer) to anon, authenticated;
grant execute on function public.public_exam_submit(uuid,jsonb) to anon, authenticated;

commit;
