-- Regular vs Business users at invite time, per-invite features, no calendars required,
-- switching an existing user's type, and featured courses.

alter table public.team_invites add column if not exists features jsonb;
alter table public.team_invites add column if not exists business boolean not null default false;

drop function if exists public.create_invite(text, text, uuid[]);
create or replace function public.create_invite(kind text, label text default '', calendars uuid[] default '{}', features jsonb default null, business boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid; cal uuid[]; f jsonb;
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
    if coalesce(business, false) then f := coalesce(f, '{"planner":true,"focus":true,"sops":true}'::jsonb) || '{"community":true}'::jsonb; end if;
  else cal := '{}'; f := null; business := false; end if;
  insert into public.team_invites(kind, label, calendars, created_by, features, business)
  values (kind, left(coalesce(trim(label),''), 80), cal, auth.uid(), f, coalesce(business, false)) returning token into t;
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

-- Switch an existing user between Regular and Business.
create or replace function public.set_user_business(uid uuid, on_ boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only admins can change a user’s account type'; end if;
  if not public.is_plain_user(uid) then raise exception 'that person is an admin, not a user'; end if;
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

-- Featured courses.
alter table public.featured_items drop constraint if exists featured_items_kind_check;
alter table public.featured_items add constraint featured_items_kind_check check (kind in ('business','product','course'));
drop trigger if exists courses_unfeature on public.courses;
create trigger courses_unfeature after delete on public.courses for each row execute function public.featured_cleanup();

create or replace function public.set_featured(k text, ids uuid[]) returns void language plpgsql security definer set search_path = public as $$
declare i integer;
begin
  if not public.is_admin() then raise exception 'only admins manage featured items'; end if;
  if k not in ('business','product','course') then raise exception 'unknown kind'; end if;
  if k = 'business' and exists (select 1 from unnest(ids) x where not exists (select 1 from public.businesses b where b.id = x)) then raise exception 'unknown business'; end if;
  if k = 'product' and exists (select 1 from unnest(ids) x where not exists (select 1 from public.business_posts p where p.id = x and p.kind in ('product','service'))) then raise exception 'unknown product'; end if;
  if k = 'course' and exists (select 1 from unnest(ids) x where not exists (select 1 from public.courses c where c.id = x)) then raise exception 'unknown course'; end if;
  delete from public.featured_items where kind = k and not (ref_id = any(coalesce(ids,'{}')));
  for i in 1 .. coalesce(array_length(ids, 1), 0) loop
    insert into public.featured_items(kind, ref_id, position) values (k, ids[i], i)
    on conflict (kind, ref_id) do update set position = excluded.position;
  end loop;
end $$;

-- Invites in the overview now carry the account type and features.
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
                    'by', coalesce((select name from nm where nm.id = i.created_by), ''), 'business', i.business, 'features', i.features,
                    'calendars', coalesce((select jsonb_agg(w.name order by w.name) from public.workspaces w where w.id = any(i.calendars)), '[]'::jsonb))
                    order by i.created_at desc) j
          from public.team_invites i where i.used_by is null and (i.kind = 'user' or public.is_super())),
  cals as (select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name) order by w.name) j from public.workspaces w)
  select jsonb_build_object('supers', coalesce((select j from supers), '[]'::jsonb), 'admins', coalesce((select j from adms), '[]'::jsonb),
    'users', coalesce((select j from usrs), '[]'::jsonb), 'invites', coalesce((select j from inv), '[]'::jsonb),
    'calendars', coalesce((select j from cals), '[]'::jsonb)) into out;
  return out;
end $$;

revoke all on function public.create_invite(text, text, uuid[], jsonb, boolean), public.set_user_business(uuid, boolean) from public, anon;
grant execute on function public.create_invite(text, text, uuid[], jsonb, boolean), public.set_user_business(uuid, boolean) to authenticated;
