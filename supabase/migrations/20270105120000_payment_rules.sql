-- Paid events: the rules that everything else asks. No client can call these. A payment is only changed by
-- somebody who holds the row of its event, so the last place goes to one person and two answers do not cross.

-- ---------------------------------------------------------------------------
-- Hosts and prices
-- ---------------------------------------------------------------------------

create function private.paid_allowed(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select c.allowed from private.paid_organiser_changes c
                    where c.user_id = p_user order by c.id desc limit 1), false)
$$;

-- Unlike private.runs_community, also when the team hid the community: who paid still has to be refunded.
create function private.is_host(p_user uuid, p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.events e
                   join public.community_roles r on r.community_id = e.community_id and r.user_id = p_user
                  where e.id = p_event_id)
$$;

-- Whether people may still be sent to the account of this person for this event.
create function private.may_collect(p_user uuid, p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user is not null and private.is_host(p_user, p_event_id)
     and private.paid_allowed(p_user) and private.is_verified(p_user)
$$;

create function private.terms_now(p_event_id uuid)
returns private.event_terms
language sql
stable
security definer
set search_path = ''
as $$
  select t from private.event_terms t where t.event_id = p_event_id and t.current
$$;

create function private.is_paid(p_event public.events)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.event_terms t where t.event_id = p_event.id and t.current)
$$;

-- Whether the event takes new paid places.
create function private.paid_taking(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select private.may_collect(t.set_by, p_event_id)
                     from private.event_terms t where t.event_id = p_event_id and t.current), false)
$$;

-- ---------------------------------------------------------------------------
-- People who are stopped
-- ---------------------------------------------------------------------------

-- The "Not received" answers that count against somebody: not one the host changed to "Received" later, and
-- not one from before the team lifted a stop.
create function private.refusals_of(p_user uuid)
returns setof private.payment_answers
language sql
stable
security definer
set search_path = ''
as $$
  select a.*
    from private.payment_answers a
    join private.payments p on p.id = a.payment_id
   where p.user_id = p_user and not a.received and p.state <> 'received'
     and a.answered_at > coalesce((select max(l.lifted_at) from private.paid_stop_lifts l where l.user_id = p_user), '-infinity')
$$;

create function private.paid_stopped(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) from private.refusals_of(p_user)) >= 2
$$;

-- ---------------------------------------------------------------------------
-- Time, and the end of a payment
-- ---------------------------------------------------------------------------

-- The long holds end at the start, and leave ten minutes at least.
create function private.long_until(p_event public.events, p_length interval)
returns timestamptz
language sql
volatile
set search_path = ''
as $$
  select greatest(least(clock_timestamp() + p_length, p_event.starts_at), clock_timestamp() + interval '10 minutes')
$$;

-- What the rule somebody accepted says about giving up the place now.
create function private.refund_by_rule(p_payment private.payments, p_event public.events, p_at timestamptz)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when case
      when p_at >= p_event.starts_at then false
      when p_payment.changed then true
      else case p_payment.refund_rule
        when 'until_start' then true
        when 'until_24h' then p_at <= p_event.starts_at - interval '24 hours'
        when 'until_48h' then p_at <= p_event.starts_at - interval '48 hours'
        else false end end
    then 'owed' else 'not_owed' end
$$;

-- What a payment becomes when its place goes. It writes nothing.
create function private.closed_payment(p_payment private.payments, p_event public.events, p_why text)
returns private.payments
language plpgsql
volatile
set search_path = ''
as $$
declare
  p private.payments := p_payment;
