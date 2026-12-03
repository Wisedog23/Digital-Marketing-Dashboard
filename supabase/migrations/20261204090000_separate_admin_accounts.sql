-- Separate admin accounts. Each admin has their own clients (content calendars), their own users,
-- their own invites and announcements. Admins can't see each other's. The super admin sees everything
-- and can assign existing users and calendars to an admin.
--   * A calendar belongs to an admin through workspaces.admin_id.
--   * A user belongs to an admin through team_users.added_by (when that person is an admin).
-- Community (Local Finds, Learn & Grow, The Circle) stays one shared community, but each admin only
-- reviews business requests from their own users (and from users who don't belong to any admin yet).

alter table public.workspaces add column if not exists admin_id uuid references auth.users(id) on delete set null;
create index if not exists workspaces_admin_id on public.workspaces(admin_id);

-- ---------------------------------------------------------------- helpers
create or replace function public.is_super_id(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.super_admins where user_id = uid)
$$;
create or replace function public.is_admin_id(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = uid)
$$;
-- The admin a user belongs to (null if none).
create or replace function public.user_admin(uid uuid) returns uuid language sql stable security definer set search_path = public as $$
  select tu.added_by from public.team_users tu where tu.user_id = uid and public.is_admin_id(tu.added_by)
$$;
create or replace function public.owns_user(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super() or (public.is_admin_id(auth.uid()) and public.user_admin(uid) = auth.uid())
$$;
create or replace function public.owns_ws(ws uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super() or (public.is_admin_id(auth.uid()) and exists (select 1 from public.workspaces where id = ws and admin_id = auth.uid()))
$$;
-- Community moderation: your own users, or users who don't belong to an admin yet.
create or replace function public.community_scope(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super() or (public.is_admin() and (public.user_admin(uid) is null or public.user_admin(uid) = auth.uid()))
$$;

-- ---------------------------------------------------------------- calendars
create or replace function public.ws_role(ws uuid) returns text language sql stable security definer set search_path = public as $$
  select case when public.owns_ws(ws) and exists (select 1 from public.workspaces where id = ws) then 'owner'
              else (select role from public.members where workspace_id = ws and user_id = auth.uid()) end
$$;

create or replace function public.calendar_stats_core(uid uuid, all_ws boolean) returns jsonb language sql stable security definer set search_path = public as $$
  with vis as (select w.* from public.workspaces w where all_ws or w.admin_id = uid or exists (select 1 from public.members m where m.workspace_id = w.id and m.user_id = uid)),
  p as (select workspace_id, count(*) n,
               count(*) filter (where jsonb_array_length(coalesce(previews,'[]'::jsonb)) > 0) designs,
               count(*) filter (where status in ('Ready','Scheduled','Posted')) ready,
               min(date) filter (where date >= current_date) next_date, max(updated_at) last_edit
        from public.posts where workspace_id in (select id from vis) group by workspace_id),
  a as (select workspace_id, count(*) n, max(approved_at) last_at from public.approvals where workspace_id in (select id from vis) group by workspace_id),
  c as (select workspace_id, count(*) filter (where kind = 'comment') n, max(created_at) last_at from public.comments where workspace_id in (select id from vis) group by workspace_id)
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'title', v.title, 'logo_path', v.logo_path,
      'my_role', coalesce((select role from public.members m where m.workspace_id = v.id and m.user_id = uid), case when all_ws or v.admin_id = uid then 'owner' end),
      'posts', coalesce(p.n,0), 'designs', coalesce(p.designs,0), 'ready', coalesce(p.ready,0),
      'approved', coalesce(a.n,0), 'comments', coalesce(c.n,0), 'next_date', p.next_date,
      'last_activity', greatest(v.created_at, p.last_edit, a.last_at, c.last_at))
    order by greatest(v.created_at, p.last_edit, a.last_at, c.last_at) desc), '[]'::jsonb)
  from vis v left join p on p.workspace_id = v.id left join a on a.workspace_id = v.id left join c on c.workspace_id = v.id
$$;
revoke all on function public.calendar_stats_core(uuid, boolean) from public, anon, authenticated;

create or replace function public.calendar_stats() returns jsonb language sql stable security definer set search_path = public as $$
  select public.calendar_stats_core(auth.uid(), public.is_super())
$$;

create or replace function public.admin_view_user(uid uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r text;
begin
  if not public.is_admin() then raise exception 'only admins can view as someone else'; end if;
  if public.is_super_id(uid) then raise exception 'nobody can view as a super admin'; end if;
  if public.is_admin_id(uid) then
    if not public.is_super() then raise exception 'admins can only view as their own users'; end if;
    r := 'admin';
  else
    if not public.owns_user(uid) then raise exception 'that person isn’t one of your users'; end if;
    r := 'user';
  end if;
  return jsonb_build_object('id', uid, 'role', r,
    'name', coalesce((select nullif(name,'') from public.profiles where user_id = uid), 'Unnamed'),
    'features', jsonb_build_object('planner', public.feature_on(uid,'planner'), 'focus', public.feature_on(uid,'focus'), 'sops', public.feature_on(uid,'sops'), 'community', public.feature_on(uid,'community')),
    'calendars', public.calendar_stats_core(uid, false));
end $$;

create or replace function public.create_workspace(ws jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid; adm uuid;
begin
  if not (public.is_admin() or public.is_team_user()) then raise exception 'only the team can create calendars'; end if;
  if not public.is_admin() and public.user_client_count(auth.uid()) >= 20 then
    raise exception 'You can work on up to 20 client calendars. Remove one before adding another.';
  end if;
  adm := case when public.is_super() then null when public.is_admin_id(auth.uid()) then auth.uid() else public.user_admin(auth.uid()) end;
  insert into public.workspaces(name, short_name, title, subtitle, default_cta, default_hashtags, themes, time_zone, default_post_time, created_by, admin_id)
  values (coalesce(nullif(trim(ws->>'name'),''),'New client'), coalesce(ws->>'short_name',''), coalesce(nullif(ws->>'title',''),'90-Day Content Calendar'),
          coalesce(ws->>'subtitle',''), coalesce(ws->>'default_cta',''), coalesce(ws->>'default_hashtags',''),
          coalesce(ws->'themes', '[["Theme 1","dream"],["Theme 2","worry"],["Theme 3","skeptic"],["Theme 4","life"]]'::jsonb),
          coalesce(nullif(ws->>'time_zone',''), 'Asia/Manila'), coalesce(nullif(ws->>'default_post_time',''), '09:00'), auth.uid(), adm)
  returning id into new_id;
  insert into public.members(workspace_id, user_id, email, display_name, role)
  values (new_id, auth.uid(), '', left(coalesce(ws->>'my_name', (select name from public.profiles where user_id = auth.uid()), ''), 80), 'owner');
  if not public.is_admin() then insert into public.team_users(user_id) values (auth.uid()) on conflict do nothing; end if;
  return new_id;
end $$;

create or replace function public.reset_client_link(ws uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if not (public.is_admin() and public.owns_ws(ws)) then raise exception 'only this calendar’s admin can replace its client link'; end if;
  insert into public.share_links(workspace_id, role) values (ws, 'reviewer')
  on conflict (workspace_id, role) do update set token = gen_random_uuid()
  returning token into t;
  return t;
end $$;

create or replace function public.admin_remove_member(ws uuid, uid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() and public.owns_ws(ws)) then raise exception 'only this calendar’s admin can do that'; end if;
  delete from public.members where workspace_id = ws and user_id = uid and role <> 'owner';
end $$;

-- Old all-in-one admin report: super admin only now.
create or replace function public.admin_dashboard() returns jsonb language plpgsql security definer set search_path = public as $q$
begin raise exception 'This report has been retired.'; end $q$;

-- ---------------------------------------------------------------- users & invites
create or replace function public.create_invite(kind text, label text default '', calendars uuid[] default '{}', features jsonb default null, business boolean default false, template jsonb default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid; cal uuid[]; f jsonb; tp jsonb;
begin
  if kind not in ('admin','user') then raise exception 'unknown invite kind'; end if;
  if kind = 'admin' and not public.is_super() then raise exception 'only the super admin can add admins'; end if;
  if kind = 'user' and not public.is_admin() then raise exception 'only admins can add users'; end if;
  if kind = 'user' then
    perform public.check_admin_quota();
    cal := coalesce((select array_agg(id) from public.workspaces where id = any(coalesce(calendars,'{}')) and public.owns_ws(id)), '{}');
    if cardinality(cal) > 20 then raise exception 'A user can work on up to 20 client calendars.'; end if;
    if features is not null then
      f := jsonb_build_object('planner', coalesce((features->>'planner')::boolean, true), 'focus', coalesce((features->>'focus')::boolean, true),
                              'sops', coalesce((features->>'sops')::boolean, true), 'community', coalesce((features->>'community')::boolean, true));
    end if;
    if template is not null then
      if (template->>'from') is not null and not public.owns_ws((template->>'from')::uuid) then raise exception 'That template calendar isn’t one of yours.'; end if;
      tp := jsonb_build_object('name', left(coalesce(nullif(trim(template->>'name'),''), 'My first client'), 80), 'from', template->'from');
      if cardinality(cal) + 1 > 20 then raise exception 'A user can work on up to 20 client calendars.'; end if;
    end if;
    if coalesce(business, false) then f := coalesce(f, '{"planner":true,"focus":true,"sops":true}'::jsonb) || '{"community":true}'::jsonb; end if;
  else cal := '{}'; f := null; business := false; tp := null; end if;
  insert into public.team_invites(kind, label, calendars, created_by, features, business, template)
  values (kind, left(coalesce(trim(label),''), 80), cal, auth.uid(), f, coalesce(business, false), tp) returning token into t;
  return t;
end $$;

create or replace function public.accept_invite(t uuid, my_name text default '') returns text language plpgsql security definer set search_path = public as $$
declare i public.team_invites; src public.workspaces; nw uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into i from public.team_invites where token = t for update;
  if i is null then return null; end if;
  if i.used_by is not null then return case when i.used_by = auth.uid() then i.kind else null end; end if;
  perform public.hello(my_name);
  if i.kind = 'admin' then
    insert into public.admins(user_id, added_by) values (auth.uid(), i.created_by) on conflict do nothing;
  else
    insert into public.team_users(user_id, added_by) values (auth.uid(), i.created_by)
    on conflict (user_id) do update set added_by = excluded.added_by;
    insert into public.members(workspace_id, user_id, email, display_name, role)
    select w.id, auth.uid(), '', left(coalesce(my_name,''), 80), 'admin' from public.workspaces w where w.id = any(i.calendars)
    on conflict (workspace_id, user_id) do update set role = case when public.members.role = 'owner' then 'owner' else 'admin' end;
    if i.template is not null then
      if (i.template->>'from') is not null then select * into src from public.workspaces where id = (i.template->>'from')::uuid; end if;
      insert into public.workspaces(name, short_name, title, subtitle, default_cta, default_hashtags, themes, time_zone, default_post_time, created_by, admin_id)
      values (coalesce(nullif(i.template->>'name',''), 'My first client'), '', coalesce(src.title, '90-Day Content Calendar'), coalesce(src.subtitle, ''),
              coalesce(src.default_cta, ''), coalesce(src.default_hashtags, ''),
              coalesce(src.themes, '[["Theme 1","dream"],["Theme 2","worry"],["Theme 3","skeptic"],["Theme 4","life"]]'::jsonb),
              coalesce(src.time_zone, 'Asia/Manila'), coalesce(src.default_post_time, '09:00'), auth.uid(),
              case when public.is_admin_id(i.created_by) then i.created_by end)
      returning id into nw;
      insert into public.members(workspace_id, user_id, email, display_name, role) values (nw, auth.uid(), '', left(coalesce(my_name,''), 80), 'owner');
    end if;
    if public.user_client_count(auth.uid()) > 20 then raise exception 'You can work on up to 20 client calendars.'; end if;
    if i.features is not null then
      insert into public.user_features(user_id, planner, focus, sops, community, updated_by, updated_at)
      values (auth.uid(), coalesce((i.features->>'planner')::boolean, true), coalesce((i.features->>'focus')::boolean, true),
              coalesce((i.features->>'sops')::boolean, true), coalesce((i.features->>'community')::boolean, true), i.created_by, now())
      on conflict (user_id) do update set planner = excluded.planner, focus = excluded.focus, sops = excluded.sops, community = excluded.community,
        updated_by = excluded.updated_by, updated_at = now();
    end if;
    if i.business then
      insert into public.business_owners(user_id, approved_by, approved_at, revoked) values (auth.uid(), i.created_by, now(), false)
      on conflict (user_id) do update set revoked = false, revoked_at = null, revoked_by = null, approved_by = excluded.approved_by, approved_at = now();
    end if;
  end if;
  update public.team_invites set used_by = auth.uid(), used_at = now() where token = t;
  return i.kind;
end $$;

create or replace function public.revoke_invite(t uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.team_invites i where i.token = t and i.used_by is null
    and ((i.kind = 'admin' and public.is_super()) or (i.kind = 'user' and public.is_admin() and (public.is_super() or i.created_by = auth.uid())));
end $$;

create or replace function public.set_user_calendars(uid uuid, cals uuid[]) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can change a user’s calendars'; end if;
  if not public.is_plain_user(uid) then raise exception 'that person is an admin, not a user'; end if;
  if not exists (select 1 from public.team_users where user_id = uid) then
    if not public.is_super() then raise exception 'that person isn’t one of your users'; end if;
    insert into public.team_users(user_id, added_by) values (uid, auth.uid());
  elsif not public.owns_user(uid) then raise exception 'that person isn’t one of your users';
  end if;
  delete from public.members where user_id = uid and role = 'admin' and public.owns_ws(workspace_id) and not (workspace_id = any(coalesce(cals,'{}')));
  insert into public.members(workspace_id, user_id, email, display_name, role)
  select w.id, uid, '', coalesce((select name from public.profiles where user_id = uid), ''), 'admin'
  from public.workspaces w where w.id = any(coalesce(cals,'{}')) and public.owns_ws(w.id)
  on conflict (workspace_id, user_id) do update set role = case when public.members.role = 'owner' then 'owner' else 'admin' end;
  if public.user_client_count(uid) > 20 then raise exception 'A user can work on up to 20 client calendars.'; end if;
end $$;

create or replace function public.set_user_features(uid uuid, feats jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can change a user’s features'; end if;
  if not public.is_plain_user(uid) then raise exception 'that person is an admin, not a user'; end if;
  if not public.owns_user(uid) then raise exception 'that person isn’t one of your users'; end if;
  insert into public.user_features(user_id, planner, focus, sops, community, updated_by, updated_at)
  values (uid, coalesce((feats->>'planner')::boolean, true), coalesce((feats->>'focus')::boolean, true), coalesce((feats->>'sops')::boolean, true),
          coalesce((feats->>'community')::boolean, true), auth.uid(), now())
  on conflict (user_id) do update set planner = excluded.planner, focus = excluded.focus, sops = excluded.sops, community = excluded.community,
    updated_by = excluded.updated_by, updated_at = now();
end $$;

create or replace function public.set_user_business(uid uuid, on_ boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can change a user’s account type'; end if;
  if not public.is_plain_user(uid) then raise exception 'that person is an admin, not a user'; end if;
  if not public.owns_user(uid) then raise exception 'that person isn’t one of your users'; end if;
  if on_ then
    insert into public.business_owners(user_id, approved_by, approved_at, revoked) values (uid, auth.uid(), now(), false)
    on conflict (user_id) do update set revoked = false, revoked_at = null, revoked_by = null, approved_by = excluded.approved_by, approved_at = now();
    update public.businesses set status = 'active' where owner_id = uid;
    insert into public.user_features(user_id, community, updated_by, updated_at) values (uid, true, auth.uid(), now())
    on conflict (user_id) do update set community = true, updated_by = excluded.updated_by, updated_at = now();
  else
    update public.business_owners set revoked = true, revoked_at = now(), revoked_by = auth.uid() where user_id = uid and not revoked;
    update public.businesses set status = 'hidden' where owner_id = uid;
  end if;
end $$;

create or replace function public.remove_user(uid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can remove users'; end if;
  if uid = auth.uid() or public.is_admin_id(uid) or public.is_super_id(uid) then raise exception 'that person is an admin, not a user'; end if;
  if not public.owns_user(uid) then raise exception 'that person isn’t one of your users'; end if;
  delete from public.team_users where user_id = uid;
  delete from public.members where user_id = uid and role in ('owner','admin');
end $$;

create or replace function public.can_manage_login(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and uid is not null and (
    (uid = auth.uid() and (public.is_admin() or public.is_team_user()))
    or (public.is_super() and not public.is_super_id(uid)
        and (public.is_admin_id(uid) or exists (select 1 from public.team_users where user_id = uid)
             or exists (select 1 from public.members where user_id = uid and role in ('owner','admin'))))
    or (public.is_admin_id(auth.uid()) and public.is_plain_user(uid) and public.user_admin(uid) = auth.uid()))
$$;

create or replace function public.make_admin(uid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super() then raise exception 'only the super admin can add admins'; end if;
  if public.is_super_id(uid) then raise exception 'that person is already the super admin'; end if;
  if public.is_admin_id(uid) then return; end if;
  if not (exists (select 1 from public.team_users where user_id = uid) or exists (select 1 from public.members where user_id = uid and role in ('owner','admin'))) then
    raise exception 'only team members can be made admins';
  end if;
  insert into public.admins(user_id, added_by) values (uid, auth.uid());
  delete from public.team_users where user_id = uid;
  -- calendars they own and that don't belong to an admin yet become theirs
  update public.workspaces set admin_id = uid where admin_id is null and id in (select workspace_id from public.members where user_id = uid and role = 'owner');
end $$;

-- Super admin: put an existing user (and the unassigned calendars they work on) under an admin.
create or replace function public.assign_user_admin(uid uuid, adm uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super() then raise exception 'only the super admin can move users'; end if;
  if not public.is_plain_user(uid) then raise exception 'that person is an admin, not a user'; end if;
  if adm is not null and not public.is_admin_id(adm) then raise exception 'that person isn’t an admin'; end if;
  if not (exists (select 1 from public.team_users where user_id = uid) or exists (select 1 from public.members where user_id = uid and role in ('owner','admin'))) then
    raise exception 'only team members can be moved';
  end if;
  insert into public.team_users(user_id, added_by) values (uid, coalesce(adm, auth.uid()))
  on conflict (user_id) do update set added_by = excluded.added_by;
  if adm is not null then
    update public.workspaces set admin_id = adm
    where admin_id is null and id in (select workspace_id from public.members where user_id = uid and role in ('owner','admin'));
  end if;
end $$;

create or replace function public.assign_calendar_admin(ws uuid, adm uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super() then raise exception 'only the super admin can move calendars'; end if;
  if adm is not null and not public.is_admin_id(adm) then raise exception 'that person isn’t an admin'; end if;
  update public.workspaces set admin_id = adm where id = ws;
  if not found then raise exception 'calendar not found'; end if;
end $$;

create or replace function public.team_overview() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb; sup boolean := public.is_super();
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with
  nm as (select u.id, coalesce(nullif(pr.name,''), (select nullif(display_name,'') from public.members x where x.user_id = u.id and x.display_name <> '' limit 1), 'Unnamed') as name,
                greatest(pr.last_seen, u.last_sign_in_at) as last_seen
         from auth.users u left join public.profiles pr on pr.user_id = u.id),
  supers as (select jsonb_agg(jsonb_build_object('id', s.user_id, 'name', nm.name, 'last_seen', nm.last_seen, 'is_me', s.user_id = auth.uid()) order by s.created_at) j
             from public.super_admins s join nm on nm.id = s.user_id),
  adms as (select jsonb_agg(jsonb_build_object('id', a.user_id, 'name', nm.name, 'last_seen', nm.last_seen, 'since', a.created_at, 'is_me', a.user_id = auth.uid(),
                    'added_by', coalesce((select name from nm x where x.id = a.added_by), ''), 'max_users', a.max_users, 'used', public.admin_users_used(a.user_id),
                    'calendars', (select count(*) from public.workspaces w where w.admin_id = a.user_id)) order by a.created_at) j
           from public.admins a join nm on nm.id = a.user_id
           where not public.is_super_id(a.user_id) and (sup or a.user_id = auth.uid())),
  uids as (select user_id from public.team_users union select user_id from public.members where role in ('owner','admin')),
  usrs as (select jsonb_agg(jsonb_build_object('id', x.user_id, 'name', nm.name, 'last_seen', nm.last_seen,
                    'added_by', coalesce((select name from nm y where y.id = tu.added_by), ''), 'admin_id', public.user_admin(x.user_id),
                    'features', jsonb_build_object('planner', public.feature_on(x.user_id,'planner'), 'focus', public.feature_on(x.user_id,'focus'), 'sops', public.feature_on(x.user_id,'sops'), 'community', public.feature_on(x.user_id,'community')),
                    'business', exists (select 1 from public.business_owners b where b.user_id = x.user_id and not b.revoked),
                    'calendars', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name) order by w.name)
                                           from public.members m join public.workspaces w on w.id = m.workspace_id
                                           where m.user_id = x.user_id and m.role in ('owner','admin') and (sup or w.admin_id = auth.uid())), '[]'::jsonb))
                    order by nm.last_seen desc nulls last) j
           from uids x join nm on nm.id = x.user_id left join public.team_users tu on tu.user_id = x.user_id
           where public.is_plain_user(x.user_id) and (sup or public.user_admin(x.user_id) = auth.uid())),
  inv as (select jsonb_agg(jsonb_build_object('token', i.token, 'kind', i.kind, 'label', i.label, 'created_at', i.created_at,
                    'by', coalesce((select name from nm where nm.id = i.created_by), ''), 'business', i.business, 'features', i.features, 'template', i.template,
                    'calendars', coalesce((select jsonb_agg(w.name order by w.name) from public.workspaces w where w.id = any(i.calendars)), '[]'::jsonb))
                    order by i.created_at desc) j
          from public.team_invites i where i.used_by is null and (sup or (i.kind = 'user' and i.created_by = auth.uid()))),
  cals as (select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'admin_id', w.admin_id) order by w.name) j
           from public.workspaces w where sup or w.admin_id = auth.uid())
  select jsonb_build_object('supers', coalesce((select j from supers), '[]'::jsonb), 'admins', coalesce((select j from adms), '[]'::jsonb),
    'users', coalesce((select j from usrs), '[]'::jsonb), 'invites', coalesce((select j from inv), '[]'::jsonb),
    'calendars', coalesce((select j from cals), '[]'::jsonb)) into out;
  return out;
end $$;

drop policy if exists uf_select on public.user_features;
create policy uf_select on public.user_features for select to authenticated using (user_id = auth.uid() or public.owns_user(user_id));

-- ---------------------------------------------------------------- announcements
-- Admins post to their own users only. The super admin's posts reach every admin (and every user, if sent to users).
drop policy if exists an_select on public.announcements;
create policy an_select on public.announcements for select using (
  public.is_super()
  or (public.is_admin() and (created_by = auth.uid() or (active and public.is_super_id(created_by))))
  or (active and audience = 'users' and public.is_team_user() and (public.is_super_id(created_by) or created_by = public.user_admin(auth.uid()))));
drop policy if exists an_insert on public.announcements;
create policy an_insert on public.announcements for insert with check (public.is_super() or (public.is_admin() and audience = 'users' and created_by = auth.uid()));
drop policy if exists an_update on public.announcements;
create policy an_update on public.announcements for update using (public.is_super() or (public.is_admin() and audience = 'users' and created_by = auth.uid()))
  with check (public.is_super() or (public.is_admin() and audience = 'users' and created_by = auth.uid()));
drop policy if exists an_delete on public.announcements;
create policy an_delete on public.announcements for delete using (public.is_super() or (public.is_admin() and audience = 'users' and created_by = auth.uid()));

-- ---------------------------------------------------------------- community moderation
drop policy if exists br_select on public.business_requests;
create policy br_select on public.business_requests for select to authenticated using (user_id = auth.uid() or public.community_scope(user_id));

create or replace function public.approve_business_request(rid uuid) returns void language plpgsql security definer set search_path = public as $$
declare r public.business_requests; fb boolean;
begin
  if not public.is_admin() then raise exception 'only admins can approve requests'; end if;
  select * into r from public.business_requests where id = rid for update;
  if r is null then raise exception 'request not found'; end if;
  if not public.community_scope(r.user_id) then raise exception 'that request is from another admin’s user'; end if;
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
  where id = rid and status = 'pending' and public.community_scope(user_id);
  if not found then raise exception 'request not found or already reviewed'; end if;
end $$;

create or replace function public.revoke_business_owner(uid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can revoke business access'; end if;
  if not public.community_scope(uid) then raise exception 'that person is another admin’s user'; end if;
  update public.business_owners set revoked = true, revoked_at = now(), revoked_by = auth.uid() where user_id = uid;
  if not found then raise exception 'that person is not a business owner'; end if;
  update public.businesses set status = 'hidden' where owner_id = uid;
end $$;

create or replace function public.restore_business_owner(uid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can restore business access'; end if;
  if not public.community_scope(uid) then raise exception 'that person is another admin’s user'; end if;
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
        order by (r.status = 'pending') desc, r.created_at desc) from public.business_requests r left join public.profiles p on p.user_id = r.user_id
        where public.community_scope(r.user_id)), '[]'::jsonb),
    'owners', coalesce((select jsonb_agg(jsonb_build_object('user_id', o.user_id, 'user_name', coalesce(nullif(p.name,''),'Unnamed'), 'revoked', o.revoked,
        'approved_at', o.approved_at, 'business_id', b.id, 'business_name', b.name, 'business_status', b.status,
        'posts', (select count(*) from public.business_posts x where x.owner_id = o.user_id),
        'courses', (select count(*) from public.courses x where x.publisher_id = o.user_id))
        order by o.approved_at desc) from public.business_owners o left join public.profiles p on p.user_id = o.user_id left join public.businesses b on b.owner_id = o.user_id
        where public.community_scope(o.user_id)), '[]'::jsonb)
  ) into out;
  return out;
end $$;

revoke all on function public.is_super_id(uuid), public.is_admin_id(uuid), public.user_admin(uuid), public.owns_user(uuid), public.owns_ws(uuid), public.community_scope(uuid),
  public.assign_user_admin(uuid, uuid), public.assign_calendar_admin(uuid, uuid) from public, anon;
grant execute on function public.is_super_id(uuid), public.is_admin_id(uuid), public.user_admin(uuid), public.owns_user(uuid), public.owns_ws(uuid), public.community_scope(uuid),
  public.assign_user_admin(uuid, uuid), public.assign_calendar_admin(uuid, uuid) to authenticated;

-- Existing admins keep the calendars they own.
update public.workspaces w set admin_id = m.user_id
from public.members m
where w.admin_id is null and m.workspace_id = w.id and m.role = 'owner' and public.is_admin_id(m.user_id) and not public.is_super_id(m.user_id);
