-- M2a: grants and row-level security policies for the account and café tables.
--
-- Grants say which operations a role may try at all; policies say which rows. Grants are set
-- explicitly here rather than relying on the project's default privileges.
--   anon           someone using the app before signing in
--   authenticated  a signed-in customer, café owner, barista with an account, or Caffe team member
--   service_role   server code; bypasses RLS
--
-- Open item for the owner: anon can read live cafés and their brands, on the assumption that
-- the map is visible before sign-in. If it is not, drop the anon grants and policies below.

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on table public.users, public.devices, public.brands, public.cafes,
  public.cafe_staff, public.admins from anon, authenticated;

grant all on table public.users, public.devices, public.brands, public.cafes,
  public.cafe_staff, public.admins to service_role;

-- Public browsing.
grant select on table public.brands, public.cafes to anon, authenticated;

-- Your own account. Phone, id and created_at are not updatable by clients.
grant select on table public.users to authenticated;
grant update (display_name, show_name, hidden_from_boards) on table public.users to authenticated;

-- Devices are read-only to clients; registration and push token updates go through server
-- functions in M2b.
grant select on table public.devices to authenticated;

-- Staff and team. Writes are allowed by grant but limited to admins by the policies.
grant select on table public.cafe_staff, public.admins to authenticated;
grant insert, update, delete on table public.brands, public.cafes, public.cafe_staff,
  public.admins to authenticated;

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
create policy "users: read own row"
  on public.users for select to authenticated
  using (id = (select auth.uid()));

create policy "users: admins read all"
  on public.users for select to authenticated
  using ((select public.is_admin()));

create policy "users: update own row"
  on public.users for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- No insert or delete policy: rows come from the auth trigger and go with the auth user.

-- ---------------------------------------------------------------------------
-- devices
-- ---------------------------------------------------------------------------
create policy "devices: read own"
  on public.devices for select to authenticated
  using (user_id = (select auth.uid()));

create policy "devices: admins read all"
  on public.devices for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- brands
-- ---------------------------------------------------------------------------
create policy "brands: anyone reads brands with a live café"
  on public.brands for select to anon, authenticated
  using (exists (
    select 1 from public.cafes c
     where c.brand_id = brands.id and c.status = 'live'
  ));

create policy "brands: staff read their café's brand"
  on public.brands for select to authenticated
  using (id in (
    select c.brand_id from public.cafes c
     where c.id in (select public.staff_cafe_ids())
  ));

create policy "brands: admins manage"
  on public.brands for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- cafes
-- ---------------------------------------------------------------------------
create policy "cafes: anyone reads live cafés"
  on public.cafes for select to anon, authenticated
  using (status = 'live');

create policy "cafes: staff read their cafés"
  on public.cafes for select to authenticated
  using (id in (select public.staff_cafe_ids()));

create policy "cafes: admins manage"
  on public.cafes for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- cafe_staff
-- ---------------------------------------------------------------------------
create policy "cafe_staff: read own rows"
  on public.cafe_staff for select to authenticated
  using (user_id = (select auth.uid()));

-- Owners see who works at their café (names and roles; PINs are in private.staff_pins).
-- Adding and removing staff stays with the Caffe team in Phase 1 (D44).
create policy "cafe_staff: owners read current staff at their café"
  on public.cafe_staff for select to authenticated
  using (removed_at is null and public.is_owner_at(cafe_id));

create policy "cafe_staff: admins manage"
  on public.cafe_staff for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- admins
-- ---------------------------------------------------------------------------
create policy "admins: admins manage"
  on public.admins for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