begin
  if p.place = 'gone' then
    return p;
  end if;
  p.place := 'gone';
  p.ended := p_why;
  p.ended_at := clock_timestamp();
  p.until := null;
  p.next_proof := null;
  if p.state = 'holding' then
    p.state := case p_why when 'lapsed' then 'lapsed' else 'released' end;
  elsif p.state = 'again' then
    -- The host said that it did not arrive, and that is where it stays.
    p.state := 'not_received';
  elsif p.state in ('sent', 'received') and p.refund is null then
    if p_why = 'event_cancelled' then
      p.refund := 'owed';
      p.refund_why := 'event_cancelled';
    elsif p_why in ('cancelled', 'removed') then
      p.refund := private.refund_by_rule(p, p_event, p.ended_at);
      p.refund_why := case when p.refund = 'owed' and p.changed then 'event_changed' else 'rule' end;
    end if;
  end if;
  return p;
end;
$$;

create function private.save_payment(p private.payments)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update private.payments x
     set terms_id = p.terms_id, until = p.until, extended = p.extended, state = p.state, place = p.place,
         ended = p.ended, ended_at = p.ended_at, changed = p.changed, proof = p.proof, proof_at = p.proof_at,
         old_proof = p.old_proof, next_proof = p.next_proof, refund = p.refund, refund_why = p.refund_why,
         refund_marked_at = p.refund_marked_at
   where x.id = p.id
$$;

-- ---------------------------------------------------------------------------
-- Notices. The words hold no price, name or number, and the title never says where the event is.
-- ---------------------------------------------------------------------------

