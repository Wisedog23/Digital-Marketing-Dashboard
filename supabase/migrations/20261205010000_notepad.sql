-- Notepad: private pages per person. Up to 6 pages can be pinned to the dashboard cork board.
create table if not exists public.notepad_pages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 4000),
  theme text not null default 'cozy' check (theme in ('cozy','trail','study','nap')),
  size text not null default 'm' check (size in ('s','m','l')),
  position double precision not null default extract(epoch from now()),
  pinned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notepad_pages_user on public.notepad_pages(user_id, position);

alter table public.notepad_pages enable row level security;
drop policy if exists own_rows on public.notepad_pages;
create policy own_rows on public.notepad_pages for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.notepad_limits() returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' and (select count(*) from public.notepad_pages where user_id = new.user_id) >= 200 then
    raise exception 'Your notepad is full (200 pages). Remove a page first.';
  end if;
  if new.pinned_at is not null and (tg_op = 'INSERT' or old.pinned_at is null)
     and (select count(*) from public.notepad_pages where user_id = new.user_id and pinned_at is not null and id <> new.id) >= 6 then
    raise exception 'Your cork board is full (6 of 6). Unpin a note first.';
  end if;
  return new;
end $$;
drop trigger if exists notepad_limits on public.notepad_pages;
create trigger notepad_limits before insert or update on public.notepad_pages for each row execute function public.notepad_limits();

grant select, insert, update, delete on public.notepad_pages to authenticated;
