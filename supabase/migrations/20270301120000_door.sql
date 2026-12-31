-- The door (piece 5b, docs/contracts/door.md): a host scans tickets, marks guests by hand and sees who came. One transaction
-- for a scan, with the event locked, so that two hosts at one moment get "in" and "used".
--
-- New refusals:
--   42501  not_host        not a host of this event: the same words for every event, code and key
--   CF252  marks_closed    more than 24 hours after the end
--   CF253  scanned         a scan is not taken back by hand
--   CF254  no_place        nobody with a place has this key

-- For the key a host gets for a guest (private.door_key). In the vault: a loader that empties the tables leaves it.
do $$
begin
  if not exists (select 1 from vault.secrets s where s.name = 'event_door_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'event_door_key',
      'Makes the keys that stand for guests in the list of a host. A new one only makes open lists load again.');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Who may, and when
-- ---------------------------------------------------------------------------
create function private.door_event(p_event_id uuid)
returns public.events
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  select e.* into v_event from public.events e where e.id = p_event_id;
  if v_event.id is null or not private.runs_community(v_event.community_id) then
    perform private.refuse_event('42501', 'not_host', 'only the hosts of this event can do this');
  end if;
  perform private.require_verified((select auth.uid()));
  return v_event;
end;
$$;

-- p_marks: by hand, which goes on for 24 hours after the end.
create function private.require_door(p_event public.events, p_marks boolean)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_event.status not in ('confirmed', 'done') then
    perform private.refuse_event('CF251', 'cancelled', 'this event is cancelled');
  elsif clock_timestamp() < private.event_opens_at(p_event) then
    perform private.refuse_event('CF251', 'not_yet', 'the door opens 30 minutes before the start');
  elsif p_marks and clock_timestamp() > private.marks_until(p_event) then
    perform private.refuse_event('CF252', 'marks_closed', 'guests can be marked until 24 hours after the end');
  elsif not p_marks and clock_timestamp() > p_event.ends_at then
    perform private.refuse_event('CF251', 'over', 'this event is over');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. What a host learns about a guest
