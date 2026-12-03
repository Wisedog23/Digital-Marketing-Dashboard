-- Feature controls per user, admin user limits, 20-client cap for users, users can add/delete clients,
-- view-as for admins, and the Community feature (business owners, Local Finds, Learn & Grow, The Circle).

-- =====================================================================================
-- 1. Per-user feature switches (set by admins). No row = everything on.
-- =====================================================================================
create table if not exists public.user_features (
  user_id uuid primary key references auth.users(id) on delete cascade,
  planner boolean not null default true,
  focus boolean not null default true,
  sops boolean not null default true,
  community boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.user_features enable row level security;
drop policy if exists uf_select on public.user_features;
create policy uf_select on public.user_features for select to authenticated using (user_id = auth.uid() or public.is_admin());

create or replace function public.feature_on(uid uuid, f text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select case f when 'planner' then planner when 'focus' then focus when 'sops' then sops when 'community' then community end
                   from public.user_features where user_id = uid), true)
$$;
create or replace function public.has_feature(f text) returns boolean language sql stable security definer set search_path = public as $$
  select public.feature_on(auth.uid(), f)
$$;

-- Personal tools now also require the feature to be switched on for that person.
drop policy if exists own_rows on public.planner_items;
create policy own_rows on public.planner_items for all to authenticated using (user_id = auth.uid() and public.has_feature('planner')) with check (user_id = auth.uid() and public.has_feature('planner'));
drop policy if exists own_rows on public.pomodoro_sessions;
create policy own_rows on public.pomodoro_sessions for all to authenticated using (user_id = auth.uid() and public.has_feature('focus')) with check (user_id = auth.uid() and public.has_feature('focus'));
drop policy if exists own_rows on public.sop_folders;
create policy own_rows on public.sop_folders for all to authenticated using (user_id = auth.uid() and public.has_feature('sops')) with check (user_id = auth.uid() and public.has_feature('sops'));
drop policy if exists own_rows on public.sop_links;
create policy own_rows on public.sop_links for all to authenticated using (user_id = auth.uid() and public.has_feature('sops'))
  with check (user_id = auth.uid() and public.has_feature('sops') and exists (select 1 from public.sop_folders f where f.id = folder_id and f.user_id = auth.uid()));

create or replace function public.is_plain_user(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.admins where user_id = uid) and not exists (select 1 from public.super_admins where user_id = uid)
$$;

create or replace function public.set_user_features(uid uuid, feats jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can change a user’s features'; end if;
  if not public.is_plain_user(uid) then raise exception 'that person is an admin, not a user'; end if;
  insert into public.user_features(user_id, planner, focus, sops, community, updated_by, updated_at)
  values (uid, coalesce((feats->>'planner')::boolean, true), coalesce((feats->>'focus')::boolean, true), coalesce((feats->>'sops')::boolean, true),
          coalesce((feats->>'community')::boolean, true), auth.uid(), now())
  on conflict (user_id) do update set planner = excluded.planner, focus = excluded.focus, sops = excluded.sops, community = excluded.community,
    updated_by = excluded.updated_by, updated_at = now();
end $$;

-- =====================================================================================
-- 2. How many users each admin may create (set by the super admin), and 20 clients per user
-- =====================================================================================
alter table public.admins add column if not exists max_users integer not null default 10;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'admins_max_users_check') then
    alter table public.admins add constraint admins_max_users_check check (max_users between 0 and 1000);
  end if;
end $$;

create or replace function public.admin_users_used(uid uuid) returns integer language sql stable security definer set search_path = public as $$
  select (select count(*) from public.team_users where added_by = uid)::int
       + (select count(*) from public.team_invites where created_by = uid and kind = 'user' and used_by is null)::int
$$;

create or replace function public.set_admin_limit(uid uuid, n integer) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super() then raise exception 'only the super admin can set admin limits'; end if;
  if n is null or n < 0 or n > 1000 then raise exception 'limit must be between 0 and 1000'; end if;
  update public.admins set max_users = n where user_id = uid;
  if not found then raise exception 'that person is not an admin'; end if;
end $$;

create or replace function public.check_admin_quota() returns void language plpgsql security definer set search_path = public as $$
declare lim integer;
begin
  if public.is_super() then return; end if;
  select max_users into lim from public.admins where user_id = auth.uid();
  if lim is not null and public.admin_users_used(auth.uid()) >= lim then
    raise exception 'You’ve reached your limit of % users. Ask the super admin to raise it.', lim;
  end if;
