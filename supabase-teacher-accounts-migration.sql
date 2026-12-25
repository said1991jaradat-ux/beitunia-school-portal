-- Enable first-login password changes for teacher accounts.
begin;

alter table public.profiles
  add column if not exists email text,
  add column if not exists must_change_password boolean not null default false;

create or replace function public.complete_password_change()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول أولاً.';
  end if;
  update public.profiles
     set must_change_password = false
   where id = auth.uid();
  if not found then
    raise exception 'لم يتم العثور على ملف المستخدم.';
  end if;
  return true;
end;
$$;

alter function public.complete_password_change() owner to postgres;
revoke all on function public.complete_password_change() from public;
grant execute on function public.complete_password_change() to authenticated;

commit;
