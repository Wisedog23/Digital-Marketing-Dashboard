-- Admin-managed business listings: shops admins add directly (no owner in the app).
-- A listing has owner_id = null. Only admins can create, edit or post for it; it shows in Local Finds while active.

alter table public.businesses alter column owner_id drop not null;
alter table public.businesses drop constraint if exists businesses_logo_path_check;
alter table public.businesses add constraint businesses_logo_path_check check (char_length(logo_path) <= 600);
alter table public.businesses drop constraint if exists businesses_cover_path_check;
alter table public.businesses add constraint businesses_cover_path_check check (char_length(cover_path) <= 600);

drop policy if exists biz_select on public.businesses;
create policy biz_select on public.businesses for select to authenticated using (
  public.can_community() and ((status = 'active' and (owner_id is null or public.publisher_active(owner_id))) or owner_id = auth.uid() or public.is_admin()));
drop policy if exists biz_insert on public.businesses;
create policy biz_insert on public.businesses for insert to authenticated with check (
  (owner_id = auth.uid() and (public.is_business_owner() or public.is_admin())) or (owner_id is null and public.is_admin()));

drop policy if exists bp_select on public.business_posts;
create policy bp_select on public.business_posts for select to authenticated using (
  public.can_community() and (
    (status = 'published' and exists (select 1 from public.businesses b where b.id = business_id and b.status = 'active' and (b.owner_id is null or public.publisher_active(b.owner_id))))
    or owner_id = auth.uid() or public.is_admin()));
drop policy if exists bp_insert on public.business_posts;
create policy bp_insert on public.business_posts for insert to authenticated with check (
  owner_id = auth.uid() and (
    ((public.is_business_owner() or public.is_admin()) and exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()))
    or (public.is_admin() and exists (select 1 from public.businesses b where b.id = business_id and b.owner_id is null))));
