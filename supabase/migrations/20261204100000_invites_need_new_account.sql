-- Invites always create a new account, so a new admin starts completely empty (no calendars, clients, users or planner items).
create or replace function public.accept_invite(t uuid, my_name text default '') returns text language plpgsql security definer set search_path = public as $$
declare i public.team_invites; src public.workspaces; nw uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into i from public.team_invites where token = t for update;
  if i is null then return null; end if;
  if i.used_by is not null then return case when i.used_by = auth.uid() then i.kind else null end; end if;
  -- An invite always makes a brand-new account. Never turn an existing admin, super admin, user or calendar member into something else.
  if public.is_super_id(auth.uid()) or public.is_admin_id(auth.uid())
     or exists (select 1 from public.team_users where user_id = auth.uid())
     or exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception 'This invite needs a new account. Open it in a private window or another browser.';
  end if;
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
