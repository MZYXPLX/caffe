-- Taking and giving up a place at an event with a price.
--
-- Replaced, otherwise as they were in 20261222180000, 20261230110000 and 20261230120000: places_left,
-- private.move_up_waitlist, rsvp_going, rsvp_cancel, private.give_up_places, answer_join_request,
-- private.event_item, private.event_button_kind, walk_in and my_events. A free event goes the way it did.

-- A held place is taken too, until its time runs out. A proof that waits for the host has no time.
create or replace function public.places_left(public.events)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    ($1).capacity - public.going_count($1) - (
      select count(*)::integer from public.event_attendance a
       where a.event_id = ($1).id
         and not exists (
           select 1 from public.event_rsvps r
            where r.event_id = a.event_id and r.user_id = a.user_id and r.status = 'going'
         )
    ) - (
      select count(*)::integer from private.payments p
       where p.event_id = ($1).id and p.place = 'held' and (p.until is null or p.until > now())
         -- Somebody scanned in is counted above.
         and not exists (select 1 from public.event_attendance a where a.event_id = p.event_id and a.user_id = p.user_id)
    ), 0)
$$;

create or replace function private.move_up_waitlist(p_event_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
  v_taking boolean;
  v_next uuid;
begin
  select e.* into v_event from public.events e where e.id = p_event_id;
  if not found or v_event.status <> 'confirmed' or clock_timestamp() >= v_event.starts_at then
    return;
  end if;
  if not private.is_paid(v_event) then
    update public.event_rsvps r
       set status = 'going', queued_at = null, updated_at = clock_timestamp()
      from (
        select w.user_id from public.event_rsvps w
         where w.event_id = p_event_id and w.status = 'waitlist'
           -- Somebody who may not hold a place any more is passed.
           and private.may_attend(w.user_id, v_event)
         order by w.queued_at, w.user_id
         limit public.places_left(v_event)
      ) n
     where r.event_id = p_event_id and r.user_id = n.user_id;
    return;
  end if;

  -- With a price a free place is held for the first who waits. While the event takes no payments they wait on.
  v_taking := private.paid_taking(p_event_id);
  for v_next in select w.user_id from public.event_rsvps w
            where w.event_id = p_event_id and w.status = 'waitlist' order by w.queued_at, w.user_id loop
    exit when public.places_left(v_event) = 0;
    continue when not private.may_attend(v_next, v_event);
    if private.is_host(v_next, p_event_id) then
      update public.event_rsvps x set status = 'going', queued_at = null, updated_at = clock_timestamp()
       where x.event_id = p_event_id and x.user_id = v_next;
      continue;
    end if;
    continue when not v_taking or private.paid_stopped(v_next) or private.unpaid_places(v_next) >= 3;
    -- Somebody whose account is changing at this moment has their turn a minute later.
    perform 1 from public.users u where u.id = v_next for key share skip locked;
    continue when not found;
    perform private.hold_place(v_event, v_next, 'waitlist');
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- What a payment looks like
-- ---------------------------------------------------------------------------

create function private.price_of(p_event public.events)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('rs', t.rs, 'refund_rule', t.refund_rule, 'refund_text', t.refund_text,
                            'taking', private.paid_taking(p_event.id))
    from private.event_terms t where t.event_id = p_event.id and t.current
$$;

-- The one this person has now, or had last. One that ended because the event became free is no payment.
create function private.last_payment(p_event_id uuid, p_user uuid)
returns private.payments
language sql
stable
security definer
set search_path = ''
as $$
  select p from private.payments p
   where p.event_id = p_event_id and p.user_id = p_user and p.ended is distinct from 'free'
   order by p.place <> 'gone' desc, p.held_at desc, p.id limit 1
$$;

create function private.payment_short(p_event_id uuid, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when (x.p).id is not null then jsonb_build_object('id', (x.p).id, 'state', (x.p).state, 'place', (x.p).place,
                'until', (x.p).until, 'now', clock_timestamp(), 'rs', (x.p).rs) end
    from (select private.last_payment(p_event_id, p_user) as p) x
$$;

create function private.refund_of(p private.payments)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case when p.refund is not null then
    jsonb_build_object('state', p.refund, 'why', p.refund_why, 'marked_at', p.refund_marked_at) end
$$;

create or replace function private.event_item(p_event public.events, p_user uuid, p_access text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'id', p_event.id,
           'title', private.shown_title(p_event, p_access),
           'verify', p_access is distinct from 'full',
           'status', private.event_state(p_event),
           'community', jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind, 'mark', m.mark),
           'day', private.lahore_date(p_event.starts_at),
           'area', private.shown_area(p_event, p_access),
           'mine', private.my_place(p_event, p_user))
         || case when p_access = 'full' then jsonb_build_object(
           'starts_at', p_event.starts_at,
           'ends_at', p_event.ends_at,
           'cafe', jsonb_build_object('id', c.id, 'brand_id', c.brand_id, 'name', c.name,
             'short_name', coalesce(c.short_name, c.name), 'area', c.area, 'city', c.city,
             'building', c.building, 'paint', c.paint),
           'going', public.going_count(p_event),
           'capacity', p_event.capacity,
           'places_left', public.places_left(p_event),
           'audience', p_event.audience,
           'approval', p_event.approval,
           'perk', public.perk(p_event),
           'walk_ins', p_event.walk_ins,
           'walk_in_open', private.walk_in_open(p_event),
           -- The host café's staff see an event before they are verified, and then without its price.
           'price', case when private.is_verified(p_user) or private.is_host(p_user, p_event.id)
             then private.price_of(p_event) end,
           'payment', private.payment_short(p_event.id, p_user)) else '{}'::jsonb end
    from public.communities m
    join public.cafes c on c.id = p_event.cafe_id
   where m.id = p_event.community_id
$$;

create or replace function private.event_button_kind(p_event public.events, p_user uuid, p_access text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_state public.event_status := private.event_state(p_event);
  v_mine jsonb := private.my_place(p_event, p_user);
  v_started boolean := p_event.starts_at <= now();
  v_left integer := public.places_left(p_event);
  p private.payments;
begin
  if v_state = 'cancelled' then
    return '{"kind": "cancelled"}';
  elsif v_state <> 'confirmed' then
    return null;
  elsif p_access is distinct from 'full' or not private.is_verified(p_user) then
    return '{"kind": "verify"}';
  elsif not private.may_attend(p_user, p_event)
     or exists (select 1 from public.event_attendance a where a.event_id = p_event.id and a.user_id = p_user) then
    -- A man who organises an event for women, or somebody who is in already.
    return null;
  elsif (v_mine ->> 'walk_in')::boolean then
    return '{"kind": "walkedIn"}';
  elsif v_mine ->> 'status' = 'going' then
    return case when not v_started then '{"kind": "youAreGoing"}'::jsonb end;
  elsif v_mine ->> 'status' = 'held' then
    p := private.open_payment(p_event.id, p_user);
    if p.state = 'sent' then
      return '{"kind": "paymentSent"}';
    elsif p.until > now() then
      return jsonb_build_object('kind', 'pay', 'until', p.until, 'now', clock_timestamp());
    end if;
    -- The time ran out, and the job of every minute has not seen it yet.
    v_mine := '{"status": "none"}';
  end if;
  if private.walk_in_open(p_event) and v_left > 0 and v_mine ->> 'status' <> 'declined' then
    return jsonb_build_object('kind', 'walkIn', 'places_left', v_left);
  elsif v_started then
    return null;
  end if;
  return case
    when v_mine ->> 'status' = 'waitlist' then
      jsonb_build_object('kind', 'onWaitlist', 'position', (v_mine ->> 'position')::integer)
    when v_mine ->> 'status' = 'pending' then jsonb_build_object('kind', 'requestSent')
    when p_event.approval then jsonb_build_object('kind', 'request')
    when v_left > 0 then jsonb_build_object('kind', 'going', 'places_left', v_left)
    else jsonb_build_object('kind', 'joinWaitlist') end;
end;
$$;

-- What the person has a place at, pays for, waits for or asked to join.
create or replace function public.my_events()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  return coalesce((
    select jsonb_agg(private.event_item(e, v_user, a.access) order by e.starts_at, e.id)
      from public.event_rsvps r
      join public.events e on e.id = r.event_id
      cross join lateral (select private.event_access(v_user, e) as access) a
     where r.user_id = v_user and r.status in ('going', 'held', 'waitlist', 'pending')
       and e.status = 'confirmed' and e.ends_at > now()
       and a.access <> 'none'
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- A person's place
-- ---------------------------------------------------------------------------

create or replace function public.rsvp_going(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
  v_status public.rsvp_status;
  v_pays boolean;
begin
  v_event := private.lock_event_before_start(p_event_id);
  if v_event.status <> 'confirmed' then
    perform private.refuse_event('CF011', 'not_open', 'this event is not open');
  end if;
  perform private.require_may_attend(v_user, v_event);
  -- Organisers do not pay at their own events.
  v_pays := private.is_paid(v_event) and not private.is_host(v_user, p_event_id);
  if private.is_paid(v_event) then
    perform private.settle_paid_event(p_event_id);
  end if;

  select r.status into v_status
    from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user;
  if v_status = 'declined' then
    perform private.refuse_event('CF015', 'declined', 'the organisers could not give you a place');
  end if;

  if v_status is null or v_status = 'cancelled' then
    if v_pays then
      perform private.require_may_hold(p_event_id, v_user);
    end if;
    -- Nobody passes the people already waiting.
    perform private.move_up_waitlist(p_event_id);
    if v_event.approval then
      v_status := 'pending';
    elsif public.places_left(v_event) > 0 then
      v_status := case when v_pays then 'held' else 'going' end;
    else
      v_status := 'waitlist';
    end if;
    if v_status = 'held' then
      perform private.hold_tapped_place(v_event, v_user, 'tap');
    else
      -- The time after the lock, so the order people joined is the order they got their places.
      insert into public.event_rsvps (event_id, user_id, status, updated_at, queued_at)
      values (p_event_id, v_user, v_status, clock_timestamp(),
              case when v_status = 'waitlist' then clock_timestamp() end)
      on conflict (event_id, user_id)
        do update set status = excluded.status, updated_at = excluded.updated_at,
                      queued_at = excluded.queued_at, walk_in_at = null;
    end if;
  end if;

  return private.rsvp_answer(v_event, v_user)
    || case when v_status = 'held' then jsonb_build_object('payment', private.payment_short(p_event_id, v_user))
            else '{}'::jsonb end;
end;
$$;

-- From 30 minutes before the start to the end, while there is room. The event is locked, as in rsvp_going and
-- staff_record_visit, so the last place goes to one person. Free: tap and you are in. With a price: the place is
-- held for ten minutes, and theirs once the proof is there.
-- Once they have the place: at a free event at the tap, with a price when their proof is there.
create function private.tell_walk_in(p_event public.events, p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  -- The organisers hear it even from somebody they blocked, without saying who.
  perform private.tell(r.user_id, 'walk_in',
    case when private.kept_apart(r.user_id, p_user) then 'Someone' else private.first_name(p_user) end || ' is walking in',
    private.shown_title(p_event, private.event_access(r.user_id, p_event)) || '.',
    jsonb_build_object('screen', 'event', 'eventId', p_event.id,
      'picture', private.profile_picture(r.user_id, p_user)),
    'walk_in:' || p_event.id || ':' || md5(p_event.id::text || p_user::text))
    from public.community_roles r
   where r.community_id = p_event.community_id and r.user_id <> p_user;
end;
$$;

create or replace function public.walk_in(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
  v_status public.rsvp_status;
  v_paid boolean;
  v_pays boolean;
  v_in boolean;
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to walk in');
  end if;
  perform 1 from public.users u where u.id = v_user for key share;
  v_event := private.lock_event_run(p_event_id, false);
  if private.event_access(v_user, v_event) = 'none' then
    perform private.refuse_event('P0002', 'not_found', 'no such event');
  end if;
  if v_event.status <> 'confirmed' then
    perform private.refuse_event('CF011', 'not_open', 'this event is not open');
  end if;
  perform private.require_may_attend(v_user, v_event);
  v_paid := private.is_paid(v_event);
  v_pays := v_paid and not private.is_host(v_user, p_event_id);
  if v_paid then
    perform private.settle_paid_event(p_event_id);
  end if;

  select r.status into v_status from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user;
  if v_status = 'declined' then
    perform private.refuse_event('CF015', 'declined', 'the organisers could not give you a place');
  end if;
  if v_status is null or v_status not in ('going', 'held') then
    if not v_event.walk_ins then
      perform private.refuse_event('CF170', 'no_walk_ins', 'this event takes no walk-ins');
    end if;
    if clock_timestamp() < private.event_opens_at(v_event) or clock_timestamp() > v_event.ends_at then
      perform private.refuse_event('CF171', 'not_on', 'walk-ins open 30 minutes before the start');
    end if;
    -- Nobody passes the people already waiting. It may be this person's turn.
    perform private.move_up_waitlist(p_event_id);
    select r.status into v_status from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user;
  end if;

  if v_status is null or v_status not in ('going', 'held') then
    v_in := exists (select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = v_user);
    if public.places_left(v_event) = 0 and not v_in then
      perform private.refuse_event('CF013', 'full', 'this event is full');
    end if;
    -- With a price: ten minutes to pay and send the proof. Who was scanned in already paid at the door.
    if v_pays and not v_in then
      perform private.require_may_hold(p_event_id, v_user);
      perform private.hold_tapped_place(v_event, v_user, 'walk_in');
      v_status := 'held';
    else
      insert into public.event_rsvps (event_id, user_id, status, updated_at, walk_in_at)
      values (p_event_id, v_user, 'going', clock_timestamp(), clock_timestamp())
      on conflict (event_id, user_id)
        do update set status = excluded.status, updated_at = excluded.updated_at, queued_at = null,
                      walk_in_at = excluded.walk_in_at;
      perform private.tell_walk_in(v_event, v_user);
    end if;
  end if;

  return private.rsvp_answer(v_event, v_user) || jsonb_build_object('walk_in', exists (
    select 1 from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user and r.walk_in_at is not null))
    || case when v_status = 'held' then jsonb_build_object('payment', private.payment_short(p_event_id, v_user))
            else '{}'::jsonb end;
end;
$$;

-- Before the start as ever. A walk-in place, held or not, can also be given back while the event is on, until
-- the scan.
create or replace function public.rsvp_cancel(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
  v_mine public.event_rsvps;
  p private.payments;
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to answer an event');
  end if;
  v_event := private.lock_event_run(p_event_id, false);
  select r.* into v_mine from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user;
  if private.event_access(v_user, v_event) = 'none'
     and (v_mine.status is null or v_mine.status not in ('going', 'held', 'waitlist', 'pending')) then
    perform private.refuse_event('P0002', 'not_found', 'no such event');
  end if;
  if clock_timestamp() >= v_event.starts_at and (
       (v_mine.walk_in_at is null and v_mine.status is distinct from 'held') or clock_timestamp() > v_event.ends_at
       or exists (select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = v_user)) then
    perform private.refuse_event('CF012', 'started', 'this event has started');
  end if;
  if v_mine.status is null or v_mine.status = 'declined' then
    perform private.refuse_event('CF014', 'not_going', 'you are not going to this event');
  end if;

  if v_mine.status <> 'cancelled' then
    p := private.open_payment(p_event_id, v_user);
    if p.id is not null then
      p := private.end_payment(p.id, 'cancelled');
    end if;
    update public.event_rsvps r
       set status = 'cancelled', queued_at = null, walk_in_at = null, updated_at = clock_timestamp()
     where r.event_id = p_event_id and r.user_id = v_user;
    perform private.move_up_waitlist(p_event_id);
  else
    -- A second tap reads the same answer.
    p := private.last_payment(p_event_id, v_user);
  end if;

  return private.rsvp_answer(v_event, v_user)
    || case when p.id is not null then jsonb_build_object('refund', private.refund_of(p)) else '{}'::jsonb end;
end;
$$;

-- Somebody who may not come any more: every place, spot and request at events that are not over, or only
-- those at events for women. Who was scanned in stays in. The caller holds the person's row.
create or replace function private.give_up_places(p_user uuid, p_women_only boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_payment uuid;
  r record;
begin
  for r in
    select e.id from public.events e
     where e.ends_at > now() and (not p_women_only or e.audience = 'women')
       and exists (select 1 from public.event_rsvps x where x.event_id = e.id and x.user_id = p_user
                      and x.status in ('going', 'held', 'waitlist', 'pending'))
       and not exists (select 1 from public.event_attendance a where a.event_id = e.id and a.user_id = p_user)
     order by e.id for update of e
  loop
    v_payment := (private.open_payment(r.id, p_user)).id;
    if v_payment is not null then
      perform private.end_payment(v_payment, 'removed');
    end if;
    update public.event_rsvps x
       set status = 'cancelled', queued_at = null, walk_in_at = null, updated_at = clock_timestamp()
     where x.event_id = r.id and x.user_id = p_user and x.status in ('going', 'held', 'waitlist', 'pending');
    perform private.move_up_waitlist(r.id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- A yes at an event with a price is a place for 24 hours, to pay.
create or replace function public.answer_join_request(p_event_id uuid, p_user_id uuid, p_answer text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_was public.rsvp_status;
  v_now public.rsvp_status;
  v_pays boolean;
begin
  perform 1 from public.users u where u.id = p_user_id for key share;
  v_event := private.lock_event_as_organiser(p_event_id, false);
  v_pays := private.is_paid(v_event) and not private.is_host(p_user_id, p_event_id);
  if p_answer = 'approve' then v_now := case when v_pays then 'held' else 'going' end;
  elsif p_answer = 'waitlist' then v_now := 'waitlist';
  elsif p_answer = 'decline' then v_now := 'declined';
  else perform private.refuse_event('22023', 'answer', 'answer is approve, waitlist or decline');
  end if;
  if v_event.status <> 'confirmed' then
    perform private.refuse_event('CF011', 'not_open', 'this event is not open');
  end if;
  if clock_timestamp() >= v_event.starts_at then
    perform private.refuse_event('CF012', 'started', 'this event has started');
  end if;
  if private.is_paid(v_event) then
    perform private.settle_paid_event(p_event_id);
  end if;

  select r.status into v_was
    from public.event_rsvps r where r.event_id = p_event_id and r.user_id = p_user_id;
  -- Already answered this way, and perhaps moved up or paid since.
  if v_was = v_now or (v_now in ('waitlist', 'held') and v_was in ('going', 'held')) then
    return private.rsvp_answer(v_event, p_user_id);
  end if;
  -- A no can always be said; a place only goes to somebody who may come.
  if v_was is distinct from 'pending' or (v_now <> 'declined' and (not private.may_attend(p_user_id, v_event)
       or (v_pays and private.paid_stopped(p_user_id)))) then
    perform private.refuse_event('CF018', 'no_request', 'this person is not asking to join');
  end if;

  perform private.move_up_waitlist(p_event_id);
  if v_now in ('going', 'held') and public.places_left(v_event) = 0 then
    perform private.refuse_event('CF013', 'full', 'this event is full');
  end if;
  if v_now = 'held' then
    if not private.paid_taking(p_event_id) then
      perform private.refuse_event('CF194', 'paused', 'this event takes no new paid places right now');
    end if;
    perform private.hold_place(v_event, p_user_id, 'early');
  else
    update public.event_rsvps r
       set status = v_now, updated_at = clock_timestamp(),
           queued_at = case when v_now = 'waitlist' then clock_timestamp() end
     where r.event_id = p_event_id and r.user_id = p_user_id;
  end if;
  perform private.move_up_waitlist(p_event_id);
  return private.rsvp_answer(v_event, p_user_id);
end;
$$;

revoke all on function
  private.price_of(public.events), private.last_payment(uuid, uuid), private.payment_short(uuid, uuid),
  private.refund_of(private.payments), private.tell_walk_in(public.events, uuid)
  from public, anon, authenticated;
