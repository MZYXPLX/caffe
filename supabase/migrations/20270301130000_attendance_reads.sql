-- What reads attendance now that it stands by itself (piece 5b, docs/contracts/door.md, "Who reads attendance").

-- ---------------------------------------------------------------------------
-- 1. The event's page
-- ---------------------------------------------------------------------------
-- How many came: hosts at any time, everybody else once it is over, so that nobody can tell from a number who is there.
create or replace function private.event_after(p_event public.events, p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_done constant boolean := private.event_state(p_event) = 'done';
  v_host constant boolean := private.is_host(p_user, p_event.id);
begin
  return jsonb_build_object(
    'there', case
      when not v_done or v_host then null
      when exists (select 1 from public.event_attendance a where a.event_id = p_event.id and a.user_id = p_user) then 'yes'
      when exists (select 1 from public.event_rsvps r where r.event_id = p_event.id and r.user_id = p_user and r.status = 'going') then 'missed' end,
    'attended', case when v_done or v_host then private.guests_came(p_event) end,
    'staff', exists (select 1 from public.cafe_staff s join public.cafes c on c.id = s.cafe_id and c.has_card
                      where s.cafe_id = p_event.cafe_id and s.user_id = p_user and s.removed_at is null),
    'next', case when v_done then (
      select private.event_item(n, p_user, a.access)
        from public.events n
        cross join lateral (select private.event_access(p_user, n) as access) a
       where n.community_id = p_event.community_id and n.id <> p_event.id and n.status = 'confirmed'
         and n.starts_at >= (select private.lahore_midnight())
         and a.access <> 'none' and (a.access <> 'full' or n.starts_at > now())
       order by private.lahore_date(n.starts_at), case when a.access = 'full' then n.starts_at end, n.id limit 1) end);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. The picture of a guest, for the hosts
-- ---------------------------------------------------------------------------
-- From 30 minutes before the start until marking closes; beside a payment also before that.
create or replace function private.may_see_picture(p_viewer uuid, p_person uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return private.may_open_page(p_viewer, p_person)
    or (private.is_person(p_viewer) and private.is_person(p_person) and not private.kept_apart(p_viewer, p_person)
        and exists (
          select 1 from public.community_roles r
            join public.events e on e.community_id = r.community_id
           where r.user_id = p_viewer and now() <= private.marks_until(e)
             and (exists (select 1 from private.payments m where m.event_id = e.id and m.user_id = p_person)
                  or (e.status in ('confirmed', 'done') and now() >= private.event_opens_at(e)
                      and (exists (select 1 from public.event_rsvps x where x.event_id = e.id and x.user_id = p_person and x.status = 'going')
                           or exists (select 1 from public.event_attendance a where a.event_id = e.id and a.user_id = p_person))))));
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. The numbers of a page
-- ---------------------------------------------------------------------------
-- An event is a visit to its café on the day of the scan. Marked by hand, which can be the day after, on the day it began.
create or replace function private.scan_days(p_person uuid, p_before date)
returns table (cafe_id uuid, day date)
language sql
stable
set search_path = ''
as $$
  select v.cafe_id, private.lahore_date(v.created_at)
    from public.visits v
   where v.user_id = p_person and v.method = 'pass' and v.undone_at is null
     and private.lahore_date(v.created_at) < p_before
  union
  select e.cafe_id, private.lahore_date(case a.how when 'scan' then a.created_at else e.starts_at end)
    from public.event_attendance a
    join public.events e on e.id = a.event_id
   where a.user_id = p_person and private.lahore_date(a.created_at) < p_before
$$;

-- ---------------------------------------------------------------------------
-- 4. A few words in other functions, which are otherwise as they were. A text that is not there exactly once stops the
--    migration.
-- ---------------------------------------------------------------------------
do $$
declare
  v_body text;
  r record;
begin
  for r in
    select x.f, x.was, x.becomes from (values
      -- Every event the caller sees in full: their ticket, and whether they are in.
      (1, 'private.event_item', $q$             'walk_in_open', private.walk_in_open(p_event),
$q$, $q$             'walk_in_open', private.walk_in_open(p_event),
             'ticket', private.has_ticket(p_event, p_user),
             'in', exists (select 1 from public.event_attendance a where a.event_id = p_event.id and a.user_id = p_user),
$q$),
      -- A place is not given back once the person was recorded, also before the start.
      (2, 'public.rsvp_cancel', $q$  if v_access <> 'full' then
$q$, $q$  if exists (select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = v_user) then
    perform private.refuse_event('CF253', 'scanned', 'the host recorded that you came');
  elsif v_access <> 'full' then
$q$),
      (3, 'public.rsvp_cancel', $q$ or clock_timestamp() > v_event.ends_at
       or exists (select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = v_user)) then$q$,
        $q$ or clock_timestamp() > v_event.ends_at) then$q$),
      -- The white tick: a scan at a counter, or an event.
      (4, 'public.person_page', $q$                            and private.lahore_date(v.created_at) < private.counted_before(v_viewer, p_person_id)),
$q$, $q$                            and private.lahore_date(v.created_at) < private.counted_before(v_viewer, p_person_id))
                 or exists (select 1 from public.event_attendance a
                             where a.user_id = p_person_id
                               and private.lahore_date(a.created_at) < private.counted_before(v_viewer, p_person_id)),
