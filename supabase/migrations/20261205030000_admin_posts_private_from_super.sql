-- Announcements an admin posts to their own users stay inside that admin's account.
-- The super admin only sees and manages announcements the super admin posted.
drop policy if exists an_select on public.announcements;
create policy an_select on public.announcements for select to authenticated using (
  (public.is_super() and public.is_super_id(created_by))
  or (public.is_admin() and not public.is_super() and (created_by = auth.uid() or (active and public.is_super_id(created_by))))
  or (active and audience = 'users' and public.is_team_user() and (public.is_super_id(created_by) or created_by = public.user_admin(auth.uid()))));
drop policy if exists an_update on public.announcements;
create policy an_update on public.announcements for update to authenticated
  using ((public.is_super() and public.is_super_id(created_by)) or (public.is_admin() and audience = 'users' and created_by = auth.uid()))
  with check ((public.is_super() and public.is_super_id(created_by)) or (public.is_admin() and audience = 'users' and created_by = auth.uid()));
drop policy if exists an_delete on public.announcements;
create policy an_delete on public.announcements for delete to authenticated
  using ((public.is_super() and public.is_super_id(created_by)) or (public.is_admin() and audience = 'users' and created_by = auth.uid()));
