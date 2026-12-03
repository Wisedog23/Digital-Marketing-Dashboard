-- Super admin > admin > user > client roles, invites, targeted announcements.

create table if not exists public.super_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.super_admins enable row level security;

alter table public.admins add column if not exists added_by uuid references auth.users(id) on delete set null;

create table if not exists public.team_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.team_users enable row level security;

create table if not exists public.team_invites (
  token uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('admin','user')),
  label text not null default '' check (char_length(label) <= 80),
  calendars uuid[] not null default '{}',
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz
);
alter table public.team_invites enable row level security;

alter table public.announcements add column if not exists audience text not null default 'users';
alter table public.announcements add column if not exists urgent boolean not null default false;
alter table public.announcements add column if not exists created_by uuid default auth.uid() references auth.users(id) on delete set null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'announcements_audience_check') then
    alter table public.announcements add constraint announcements_audience_check check (audience in ('admins','users'));
  end if;
end $$;

-- ---------- role checks
create or replace function public.is_super() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.super_admins where user_id = auth.uid())
$$;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
      or exists (select 1 from public.super_admins where user_id = auth.uid())
$$;

create or replace function public.is_team_user() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_users where user_id = auth.uid())
      or exists (select 1 from public.members where user_id = auth.uid() and role in ('owner','admin'))
$$;

create or replace function public.my_access() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'role', case when public.is_super() then 'superadmin'
                 when public.is_admin() then 'admin'
                 when public.is_team_user() then 'user'
                 when exists (select 1 from public.members where user_id = auth.uid()) then 'client'
                 else 'none' end,
    'name', coalesce((select name from public.profiles where user_id = auth.uid()), ''))
$$;

-- The old shared admin code no longer grants admin: admins are invited by the super admin.
create or replace function public.claim_admin(code text) returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform pg_sleep(1);
  return false;
end $$;

create or replace function public.claim_super(code text) returns boolean language plpgsql security definer set search_path = public as $$
declare h text;
begin
  if auth.uid() is null then return false; end if;
  select value into h from public.app_secrets where key = 'super_code_sha256';
  if h is null or encode(sha256(convert_to(upper(trim(coalesce(code,''))), 'UTF8')), 'hex') <> h then
    perform pg_sleep(1);
    return false;
  end if;
  insert into public.super_admins(user_id) values (auth.uid()) on conflict do nothing;
  return true;
end $$;