end $$;

create or replace function public.user_client_count(uid uuid) returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from public.members where user_id = uid and role in ('owner','admin')
$$;

-- Users (not only admins) may add client calendars, up to 20 each.
create or replace function public.create_workspace(ws jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if not (public.is_admin() or public.is_team_user()) then raise exception 'only the team can create calendars'; end if;
  if not public.is_admin() and public.user_client_count(auth.uid()) >= 20 then
    raise exception 'You can work on up to 20 client calendars. Remove one before adding another.';
  end if;
  insert into public.workspaces(name, short_name, title, subtitle, default_cta, default_hashtags, themes, time_zone, default_post_time, created_by)
  values (coalesce(nullif(trim(ws->>'name'),''),'New client'), coalesce(ws->>'short_name',''), coalesce(nullif(ws->>'title',''),'90-Day Content Calendar'),
          coalesce(ws->>'subtitle',''), coalesce(ws->>'default_cta',''), coalesce(ws->>'default_hashtags',''),
          coalesce(ws->'themes', '[["Theme 1","dream"],["Theme 2","worry"],["Theme 3","skeptic"],["Theme 4","life"]]'::jsonb),
          coalesce(nullif(ws->>'time_zone',''), 'Asia/Manila'), coalesce(nullif(ws->>'default_post_time',''), '09:00'), auth.uid())
  returning id into new_id;
  insert into public.members(workspace_id, user_id, email, display_name, role)
  values (new_id, auth.uid(), '', left(coalesce(ws->>'my_name', (select name from public.profiles where user_id = auth.uid()), ''), 80), 'owner');
  if not public.is_admin() then insert into public.team_users(user_id) values (auth.uid()) on conflict do nothing; end if;
  return new_id;
end $$;

drop policy if exists ws_delete on public.workspaces;
create policy ws_delete on public.workspaces for delete using (public.can_edit(id));

drop policy if exists m_delete on public.members;
create policy m_delete on public.members for delete using (
  ((public.ws_role(workspace_id) = 'owner') and (user_id <> auth.uid()))
  or ((user_id = auth.uid()) and (role <> 'owner'))
  or (public.can_edit(workspace_id) and role in ('reviewer','viewer')));

create or replace function public.create_invite(kind text, label text default '', calendars uuid[] default '{}') returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid; cal uuid[];
begin
  if kind not in ('admin','user') then raise exception 'unknown invite kind'; end if;
  if kind = 'admin' and not public.is_super() then raise exception 'only the super admin can add admins'; end if;
  if kind = 'user' and not public.is_admin() then raise exception 'only admins can add users'; end if;
  if kind = 'user' then
    perform public.check_admin_quota();
    cal := coalesce((select array_agg(id) from public.workspaces where id = any(coalesce(calendars,'{}'))), '{}');
    if cardinality(cal) > 20 then raise exception 'A user can work on up to 20 client calendars.'; end if;
  else cal := '{}'; end if;
  insert into public.team_invites(kind, label, calendars, created_by) values (kind, left(coalesce(trim(label),''), 80), cal, auth.uid()) returning token into t;
  return t;
end $$;

create or replace function public.accept_invite(t uuid, my_name text default '') returns text language plpgsql security definer set search_path = public as $$
declare i public.team_invites;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into i from public.team_invites where token = t for update;
  if i is null then return null; end if;
  if i.used_by is not null then return case when i.used_by = auth.uid() then i.kind else null end; end if;
  perform public.hello(my_name);
  if i.kind = 'admin' then
    insert into public.admins(user_id, added_by) values (auth.uid(), i.created_by) on conflict do nothing;
  else
    insert into public.team_users(user_id, added_by) values (auth.uid(), i.created_by) on conflict do nothing;
    insert into public.members(workspace_id, user_id, email, display_name, role)
    select w.id, auth.uid(), '', left(coalesce(my_name,''), 80), 'admin' from public.workspaces w where w.id = any(i.calendars)
    on conflict (workspace_id, user_id) do update set role = case when public.members.role = 'owner' then 'owner' else 'admin' end;
    if public.user_client_count(auth.uid()) > 20 then raise exception 'You can work on up to 20 client calendars.'; end if;
  end if;
  update public.team_invites set used_by = auth.uid(), used_at = now() where token = t;
  return i.kind;
end $$;

create or replace function public.set_user_calendars(uid uuid, cals uuid[]) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can change a user’s calendars'; end if;
  if not public.is_plain_user(uid) then raise exception 'that person is an admin, not a user'; end if;
  if not exists (select 1 from public.team_users where user_id = uid) then
    perform public.check_admin_quota();
    insert into public.team_users(user_id, added_by) values (uid, auth.uid());
  end if;
  delete from public.members where user_id = uid and role = 'admin' and not (workspace_id = any(coalesce(cals,'{}')));
  insert into public.members(workspace_id, user_id, email, display_name, role)
  select w.id, uid, '', coalesce((select name from public.profiles where user_id = uid), ''), 'admin'
  from public.workspaces w where w.id = any(coalesce(cals,'{}'))
  on conflict (workspace_id, user_id) do update set role = case when public.members.role = 'owner' then 'owner' else 'admin' end;
  if public.user_client_count(uid) > 20 then raise exception 'A user can work on up to 20 client calendars.'; end if;
end $$;

-- =====================================================================================
-- 3. Calendar cards for a given person (used by "view as")
-- =====================================================================================
create or replace function public.calendar_stats_core(uid uuid, all_ws boolean) returns jsonb language sql stable security definer set search_path = public as $$
  with vis as (select w.* from public.workspaces w where all_ws or exists (select 1 from public.members m where m.workspace_id = w.id and m.user_id = uid)),
  p as (select workspace_id, count(*) n,
               count(*) filter (where jsonb_array_length(coalesce(previews,'[]'::jsonb)) > 0) designs,
               count(*) filter (where status in ('Ready','Scheduled','Posted')) ready,
               min(date) filter (where date >= current_date) next_date, max(updated_at) last_edit
        from public.posts where workspace_id in (select id from vis) group by workspace_id),
  a as (select workspace_id, count(*) n, max(approved_at) last_at from public.approvals where workspace_id in (select id from vis) group by workspace_id),
  c as (select workspace_id, count(*) filter (where kind = 'comment') n, max(created_at) last_at from public.comments where workspace_id in (select id from vis) group by workspace_id)
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'title', v.title, 'logo_path', v.logo_path,
      'my_role', coalesce((select role from public.members m where m.workspace_id = v.id and m.user_id = uid), case when all_ws then 'owner' end),
      'posts', coalesce(p.n,0), 'designs', coalesce(p.designs,0), 'ready', coalesce(p.ready,0),
      'approved', coalesce(a.n,0), 'comments', coalesce(c.n,0), 'next_date', p.next_date,
      'last_activity', greatest(v.created_at, p.last_edit, a.last_at, c.last_at))
    order by greatest(v.created_at, p.last_edit, a.last_at, c.last_at) desc), '[]'::jsonb)
  from vis v left join p on p.workspace_id = v.id left join a on a.workspace_id = v.id left join c on c.workspace_id = v.id
