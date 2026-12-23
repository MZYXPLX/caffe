-- Setting up the counter phone without signing in on it. The café's owner gets a short code on their own
-- phone, the counter phone sends it, and has its secret: the same device and the same secret as
-- register_counter_device makes (20261213140000_counter_phone.sql), which stays for builds that are out.
--
-- A code is 8 signs out of 31. The first 3 only say which code is meant; the other 5 are the secret part,
-- 28 million of them, and the fifth wrong try ends the code. The phone has no session and no name to
-- count tries by, so they are counted on the code: that is what the first part is for.
--
--   make_counter_code  {code, expires_at}; one per café, 10 minutes. 42501 for anybody but an owner
--   use_counter_code   {status, ...}: a wrong try is an answer and not an error, so that it is counted
--     ok              counter_device_id, counter_secret, cafe_name
--     wrong_code, too_many_tries, expired

create table private.counter_codes (
  cafe_id uuid primary key references public.cafes (id) on delete cascade,
  handle text not null unique check (char_length(handle) = 3),
  -- Of the whole code.
  code_hash bytea not null check (octet_length(code_hash) = 32),
  made_by uuid references public.users (id) on delete set null,
  expires_at timestamptz not null,
  wrong_tries smallint not null default 0 check (wrong_tries between 0 and 4)
);
alter table private.counter_codes enable row level security;
revoke all on table private.counter_codes from public, anon, authenticated;

-- A new counter phone and its secret, which is never readable again.
create function private.new_counter_device(p_cafe_id uuid, p_made_by uuid, out device_id uuid, out secret text)
language plpgsql
volatile
set search_path = ''
as $$
begin
  secret := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.counter_devices (cafe_id, created_by) values (p_cafe_id, p_made_by) returning id into device_id;
  insert into private.counter_device_secrets (counter_device_id, secret_hash)
  values (device_id, private.secret_digest(secret));
end;
$$;

create or replace function public.register_counter_device(p_cafe_id uuid)
returns table (counter_device_id uuid, counter_secret text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.is_owner_at(p_cafe_id) then
    raise exception 'only an owner of this café can set up its counter phone' using errcode = '42501';
  end if;
  return query select d.device_id, d.secret from private.new_counter_device(p_cafe_id, (select auth.uid())) d;
end;
$$;

create function public.make_counter_code(p_cafe_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_expires constant timestamptz := now() + interval '10 minutes';
  v_code text;
begin
  if not public.is_owner_at(p_cafe_id) then
    raise exception 'only an owner of this café can set up its counter phone' using errcode = '42501';
  end if;
  -- One code of a café at a time, and nobody else's first part. An old code gives its part up.
  perform pg_advisory_xact_lock(hashtext('commotion.counter_code'));
  delete from private.counter_codes k where k.cafe_id = p_cafe_id or k.expires_at < now() - interval '1 hour';
  loop
    v_code := private.new_code(8);
    exit when not exists (select 1 from private.counter_codes k where k.handle = left(v_code, 3));
  end loop;
  insert into private.counter_codes (cafe_id, handle, code_hash, made_by, expires_at)
  values (p_cafe_id, left(v_code, 3), private.secret_digest(v_code), v_user, v_expires);
  return jsonb_build_object('code', private.shown_code(v_code), 'expires_at', v_expires);
end;
$$;

create function public.use_counter_code(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_tries constant integer := 5;
  v_code constant text := private.typed_code(p_code);
  k private.counter_codes;
  v_device record;
begin
  select x.* into k from private.counter_codes x where x.handle = left(v_code, 3) for update;
  -- Somebody who is no longer an owner has no say either.
  if not found or not exists (
    select 1 from public.cafe_staff s
     where s.cafe_id = k.cafe_id and s.user_id = k.made_by and s.role = 'owner' and s.removed_at is null) then
    return jsonb_build_object('status', 'wrong_code');
  end if;

  if k.code_hash <> private.secret_digest(v_code) then
    if k.wrong_tries + 1 >= c_tries then
      delete from private.counter_codes x where x.cafe_id = k.cafe_id;
      return jsonb_build_object('status', 'too_many_tries');
    end if;
    update private.counter_codes x set wrong_tries = x.wrong_tries + 1 where x.cafe_id = k.cafe_id;
    return jsonb_build_object('status', 'wrong_code');
  end if;

  delete from private.counter_codes x where x.cafe_id = k.cafe_id;
  if k.expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  end if;
  select * into v_device from private.new_counter_device(k.cafe_id, k.made_by);
  return jsonb_build_object('status', 'ok', 'counter_device_id', v_device.device_id,
    'counter_secret', v_device.secret, 'cafe_name', (select c.name from public.cafes c where c.id = k.cafe_id));
end;
$$;

revoke all on function
  private.new_counter_device(uuid, uuid),
  public.make_counter_code(uuid),
  public.use_counter_code(text)
  from public, anon, authenticated;
grant execute on function public.make_counter_code(uuid) to authenticated;
grant execute on function public.use_counter_code(text) to anon, authenticated;