-- Only admins and the super admin make new client calendars.
create or replace function public.create_workspace(ws jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if not public.is_admin() then raise exception 'only admins can create calendars'; end if;
  insert into public.workspaces(name, short_name, title, subtitle, default_cta, default_hashtags, themes, time_zone, default_post_time, created_by)
  values (coalesce(nullif(trim(ws->>'name'),''),'New client'), coalesce(ws->>'short_name',''), coalesce(nullif(ws->>'title',''),'90-Day Content Calendar'),
          coalesce(ws->>'subtitle',''), coalesce(ws->>'default_cta',''), coalesce(ws->>'default_hashtags',''),
          coalesce(ws->'themes', '[["Theme 1","dream"],["Theme 2","worry"],["Theme 3","skeptic"],["Theme 4","life"]]'::jsonb),
          coalesce(nullif(ws->>'time_zone',''), 'Asia/Manila'), coalesce(nullif(ws->>'default_post_time',''), '09:00'), auth.uid())
  returning id into new_id;
  insert into public.members(workspace_id, user_id, email, display_name, role)
  values (new_id, auth.uid(), '', left(coalesce(ws->>'my_name', (select name from public.profiles where user_id = auth.uid()), ''), 80), 'owner');
  return new_id;
end $$;

-- Client links only: team access now comes from an admin's invite.
create or replace function public.join_workspace(link uuid, my_name text default '') returns uuid language plpgsql security definer set search_path = public as $$
declare s public.share_links;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into s from public.share_links where token = link and role in ('reviewer','viewer');
  if s is null then return null; end if;
  insert into public.members(workspace_id, user_id, email, display_name, role)
  values (s.workspace_id, auth.uid(), '', left(coalesce(my_name,''), 80), s.role)
  on conflict (workspace_id, user_id) do update
    set display_name = case when excluded.display_name <> '' then excluded.display_name else public.members.display_name end;
  perform public.hello(my_name);
  return s.workspace_id;
end $$;

-- Users, admins and the super admin can get a calendar's client link to send for approval.
create or replace function public.get_client_link(ws uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if not public.can_edit(ws) then raise exception 'you can’t share this calendar'; end if;
  insert into public.share_links(workspace_id, role) values (ws, 'reviewer') on conflict do nothing;
  select token into t from public.share_links where workspace_id = ws and role = 'reviewer';
  return t;
end $$;

create or replace function public.reset_client_link(ws uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if not public.is_admin() then raise exception 'only admins can replace a client link'; end if;
  insert into public.share_links(workspace_id, role) values (ws, 'reviewer')
  on conflict (workspace_id, role) do update set token = gen_random_uuid()
  returning token into t;
  return t;
end $$;

-- ---------- invites
create or replace function public.create_invite(kind text, label text default '', calendars uuid[] default '{}') returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if kind = 'admin' and not public.is_super() then raise exception 'only the super admin can add admins'; end if;
  if kind = 'user' and not public.is_admin() then raise exception 'only admins can add users'; end if;
  if kind not in ('admin','user') then raise exception 'unknown invite kind'; end if;
  insert into public.team_invites(kind, label, calendars, created_by)
  values (kind, left(coalesce(trim(label),''), 80),
          case when kind = 'user' then coalesce((select array_agg(id) from public.workspaces where id = any(coalesce(calendars,'{}'))), '{}') else '{}' end,
          auth.uid())
  returning token into t;
  return t;
end $$;

create or replace function public.revoke_invite(t uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.team_invites i where i.token = t and i.used_by is null
    and ((i.kind = 'admin' and public.is_super()) or (i.kind = 'user' and public.is_admin()));
end $$;

create or replace function public.invite_info(t uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('kind', i.kind, 'label', i.label, 'used', i.used_by is not null,
    'from', coalesce((select nullif(name,'') from public.profiles where user_id = i.created_by), 'Your admin'))
  from public.team_invites i where i.token = t
$$;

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
  end if;
  update public.team_invites set used_by = auth.uid(), used_at = now() where token = t;
  return i.kind;
end $$;

-- ---------- team management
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
                    'added_by', coalesce((select name from nm x where x.id = a.added_by), '')) order by a.created_at) j
           from public.admins a join nm on nm.id = a.user_id
           where not exists (select 1 from public.super_admins s where s.user_id = a.user_id)),
  uids as (select user_id from public.team_users
           union select user_id from public.members where role in ('owner','admin')),
  usrs as (select jsonb_agg(jsonb_build_object('id', x.user_id, 'name', nm.name, 'last_seen', nm.last_seen,
                    'added_by', coalesce((select name from nm y where y.id = tu.added_by), ''),
                    'calendars', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name) order by w.name)
                                           from public.members m join public.workspaces w on w.id = m.workspace_id
                                           where m.user_id = x.user_id and m.role in ('owner','admin')), '[]'::jsonb))
                    order by nm.last_seen desc nulls last) j
           from uids x join nm on nm.id = x.user_id left join public.team_users tu on tu.user_id = x.user_id
           where not exists (select 1 from public.admins a where a.user_id = x.user_id)
             and not exists (select 1 from public.super_admins s where s.user_id = x.user_id)),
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

