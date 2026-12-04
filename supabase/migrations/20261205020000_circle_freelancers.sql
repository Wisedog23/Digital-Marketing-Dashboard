-- The Circle: freelancer profiles with stars. Every community member can give a freelancer one star
-- (and take it back). A profile can collect at most 1000 stars. Profiles are listed most-starred first.
create table if not exists public.freelancers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  headline text not null default '' check (char_length(headline) <= 90),
  skills text[] not null default '{}' check (cardinality(skills) <= 15),
  bio text not null default '' check (char_length(bio) <= 800),
  location text not null default '' check (char_length(location) <= 120),
  email text not null default '' check (char_length(email) <= 120),
  phone text not null default '' check (char_length(phone) <= 60),
  website_url text not null default '' check (website_url = '' or (website_url ~* '^https?://[^\s]+$' and char_length(website_url) <= 500)),
  portfolio_url text not null default '' check (portfolio_url = '' or (portfolio_url ~* '^https?://[^\s]+$' and char_length(portfolio_url) <= 500)),
  avatar_path text not null default '' check (char_length(avatar_path) <= 300),
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 6),
  status text not null default 'active' check (status in ('active','hidden')),
  stars integer not null default 0 check (stars between 0 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists freelancers_rank on public.freelancers(status, stars desc, created_at);

create table if not exists public.freelancer_stars (
  freelancer_id uuid not null references public.freelancers(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (freelancer_id, user_id)
);

alter table public.freelancers enable row level security;
alter table public.freelancer_stars enable row level security;

drop policy if exists fl_select on public.freelancers;
create policy fl_select on public.freelancers for select to authenticated using (
  public.can_community() and (status = 'active' or user_id = auth.uid() or public.community_scope(user_id)));
drop policy if exists fl_insert on public.freelancers;
create policy fl_insert on public.freelancers for insert to authenticated with check (user_id = auth.uid() and public.can_community());
drop policy if exists fl_update on public.freelancers;
create policy fl_update on public.freelancers for update to authenticated
  using (user_id = auth.uid() or public.community_scope(user_id)) with check (user_id = auth.uid() or public.community_scope(user_id));
drop policy if exists fl_delete on public.freelancers;
create policy fl_delete on public.freelancers for delete to authenticated using (user_id = auth.uid() or public.community_scope(user_id));

drop policy if exists fs_select on public.freelancer_stars;
create policy fs_select on public.freelancer_stars for select to authenticated using (user_id = auth.uid());
drop policy if exists fs_insert on public.freelancer_stars;
create policy fs_insert on public.freelancer_stars for insert to authenticated with check (
  user_id = auth.uid() and public.can_community()
  and exists (select 1 from public.freelancers f where f.id = freelancer_id and f.status = 'active' and f.user_id <> auth.uid()));
drop policy if exists fs_delete on public.freelancer_stars;
create policy fs_delete on public.freelancer_stars for delete to authenticated using (user_id = auth.uid());

-- Only the star triggers may change the star count.
create or replace function public.freelancer_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.stars := 0; new.created_at := now();
  elsif new.stars is distinct from old.stars and coalesce(current_setting('capy.star_sync', true), '') <> '1' then new.stars := old.stars;
  end if;
  if tg_op = 'UPDATE' then new.user_id := old.user_id; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists freelancer_guard on public.freelancers;
create trigger freelancer_guard before insert or update on public.freelancers for each row execute function public.freelancer_guard();

create or replace function public.freelancer_star_sync() returns trigger language plpgsql security definer set search_path = public as $$
declare fid uuid := coalesce(new.freelancer_id, old.freelancer_id); n integer;
begin
  if tg_op = 'INSERT' then
    select stars into n from public.freelancers where id = fid for update;
    if n >= 1000 then raise exception 'This freelancer already has the maximum of 1000 stars.'; end if;
  end if;
  perform set_config('capy.star_sync', '1', true);
  update public.freelancers set stars = (select count(*) from public.freelancer_stars where freelancer_id = fid) where id = fid;
  perform set_config('capy.star_sync', '', true);
  return null;
end $$;
drop trigger if exists freelancer_star_sync on public.freelancer_stars;
create trigger freelancer_star_sync after insert or delete on public.freelancer_stars for each row execute function public.freelancer_star_sync();
revoke all on function public.freelancer_star_sync() from public, anon, authenticated;

grant select, insert, update, delete on public.freelancers to authenticated;
grant select, insert, delete on public.freelancer_stars to authenticated;
