-- Personal tools for users: day planner, focus (Pomodoro) log, SOP library.
-- Every row belongs to one person and only that person can read or change it.

create table if not exists public.planner_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  time text not null default '' check (time = '' or time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  title text not null check (char_length(title) between 1 and 160),
  notes text not null default '' check (char_length(notes) <= 2000),
  color text not null default 'capy' check (color in ('capy','yuzu','leaf','sky','rose')),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists planner_items_user_date on public.planner_items(user_id, date);

create table if not exists public.pomodoro_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  minutes integer not null check (minutes between 1 and 180),
  label text not null default '' check (char_length(label) <= 120),
  created_at timestamptz not null default now()
);
create index if not exists pomodoro_sessions_user on public.pomodoro_sessions(user_id, started_at);

create table if not exists public.sop_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  link_url text not null default '' check (link_url = '' or (link_url ~* '^https?://' and char_length(link_url) <= 1000)),
  color text not null default 'capy' check (color in ('capy','yuzu','leaf','sky','rose')),
  created_at timestamptz not null default now()
);
create index if not exists sop_folders_user on public.sop_folders(user_id);

create table if not exists public.sop_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  folder_id uuid not null references public.sop_folders(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  url text not null check (url ~* '^https?://' and char_length(url) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists sop_links_folder on public.sop_links(folder_id);

alter table public.planner_items enable row level security;
alter table public.pomodoro_sessions enable row level security;
alter table public.sop_folders enable row level security;
alter table public.sop_links enable row level security;

drop policy if exists own_rows on public.planner_items;
create policy own_rows on public.planner_items for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists own_rows on public.pomodoro_sessions;
create policy own_rows on public.pomodoro_sessions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists own_rows on public.sop_folders;
create policy own_rows on public.sop_folders for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists own_rows on public.sop_links;
create policy own_rows on public.sop_links for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.sop_folders f where f.id = folder_id and f.user_id = auth.uid()));

drop trigger if exists planner_items_touch on public.planner_items;
create trigger planner_items_touch before update on public.planner_items for each row execute function public.touch_updated();

grant select, insert, update, delete on public.planner_items, public.pomodoro_sessions, public.sop_folders, public.sop_links to authenticated;
revoke all on public.planner_items, public.pomodoro_sessions, public.sop_folders, public.sop_links from anon;
