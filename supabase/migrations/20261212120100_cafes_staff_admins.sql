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
-- cafe_staff: who works the counter. A removed member keeps the row with removed_at set.
-- ---------------------------------------------------------------------------
create type public.staff_role as enum ('barista', 'manager');

create table public.cafe_staff (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role public.staff_role not null default 'barista',
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  unique (cafe_id, user_id),
  check (removed_at is null or removed_at >= created_at)
);

create index cafe_staff_user_id_idx on public.cafe_staff (user_id);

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

-- True when the caller is current (not removed) staff at the café.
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
       and s.user_id = (select auth.uid())
       and s.removed_at is null
  )
$$;

-- The cafés where the caller is current staff.
create or replace function public.staff_cafe_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.cafe_id
    from public.cafe_staff s
   where s.user_id = (select auth.uid())
     and s.removed_at is null
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_staff_at(uuid) from public;
revoke all on function public.staff_cafe_ids() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.is_staff_at(uuid) to anon, authenticated, service_role;
grant execute on function public.staff_cafe_ids() to anon, authenticated, service_role;
