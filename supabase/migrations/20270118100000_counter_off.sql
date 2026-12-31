-- Turning counter mode off on the counter phone itself (docs/LAUNCH-FLOWS.md, flow 23). Until now only
-- the owner's own phone could, in Manage café, so an owner with one phone had no way back.
--
--   counter_turn_off(counter_secret, staff_id, pin), one row, like counter_unlock's
--     ok          the phone is no longer a counter, as after revoke_counter_device
--     wrong_pin   attempts_left before a 5 minute lock
--     locked      locked_until says when they can try again
--     no_pin      the Commotion team has not set a PIN for them yet
--     not_owner   a barista. Their PIN is not looked at, so this says nothing about it
--   Errors: CF001 not a counter, or not any more; CF002 not on this café's current staff.
--
-- The PIN goes through counter_unlock itself. Wrong ones count with those at the start of a shift, for
-- that person and for the phone, so this is no way around either limit. The right one opens a shift,
-- which ends with the phone in the same transaction.
create function public.counter_turn_off(p_counter_secret text, p_staff_id uuid, p_pin text)
returns table (
  status text,
  locked_until timestamptz,
  attempts_left integer
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_device public.counter_devices;
  v_staff public.cafe_staff;
  v_pin record;
begin
  v_device := private.counter_device_for(p_counter_secret);

  -- Held to the end, so that nobody stops being an owner between this and their PIN.
  select s.* into v_staff
    from public.cafe_staff s
   where s.id = p_staff_id and s.cafe_id = v_device.cafe_id and s.removed_at is null
     for share;
  if not found then
    raise exception 'not on this café''s staff' using errcode = 'CF002';
  end if;
  if v_staff.role <> 'owner' then
    return query select 'not_owner'::text, null::timestamptz, null::integer;
    return;
  end if;

  select u.status, u.locked_until, u.attempts_left into v_pin
    from public.counter_unlock(p_counter_secret, p_staff_id, p_pin) u;

  if v_pin.status = 'ok' then
    -- The same three steps as revoke_counter_device.
    update public.counter_devices d
       set revoked_at = coalesce(d.revoked_at, now()),
           revoked_by = coalesce(d.revoked_by, v_staff.user_id)
     where d.id = v_device.id;
    delete from private.counter_device_secrets k where k.counter_device_id = v_device.id;
    update private.staff_shifts sh
       set ended_at = greatest(sh.started_at, least(now(), sh.expires_at))
     where sh.counter_device_id = v_device.id
       and sh.ended_at is null;
  end if;

  return query select v_pin.status::text, v_pin.locked_until::timestamptz, v_pin.attempts_left::integer;
end;
$$;

revoke all on function public.counter_turn_off(text, uuid, text) from public, anon, authenticated;
grant execute on function public.counter_turn_off(text, uuid, text) to anon, authenticated, service_role;
