-- Limits on wrong tries at the counter, kept on the server.

-- Wrong PINs per counter phone ------------------------------------------------------------
-- Five wrong PINs still block one person for 5 minutes (D47). On top of that, 30 wrong PINs within
-- 6 hours on one phone block every name on that phone until the oldest of them is 6 hours old. An
-- owner who cannot wait sets the counter phone up again, which starts a new phone.
create table private.counter_pin_failures (
  id bigint generated always as identity primary key,
  counter_device_id uuid not null references public.counter_devices (id) on delete cascade,
  failed_at timestamptz not null default now()
);

create index counter_pin_failures_phone_idx on private.counter_pin_failures (counter_device_id, failed_at);

alter table private.counter_pin_failures enable row level security;
revoke all on table private.counter_pin_failures from public, anon, authenticated;

-- As in 20261213140000, plus the limit per phone. The answer keeps its shape: 'locked' with
-- locked_until.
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
  c_phone_failures constant integer := 30;
  c_phone_window constant interval := interval '6 hours';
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
  -- The limit of this phone, over everyone on its list. One try at a time per phone.
  perform 1 from public.counter_devices d where d.id = v_device.id for no key update;
  select f.failed_at + c_phone_window into v_locked
    from private.counter_pin_failures f
   where f.counter_device_id = v_device.id and f.failed_at > now() - c_phone_window
   order by f.failed_at desc, f.id desc
   offset c_phone_failures - 1 limit 1;
  if found then
    return query select 'locked'::text, null::text, null::timestamptz, v_locked, 0;
    return;
  end if;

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

  delete from private.counter_pin_failures f
   where f.counter_device_id = v_device.id and f.failed_at <= now() - c_phone_window;
  insert into private.counter_pin_failures (counter_device_id) values (v_device.id);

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

-- Wrong codes per customer phone ----------------------------------------------------------
-- After 30 wrong codes for one customer's phone within 10 minutes, no code for it is taken until
-- fewer than 30 are that recent. The counter hears the usual reason, 'code'.
create table private.pass_failures (
  id bigint generated always as identity primary key,
  device_id uuid not null references public.devices (id) on delete cascade,
  failed_at timestamptz not null default now()
);

create index pass_failures_device_idx on private.pass_failures (device_id, failed_at);

alter table private.pass_failures enable row level security;
revoke all on table private.pass_failures from public, anon, authenticated;

-- As in 20261213150000, plus the limit. It writes now, so it is volatile, and so is every function
-- that calls it: the API opens a read-only transaction for a stable one.
create or replace function private.verify_pass(p_payload text)
returns table (device_id uuid, user_id uuid, code_window bigint, problem text)
language plpgsql
volatile
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_parts text[];
  v_device uuid;
  v_user uuid;
  v_secret bytea;
  v_now bigint := private.code_window(now());
  v_step bigint;
  c_max_failures constant integer := 30;
  c_window constant interval := interval '10 minutes';
begin
  v_parts := regexp_match(
    btrim(coalesce(p_payload, '')),
    '^caffe1:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}):([0-9]{6})$'
  );
  if v_parts is null then
    return query select null::uuid, null::uuid, null::bigint, 'format'::text;
    return;
  end if;
  v_device := v_parts[1]::uuid;

  select d.user_id, s.totp_secret into v_user, v_secret
    from public.devices d
    join private.device_secrets s on s.device_id = d.id
   where d.id = v_device
     and d.revoked_at is null;
  if not found then
    return query select v_device, null::uuid, null::bigint, 'device'::text;
    return;
  end if;

  -- Current step first, so the window recorded is the right one if two steps share a code.
  if (select count(*) from private.pass_failures f
       where f.device_id = v_device and f.failed_at > now() - c_window) >= c_max_failures then
    return query select v_device, null::uuid, null::bigint, 'code'::text;
    return;
  end if;

  foreach v_step in array array[v_now, v_now - 1, v_now + 1] loop
    if private.totp_code(v_secret, v_step) = v_parts[2] then
      return query select v_device, v_user, v_step, null::text;
      return;
    end if;
  end loop;

  delete from private.pass_failures f where f.device_id = v_device and f.failed_at <= now() - c_window;
  insert into private.pass_failures (device_id) values (v_device);
  return query select v_device, null::uuid, null::bigint, 'code'::text;
end;
$$;

alter function public.staff_scan(text, text) volatile;