$$;
revoke all on function public.calendar_stats_core(uuid, boolean) from public, anon, authenticated;

create or replace function public.calendar_stats() returns jsonb language sql stable security definer set search_path = public as $$
  select public.calendar_stats_core(auth.uid(), public.is_admin())
$$;

-- An admin previews the app as a specific user; the super admin as any admin or user. Nobody previews as a super admin.
create or replace function public.admin_view_user(uid uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r text;
begin
  if not public.is_admin() then raise exception 'only admins can view as someone else'; end if;
  if exists (select 1 from public.super_admins where user_id = uid) then raise exception 'nobody can view as a super admin'; end if;
  if exists (select 1 from public.admins where user_id = uid) then
    if not public.is_super() then raise exception 'admins can only view as users'; end if;
    r := 'admin';
  else r := 'user'; end if;
  return jsonb_build_object('id', uid, 'role', r,
    'name', coalesce((select nullif(name,'') from public.profiles where user_id = uid), 'Unnamed'),
    'features', jsonb_build_object('planner', public.feature_on(uid,'planner'), 'focus', public.feature_on(uid,'focus'), 'sops', public.feature_on(uid,'sops'), 'community', public.feature_on(uid,'community')),
    'calendars', public.calendar_stats_core(uid, r = 'admin'));
end $$;

-- =====================================================================================
-- 4. Community: business owners, businesses, posts, featured items, courses, settings
-- =====================================================================================
create table if not exists public.business_owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz not null default now(),
  revoked boolean not null default false,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null
);
alter table public.business_owners enable row level security;
drop policy if exists bo_select on public.business_owners;
create policy bo_select on public.business_owners for select to authenticated using (user_id = auth.uid() or public.is_admin());

