-- M2c step 2: the café's shared counter phone and barista shifts (D44).
--
-- An owner sets a phone up as the counter once, while signed in with their own account. The
-- server returns a long-lived counter secret, which the phone keeps in its keystore, and the
-- owner signs out. From then on the phone has no user session: it calls the counter functions
-- below as `anon`, and only the secrets authorise them.
--   counter secret  which café's counter this phone is (until an owner or admin revokes it)
--   staff PIN       which barista is working; unlocks a shift
--   shift token     short-lived proof of that shift; every staff action in M3 and M4 takes it
--
-- Secrets and tokens are 32 random bytes, hex encoded. Only their SHA-256 digests are stored,
-- in the private schema, and they are found by digest through a unique index. Comparing digests
-- of high-entropy random values does not leak anything useful through timing. PINs are checked
-- with bcrypt by private.check_staff_pin (M2a).
--
-- Errors the app tells apart, by SQLSTATE:
--   CF001  the counter phone is not recognised: unknown secret, or the device was revoked
--   CF002  that staff member is not on this café's current staff
--   CF003  the shift is not valid: unknown, ended or expired, staff removed or device revoked
-- A wrong PIN, a locked staff member and a staff member with no PIN are not errors: unlock
-- returns them as a status, so the failed-attempt count is saved.

-- ---------------------------------------------------------------------------
-- counter_devices: one row per phone set up as a café's counter.
-- ---------------------------------------------------------------------------
create table public.counter_devices (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  -- The owner who set it up.
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references public.users (id) on delete set null,
  check (revoked_at is null or revoked_at >= created_at)
);

create index counter_devices_cafe_id_idx on public.counter_devices (cafe_id);

alter table public.counter_devices enable row level security;

revoke all on table public.counter_devices from anon, authenticated;
grant all on table public.counter_devices to service_role;
-- Read only for clients. Created and revoked through the functions below.
grant select on table public.counter_devices to authenticated;

create policy "counter_devices: admins read all"
  on public.counter_devices for select to authenticated
  using ((select public.is_admin()));

create policy "counter_devices: owners read their café's"
  on public.counter_devices for select to authenticated
  using (public.is_owner_at(cafe_id));

-- The counter secret's digest. No client role can reach the private schema.
create table private.counter_device_secrets (
  counter_device_id uuid primary key references public.counter_devices (id) on delete cascade,
  secret_hash bytea not null unique check (octet_length(secret_hash) = 32)
);

alter table private.counter_device_secrets enable row level security;
revoke all on table private.counter_device_secrets from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- staff_shifts: a barista (or owner) unlocked the counter phone with their PIN.
-- At most one open shift per counter phone; a new unlock ends the last one.
-- ---------------------------------------------------------------------------
create table private.staff_shifts (
  id uuid primary key default gen_random_uuid(),
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  counter_device_id uuid not null references public.counter_devices (id) on delete cascade,
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  cafe_staff_id uuid not null references public.cafe_staff (id) on delete cascade,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz,
  check (expires_at > started_at and expires_at <= started_at + interval '12 hours'),
  check (ended_at is null or ended_at >= started_at)
);

create index staff_shifts_open_idx on private.staff_shifts (counter_device_id) where ended_at is null;

