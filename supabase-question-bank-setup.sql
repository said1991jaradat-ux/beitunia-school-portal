-- إعداد قاعدة البيانات المشتركة لبنك أسئلة مدرسة ذكور بيتونيا الثانوية
-- شغّل هذا الملف مرة واحدة في Supabase SQL Editor بعد إنشاء مشروع المدرسة.
-- لا يحتوي هذا الملف على مفاتيح اتصال أو كلمات مرور.

begin;

-- منع تكرار المادة ضمن الفرع نفسه.
create unique index if not exists subjects_name_branch_uidx
  on public.subjects (name, branch);

-- المواد المعتمدة حالياً للصف الثاني عشر الأدبي.
insert into public.subjects (name, branch, description, is_published)
values
  ('اللغة العربية', 'أدبي', 'المطالعة والقواعد والعروض والتعبير والأدب والبلاغة', true),
  ('اللغة الإنجليزية', 'أدبي', 'كتاب الطالب وكتاب Reading Plus والمهارات اللغوية', true),
  ('الرياضيات', 'أدبي', 'الوحدات والدروس والتدريبات وأسئلة المراجعة', true),
  ('التربية الإسلامية', 'أدبي', 'الدروس والقيم والأنشطة وأسئلة المراجعة', true),
  ('الدراسات التاريخية', 'أدبي', 'الوحدات التاريخية والأحداث والشخصيات', true),
  ('الدراسات الجغرافية', 'أدبي', 'الموضوعات والخرائط والظواهر الجغرافية', true),
  ('الثقافة العلمية', 'أدبي', 'المفاهيم العلمية والتطبيقات والأنشطة', true),
  ('التكنولوجيا', 'أدبي', 'الموضوعات التقنية والتطبيقات والمهارات العملية', true)
on conflict (name, branch) do update
set description = excluded.description,
    is_published = true;

-- تأكد من عدم وجود تكرارات قديمة قبل إنشاء قيد منع التكرار.
-- إذا ظهر الخطأ أدناه، أرسل لنا نتيجته لننظف السجلات بأمان دون حذف أسئلة مختلفة.
do $$
begin
  if exists (
    select 1
    from public.questions
    group by
      subject_id,
      lower(btrim(coalesce(unit_name, ''))),
      lower(btrim(coalesce(lesson_name, ''))),
      lower(btrim(question_text)),
      coalesce(options, 'null'::jsonb),
      coalesce(correct_answer, 'null'::jsonb)
    having count(*) > 1
  ) then
    raise exception 'يوجد أسئلة مكررة مسبقاً في جدول questions. أوقف الإعداد وأرسل هذه الرسالة للمسؤول قبل المتابعة.';
  end if;
end $$;

-- منع السؤال المتطابق من الإضافة مرتين للمادة والوحدة والدرس والخيارات والإجابة نفسها.
create unique index if not exists questions_no_exact_duplicates_uidx
  on public.questions (
    subject_id,
    lower(btrim(coalesce(unit_name, ''))),
    lower(btrim(coalesce(lesson_name, ''))),
    lower(btrim(question_text)),
    coalesce(options, 'null'::jsonb),
    coalesce(correct_answer, 'null'::jsonb)
  );

-- تأكيد صلاحية إدارة بنك الأسئلة للمعلم والمدير فقط.
alter table public.questions enable row level security;
drop policy if exists "teachers manage questions" on public.questions;
create policy "teachers manage questions"
  on public.questions
  for all
  to authenticated
  using (public.current_role() in ('teacher', 'admin'))
  with check (public.current_role() in ('teacher', 'admin'));

-- المعلمون والمديرون يستطيعون قراءة قائمة المواد لاختيار مادة السؤال.
drop policy if exists "authenticated read subjects" on public.subjects;
create policy "authenticated read subjects"
  on public.subjects
  for select
  to authenticated
  using (is_published or public.current_role() = 'admin');

commit;