create or replace function public.is_business_owner() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.business_owners where user_id = auth.uid() and not revoked)
$$;
-- Content from this person may be shown publicly: an approved, non-revoked owner, or an admin.
create or replace function public.publisher_active(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.business_owners where user_id = uid and not revoked)
      or exists (select 1 from public.admins where user_id = uid) or exists (select 1 from public.super_admins where user_id = uid)
$$;
create or replace function public.can_community() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_team_user() and public.has_feature('community'))
$$;

create table if not exists public.business_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_name text not null check (char_length(trim(business_name)) between 1 and 80),
  category text not null check (char_length(trim(category)) between 1 and 60),
  location text not null check (char_length(trim(location)) between 1 and 120),
  description text not null check (char_length(trim(description)) between 1 and 600),
  contact text not null check (char_length(trim(contact)) between 1 and 60),
  link_url text not null check (link_url ~* '^https?://[^\s]+$' and char_length(link_url) <= 500),
  logo_path text not null default '' check (char_length(logo_path) <= 300),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  note text not null default '' check (char_length(note) <= 300),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.business_requests enable row level security;
drop policy if exists br_select on public.business_requests;
create policy br_select on public.business_requests for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists br_insert on public.business_requests;
create policy br_insert on public.business_requests for insert to authenticated with check (
  user_id = auth.uid() and status = 'pending' and reviewed_by is null and note = ''
  and public.can_community() and not public.is_admin() and not public.is_business_owner()
  and not exists (select 1 from public.business_requests x where x.user_id = auth.uid() and x.status = 'pending'));

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  category text not null default '' check (char_length(category) <= 60),
  description text not null default '' check (char_length(description) <= 1000),
  location text not null default '' check (char_length(location) <= 120),
  contact_number text not null default '' check (char_length(contact_number) <= 60),
  email text not null default '' check (char_length(email) <= 120),
  website_url text not null default '' check (website_url = '' or (website_url ~* '^https?://[^\s]+$' and char_length(website_url) <= 500)),
  facebook_url text not null default '' check (facebook_url = '' or (facebook_url ~* '^https?://[^\s]+$' and char_length(facebook_url) <= 500)),
  logo_path text not null default '' check (char_length(logo_path) <= 300),
  cover_path text not null default '' check (char_length(cover_path) <= 300),
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 8),
  status text not null default 'active' check (status in ('active','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.businesses enable row level security;
drop policy if exists biz_select on public.businesses;
create policy biz_select on public.businesses for select to authenticated using (
  public.can_community() and ((status = 'active' and public.publisher_active(owner_id)) or owner_id = auth.uid() or public.is_admin()));
drop policy if exists biz_insert on public.businesses;
create policy biz_insert on public.businesses for insert to authenticated with check (owner_id = auth.uid() and (public.is_business_owner() or public.is_admin()));
drop policy if exists biz_update on public.businesses;
create policy biz_update on public.businesses for update to authenticated
  using (public.is_admin() or (owner_id = auth.uid() and public.is_business_owner()))
  with check (public.is_admin() or (owner_id = auth.uid() and public.is_business_owner()));
drop policy if exists biz_delete on public.businesses;
create policy biz_delete on public.businesses for delete to authenticated using (public.is_admin());

create table if not exists public.business_posts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default 'post' check (kind in ('post','product','service')),
  item_name text not null default '' check (char_length(item_name) <= 120),
  description text not null default '' check (char_length(description) <= 2000),
  price text not null default '' check (char_length(price) <= 40),
  images jsonb not null default '[]'::jsonb check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) <= 8),
  link_url text not null default '' check (link_url = '' or (link_url ~* '^https?://[^\s]+$' and char_length(link_url) <= 500)),
  preview jsonb not null default '{}'::jsonb check (jsonb_typeof(preview) = 'object'),
  status text not null default 'published' check (status in ('published','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(trim(description)) > 0 or char_length(trim(item_name)) > 0)
);
create index if not exists business_posts_biz on public.business_posts(business_id, created_at desc);
alter table public.business_posts enable row level security;
drop policy if exists bp_select on public.business_posts;
create policy bp_select on public.business_posts for select to authenticated using (
  public.can_community() and (
    (status = 'published' and exists (select 1 from public.businesses b where b.id = business_id and b.status = 'active' and public.publisher_active(b.owner_id)))
    or owner_id = auth.uid() or public.is_admin()));
drop policy if exists bp_insert on public.business_posts;
create policy bp_insert on public.business_posts for insert to authenticated with check (
  owner_id = auth.uid() and (public.is_business_owner() or public.is_admin())
  and exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()));
