-- M2b: register a phone for the signed-in user and give it its check-in secret, once.
-- Revoke a phone at sign-out. Devices stay read-only to clients; only these functions write them.

-- RFC 4648 base32 (A-Z, 2-7), no padding. Authenticator-style TOTP secrets use this alphabet.
create or replace function private.base32_encode(input bytea)
returns text
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  output text := '';
  buffer int := 0;
  bits int := 0;
  i int;
begin
  for i in 0 .. length(input) - 1 loop
    buffer := ((buffer << 8) | get_byte(input, i)) & 65535;
    bits := bits + 8;
    while bits >= 5 loop
      output := output || substr(alphabet, ((buffer >> (bits - 5)) & 31) + 1, 1);
      bits := bits - 5;
    end loop;
  end loop;
  if bits > 0 then
    output := output || substr(alphabet, ((buffer << (5 - bits)) & 31) + 1, 1);
  end if;
  return output;
end;
$$;

revoke all on function private.base32_encode(bytea) from public, anon, authenticated;

-- Creates a device for the caller and returns its id and its TOTP secret in base32.
-- The secret is returned only here, only once. Nothing in the API can read it again.
create or replace function public.register_device(p_platform public.device_platform)
returns table (device_id uuid, totp_secret text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  new_device uuid;
  secret bytea := extensions.gen_random_bytes(20);
begin
  if caller is null then
    raise exception 'Sign in to register a device' using errcode = '42501';
  end if;

  insert into public.devices (user_id, platform)
  values (caller, p_platform)
  returning id into new_device;

  insert into private.device_secrets (device_id, totp_secret)
  values (new_device, secret);

  return query select new_device, private.base32_encode(secret);
end;
$$;

comment on function public.register_device(public.device_platform) is
  'Registers a phone for the signed-in user and returns its check-in secret (base32) once.';

-- Marks one of the caller's devices revoked and deletes its secret, so its passes stop working.
-- Safe to call twice. Someone else's device, or one that does not exist, raises not found.
create or replace function public.revoke_device(p_device_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'Sign in to revoke a device' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.devices where id = p_device_id and user_id = caller
  ) then
    raise exception 'Device not found' using errcode = 'P0002';
  end if;

  update public.devices
     set revoked_at = now()
   where id = p_device_id
     and revoked_at is null;

  delete from private.device_secrets where device_id = p_device_id;
end;
$$;

comment on function public.revoke_device(uuid) is
  'Revokes one of the signed-in user''s devices and deletes its check-in secret.';

revoke all on function public.register_device(public.device_platform) from public, anon;
revoke all on function public.revoke_device(uuid) from public, anon;
grant execute on function public.register_device(public.device_platform) to authenticated, service_role;
grant execute on function public.revoke_device(uuid) to authenticated, service_role;
