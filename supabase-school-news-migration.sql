-- School news ticker
create table if not exists public.school_news (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 240),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.school_news enable row level security;

drop policy if exists "Public can read active school news" on public.school_news;
create policy "Public can read active school news"
on public.school_news for select
to anon, authenticated
using (
  is_active = true
  or exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
);

drop policy if exists "Admins can insert school news" on public.school_news;
create policy "Admins can insert school news"
on public.school_news for insert
to authenticated
with check (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
  and (created_by is null or created_by = auth.uid())
);

drop policy if exists "Admins can update school news" on public.school_news;
create policy "Admins can update school news"
on public.school_news for update
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
)
with check (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
);

drop policy if exists "Admins can delete school news" on public.school_news;
create policy "Admins can delete school news"
on public.school_news for delete
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
);

grant select on public.school_news to anon, authenticated;
grant insert, update, delete on public.school_news to authenticated;
