-- The super admin can turn an existing user into an admin (for example an older account that used to run calendars).
create or replace function public.make_admin(uid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super() then raise exception 'only the super admin can add admins'; end if;
  if exists (select 1 from public.super_admins where user_id = uid) then raise exception 'that person is already the super admin'; end if;
  if exists (select 1 from public.admins where user_id = uid) then return; end if;
  if not (exists (select 1 from public.team_users where user_id = uid) or exists (select 1 from public.members where user_id = uid and role in ('owner','admin'))) then
    raise exception 'only team members can be made admins';
  end if;
  insert into public.admins(user_id, added_by) values (uid, auth.uid());
  delete from public.team_users where user_id = uid;
end $$;
revoke all on function public.make_admin(uuid) from public, anon;
grant execute on function public.make_admin(uuid) to authenticated;
