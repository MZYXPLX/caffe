-- Who runs a community, organiser or co-host, takes no place at its events: no Going, no waitlist, no walk-in, and they
-- are in no number (docs/LAUNCH-FLOWS.md, flow 17.10). Places they hold at events to come are given up, once here and
-- whenever somebody becomes a host. docs/contracts/events-access.md, "Hosts".
--
-- New refusal: CF225  host  who runs the event takes no place at it

-- ---------------------------------------------------------------------------
-- 1. The numbers and the names
-- ---------------------------------------------------------------------------
create or replace function public.going_count(public.events)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return (
    select count(*)::integer from public.event_rsvps r
     where r.event_id = ($1).id and r.status = 'going'
       and not exists (select 1 from public.community_roles h where h.community_id = ($1).community_id and h.user_id = r.user_id));
end;
$$;

create or replace function public.places_left(public.events)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return greatest(
    ($1).capacity - public.going_count($1) - (
      select count(*)::integer from public.event_attendance a
       where a.event_id = ($1).id
         and not exists (
           select 1 from public.event_rsvps r
            where r.event_id = a.event_id and r.user_id = a.user_id and r.status = 'going'
         )
         -- A host whom the counter scanned at their own event takes nobody's place.
         and not exists (select 1 from public.community_roles h where h.community_id = ($1).community_id and h.user_id = a.user_id)
    ) - (
      select count(*)::integer from private.payments p
       where p.event_id = ($1).id and p.place = 'held' and (p.until is null or p.until > now())
         -- Somebody scanned in is counted above.
         and not exists (select 1 from public.event_attendance a where a.event_id = p.event_id and a.user_id = p.user_id)
    ), 0);
end;
$$;

-- How many guests came: without who ran the community then. Somebody who became a host later was a guest.
create function private.guests_came(p_event public.events)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return (
    select count(*)::integer from public.event_attendance a
     where a.event_id = p_event.id
       and not exists (select 1 from public.community_roles h
                        where h.community_id = p_event.community_id and h.user_id = a.user_id and h.created_at <= p_event.ends_at));
end;
$$;
revoke all on function private.guests_came(public.events) from public, anon, authenticated;

