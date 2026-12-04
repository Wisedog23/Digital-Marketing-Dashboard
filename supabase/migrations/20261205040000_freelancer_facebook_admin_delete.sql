-- Freelancers: Facebook link, a single profile picture, and any admin can hide or delete a freelancer profile.
alter table public.freelancers add column if not exists facebook_url text not null default ''
  check (facebook_url = '' or (facebook_url ~* '^https?://[^\s]+$' and char_length(facebook_url) <= 500));
alter table public.freelancers drop constraint if exists freelancers_photos_check;
alter table public.freelancers add constraint freelancers_photos_check check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 1);
drop policy if exists fl_update on public.freelancers;
create policy fl_update on public.freelancers for update to authenticated
  using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());
drop policy if exists fl_delete on public.freelancers;
create policy fl_delete on public.freelancers for delete to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists fl_select on public.freelancers;
create policy fl_select on public.freelancers for select to authenticated using (
  public.can_community() and (status = 'active' or user_id = auth.uid() or public.is_admin()));