-- ---------------------------------------------------------------------------
-- Null: "Guest with a ticket". One of the two blocked the other, or the account is gone. The two look the same.
create function private.door_guest(p_host uuid, p_guest uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.blocked_between(p_host, p_guest) or not private.is_person(p_guest) then
    return null;
  end if;
  return jsonb_build_object('name', private.customer_name(p_guest), 'picture', private.profile_picture(p_host, p_guest));
end;
$$;

-- What stands for a guest in the list of one host. No user id, not the same for two hosts, and another one from the moment
-- one of the two blocks the other: the name the phone had with the old one is not found again.
create function private.door_key(p_event_id uuid, p_host uuid, p_guest uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return (select substr(encode(extensions.hmac(concat_ws(':', p_event_id, p_host, p_guest, private.blocked_between(p_host, p_guest)),
                                               k.decrypted_secret, 'sha256'), 'hex'), 1, 32)::uuid
            from vault.decrypted_secrets k where k.name = 'event_door_key');
end;
$$;

-- The guest's own phone: the ticket of this event changed, and no more than that.
create function private.ticket_ping(p_user uuid, p_event_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.is_banned(p_user) and current_setting('commotion.tell_nobody', true) is distinct from 'on' then
    perform private.chat_line(p_user, jsonb_build_object('what', 'ticket', 'event_id', p_event_id));
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. The scan
-- ---------------------------------------------------------------------------
create function private.scan_in(p_event public.events, p_host uuid, p_guest uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_guest constant jsonb := private.door_guest(p_host, p_guest);
  p private.payments;
begin
  if v_guest is not null then
    p := private.open_payment(p_event.id, p_guest);
  end if;
  return jsonb_build_object('status', 'in', 'guest', v_guest,
    -- Of "Guest with a ticket" the payment would tell the name.
    'payment', case when p.id is not null and p.state <> 'received' then jsonb_build_object('id', p.id) end)
    || private.door_count(p_event);
end;
$$;

create function public.scan_ticket(p_event_id uuid, p_code text, p_try uuid, p_let_in boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_no constant jsonb := '{"status": "out_of_date"}';
  v_host constant uuid := private.require_signed_in();
  v_event public.events := private.door_event(p_event_id);
  t private.event_tickets;
  a public.event_attendance;
  v_status public.rsvp_status;
  v_room boolean;
begin
  if p_try is null then
    perform private.refuse_event('22023', 'try', 'a scan needs an id of its own');
  end if;
  select x.* into t from private.event_tickets x where x.code_hash = private.secret_digest(btrim(p_code));
  -- The people first, then the event, as whoever takes a place or deletes their account does.
  perform 1 from public.users u where u.id in (v_host, t.user_id) order by u.id for key share;
  v_event := private.lock_event_run(p_event_id, false);
  v_event := private.door_event(p_event_id);

  -- An answer that got lost is asked for again.
  select x.* into a from public.event_attendance x where x.event_id = p_event_id and x.try_id = p_try and x.set_by = v_host;
  if found and v_event.status in ('confirmed', 'done') and clock_timestamp() <= private.marks_until(v_event) then
    return private.scan_in(v_event, v_host, a.user_id);
  end if;
  perform private.require_door(v_event, false);

  -- Read again: the account can have gone while this waited, and its codes with it.
  select x.* into t from private.event_tickets x where x.code_hash = t.code_hash and x.expires_at > clock_timestamp();
  if not found then
    return c_no;
  elsif t.event_id <> p_event_id then
    -- Which one, and whose, is not said.
    return case when exists (select 1 from public.event_rsvps r where r.event_id = t.event_id and r.user_id = t.user_id and r.status = 'going')
      then '{"status": "other_event"}'::jsonb else c_no end;
  end if;

  select x.* into a from public.event_attendance x where x.event_id = p_event_id and x.user_id = t.user_id;
  if found then
    return jsonb_build_object('status', 'used', 'at', a.created_at) || private.door_count(v_event);
  elsif not private.may_attend(t.user_id, v_event) or private.is_host(t.user_id, p_event_id) or private.is_banned(t.user_id) then
    return c_no;
  end if;

  if private.place_is_due(v_event, t.user_id) then
    perform private.settle_paid_event(p_event_id);
  end if;
  select r.status into v_status from public.event_rsvps r where r.event_id = p_event_id and r.user_id = t.user_id;
  if v_status = 'cancelled' then
    v_room := not private.is_paid(v_event) and public.places_left(v_event) > 0;
    if not (v_room and coalesce(p_let_in, false)) then
      return jsonb_build_object('status', 'gave_up', 'can_let_in', v_room);
    end if;
    update public.event_rsvps r set status = 'going', queued_at = null, walk_in_at = null, updated_at = clock_timestamp()
     where r.event_id = p_event_id and r.user_id = t.user_id;
  elsif v_status is distinct from 'going' then
    return c_no;
  end if;

  insert into public.event_attendance (event_id, user_id, how, set_by, try_id, created_at)
  values (p_event_id, t.user_id, 'scan', v_host, p_try, clock_timestamp());
  perform private.ticket_ping(t.user_id, p_event_id);
  return private.scan_in(v_event, v_host, t.user_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. The list, the count and the marks
-- ---------------------------------------------------------------------------
create function public.event_door(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_host constant uuid := private.require_signed_in();
  v_event constant public.events := private.door_event(p_event_id);
begin
  return jsonb_build_object('event', private.event_item(v_event, v_host, 'full'),
      'opens_at', private.event_opens_at(v_event), 'marks_until', private.marks_until(v_event), 'now', clock_timestamp(),
      'people', case when v_event.status in ('confirmed', 'done')
                       and clock_timestamp() between private.event_opens_at(v_event) and private.marks_until(v_event) then (
        select coalesce(jsonb_agg(jsonb_build_object('key', g.key, 'name', g.who ->> 'name', 'picture', g.who ->> 'picture', 'how', g.how, 'at', g.at)
                 order by g.at nulls first, g.who ->> 'name' nulls last, g.key), '[]'::jsonb)
          from (select d.how, d.at, private.door_guest(v_host, d.user_id) as who, private.door_key(p_event_id, v_host, d.user_id) as key
                  from private.door_guests(v_event) d) g) else '[]'::jsonb end)
    || private.door_count(v_event);
end;
$$;

create function public.event_door_count(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_signed_in();
  return private.door_count(private.door_event(p_event_id));
end;
$$;

create function public.mark_guest(p_event_id uuid, p_key uuid, p_came boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_host constant uuid := private.require_signed_in();
  v_event public.events := private.door_event(p_event_id);
  v_guest uuid;
  a public.event_attendance;
begin
  if p_came is null then
    perform private.refuse_event('22023', 'came', 'say whether the guest came');
  end if;
  perform private.require_door(v_event, true);
  select d.user_id into v_guest from private.door_guests(v_event) d where private.door_key(p_event_id, v_host, d.user_id) = p_key;
  perform 1 from public.users u where u.id in (v_host, v_guest) order by u.id for key share;
  v_event := private.lock_event_run(p_event_id, false);
  v_event := private.door_event(p_event_id);
  perform private.require_door(v_event, true);
  select d.user_id into v_guest from private.door_guests(v_event) d where private.door_key(p_event_id, v_host, d.user_id) = p_key;
  if v_guest is null then
    perform private.refuse_event('CF254', 'no_place', 'this guest has no place any more');
  end if;

  select x.* into a from public.event_attendance x where x.event_id = p_event_id and x.user_id = v_guest;
  if p_came and a.user_id is null then
    insert into public.event_attendance (event_id, user_id, how, set_by, created_at)
    values (p_event_id, v_guest, 'hand', v_host, clock_timestamp())
    returning * into a;
    perform private.ticket_ping(v_guest, p_event_id);
  elsif not p_came and a.how = 'scan' then
    perform private.refuse_event('CF253', 'scanned', 'this guest was scanned');
  elsif not p_came and a.user_id is not null then
    delete from public.event_attendance x where x.event_id = p_event_id and x.user_id = v_guest;
    a := null;
    perform private.ticket_ping(v_guest, p_event_id);
  end if;
  return jsonb_build_object('how', a.how, 'at', a.created_at) || private.door_count(v_event);
end;
$$;

revoke all on function private.door_event(uuid), private.require_door(public.events, boolean), private.door_guest(uuid, uuid),
  private.door_key(uuid, uuid, uuid), private.ticket_ping(uuid, uuid), private.scan_in(public.events, uuid, uuid),
  public.scan_ticket(uuid, text, uuid, boolean), public.event_door(uuid), public.event_door_count(uuid), public.mark_guest(uuid, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.scan_ticket(uuid, text, uuid, boolean), public.event_door(uuid), public.event_door_count(uuid),
  public.mark_guest(uuid, uuid, boolean) to authenticated;