create or replace function public.remove_admin(uid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super() then raise exception 'only the super admin can remove admins'; end if;
  if uid = auth.uid() or exists (select 1 from public.super_admins where user_id = uid) then raise exception 'a super admin can’t be removed here'; end if;
  delete from public.admins where user_id = uid;
end $$;

create or replace function public.remove_user(uid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can remove users'; end if;
  if uid = auth.uid() or exists (select 1 from public.admins where user_id = uid) or exists (select 1 from public.super_admins where user_id = uid) then
    raise exception 'that person is an admin, not a user';
  end if;
  delete from public.team_users where user_id = uid;
  delete from public.members where user_id = uid and role in ('owner','admin');
end $$;

create or replace function public.set_user_calendars(uid uuid, cals uuid[]) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can change a user’s calendars'; end if;
  if exists (select 1 from public.admins where user_id = uid) or exists (select 1 from public.super_admins where user_id = uid) then
    raise exception 'that person is an admin, not a user';
  end if;
  insert into public.team_users(user_id, added_by) values (uid, auth.uid()) on conflict do nothing;
  delete from public.members where user_id = uid and role = 'admin' and not (workspace_id = any(coalesce(cals,'{}')));
  insert into public.members(workspace_id, user_id, email, display_name, role)
  select w.id, uid, '', coalesce((select name from public.profiles where user_id = uid), ''), 'admin'
  from public.workspaces w where w.id = any(coalesce(cals,'{}'))
  on conflict (workspace_id, user_id) do update set role = case when public.members.role = 'owner' then 'owner' else 'admin' end;
end $$;

-- ---------- calendar cards for whoever is looking (admins see every calendar)
create or replace function public.calendar_stats() returns jsonb language sql stable security definer set search_path = public as $$
  with vis as (select w.* from public.workspaces w where public.is_member(w.id)),
  p as (select workspace_id, count(*) n,
               count(*) filter (where jsonb_array_length(coalesce(previews,'[]'::jsonb)) > 0) designs,
               count(*) filter (where status in ('Ready','Scheduled','Posted')) ready,
               min(date) filter (where date >= current_date) next_date, max(updated_at) last_edit
        from public.posts where workspace_id in (select id from vis) group by workspace_id),
  a as (select workspace_id, count(*) n, max(approved_at) last_at from public.approvals where workspace_id in (select id from vis) group by workspace_id),
  c as (select workspace_id, count(*) filter (where kind = 'comment') n, max(created_at) last_at from public.comments where workspace_id in (select id from vis) group by workspace_id)
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'title', v.title, 'logo_path', v.logo_path,
      'my_role', public.ws_role(v.id), 'posts', coalesce(p.n,0), 'designs', coalesce(p.designs,0), 'ready', coalesce(p.ready,0),
      'approved', coalesce(a.n,0), 'comments', coalesce(c.n,0), 'next_date', p.next_date,
      'last_activity', greatest(v.created_at, p.last_edit, a.last_at, c.last_at))
    order by greatest(v.created_at, p.last_edit, a.last_at, c.last_at) desc), '[]'::jsonb)
  from vis v left join p on p.workspace_id = v.id left join a on a.workspace_id = v.id left join c on c.workspace_id = v.id
$$;

-- ---------- announcements: super admin → admins or users; admins → users
drop policy if exists an_select on public.announcements;
drop policy if exists an_insert on public.announcements;
drop policy if exists an_update on public.announcements;
drop policy if exists an_delete on public.announcements;
create policy an_select on public.announcements for select to authenticated using (
  public.is_super() or (public.is_admin() and (active or audience = 'users' or created_by = auth.uid()))
  or (active and audience = 'users' and public.is_team_user()));
create policy an_insert on public.announcements for insert to authenticated with check (
  public.is_super() or (public.is_admin() and audience = 'users'));
create policy an_update on public.announcements for update to authenticated
  using (public.is_super() or (public.is_admin() and audience = 'users'))
  with check (public.is_super() or (public.is_admin() and audience = 'users'));
create policy an_delete on public.announcements for delete to authenticated using (
  public.is_super() or (public.is_admin() and audience = 'users'));

-- ---------- grants
revoke all on function public.claim_super(text), public.create_invite(text,text,uuid[]), public.revoke_invite(uuid), public.accept_invite(uuid,text),
  public.invite_info(uuid), public.team_overview(), public.remove_admin(uuid), public.remove_user(uuid), public.set_user_calendars(uuid,uuid[]),
  public.calendar_stats(), public.get_client_link(uuid), public.reset_client_link(uuid), public.my_access(), public.is_super(), public.is_team_user() from public, anon;
grant execute on function public.claim_super(text), public.create_invite(text,text,uuid[]), public.revoke_invite(uuid), public.accept_invite(uuid,text),
  public.invite_info(uuid), public.team_overview(), public.remove_admin(uuid), public.remove_user(uuid), public.set_user_calendars(uuid,uuid[]),
  public.calendar_stats(), public.get_client_link(uuid), public.reset_client_link(uuid), public.my_access(), public.is_super(), public.is_team_user() to authenticated;

-- ---------- the super admin code, and John's current admin browser becomes super admin
-- The super admin code is set separately and never stored in this repository. To set or change it, run in the SQL Editor:
--   insert into public.app_secrets(key, value)
--   values ('super_code_sha256', encode(sha256(convert_to(upper('YOUR-NEW-CODE'), 'UTF8')), 'hex'))
--   on conflict (key) do update set value = excluded.value;
insert into public.super_admins(user_id) select user_id from public.admins on conflict do nothing;
delete from public.admins where user_id in (select user_id from public.super_admins);