$q$),
      -- One that was cancelled while it was on is no event they were at.
      (12, 'private.page_events', $q$   where private.lahore_date(e.ends_at) < (select private.counted_before(p_viewer, p_person))
$q$, $q$   where private.lahore_date(e.ends_at) < (select private.counted_before(p_viewer, p_person)) and private.event_state(e) = 'done'
$q$),
      (5, 'public.my_data', $q$                      'attended', exists (select 1 from public.event_attendance t
                                           where t.event_id = e.id and t.user_id = v_user)) end
$q$, $q$                      'attended', t.how is not null, 'attended_at', t.created_at, 'recorded', t.how) end
$q$),
      (6, 'public.my_data', $q$                 from public.event_rsvps r join public.events e on e.id = r.event_id
$q$, $q$                 from public.event_rsvps r join public.events e on e.id = r.event_id
                 left join public.event_attendance t on t.event_id = r.event_id and t.user_id = r.user_id
$q$),
      -- Somebody can have come to an event without a visit: the community's count stays all the same.
      (7, 'private.archive_account', $q$     or exists (select 1 from public.rewards r where r.user_id = p_user_id) then
$q$, $q$     or exists (select 1 from public.rewards r where r.user_id = p_user_id)
     or exists (select 1 from public.event_attendance a where a.user_id = p_user_id) then
$q$),
      (8, 'private.archive_account', $q$  insert into private.archived_accounts (user_id, phone, data, links)
$q$, $q$  -- Codes of tickets are for two minutes and for nobody's archive.
  delete from private.event_tickets t where t.user_id = p_user_id;
  insert into private.archived_accounts (user_id, phone, data, links)
$q$),
      -- It stood on the empty account with everything it has, and has just come back from there.
      (9, 'private.restore_account', $q$    update public.event_attendance t set user_id = a.user_id where t.user_id = a.stand_in;
$q$, $q$    update public.event_attendance t set user_id = a.user_id where t.user_id = a.stand_in;
    d := d - 'public.event_attendance';
$q$),
      -- Whoever blocked the host, or was blocked, is "Guest with a ticket" at the door. A payment says no more.
      (10, 'private.host_payment_item', $q$'checked_in', p.user_id is not null and exists ($q$,
        $q$'checked_in', p.user_id is not null and not private.blocked_between(p_viewer, p.user_id) and exists ($q$),
      (11, 'public.event_payments', $q$jsonb_build_object('name', private.first_name(w.user_id),$q$,
        $q$jsonb_build_object('name', case when private.blocked_between(v_user, w.user_id) then 'Guest with a ticket' else private.first_name(w.user_id) end,$q$)
    ) x(n, f, was, becomes) order by x.n
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.was;
    end if;
    execute replace(v_body, r.was, r.becomes);
  end loop;
end $$;

-- What a barista's scan gave at an event. The host scans now, and there is no visit behind it.
drop function public.event_check_in(uuid);