drop policy if exists bp_update on public.business_posts;
create policy bp_update on public.business_posts for update to authenticated
  using (public.is_admin() or (owner_id = auth.uid() and public.is_business_owner()))
  with check (public.is_admin() or (owner_id = auth.uid() and public.is_business_owner()));
drop policy if exists bp_delete on public.business_posts;
create policy bp_delete on public.business_posts for delete to authenticated using (public.is_admin() or (owner_id = auth.uid() and public.is_business_owner()));

-- Owners can't change who owns something or un-hide what an admin hid.
create or replace function public.community_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if public.is_admin() then return new; end if;
  if tg_table_name = 'businesses' then
    new.owner_id := old.owner_id;
    if old.status = 'hidden' then new.status := 'hidden'; end if;
  elsif tg_table_name = 'business_posts' then
    new.owner_id := old.owner_id; new.business_id := old.business_id;
  elsif tg_table_name = 'courses' then
    new.publisher_id := old.publisher_id;
  end if;
  return new;
end $$;
drop trigger if exists businesses_guard on public.businesses;
create trigger businesses_guard before update on public.businesses for each row execute function public.community_guard();
drop trigger if exists business_posts_guard on public.business_posts;
create trigger business_posts_guard before update on public.business_posts for each row execute function public.community_guard();

create table if not exists public.featured_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('business','product')),
  ref_id uuid not null,
  position integer not null default 0,
  enabled boolean not null default true,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (kind, ref_id)
);
alter table public.featured_items enable row level security;
drop policy if exists fi_select on public.featured_items;
create policy fi_select on public.featured_items for select to authenticated using (public.can_community());
drop policy if exists fi_write on public.featured_items;
create policy fi_write on public.featured_items for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.featured_cleanup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.featured_items where ref_id = old.id;
  return old;
end $$;
drop trigger if exists businesses_unfeature on public.businesses;
create trigger businesses_unfeature after delete on public.businesses for each row execute function public.featured_cleanup();
drop trigger if exists business_posts_unfeature on public.business_posts;
create trigger business_posts_unfeature after delete on public.business_posts for each row execute function public.featured_cleanup();

create or replace function public.set_featured(k text, ids uuid[]) returns void language plpgsql security definer set search_path = public as $$
declare i integer;
begin
  if not public.is_admin() then raise exception 'only admins manage featured items'; end if;
  if k not in ('business','product') then raise exception 'unknown kind'; end if;
  if k = 'business' and exists (select 1 from unnest(ids) x where not exists (select 1 from public.businesses b where b.id = x)) then raise exception 'unknown business'; end if;
  if k = 'product' and exists (select 1 from unnest(ids) x where not exists (select 1 from public.business_posts p where p.id = x and p.kind in ('product','service'))) then raise exception 'unknown product'; end if;
  delete from public.featured_items where kind = k and not (ref_id = any(coalesce(ids,'{}')));
  for i in 1 .. coalesce(array_length(ids, 1), 0) loop
    insert into public.featured_items(kind, ref_id, position) values (k, ids[i], i)
    on conflict (kind, ref_id) do update set position = excluded.position;
  end loop;
end $$;

create table if not exists public.course_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 1 and 60),
  position integer not null default 0
);
alter table public.course_categories enable row level security;
drop policy if exists cc_select on public.course_categories;
create policy cc_select on public.course_categories for select to authenticated using (public.can_community());
drop policy if exists cc_write on public.course_categories;
create policy cc_write on public.course_categories for all to authenticated using (public.is_admin()) with check (public.is_admin());
insert into public.course_categories(name, position) values
  ('Freelancing',1),('Virtual Assistance',2),('Digital Marketing',3),('Sales',4),('Business Management',5),('AI & Automation',6),('Productivity',7),('Personal Development',8)