alter table private.staff_shifts enable row level security;
revoke all on table private.staff_shifts from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- staff_pin_failures: wrong PINs in a row per staff member. Five lock their unlock for five
-- minutes. A correct PIN clears the count.
-- ---------------------------------------------------------------------------
create table private.staff_pin_failures (
  cafe_staff_id uuid primary key references public.cafe_staff (id) on delete cascade,
  failed_count smallint not null default 0 check (failed_count between 0 and 5),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table private.staff_pin_failures enable row level security;
revoke all on table private.staff_pin_failures from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers (private: no client can call them).
-- ---------------------------------------------------------------------------
create or replace function private.secret_digest(p_secret text)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select extensions.digest(coalesce(p_secret, ''), 'sha256')
$$;

-- The live counter device for a secret, or CF001.
create or replace function private.counter_device_for(p_counter_secret text)
returns public.counter_devices
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_device public.counter_devices;
begin
  select d.* into v_device
    from private.counter_device_secrets k
    join public.counter_devices d on d.id = k.counter_device_id
   where k.secret_hash = private.secret_digest(p_counter_secret)
     and d.revoked_at is null;
  if not found then
    raise exception 'this phone is not set up as a counter' using errcode = 'CF001';
  end if;
  return v_device;
end;
$$;

-- The live shift for a token, or CF003. For the staff actions in M3 and M4.
create or replace function private.live_shift(p_shift_token text)
returns private.staff_shifts
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts;
begin
  select sh.* into v_shift
    from private.staff_shifts sh
    join public.counter_devices d on d.id = sh.counter_device_id
    join public.cafe_staff s on s.id = sh.cafe_staff_id
   where sh.token_hash = private.secret_digest(p_shift_token)
     and sh.ended_at is null
     and sh.expires_at > now()
     and d.revoked_at is null
     and s.removed_at is null
     and s.cafe_id = sh.cafe_id;
  if not found then
    raise exception 'this shift has ended; unlock the counter again' using errcode = 'CF003';
  end if;
  return v_shift;
end;
$$;

revoke all on function private.secret_digest(text) from public, anon, authenticated;
revoke all on function private.counter_device_for(text) from public, anon, authenticated;
revoke all on function private.live_shift(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Set up and revoke (signed in).
-- ---------------------------------------------------------------------------

-- An owner of the café, signed in on the phone, makes it the café's counter. Returns the
-- counter secret once; it is never readable again.
create or replace function public.register_counter_device(p_cafe_id uuid)
returns table (counter_device_id uuid, counter_secret text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text := encode(extensions.gen_random_bytes(32), 'hex');
  v_id uuid;
begin
  if (select auth.uid()) is null or not public.is_owner_at(p_cafe_id) then
    raise exception 'only an owner of this café can set up its counter phone' using errcode = '42501';
  end if;

  insert into public.counter_devices (cafe_id, created_by)
  values (p_cafe_id, (select auth.uid()))
  returning id into v_id;

  insert into private.counter_device_secrets (counter_device_id, secret_hash)
  values (v_id, private.secret_digest(v_secret));

  return query select v_id, v_secret;
end;
$$;

-- An owner of the café or an admin turns a counter phone off. Its secret is deleted and any
-- open shift on it ends. The phone finds out at its next call (CF001).
create or replace function public.revoke_counter_device(p_counter_device_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cafe_id uuid;
begin
  select d.cafe_id into v_cafe_id from public.counter_devices d where d.id = p_counter_device_id;
  if not found then
    raise exception 'no such counter phone' using errcode = 'P0002';
  end if;
  if not (
    public.is_admin()
    or public.is_owner_at(v_cafe_id)
    or coalesce((select auth.role()), '') = 'service_role'
  ) then
    raise exception 'only an owner of this café or the Caffe team can turn off its counter phone'
      using errcode = '42501';
  end if;

  update public.counter_devices d
     set revoked_at = coalesce(d.revoked_at, now()),
         revoked_by = coalesce(d.revoked_by, (select auth.uid()))
   where d.id = p_counter_device_id;
  delete from private.counter_device_secrets k where k.counter_device_id = p_counter_device_id;
  update private.staff_shifts sh
     set ended_at = greatest(sh.started_at, least(now(), sh.expires_at))
   where sh.counter_device_id = p_counter_device_id
     and sh.ended_at is null;
end;
$$;

-- ---------------------------------------------------------------------------
-- The counter phone (no user session; authorised by its secrets).
-- ---------------------------------------------------------------------------

-- The name list: the café's name and its current staff. Nothing else.
-- {"cafe_name": "Grove Coffee", "staff": [{"id": ..., "display_name": "Bilal", "role": "barista"}]}
create or replace function public.counter_staff(p_counter_secret text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_device public.counter_devices;
begin
  v_device := private.counter_device_for(p_counter_secret);
  return jsonb_build_object(
    'cafe_name', (select c.name from public.cafes c where c.id = v_device.cafe_id),
    'staff', coalesce((
      select jsonb_agg(
               jsonb_build_object('id', s.id, 'display_name', s.display_name, 'role', s.role)
               order by lower(s.display_name))
        from public.cafe_staff s
       where s.cafe_id = v_device.cafe_id
         and s.removed_at is null
    ), '[]'::jsonb)
  );
end;
$$;

-- Unlock the counter for one staff member with their PIN.
--   status 'ok'         shift_token and expires_at are set (12 hours at most)
--   status 'wrong_pin'  attempts_left before a 5 minute lock
--   status 'locked'     locked_until says when they can try again
--   status 'no_pin'     the Caffe team has not set a PIN for them yet
create or replace function public.counter_unlock(p_counter_secret text, p_staff_id uuid, p_pin text)
returns table (
  status text,
  shift_token text,
  expires_at timestamptz,
  locked_until timestamptz,
  attempts_left integer
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  c_max_failures constant integer := 5;
  c_lock constant interval := interval '5 minutes';
  c_shift constant interval := interval '12 hours';
  v_device public.counter_devices;
  v_failures private.staff_pin_failures;
  v_token text;
  v_expires timestamptz;
  v_locked timestamptz;
begin
  v_device := private.counter_device_for(p_counter_secret);

  if not exists (
    select 1 from public.cafe_staff s
     where s.id = p_staff_id and s.cafe_id = v_device.cafe_id and s.removed_at is null
  ) then
    raise exception 'not on this café''s staff' using errcode = 'CF002';
  end if;

  -- One row per staff member, locked so parallel attempts count one by one.
  insert into private.staff_pin_failures (cafe_staff_id) values (p_staff_id)
  on conflict (cafe_staff_id) do nothing;
  select f.* into v_failures
    from private.staff_pin_failures f
   where f.cafe_staff_id = p_staff_id
     for update;

  if v_failures.locked_until is not null and v_failures.locked_until > now() then
    return query select 'locked'::text, null::text, null::timestamptz, v_failures.locked_until, 0;
    return;
  end if;

  if not exists (select 1 from private.staff_pins p where p.cafe_staff_id = p_staff_id) then
    return query select 'no_pin'::text, null::text, null::timestamptz, null::timestamptz, null::integer;
    return;
  end if;

  if private.check_staff_pin(p_staff_id, p_pin) then
    delete from private.staff_pin_failures f where f.cafe_staff_id = p_staff_id;
    -- One shift at a time on a counter phone.
    update private.staff_shifts sh
       set ended_at = greatest(sh.started_at, least(now(), sh.expires_at))
     where sh.counter_device_id = v_device.id
       and sh.ended_at is null;

    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    v_expires := now() + c_shift;
    insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, expires_at)
    values (private.secret_digest(v_token), v_device.id, v_device.cafe_id, p_staff_id, v_expires);
    update public.counter_devices d set last_used_at = now() where d.id = v_device.id;

    return query select 'ok'::text, v_token, v_expires, null::timestamptz, null::integer;
    return;
  end if;

  if v_failures.failed_count + 1 >= c_max_failures then
    v_locked := now() + c_lock;
    update private.staff_pin_failures f
       set failed_count = 0, locked_until = v_locked, updated_at = now()
     where f.cafe_staff_id = p_staff_id;
    return query select 'locked'::text, null::text, null::timestamptz, v_locked, 0;
    return;
  end if;

  update private.staff_pin_failures f
     set failed_count = v_failures.failed_count + 1, locked_until = null, updated_at = now()
   where f.cafe_staff_id = p_staff_id;
  return query select 'wrong_pin'::text, null::text, null::timestamptz, null::timestamptz,
    c_max_failures - (v_failures.failed_count + 1);
end;
$$;

-- Who holds a shift token, while it is live. CF003 otherwise.
create or replace function public.counter_shift(p_shift_token text)
returns table (
  cafe_name text,
  staff_id uuid,
  display_name text,
  role public.staff_role,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_shift private.staff_shifts;
begin
  v_shift := private.live_shift(p_shift_token);
  return query
    select c.name, s.id, s.display_name, s.role, v_shift.expires_at
      from public.cafe_staff s
      join public.cafes c on c.id = s.cafe_id
     where s.id = v_shift.cafe_staff_id;
end;
$$;

-- End a shift (End shift, or the phone locking itself when idle). True when a shift was
-- open; false for an unknown token or a shift that had already ended.
create or replace function public.counter_lock(p_shift_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.staff_shifts sh
     set ended_at = greatest(sh.started_at, least(now(), sh.expires_at))
   where sh.token_hash = private.secret_digest(p_shift_token)
     and sh.ended_at is null;
  return found;
end;
$$;

revoke all on function public.register_counter_device(uuid) from public, anon, authenticated;
revoke all on function public.revoke_counter_device(uuid) from public, anon, authenticated;
revoke all on function public.counter_staff(text) from public, anon, authenticated;
revoke all on function public.counter_unlock(text, uuid, text) from public, anon, authenticated;
revoke all on function public.counter_shift(text) from public, anon, authenticated;
revoke all on function public.counter_lock(text) from public, anon, authenticated;

grant execute on function public.register_counter_device(uuid) to authenticated;
grant execute on function public.revoke_counter_device(uuid) to authenticated, service_role;
grant execute on function public.counter_staff(text) to anon, authenticated, service_role;
grant execute on function public.counter_unlock(text, uuid, text) to anon, authenticated, service_role;
grant execute on function public.counter_shift(text) to anon, authenticated, service_role;
grant execute on function public.counter_lock(text) to anon, authenticated, service_role;
