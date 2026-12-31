-- A guest who becomes a host is owed what they paid (docs/contracts/paid-events.md), and an event that the team cancels is
-- "cancelled by Commotion" everywhere (docs/contracts/events-access.md, "Cancelling").

-- ---------------------------------------------------------------------------
-- 1. Places of somebody who becomes a host
-- ---------------------------------------------------------------------------
-- As in 20270126150000_hosts.sql, but a payment ends as when the hosts cancel: it was not the person who gave the place up, so
-- the refund rule is not asked. The hosts read what is owed, and the person is told.
create or replace function private.give_up_host_places(p_community_id uuid, p_user uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_event public.events;
  v_title text;
  p private.payments;
begin
  for v_event in
    select e.* from public.events e
     where e.community_id = p_community_id and e.starts_at > clock_timestamp()
       and exists (select 1 from public.event_rsvps x where x.event_id = e.id and x.user_id = p_user
                      and x.status in ('going', 'held', 'waitlist', 'pending'))
     order by e.id for update of e
  loop
    select x.* into p from private.payments x where x.event_id = v_event.id and x.user_id = p_user and x.place <> 'gone' for update;
    if found then
      p := private.closed_payment(p, v_event, 'cancelled');
      if p.refund = 'not_owed' then
        p.refund := 'owed';
        p.refund_why := 'no_place';
      end if;
      perform private.save_payment(p);
      v_title := private.payment_title(v_event);
      if p.refund = 'owed' then
        perform private.tell_payer(p, 'pay_refund', 'You are owed a refund for ' || v_title,
          'You run this event now, so you take no place at it. Whoever took the payment has to refund you outside the app. Tell us if they do not.');
        perform private.tell(h.user_id, 'organiser', 'Somebody is owed a refund for ' || v_title,
          'They run the event with you now and take no place at it. Refund them outside the app, then mark it on your list.',
          jsonb_build_object('screen', 'eventPayments', 'communityId', p_community_id, 'eventId', v_event.id), 'pay_refunds:' || p.id)
          from (select r.user_id from public.community_roles r where r.community_id = p_community_id
                union select t.set_by from private.event_terms t where t.id = p.terms_id) h
         where h.user_id <> p_user;
      elsif p.state = 'released' then
        perform private.tell_payer(p, 'pay_refund', 'You run ' || v_title || ' now', 'You take no place at it, so do not pay for one.');
      end if;
    end if;
    update public.event_rsvps x
       set status = 'cancelled', queued_at = null, walk_in_at = null, updated_at = clock_timestamp()
     where x.event_id = v_event.id and x.user_id = p_user and x.status in ('going', 'held', 'waitlist', 'pending');
    perform private.move_up_waitlist(v_event.id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. The team cancels. Who did it is written first, so that private.tell_events can say it.
-- ---------------------------------------------------------------------------
-- As in 20270126160000_team_events.sql.
create or replace function public.team_cancel_event(p_event_id uuid, p_reason text, p_whole_run boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := (select auth.uid());
  v_reason constant text := btrim(coalesce(p_reason, ''), E' \t\r\n');
  v_run constant boolean := coalesce(p_whole_run, false);
  v_event public.events;
  v_ids uuid[];
  v_these text;
begin
  perform private.require_team();
  if char_length(v_reason) not between 1 and 300 then
    perform private.refuse_event('22023', 'reason', 'say why, in 1 to 300 characters');
  end if;
  v_event := private.lock_event_run(p_event_id, v_run);

  select array_agg(e.id order by e.starts_at, e.id) into v_ids from public.events e
   where (e.id = p_event_id or (v_run and e.series_id = v_event.series_id)) and private.event_state(e) in ('confirmed', 'requested');
  if v_ids is null then
    if v_event.status = 'cancelled' then
      perform private.refuse_event('55000', 'no_change', 'this event is cancelled already');
    end if;
    perform private.refuse_event('CF011', 'not_open', 'this event can no longer be cancelled');
  end if;
  insert into private.team_cancellations (event_id, reason, cancelled_by) select i.id, v_reason, v_user from unnest(v_ids) i(id);
  update public.events e
     set status = 'cancelled', withdrawn = (e.status = 'requested'), cancelled_at = clock_timestamp(),
         cancelled_by = v_user, cancel_reason = 'Commotion cancelled this event.'
   where e.id = any (v_ids);
  update public.event_requests q set status = 'withdrawn' where q.event_id = any (v_ids) and q.status = 'open';

  -- The hosts, once for a run. The reason can name the café.
  v_these := 'The Commotion team cancelled ' || case when cardinality(v_ids) > 1 then 'these events' else 'this event' end;
  perform private.tell(r.user_id, 'community', private.shown_title(e, a.access) || m.more,
    v_these || case a.access when 'full' then ': ' || v_reason else '. Verify to read why.' end,
    jsonb_build_object('screen', 'organiser', 'communityId', e.community_id), 'team_cancelled:' || e.id,
    p_push_title => private.shown_title(e, 'locked') || m.more, p_push_body => v_these || '. Open the app to read why.')
    from public.events e
    join public.community_roles r on r.community_id = e.community_id
    cross join (select ' is cancelled' || case when cardinality(v_ids) > 1 then ', with ' || cardinality(v_ids) - 1 || ' more' else '' end as more) m
    cross join lateral (select private.audience_access(r.user_id, e) as access) a
   where e.id = v_ids[1];

  return jsonb_build_object('cancelled', to_jsonb(v_ids));
end;
$$;

-- As in 20270126160000_team_events.sql.
create or replace function public.team_hide_community(p_community_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_why constant text := 'Commotion cancelled this event.';
  v_user constant uuid := (select auth.uid());
  v_ids uuid[];
begin
  perform private.require_team();
  -- Posting an event takes the same lock, so none is posted meanwhile.
  update public.communities c
     set hidden_by = case when c.hidden_at is null then v_user else c.hidden_by end,
         hidden_at = coalesce(c.hidden_at, now())
   where c.id = p_community_id;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such community');
  end if;

  -- In the order everything else locks events, and read again once they are held.
  perform 1 from public.events e where e.community_id = p_community_id and e.ends_at > now()
    order by e.id for update;
  select coalesce(array_agg(e.id), '{}') into v_ids from public.events e
   where e.community_id = p_community_id and private.event_state(e) in ('confirmed', 'requested');
  insert into private.team_cancellations (event_id, reason, cancelled_by) select i.id, c_why, v_user from unnest(v_ids) i(id)
  on conflict (event_id) do nothing;
  update public.events e
     set status = 'cancelled', withdrawn = (e.status = 'requested'), cancelled_at = clock_timestamp(),
         cancelled_by = v_user, cancel_reason = c_why
   where e.id = any (v_ids);
  update public.event_requests q set status = 'withdrawn'
   where q.event_id = any (v_ids) and q.status = 'open';
  return cardinality(v_ids);
end;
$$;

-- What an event says that the team cancelled before.
update public.events e set cancel_reason = 'Commotion cancelled this event.'
 where e.status = 'cancelled' and e.cancel_reason = 'The Commotion team cancelled this event.';
update private.team_cancellations t set reason = 'Commotion cancelled this event.'
 where t.reason = 'The Commotion team cancelled this event.';