on conflict (name) do nothing;

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  publisher_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  url text not null check (url ~* '^https?://[^\s]+$' and char_length(url) <= 500),
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 1000),
  provider text not null default '' check (char_length(provider) <= 120),
  category_id uuid references public.course_categories(id) on delete set null,
  is_free boolean not null default true,
  price numeric(12,2) check (price is null or price >= 0),
  currency text not null default 'PHP' check (char_length(currency) between 1 and 8),
  thumb text not null default '' check (char_length(thumb) <= 600),
  status text not null default 'published' check (status in ('published','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.courses enable row level security;
drop policy if exists co_select on public.courses;
create policy co_select on public.courses for select to authenticated using (
  public.can_community() and ((status = 'published' and public.publisher_active(publisher_id)) or publisher_id = auth.uid() or public.is_admin()));
drop policy if exists co_insert on public.courses;
create policy co_insert on public.courses for insert to authenticated with check (publisher_id = auth.uid() and (public.is_admin() or public.is_business_owner()));
drop policy if exists co_update on public.courses;
create policy co_update on public.courses for update to authenticated
  using (public.is_admin() or (publisher_id = auth.uid() and public.is_business_owner()))
  with check (public.is_admin() or (publisher_id = auth.uid() and public.is_business_owner()));
drop policy if exists co_delete on public.courses;
create policy co_delete on public.courses for delete to authenticated using (public.is_admin() or (publisher_id = auth.uid() and public.is_business_owner()));
drop trigger if exists courses_guard on public.courses;
create trigger courses_guard before update on public.courses for each row execute function public.community_guard();

create table if not exists public.community_settings (
  key text primary key check (key in ('discord_url','tabs')),
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.community_settings enable row level security;
drop policy if exists cs_select on public.community_settings;
create policy cs_select on public.community_settings for select to authenticated using (public.can_community());
drop policy if exists cs_write on public.community_settings;
create policy cs_write on public.community_settings for all to authenticated using (public.is_admin())
  with check (public.is_admin() and (key <> 'discord_url' or value::text = '""' or (value #>> '{}') ~* '^https://[^\s]+$'));
insert into public.community_settings(key, value) values ('discord_url', '""'::jsonb), ('tabs', '{"local":true,"learn":true,"circle":true}'::jsonb)
on conflict (key) do nothing;

-- Business owner approvals
create or replace function public.approve_business_request(rid uuid) returns void language plpgsql security definer set search_path = public as $$
declare r public.business_requests; fb boolean;
begin
  if not public.is_admin() then raise exception 'only admins can approve requests'; end if;
  select * into r from public.business_requests where id = rid for update;
  if r is null then raise exception 'request not found'; end if;
  if r.status <> 'pending' then raise exception 'this request was already reviewed'; end if;
  fb := r.link_url ~* '^https?://([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.me)(/|$)';
  insert into public.business_owners(user_id, approved_by, approved_at, revoked) values (r.user_id, auth.uid(), now(), false)
  on conflict (user_id) do update set approved_by = excluded.approved_by, approved_at = now(), revoked = false, revoked_at = null, revoked_by = null;
  insert into public.businesses(owner_id, name, category, description, location, contact_number, website_url, facebook_url, logo_path)
  values (r.user_id, r.business_name, r.category, r.description, r.location, r.contact,
          case when fb then '' else r.link_url end, case when fb then r.link_url else '' end, r.logo_path)
  on conflict (owner_id) do update set status = 'active';
  update public.business_requests set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now() where id = rid;
end $$;

create or replace function public.reject_business_request(rid uuid, why text default '') returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can reject requests'; end if;
  update public.business_requests set status = 'rejected', note = left(coalesce(why,''), 300), reviewed_by = auth.uid(), reviewed_at = now()
  where id = rid and status = 'pending';
  if not found then raise exception 'request not found or already reviewed'; end if;
end $$;

-- Revoking hides the business, its posts and its courses until an admin restores it.
create or replace function public.revoke_business_owner(uid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can revoke business access'; end if;
  update public.business_owners set revoked = true, revoked_at = now(), revoked_by = auth.uid() where user_id = uid;
  if not found then raise exception 'that person is not a business owner'; end if;
  update public.businesses set status = 'hidden' where owner_id = uid;
end $$;

create or replace function public.restore_business_owner(uid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can restore business access'; end if;
  update public.business_owners set revoked = false, revoked_at = null, revoked_by = null where user_id = uid;
  if not found then raise exception 'that person is not a business owner'; end if;
  update public.businesses set status = 'active' where owner_id = uid;
end $$;

create or replace function public.community_admin_overview() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select jsonb_build_object(
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'user_id', r.user_id, 'user_name', coalesce(nullif(p.name,''),'Unnamed'),
        'business_name', r.business_name, 'category', r.category, 'location', r.location, 'description', r.description, 'contact', r.contact,
        'link_url', r.link_url, 'logo_path', r.logo_path, 'status', r.status, 'note', r.note, 'created_at', r.created_at, 'reviewed_at', r.reviewed_at)
        order by (r.status = 'pending') desc, r.created_at desc) from public.business_requests r left join public.profiles p on p.user_id = r.user_id), '[]'::jsonb),
    'owners', coalesce((select jsonb_agg(jsonb_build_object('user_id', o.user_id, 'user_name', coalesce(nullif(p.name,''),'Unnamed'), 'revoked', o.revoked,
        'approved_at', o.approved_at, 'business_id', b.id, 'business_name', b.name, 'business_status', b.status,
        'posts', (select count(*) from public.business_posts x where x.owner_id = o.user_id),
        'courses', (select count(*) from public.courses x where x.publisher_id = o.user_id))
        order by o.approved_at desc) from public.business_owners o left join public.profiles p on p.user_id = o.user_id left join public.businesses b on b.owner_id = o.user_id), '[]'::jsonb)
  ) into out;
  return out;
end $$;

-- =====================================================================================
-- 5. Who am I: role, features, business status
-- =====================================================================================
create or replace function public.my_access() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'role', case when public.is_super() then 'superadmin'
                 when public.is_admin() then 'admin'
                 when public.is_team_user() then 'user'
                 when exists (select 1 from public.members where user_id = auth.uid()) then 'client'
                 else 'none' end,
    'name', coalesce((select name from public.profiles where user_id = auth.uid()), ''),
    'features', jsonb_build_object('planner', public.has_feature('planner'), 'focus', public.has_feature('focus'), 'sops', public.has_feature('sops'), 'community', public.has_feature('community')),
    'business', jsonb_build_object('owner', public.is_business_owner(),
      'revoked', exists (select 1 from public.business_owners where user_id = auth.uid() and revoked),
      'request', (select status from public.business_requests where user_id = auth.uid() order by created_at desc limit 1),
      'note', (select note from public.business_requests where user_id = auth.uid() order by created_at desc limit 1)),
    'limit', case when public.is_admin() and not public.is_super() then
      jsonb_build_object('max', (select max_users from public.admins where user_id = auth.uid()), 'used', public.admin_users_used(auth.uid())) end,
    'clients', public.user_client_count(auth.uid()))
$$;

-- Team page: adds features, business status, admin limits.
create or replace function public.team_overview() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with
  nm as (select u.id, coalesce(nullif(pr.name,''), (select nullif(display_name,'') from public.members x where x.user_id = u.id and x.display_name <> '' limit 1), 'Unnamed') as name,
                greatest(pr.last_seen, u.last_sign_in_at) as last_seen
         from auth.users u left join public.profiles pr on pr.user_id = u.id),
  supers as (select jsonb_agg(jsonb_build_object('id', s.user_id, 'name', nm.name, 'last_seen', nm.last_seen, 'is_me', s.user_id = auth.uid()) order by s.created_at) j
             from public.super_admins s join nm on nm.id = s.user_id),
  adms as (select jsonb_agg(jsonb_build_object('id', a.user_id, 'name', nm.name, 'last_seen', nm.last_seen, 'since', a.created_at, 'is_me', a.user_id = auth.uid(),
                    'added_by', coalesce((select name from nm x where x.id = a.added_by), ''), 'max_users', a.max_users, 'used', public.admin_users_used(a.user_id)) order by a.created_at) j
           from public.admins a join nm on nm.id = a.user_id
           where not exists (select 1 from public.super_admins s where s.user_id = a.user_id)),
  uids as (select user_id from public.team_users union select user_id from public.members where role in ('owner','admin')),
  usrs as (select jsonb_agg(jsonb_build_object('id', x.user_id, 'name', nm.name, 'last_seen', nm.last_seen,
                    'added_by', coalesce((select name from nm y where y.id = tu.added_by), ''),
                    'features', jsonb_build_object('planner', public.feature_on(x.user_id,'planner'), 'focus', public.feature_on(x.user_id,'focus'), 'sops', public.feature_on(x.user_id,'sops'), 'community', public.feature_on(x.user_id,'community')),
                    'business', exists (select 1 from public.business_owners b where b.user_id = x.user_id and not b.revoked),
                    'calendars', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name) order by w.name)
                                           from public.members m join public.workspaces w on w.id = m.workspace_id
                                           where m.user_id = x.user_id and m.role in ('owner','admin')), '[]'::jsonb))
                    order by nm.last_seen desc nulls last) j
           from uids x join nm on nm.id = x.user_id left join public.team_users tu on tu.user_id = x.user_id
           where public.is_plain_user(x.user_id)),
  inv as (select jsonb_agg(jsonb_build_object('token', i.token, 'kind', i.kind, 'label', i.label, 'created_at', i.created_at,
                    'by', coalesce((select name from nm where nm.id = i.created_by), ''),
                    'calendars', coalesce((select jsonb_agg(w.name order by w.name) from public.workspaces w where w.id = any(i.calendars)), '[]'::jsonb))
                    order by i.created_at desc) j
          from public.team_invites i where i.used_by is null and (i.kind = 'user' or public.is_super())),
  cals as (select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name) order by w.name) j from public.workspaces w)
  select jsonb_build_object('supers', coalesce((select j from supers), '[]'::jsonb), 'admins', coalesce((select j from adms), '[]'::jsonb),
    'users', coalesce((select j from usrs), '[]'::jsonb), 'invites', coalesce((select j from inv), '[]'::jsonb),
    'calendars', coalesce((select j from cals), '[]'::jsonb)) into out;
  return out;
