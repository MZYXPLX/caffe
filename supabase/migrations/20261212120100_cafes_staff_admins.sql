-- M2a: brands, cafés, café staff, the Caffe team (admins), and the helper functions that
-- row-level security and later server functions use.
-- Policies and grants are in 20261212120200_rls.sql.

-- ---------------------------------------------------------------------------
-- brands: own the punch card rules; a chain's locations share one card.
-- ---------------------------------------------------------------------------
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  card_slots smallint not null check (card_slots between 6 and 12),
  reward_text text not null check (char_length(btrim(reward_text)) between 1 and 80),
  -- D23: up to 20 drinks in one scan by default, set per brand.
  max_drinks_per_scan smallint not null default 20 check (max_drinks_per_scan between 1 and 20),
  created_at timestamptz not null default now()
);

alter table public.brands enable row level security;

-- ---------------------------------------------------------------------------
-- cafes: one row per location.
-- ---------------------------------------------------------------------------
create type public.cafe_status as enum ('draft', 'live', 'paused');

create table public.cafes (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  location extensions.geography(Point, 4326) not null,
  -- Neighbourhood, for example Gulberg III. Cafés are ranked per area and per city.
  area text not null check (char_length(btrim(area)) between 1 and 60),
  city text not null default 'Lahore' check (char_length(btrim(city)) between 1 and 60),
  address text,
  -- Weekly opening hours, for example {"mon": [["08:00", "23:00"]], "tue": [...]}.
  hours jsonb not null default '{}'::jsonb check (jsonb_typeof(hours) = 'object'),
  -- Storage object paths, not URLs.
  photos text[] not null default '{}',
  status public.cafe_status not null default 'draft',
  created_at timestamptz not null default now()
);

create index cafes_location_gist on public.cafes using gist (location);
create index cafes_brand_id_idx on public.cafes (brand_id);
create index cafes_city_area_idx on public.cafes (city, area);

alter table public.cafes enable row level security;

-- ---------------------------------------------------------------------------
-- cafe_staff: who works at a café (D44). Each café has one shared counter phone; a barista
-- taps their name and a 4-digit PIN there, so a barista may have no app account of their own
-- (user_id null). Owners always have their own account, for owner actions on their own phone.
-- A removed member keeps the row with removed_at set.
-- ---------------------------------------------------------------------------
create type public.staff_role as enum ('owner', 'barista');

create table public.cafe_staff (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  -- The person's own app account, when they have one. Required for owners.
  user_id uuid references public.users (id) on delete cascade,
  -- The name shown in the counter phone's name list.
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  role public.staff_role not null default 'barista',
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  constraint cafe_staff_owner_has_account check (role <> 'owner' or user_id is not null),
  check (removed_at is null or removed_at >= created_at)
);

-- One row per person per café, for staff with an account.
create unique index cafe_staff_cafe_user_key on public.cafe_staff (cafe_id, user_id)
  where user_id is not null;
-- Names in a café's counter list must be told apart, among current staff.
create unique index cafe_staff_cafe_name_key on public.cafe_staff (cafe_id, lower(btrim(display_name)))
  where removed_at is null;
create index cafe_staff_user_id_idx on public.cafe_staff (user_id) where user_id is not null;

alter table public.cafe_staff enable row level security;

-- ---------------------------------------------------------------------------
-- admins: the Caffe team. Onboards cafés and communities through the admin site (M2c).
-- ---------------------------------------------------------------------------
create table public.admins (
  user_id uuid primary key references public.users (id) on delete cascade,
  added_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;

-- ---------------------------------------------------------------------------
-- Helpers. security definer so policies can call them without recursion, and so they see
-- staff and admin rows the caller may not read directly. Each answers only about the caller.
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a where a.user_id = (select auth.uid())
  )
$$;

-- True when the caller is current (not removed) staff at the café, by their own account.
-- Rows without an account (PIN-only baristas) never match a signed-in user.
create or replace function public.is_staff_at(p_cafe_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.cafe_staff s
     where s.cafe_id = p_cafe_id
       and s.user_id is not null
       and s.user_id = (select auth.uid())
       and s.removed_at is null
  )
$$;

-- True when the caller is a current owner of the café.
create or replace function public.is_owner_at(p_cafe_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.cafe_staff s
     where s.cafe_id = p_cafe_id
       and s.user_id is not null
       and s.user_id = (select auth.uid())
       and s.role = 'owner'
       and s.removed_at is null
  )
$$;

-- The cafés where the caller is current staff, by their own account.
create or replace function public.staff_cafe_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.cafe_id
    from public.cafe_staff s
   where s.user_id is not null
     and s.user_id = (select auth.uid())
     and s.removed_at is null
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_staff_at(uuid) from public;
revoke all on function public.staff_cafe_ids() from public;
revoke all on function public.is_owner_at(uuid) from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.is_staff_at(uuid) to anon, authenticated, service_role;
grant execute on function public.is_owner_at(uuid) to anon, authenticated, service_role;
grant execute on function public.staff_cafe_ids() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Staff PINs (D44). A 4-digit PIN per staff row, stored only as a bcrypt hash in the private
-- schema, which no client role can reach. The Caffe team sets PINs in Phase 1.
-- Not yet built: lockout after repeated wrong PINs. M4 adds it with the counter flow.
-- ---------------------------------------------------------------------------
create table private.staff_pins (
  cafe_staff_id uuid primary key references public.cafe_staff (id) on delete cascade,
  pin_hash text not null check (pin_hash like '$2%'),
  updated_at timestamptz not null default now()
);

alter table private.staff_pins enable row level security;
revoke all on table private.staff_pins from public, anon, authenticated;

-- Set or replace a staff member's PIN. Admins (or server code with the service role) only.
create or replace function public.set_staff_pin(p_cafe_staff_id uuid, p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or coalesce((select auth.role()), '') = 'service_role') then
    raise exception 'only the Caffe team can set staff PINs' using errcode = '42501';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'a PIN is exactly 4 digits' using errcode = '22023';
  end if;
  if not exists (select 1 from public.cafe_staff s where s.id = p_cafe_staff_id) then
    raise exception 'no such staff member' using errcode = 'P0002';
  end if;

  insert into private.staff_pins (cafe_staff_id, pin_hash, updated_at)
  values (p_cafe_staff_id, extensions.crypt(p_pin, extensions.gen_salt('bf')), now())
  on conflict (cafe_staff_id)
    do update set pin_hash = excluded.pin_hash, updated_at = excluded.updated_at;
end;
$$;

revoke all on function public.set_staff_pin(uuid, text) from public, anon;
grant execute on function public.set_staff_pin(uuid, text) to authenticated, service_role;

-- True when the PIN matches a current staff member's stored hash. For server functions only
-- (the M4 counter flow); no client role can call it.
create or replace function private.check_staff_pin(p_cafe_staff_id uuid, p_pin text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p.pin_hash = extensions.crypt(p_pin, p.pin_hash)
      from private.staff_pins p
      join public.cafe_staff s on s.id = p.cafe_staff_id
     where p.cafe_staff_id = p_cafe_staff_id
       and s.removed_at is null
       and p_pin ~ '^[0-9]{4}$'
  ), false)
$$;

revoke all on function private.check_staff_pin(uuid, text) from public, anon, authenticated;