create function private.tell_payer(p_payment private.payments, p_key text, p_title text, p_body text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_payment.user_id is not null then
    perform private.tell(p_payment.user_id, 'payment', p_title, p_body,
      jsonb_build_object('screen', 'payment', 'eventId', p_payment.event_id),
      p_key || ':' || p_payment.id || ':' || private.epoch(clock_timestamp()));
  end if;
end;
$$;

-- The organisers of the event, and with p_payee whoever set the details people paid to.
create function private.tell_hosts(p_event public.events, p_key text, p_title text, p_body text, p_payee uuid default null)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  select private.tell(h.user_id, 'organiser', p_title, p_body,
           jsonb_build_object('screen', 'eventPayments', 'communityId', p_event.community_id, 'eventId', p_event.id), p_key)
    from (select r.user_id from public.community_roles r where r.community_id = p_event.community_id
          union select p_payee where p_payee is not null) h
$$;

create function private.payment_title(p_event public.events)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private.shown_title(p_event, 'locked')
$$;

create function private.refusal_text(p_reason text, p_note text)
returns text
language sql
immutable
set search_path = ''
as $$
  select concat_ws(' ', case p_reason
           when 'nothing_arrived' then 'Nothing arrived.'
           when 'wrong_amount' then 'The amount is not right.'
           when 'cannot_read' then 'The picture cannot be read.'
           when 'other_account' then 'It went to another account.' end, nullif(btrim(p_note), ''))
$$;

-- ---------------------------------------------------------------------------
-- Holding a place, and its end
-- ---------------------------------------------------------------------------

-- The caller holds the event and knows that there is room, that the person may come and that the event takes
-- paid places. The payment first: a held place without one becomes a cancelled one (20270105170000).
create function private.hold_place(p_event public.events, p_user uuid, p_hold text, p_title text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  t private.event_terms := private.terms_now(p_event.id);
  p private.payments;
begin
  insert into private.payments (event_id, user_id, terms_id, rs, refund_rule, refund_text, hold, until)
  values (p_event.id, p_user, t.id, t.rs, t.refund_rule, t.refund_text, p_hold,
          case when p_hold = 'waitlist' then private.long_until(p_event, interval '12 hours')
               -- Taken while the event is on.
               when p_hold = 'walk_in' or (p_hold = 'tap' and clock_timestamp() >= private.event_opens_at(p_event))
                 then clock_timestamp() + interval '10 minutes'
               else private.long_until(p_event, interval '24 hours') end)
  returning * into p;
  insert into public.event_rsvps (event_id, user_id, status, updated_at)
  values (p_event.id, p_user, 'held', clock_timestamp())
  on conflict (event_id, user_id)
    do update set status = excluded.status, updated_at = excluded.updated_at, queued_at = null, walk_in_at = null;
  -- Who tapped has it in front of them.
  if p_hold not in ('tap', 'walk_in') then
    perform private.tell_payer(p, 'pay_hold',
      coalesce(p_title, 'A place is held for you at ' || private.payment_title(p_event)),
      'Pay the host and send a picture of the payment by ' || private.when_text(p.until) || ', or the place goes back.');
  end if;
end;
$$;

-- Ends a payment and gives it back as it is now. The caller changes the person's row in event_rsvps after it.
create function private.end_payment(p_id uuid, p_why text)
returns private.payments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  p private.payments;
  v_event public.events;
begin
  select x.* into p from private.payments x where x.id = p_id for update;
  if not found or p.place = 'gone' then
    return p;
  end if;
  select e.* into v_event from public.events e where e.id = p.event_id;
  p := private.closed_payment(p, v_event, p_why);
  perform private.save_payment(p);
  if p.refund = 'owed' and p_why in ('cancelled', 'removed') then
    perform private.tell_hosts(v_event, 'pay_refunds:' || p.id, 'Somebody is owed a refund for ' || private.payment_title(v_event),
      'They gave up their place. Refund them outside the app, then mark it on your list.',
      (select t.set_by from private.event_terms t where t.id = p.terms_id));
    if p_why = 'removed' then
      perform private.tell_payer(p, 'pay_refund', 'You are owed a refund for ' || private.payment_title(v_event),
        'The host has to refund you outside the app. Tell us if they do not.');
    end if;
  end if;
  return p;
end;
$$;

-- The places this person holds now, at any event, without a proof with the host.
create function private.unpaid_places(p_user uuid)
returns bigint
language sql
volatile
security definer
set search_path = ''
as $$
  select count(*) from private.payments p
   where p.user_id = p_user and p.place = 'held' and p.state in ('holding', 'again') and p.until > clock_timestamp()
$$;

-- For somebody who takes a place themselves. The caller holds the event.
create function private.require_may_hold(p_event_id uuid, p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if private.paid_stopped(p_user) then
    perform private.refuse_event('CF193', 'stopped', 'you cannot take places at paid events right now');
  end if;
  if (select count(*) from private.payments p
       where p.event_id = p_event_id and p.user_id = p_user and p.hold in ('tap', 'walk_in') and p.proof_at is null
         and p.ended in ('lapsed', 'cancelled')) >= 3 then
    perform private.refuse_event('CF192', 'hold_limit', 'a place was held for you three times without a payment');
  end if;
  if not private.paid_taking(p_event_id) then
    perform private.refuse_event('CF194', 'paused', 'this event takes no new paid places right now');
  end if;
end;
$$;

-- A place for somebody who tapped. Two taps at two events do not both become the third.
create function private.hold_tapped_place(p_event public.events, p_user uuid, p_hold text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('paid places ' || p_user::text, 0));
  if private.unpaid_places(p_user) >= 3 then
    perform private.refuse_event('CF198', 'too_many_held', 'you already hold three places to pay for');
  end if;
  perform private.hold_place(p_event, p_user, p_hold);
end;
$$;

create function private.open_payment(p_event_id uuid, p_user uuid)
returns private.payments
language sql
stable
security definer
set search_path = ''
as $$
  select p from private.payments p where p.event_id = p_event_id and p.user_id = p_user and p.place <> 'gone'
$$;

-- Everything time does to an event with a price. Every function that changes a place calls it first, and the
-- job every minute.
create function private.settle_paid_event(p_event_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_now timestamptz;
  v_event public.events;
  t private.event_terms;
  p private.payments;
  v_taking boolean;
  v_was text;
begin
  select e.* into v_event from public.events e where e.id = p_event_id for update;
  if not found or v_event.status <> 'confirmed' then
    return;
  end if;
  v_now := clock_timestamp();
  t := private.terms_now(p_event_id);
  v_taking := private.paid_taking(p_event_id);

  for p in select x.* from private.payments x
            where x.event_id = p_event_id and x.place = 'held' order by x.held_at, x.id for update loop
    v_was := p.state;
    if p.state in ('holding', 'again') and exists (
         select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = p.user_id) then
      -- Scanned in as a walk-in: they paid at the door.
      perform private.end_payment(p.id, 'walked_in');
      update public.event_rsvps r set status = 'cancelled', updated_at = clock_timestamp()
       where r.event_id = p_event_id and r.user_id = p.user_id;
    elsif p.state = 'sent' and v_now >= v_event.starts_at - interval '1 hour' then
      -- The host was silent. Nobody loses a place they sent a proof for because of that.
      p.place := 'going';
      perform private.save_payment(p);
      update public.event_rsvps r set status = 'going', updated_at = clock_timestamp(),
             walk_in_at = case when p.hold = 'walk_in' then clock_timestamp() end
       where r.event_id = p_event_id and r.user_id = p.user_id;
      if p.hold = 'walk_in' then
        perform private.tell_walk_in(v_event, p.user_id);
      end if;
      perform private.tell_payer(p, 'pay_answer', 'You are going to ' || private.payment_title(v_event),
        'The host has not answered about your payment yet, and your place is yours.');
    elsif p.state in ('holding', 'again') and v_now < v_event.starts_at and t.id is not null and not v_taking then
      -- Nobody is shown where to pay, so no time runs.
      if p.until < least(v_now + interval '23 hours', v_event.starts_at) then
        update private.payments x set until = private.long_until(v_event, interval '24 hours') where x.id = p.id;
      end if;
    elsif p.state = 'holding' and v_taking and p.terms_id <> t.id and not private.may_collect(
         (select o.set_by from private.event_terms o where o.id = p.terms_id), p_event_id) then
      -- Somebody else takes the payments now. The price and the rule stay as they were for this person.
      p.terms_id := t.id;
      p.until := private.long_until(v_event, interval '24 hours');
      perform private.save_payment(p);
      perform private.tell_payer(p, 'pay_hold', 'You can pay for your place at ' || private.payment_title(v_event),
        'Pay the host and send a picture of the payment by ' || private.when_text(p.until) || ', or the place goes back.');
    elsif p.state in ('holding', 'again') and p.until <= v_now then
      perform private.end_payment(p.id, case p.state when 'holding' then 'lapsed' else 'not_received' end);
      update public.event_rsvps r set status = 'cancelled', updated_at = clock_timestamp()
       where r.event_id = p_event_id and r.user_id = p.user_id;
      perform private.tell_payer(p, 'pay_lapsed', 'Your place at ' || private.payment_title(v_event) || ' went back',
        case v_was when 'holding' then 'The time to pay and send a picture ran out.'
                   else 'The time to send another picture ran out. If you paid, tell us from the payment page.' end);
    end if;
  end loop;
  perform private.move_up_waitlist(p_event_id);
end;
$$;

revoke all on function
  private.paid_allowed(uuid), private.is_host(uuid, uuid), private.may_collect(uuid, uuid), private.terms_now(uuid),
  private.is_paid(public.events), private.paid_taking(uuid), private.refusals_of(uuid), private.paid_stopped(uuid),
  private.long_until(public.events, interval),
  private.refund_by_rule(private.payments, public.events, timestamptz),
  private.closed_payment(private.payments, public.events, text), private.save_payment(private.payments),
  private.tell_payer(private.payments, text, text, text),
  private.tell_hosts(public.events, text, text, text, uuid), private.payment_title(public.events),
  private.refusal_text(text, text), private.hold_place(public.events, uuid, text, text),
  private.unpaid_places(uuid), private.require_may_hold(uuid, uuid),
  private.hold_tapped_place(public.events, uuid, text),
  private.end_payment(uuid, text), private.open_payment(uuid, uuid), private.settle_paid_event(uuid)
  from public, anon, authenticated;