end $$;

-- =====================================================================================
-- 6. Uploads: community pictures live under community/<user id>/…; only images, 20 MB max
-- =====================================================================================
create or replace function public.media_can_write(path text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare top text := split_part(coalesce(path,''), '/', 1);
begin
  if top = 'announcements' then return public.is_admin(); end if;
  if top = 'community' then return public.is_admin() or (public.can_community() and split_part(path, '/', 2) = auth.uid()::text); end if;
  if top ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return public.can_edit(top::uuid); end if;
  return false;
end $$;
update storage.buckets set file_size_limit = 20971520,
  allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif','image/svg+xml']
where id = 'media';

-- =====================================================================================
-- 7. Grants
-- =====================================================================================
grant select on public.user_features, public.business_owners, public.business_requests, public.businesses, public.business_posts,
  public.featured_items, public.course_categories, public.courses, public.community_settings to authenticated;
grant insert on public.business_requests, public.businesses, public.business_posts, public.courses to authenticated;
grant update, delete on public.businesses, public.business_posts, public.courses, public.featured_items, public.course_categories, public.community_settings to authenticated;
grant insert on public.featured_items, public.course_categories, public.community_settings to authenticated;
revoke all on public.user_features, public.business_owners, public.business_requests, public.businesses, public.business_posts,
  public.featured_items, public.course_categories, public.courses, public.community_settings from anon;

revoke all on function public.set_user_features(uuid, jsonb), public.set_admin_limit(uuid, integer), public.admin_view_user(uuid),
  public.approve_business_request(uuid), public.reject_business_request(uuid, text), public.revoke_business_owner(uuid), public.restore_business_owner(uuid),
  public.community_admin_overview(), public.set_featured(text, uuid[]), public.check_admin_quota(), public.admin_users_used(uuid),
  public.feature_on(uuid, text), public.is_plain_user(uuid), public.user_client_count(uuid), public.publisher_active(uuid) from public, anon;
grant execute on function public.set_user_features(uuid, jsonb), public.set_admin_limit(uuid, integer), public.admin_view_user(uuid),
  public.approve_business_request(uuid), public.reject_business_request(uuid, text), public.revoke_business_owner(uuid), public.restore_business_owner(uuid),
  public.community_admin_overview(), public.set_featured(text, uuid[]), public.has_feature(text), public.is_business_owner(), public.can_community(),
  public.publisher_active(uuid), public.feature_on(uuid, text), public.is_plain_user(uuid) to authenticated;
