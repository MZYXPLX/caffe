-- M2a: accounts. One public.users row per auth.users row, the devices a user signs in on,
-- and the per-device check-in secret, which no client can ever read.
-- Row-level security is switched on here; the policies and grants are in 20261212120200_rls.sql.

-- Schema for things only server code may touch. It is not in the API's exposed schemas
-- (see supabase/config.toml [api] schemas), and the API roles get no rights on it.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  -- E.164 Pakistani mobile, for example +923001234567. Copied from auth.users by trigger and
  -- changed only through auth. Null only for accounts made without a phone (for example a
  -- Caffe team member signing in to the admin site by email).
  phone text unique check (phone ~ '^\+923[0-9]{9}$'),
  display_name text check (display_name is null or char_length(btrim(display_name)) between 1 and 60),
  -- Whether the name shows in community member lists.
  show_name boolean not null default false,
  -- Hidden from public leaderboards; XP is kept.
  hidden_from_boards boolean not null default false,
  created_at timestamptz not null default now()
);

comment on table public.users is 'One row per signed-up person, created by trigger from auth.users.';
comment on column public.users.phone is 'E.164 +92 mobile. Written only by the auth trigger.';

alter table public.users enable row level security;

-- auth.users keeps the phone without the leading +. Store it as E.164.
create or replace function private.e164_phone(raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when raw is null or btrim(raw) = '' then null
    else '+' || ltrim(btrim(raw), '+')
  end
$$;

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, phone)
  values (new.id, private.e164_phone(new.phone));
  return new;
end;
$$;

create or replace function private.handle_auth_user_phone_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.users
     set phone = private.e164_phone(new.phone)
   where id = new.id;
  return new;
end;
$$;

revoke all on function private.e164_phone(text) from public, anon, authenticated;
revoke all on function private.handle_new_auth_user() from public, anon, authenticated;
revoke all on function private.handle_auth_user_phone_change() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

create trigger on_auth_user_phone_changed
  after update of phone on auth.users
  for each row
  when (old.phone is distinct from new.phone)
  execute function private.handle_auth_user_phone_change();

-- ---------------------------------------------------------------------------
-- devices
-- ---------------------------------------------------------------------------
create type public.device_platform as enum ('android', 'ios');

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  platform public.device_platform not null,
  push_token text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (revoked_at is null or revoked_at >= created_at)
);

create index devices_user_id_idx on public.devices (user_id);

comment on table public.devices is 'Phones a user is signed in on. The check-in secret is in private.device_secrets.';

alter table public.devices enable row level security;

-- The TOTP secret behind the offline check-in pass. Kept apart from public.devices so that no
-- client query, policy or grant can ever reach it. Written and read only by server functions
-- (secret generation and code checks arrive in M2b and M3).
create table private.device_secrets (
  device_id uuid primary key references public.devices (id) on delete cascade,
  totp_secret bytea not null check (octet_length(totp_secret) >= 20),
  created_at timestamptz not null default now()
);

alter table private.device_secrets enable row level security;
revoke all on table private.device_secrets from public, anon, authenticated;