create or replace function public.event_shown_going(p_event_id uuid)
returns table (user_id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, private.customer_name(u.id)
    from public.event_rsvps r
    join public.events e on e.id = r.event_id
    join public.users u on u.id = r.user_id
   where r.event_id = p_event_id
     and r.status = 'going'
     and e.status in ('confirmed', 'cancelled', 'done')
     and u.show_name
     and not exists (select 1 from public.community_roles h where h.community_id = e.community_id and h.user_id = r.user_id)
     and not private.blocked_between((select auth.uid()), u.id)
     and private.is_verified((select auth.uid()))
     and private.event_access((select auth.uid()), e) = 'full'
   order by r.updated_at, u.id
$$;

-- What a page has once an event is over: only for who sees it in full. Its next event is by what they may know of that one.
create or replace function private.event_after(p_event public.events, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'here', (select jsonb_build_object('xp', (select coalesce(sum(x.delta), 0) from public.xp_ledger x
                                               where x.visit_id = a.visit_id and x.source = 'event'))
               from public.event_attendance a where a.event_id = p_event.id and a.user_id = p_user),
    'attended', case when private.event_state(p_event) = 'done' then private.guests_came(p_event) end,
    'staff', exists (select 1 from public.cafe_staff s join public.cafes c on c.id = s.cafe_id and c.has_card
                      where s.cafe_id = p_event.cafe_id and s.user_id = p_user and s.removed_at is null),
    'next', case when private.event_state(p_event) = 'done' then (
      select private.event_item(n, p_user, a.access)
        from public.events n
        cross join lateral (select private.event_access(p_user, n) as access) a
       where n.community_id = p_event.community_id and n.id <> p_event.id and n.status = 'confirmed'
         and n.starts_at >= (select private.lahore_midnight())
         and a.access <> 'none' and (a.access <> 'full' or n.starts_at > now())
       order by private.lahore_date(n.starts_at), case when a.access = 'full' then n.starts_at end, n.id limit 1) end)
$$;

-- ---------------------------------------------------------------------------
-- 2. Taking a place
-- ---------------------------------------------------------------------------
-- After private.require_may_attend: a man who runs an event for women, and a host who is not verified, get the answers
-- they had.
create function private.refuse_host(p_user uuid, p_event_id uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if private.is_host(p_user, p_event_id) then
    perform private.refuse_event('CF225', 'host', 'you run this event, so you take no place at it');
  end if;
end;
$$;
revoke all on function private.refuse_host(uuid, uuid) from public, anon, authenticated;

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
           and private.may_attend(w.user_id, v_event) and not private.is_host(w.user_id, p_event_id)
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
    continue when not private.may_attend(v_next, v_event) or private.is_host(v_next, p_event_id);
    continue when not v_taking or private.paid_stopped(v_next) or private.unpaid_places(v_next) >= 3;
    -- Somebody whose account is changing at this moment has their turn a minute later.
    perform 1 from public.users u where u.id = v_next for key share skip locked;
    continue when not found;
    perform private.hold_place(v_event, v_next, 'waitlist');
  end loop;
end;
$$;

-- A few words in other functions, which are otherwise as they were. A text that is not there exactly once stops the
-- migration.
do $$
declare
  v_body text;
  r record;
begin
  for r in
    select x.f, x.was, x.becomes from (values
      (1, 'public.rsvp_going', '  perform private.require_may_attend(v_user, v_event);',
        '  perform private.require_may_attend(v_user, v_event);' || E'\n' || '  perform private.refuse_host(v_user, p_event_id);'),
      (2, 'public.rsvp_going', '  -- Organisers do not pay at their own events.' || E'\n', ''),
      (3, 'public.rsvp_going', 'v_pays := private.is_paid(v_event) and not private.is_host(v_user, p_event_id);', 'v_pays := private.is_paid(v_event);'),
      (4, 'public.walk_in', '  perform private.require_may_attend(v_user, v_event);',
        '  perform private.require_may_attend(v_user, v_event);' || E'\n' || '  perform private.refuse_host(v_user, p_event_id);'),
      (5, 'public.walk_in', 'v_pays := v_paid and not private.is_host(v_user, p_event_id);', 'v_pays := v_paid;'),
      -- The page of who runs the event has "Manage this event" there. Not verified, a host still reads "Verify".
      (6, 'private.event_button_kind', '  if v_state = ''cancelled'' then',
        '  if p_access = ''full'' and private.is_verified(p_user) and private.is_host(p_user, p_event.id) then' || E'\n'
          || '    return null;' || E'\n'
          || '  elsif v_state = ''cancelled'' then'),
      -- A payment that is found late gives no place to somebody who is a host by now: they are owed the money.
      (7, 'public.answer_payment', 'and private.may_attend(p.user_id, v_event)',
        'and private.may_attend(p.user_id, v_event)' || E'\n' || '            and not private.is_host(p.user_id, p.event_id)'),
      (8, 'public.community_more', '(select count(*) from public.event_attendance a where a.event_id = p.id)',
        '(select private.guests_came(o) from public.events o where o.id = p.id)'),
      -- An account that comes back can have places from before it ran the community.
      (9, 'private.restore_account', '  update private.archived_accounts x set restored_at = now() where x.id = a.id;',
        '  perform private.give_up_host_places(m.community_id, m.user_id) from public.community_roles m where m.user_id = a.user_id;'
          || E'\n' || '  update private.archived_accounts x set restored_at = now() where x.id = a.id;'),
      -- The sample data of the test database: the full event is full of guests.
      (10, 'private.sample_communities', 'where s.kind = ''user'' and s.n <= 150' || E'\n' || '                 and not exists (',
        'where s.kind = ''user'' and s.n <= 150' || E'\n'
          || '                 and not exists (select 1 from public.community_roles h where h.community_id = v_id and h.user_id = u.id)' || E'\n'
          || '                 and not exists (')
    ) x(n, f, was, becomes) order by x.n
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.was;
    end if;
    execute replace(v_body, r.was, r.becomes);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Places they hold. As when a person gives one back: the waitlist moves, and a payment is settled by the refund rule.
-- ---------------------------------------------------------------------------
create function private.give_up_host_places(p_community_id uuid, p_user uuid)
returns integer
language plpgsql
volatile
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
     where e.community_id = p_community_id and e.starts_at > clock_timestamp()
       and exists (select 1 from public.event_rsvps x where x.event_id = e.id and x.user_id = p_user
                      and x.status in ('going', 'held', 'waitlist', 'pending'))
     order by e.id for update of e
  loop
    v_payment := (private.open_payment(r.id, p_user)).id;
    if v_payment is not null then
      perform private.end_payment(v_payment, 'cancelled');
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

create function private.host_takes_no_place()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The person first, as rsvp_going does: a place they are taking at this moment is seen below, and one they take after
  -- this is refused.
  perform 1 from public.users u where u.id = new.user_id for update;
  perform private.give_up_host_places(new.community_id, new.user_id);
  return null;
end;
$$;
create trigger community_roles_no_place after insert or update of community_id, user_id on public.community_roles
  for each row execute function private.host_takes_no_place();

revoke all on function private.give_up_host_places(uuid, uuid), private.host_takes_no_place() from public, anon, authenticated;

-- Once, for who runs a community today.
do $$
declare
  r record;
begin
  for r in select m.community_id, m.user_id from public.community_roles m order by m.community_id, m.user_id loop
    perform private.give_up_host_places(r.community_id, r.user_id);
  end loop;
end $$;
