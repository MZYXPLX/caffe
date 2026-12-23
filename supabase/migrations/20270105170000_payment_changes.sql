-- What a change somewhere else does to a payment: an event that is cancelled or moves, a person who is banned,
-- deleted or walks in, a host who deletes their account. And the job of every minute.

-- ---------------------------------------------------------------------------
-- The event
-- ---------------------------------------------------------------------------

-- However it is cancelled or moved: by an organiser, by the café that accepts a change, or by the team that
-- hides the community. Only held rows of event_rsvps change here: private.tell_events reads who was going.
create function private.event_changed_payments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p private.payments;
  v_owed integer := 0;
  v_title text := private.payment_title(new);
begin
  if new.status = 'cancelled' then
    for p in select x.* from private.payments x where x.event_id = new.id and x.place <> 'gone' order by x.held_at, x.id for update loop
      p := private.closed_payment(p, new, 'event_cancelled');
      perform private.save_payment(p);
      -- After the payment: event_rsvps_paid ends one that is still open, and would tell everybody twice.
      update public.event_rsvps r set status = 'cancelled', updated_at = clock_timestamp()
       where r.event_id = new.id and r.user_id = p.user_id and r.status = 'held';
      if p.refund = 'owed' then
        v_owed := v_owed + 1;
        perform private.tell_payer(p, 'pay_refund', 'You are owed a refund for ' || v_title,
          'The event was cancelled. The host has to refund you outside the app. Tell us if they do not.');
      else
        perform private.tell_payer(p, 'pay_refund', v_title || ' is cancelled', 'Do not pay for it any more.');
      end if;
    end loop;
    if v_owed > 0 then
      perform private.tell_hosts(new, 'pay_refunds:' || new.id,
        case v_owed when 1 then '1 person is' else v_owed || ' people are' end || ' owed a refund for ' || v_title,
        'Refund them outside the app, then mark each one on your list.',
        (select t.set_by from private.event_terms t where t.event_id = new.id and t.current));
    end if;
  else
    update private.payments x
       set changed = true,
           until = case when x.until is not null then
             greatest(least(x.until, new.starts_at), least(x.until, clock_timestamp() + interval '10 minutes')) end
     where x.event_id = new.id and x.place <> 'gone';
    for p in select x.* from private.payments x where x.event_id = new.id and x.place <> 'gone' order by x.held_at, x.id loop
      perform private.tell_payer(p, 'pay_changed', v_title || ' has moved',
        'If you paid and cannot come any more, cancel before the start and the host owes you a refund.');
    end loop;
  end if;
  return null;
end;
$$;
create trigger events_changed_payments_cancel
  after update of status on public.events
  for each row when (old.status = 'confirmed' and new.status = 'cancelled')
  execute function private.event_changed_payments();
create trigger events_changed_payments_move
  after update of cafe_id, starts_at, ends_at on public.events
  for each row when (old.status = 'confirmed' and new.status = 'confirmed'
    and (old.cafe_id, old.starts_at, old.ends_at) is distinct from (new.cafe_id, new.starts_at, new.ends_at))
  execute function private.event_changed_payments();

-- ---------------------------------------------------------------------------
-- The person's place
-- ---------------------------------------------------------------------------

-- A held place stands on an open payment. One that comes back with a restored account has none any more.
create function private.held_needs_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (private.open_payment(new.event_id, new.user_id)).id is null then
    new.status := 'cancelled';
  end if;
  return new;
end;
$$;
create trigger event_rsvps_held_needs_payment
  before insert on public.event_rsvps
  for each row when (new.status = 'held')
  execute function private.held_needs_payment();

-- The functions for paid places end the payment before they change this row, so what is still open here was
-- changed by something else: walk_in, a ban or the archive of an account.
create function private.place_changed_payments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p private.payments := private.open_payment(old.event_id, old.user_id);
  v_event public.events;
