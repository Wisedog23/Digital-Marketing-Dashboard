-- Starting a new user with a calendar made from a template, instead of (or as well as) existing calendars.
-- The template is the standard 90-day setup, or the setup (title, themes, CTA, hashtags, time) of an existing calendar. Posts are not copied.

alter table public.team_invites add column if not exists template jsonb;

drop function if exists public.create_invite(text, text, uuid[], jsonb, boolean);
create or replace function public.create_invite(kind text, label text default '', calendars uuid[] default '{}', features jsonb default null, business boolean default false, template jsonb default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid; cal uuid[]; f jsonb; tp jsonb;
begin
  if kind not in ('admin','user') then raise exception 'unknown invite kind'; end if;
  if kind = 'admin' and not public.is_super() then raise exception 'only the super admin can add admins'; end if;
  if kind = 'user' and not public.is_admin() then raise exception 'only admins can add users'; end if;
  if kind = 'user' then
    perform public.check_admin_quota();
    cal := coalesce((select array_agg(id) from public.workspaces where id = any(coalesce(calendars,'{}'))), '{}');
    if cardinality(cal) > 20 then raise exception 'A user can work on up to 20 client calendars.'; end if;
    if features is not null then
      f := jsonb_build_object('planner', coalesce((features->>'planner')::boolean, true), 'focus', coalesce((features->>'focus')::boolean, true),
                              'sops', coalesce((features->>'sops')::boolean, true), 'community', coalesce((features->>'community')::boolean, true));
    end if;
    if template is not null then
      if (template->>'from') is not null and not exists (select 1 from public.workspaces where id = (template->>'from')::uuid) then raise exception 'That template calendar no longer exists.'; end if;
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
    insert into public.team_users(user_id, added_by) values (auth.uid(), i.created_by) on conflict do nothing;
    insert into public.members(workspace_id, user_id, email, display_name, role)
    select w.id, auth.uid(), '', left(coalesce(my_name,''), 80), 'admin' from public.workspaces w where w.id = any(i.calendars)
    on conflict (workspace_id, user_id) do update set role = case when public.members.role = 'owner' then 'owner' else 'admin' end;
    if i.template is not null then
      if (i.template->>'from') is not null then select * into src from public.workspaces where id = (i.template->>'from')::uuid; end if;
      insert into public.workspaces(name, short_name, title, subtitle, default_cta, default_hashtags, themes, time_zone, default_post_time, created_by)
      values (coalesce(nullif(i.template->>'name',''), 'My first client'), '', coalesce(src.title, '90-Day Content Calendar'), coalesce(src.subtitle, ''),
              coalesce(src.default_cta, ''), coalesce(src.default_hashtags, ''),
              coalesce(src.themes, '[["Theme 1","dream"],["Theme 2","worry"],["Theme 3","skeptic"],["Theme 4","life"]]'::jsonb),
              coalesce(src.time_zone, 'Asia/Manila'), coalesce(src.default_post_time, '09:00'), auth.uid())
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
                    'by', coalesce((select name from nm where nm.id = i.created_by), ''), 'business', i.business, 'features', i.features, 'template', i.template,
                    'calendars', coalesce((select jsonb_agg(w.name order by w.name) from public.workspaces w where w.id = any(i.calendars)), '[]'::jsonb))
                    order by i.created_at desc) j
          from public.team_invites i where i.used_by is null and (i.kind = 'user' or public.is_super())),
  cals as (select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name) order by w.name) j from public.workspaces w)
  select jsonb_build_object('supers', coalesce((select j from supers), '[]'::jsonb), 'admins', coalesce((select j from adms), '[]'::jsonb),
    'users', coalesce((select j from usrs), '[]'::jsonb), 'invites', coalesce((select j from inv), '[]'::jsonb),
    'calendars', coalesce((select j from cals), '[]'::jsonb)) into out;
  return out;
end $$;

revoke all on function public.create_invite(text, text, uuid[], jsonb, boolean, jsonb) from public, anon;
grant execute on function public.create_invite(text, text, uuid[], jsonb, boolean, jsonb) to authenticated;
