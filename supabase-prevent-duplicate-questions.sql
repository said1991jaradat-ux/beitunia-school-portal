-- Prevent duplicate questions at the database level.
-- Duplicate definition: same subject_id + same normalized question_text.
-- Normalization removes Arabic diacritics/tatweel and collapses whitespace.
-- Options, correct_answer, unit_name and lesson_name are intentionally ignored.

begin;

create or replace function public.normalize_question_text(p_text text)
returns text
language sql
immutable
parallel safe
as $$
  select lower(
    regexp_replace(
      regexp_replace(
        trim(coalesce(p_text, '')),
        '[ًٌٍَُِّْـٰ]', '', 'g'
      ),
      '[[:space:]]+', ' ', 'g'
    )
  );
$$;

-- Supports fast duplicate checks while keeping the trigger effective under RLS.
create index if not exists questions_subject_normalized_text_idx
on public.questions (
  subject_id,
  public.normalize_question_text(question_text)
);

create or replace function public.reject_duplicate_question()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_normalized_text text;
begin
  v_normalized_text := public.normalize_question_text(new.question_text);

  -- Serialize concurrent inserts for the same subject and normalized question.
  perform pg_advisory_xact_lock(
    hashtextextended(new.subject_id::text || ':' || v_normalized_text, 0)
  );

  if exists (
    select 1
    from public.questions q
    where q.subject_id = new.subject_id
      and public.normalize_question_text(q.question_text) = v_normalized_text
      and q.id is distinct from new.id
  ) then
    raise exception using
      errcode = '23505',
      message = 'DUPLICATE_QUESTION',
      detail = 'هذا السؤال موجود مسبقاً في بنك أسئلة المادة المختارة. لم تتم إضافته.';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_duplicate_questions on public.questions;

create trigger prevent_duplicate_questions
before insert or update of subject_id, question_text
on public.questions
for each row
execute function public.reject_duplicate_question();

commit;