begin
  if p.id is null then
    return null;
  end if;
  if tg_op = 'UPDATE' and new.status in ('going', 'held') then
    if p.place = 'held' and new.status = 'going' and new.walk_in_at is not null then
      if p.state = 'sent' then
        p.place := 'going';
        perform private.save_payment(p);
      else
        perform private.end_payment(p.id, 'walked_in');
      end if;
    end if;
    return null;
  end if;
  select e.* into v_event from public.events e where e.id = old.event_id for update;
  -- Of an event that is over, or where they were, nothing is taken back.
  if not found or v_event.ends_at <= now() or exists (
       select 1 from public.event_attendance a where a.event_id = old.event_id and a.user_id = old.user_id) then
    return null;
  end if;
  perform private.end_payment(p.id, 'removed');
  -- For somebody who was going, event_rsvps_place_freed does it.
  if old.status = 'held' then
    perform private.move_up_waitlist(old.event_id);
  end if;
  return null;
end;
$$;
-- By its name it runs before event_rsvps_place_freed.
create trigger event_rsvps_paid
  after update of status or delete on public.event_rsvps
  for each row when (old.status in ('going', 'held'))
  execute function private.place_changed_payments();

-- ---------------------------------------------------------------------------
-- An account that goes, or comes back
-- ---------------------------------------------------------------------------

create function private.payment_person_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  new.left_at := case when new.user_id is null then now() end;
  -- An account deleted by hand, without the archive that gives the places back first.
  if new.user_id is null and new.place <> 'gone' then
    select e.* into v_event from public.events e where e.id = new.event_id;
    if v_event.starts_at > now() then
      new := private.closed_payment(new, v_event, 'removed');
    end if;
  end if;
  return new;
end;
$$;
create trigger payments_person_changed
  before update of user_id on private.payments
  for each row when (old.user_id is distinct from new.user_id and num_nonnulls(old.user_id, new.user_id) = 1)
  execute function private.payment_person_changed();

create function private.terms_host_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.left_at := case when new.set_by is null then now() end;
  return new;
end;
$$;
create trigger event_terms_host_changed
  before update of set_by on private.event_terms
  for each row when (old.set_by is distinct from new.set_by and num_nonnulls(old.set_by, new.set_by) = 1)
  execute function private.terms_host_changed();

-- ---------------------------------------------------------------------------
-- Every minute
-- ---------------------------------------------------------------------------

create function private.paid_events_job()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  r record;
begin
  for v_id in
    select e.id from public.events e
     where e.status = 'confirmed' and e.ends_at > now() - interval '1 day'
       and (exists (select 1 from private.payments p where p.event_id = e.id and p.place = 'held')
            or (e.starts_at > now()
                and exists (select 1 from private.event_terms t where t.event_id = e.id and t.current)
                and exists (select 1 from public.event_rsvps w where w.event_id = e.id and w.status = 'waitlist')))
     order by e.id
  loop
    begin
      -- Somebody is busy with it: the next minute.
      perform 1 from public.events e where e.id = v_id for update skip locked;
      if found then
        perform private.settle_paid_event(v_id);
      end if;
    exception when others then
      raise warning 'paid events: % % %', v_id, sqlstate, sqlerrm;
    end;
  end loop;

  -- A proof that waits: again after 12 hours, at most once a day for each event, and 2 hours before the start.
  for r in
    select p.event_id, count(*) as n,
           max(p.proof_at) filter (where p.proof_at between now() - interval '24 hours' and now() - interval '12 hours') as since
      from private.payments p join public.events e on e.id = p.event_id
     where p.state = 'sent' and e.ends_at > now() - interval '2 days'
     group by p.event_id
  loop
    perform private.tell_hosts(e, 'pay_wait:' || e.id || ':' || k.key,
        r.n || case r.n when 1 then ' payment for ' else ' payments for ' end || private.payment_title(e)
          || case r.n when 1 then ' waits' else ' wait' end || ' for your answer',
        'Look in your account, then say if it arrived.')
      from public.events e
      cross join lateral (
        select private.lahore_date(r.since + interval '12 hours')::text as key where r.since is not null
        union all
        select 'soon' where e.status = 'confirmed' and e.starts_at between now() and now() + interval '2 hours'
      ) k
     where e.id = r.event_id;
  end loop;
end;
$$;

revoke all on function
  private.event_changed_payments(), private.held_needs_payment(), private.place_changed_payments(),
  private.payment_person_changed(), private.terms_host_changed(), private.paid_events_job()
  from public, anon, authenticated;

select cron.schedule('paid-events', '* * * * *', 'select private.paid_events_job()');
