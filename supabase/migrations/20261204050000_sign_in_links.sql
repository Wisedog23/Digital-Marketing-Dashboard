-- Personal sign-in links. There are no passwords in Capy HQ, so each team member gets a private link
-- (#/login/<key>) that signs a browser in as them. Admins copy their users' links; the super admin can
-- copy admins' and users' links; everyone on the team can copy their own. Keys can be replaced at any time.

create table if not exists public.login_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  key uuid not null unique default gen_random_uuid(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.login_keys enable row level security;
revoke all on public.login_keys from public, anon, authenticated;

create or replace function public.can_manage_login(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and uid is not null and (
    -- your own link, if you're on the team
    (uid = auth.uid() and (public.is_admin() or public.is_team_user()))
    -- the super admin: any admin or user, never another super admin
    or (public.is_super() and not exists (select 1 from public.super_admins where user_id = uid)
        and (exists (select 1 from public.admins where user_id = uid) or exists (select 1 from public.team_users where user_id = uid)
             or exists (select 1 from public.members where user_id = uid and role in ('owner','admin'))))
    -- admins: users only
    or (public.is_admin() and public.is_plain_user(uid)
        and (exists (select 1 from public.team_users where user_id = uid) or exists (select 1 from public.members where user_id = uid and role in ('owner','admin')))))
$$;

create or replace function public.get_login_link(uid uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare k uuid;
begin
  if not public.can_manage_login(uid) then raise exception 'You can’t see that person’s sign-in link.'; end if;
  insert into public.login_keys(user_id, created_by) values (uid, auth.uid()) on conflict (user_id) do nothing;
  select key into k from public.login_keys where user_id = uid;
  return k;
end $$;

create or replace function public.reset_login_link(uid uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare k uuid := gen_random_uuid();
begin
  if not public.can_manage_login(uid) then raise exception 'You can’t change that person’s sign-in link.'; end if;
  insert into public.login_keys(user_id, key, created_by) values (uid, k, auth.uid())
  on conflict (user_id) do update set key = excluded.key, created_by = excluded.created_by, created_at = now();
  return k;
end $$;

-- Opening a link: give the browser a one-time password for that account, which it uses straight away.
create or replace function public.login_with_key(k uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid; pw text; em text;
begin
  select user_id into u from public.login_keys where key = k;
  if u is null then return null; end if;
  pw := encode(extensions.gen_random_bytes(24), 'hex');
  select email into em from auth.users where id = u;
  if em is null or em = '' then em := 'u' || replace(u::text, '-', '') || '@capyhq.local'; end if;
  update auth.users set email = em, email_confirmed_at = coalesce(email_confirmed_at, now()),
    encrypted_password = extensions.crypt(pw, extensions.gen_salt('bf')), is_anonymous = false, updated_at = now()
  where id = u;
  insert into auth.identities(provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (u::text, u, jsonb_build_object('sub', u::text, 'email', em, 'email_verified', true), 'email', now(), now(), now())
  on conflict (provider_id, provider) do nothing;
  return jsonb_build_object('email', em, 'password', pw, 'name', coalesce((select name from public.profiles where user_id = u), ''));
end $$;

revoke all on function public.can_manage_login(uuid), public.get_login_link(uuid), public.reset_login_link(uuid), public.login_with_key(uuid) from public;
grant execute on function public.can_manage_login(uuid), public.get_login_link(uuid), public.reset_login_link(uuid) to authenticated;
grant execute on function public.login_with_key(uuid) to anon, authenticated;
