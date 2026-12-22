-- C6: the life of an event. An organiser proposes, changes and cancels; the host café's owner
-- accepts or declines; people go, wait, ask and cancel. Every write is one of the functions below,
-- in one transaction, holding the event's row, and a repeat of the same call changes nothing more.
--
-- Refusals raise. The message is for logs; DETAIL holds the app's own word for the reason (the
-- `reason` of CommunityResult in app/src/data/communityTypes.ts). By SQLSTATE:
--   42501  signed_out, not_organiser, not_owner
--   P0002  not_found
--   CF011  not_open     not confirmed, or for a change or cancel neither confirmed nor waiting
--   CF012  started
--   CF013  full         answer_join_request only: a full event puts Going on the waitlist now
--   CF014  not_going    there is no place, waitlist spot or request to give up
--   CF015  declined     the organiser said no to this person
--   CF016  locked       time and café cannot change in the last 3 hours before the start
--   CF017  lapsed       the café did not answer in time
--   CF018  no_request   this person is not asking to join
--   22023  no_title, title, description, note, reason, capacity, below_going, audience, repeat,
--          not_partner, ends_before_start, in_the_past, cafe_closed, scope, answer
--
-- Nothing depends on a scheduler. A request that ran out reads as lapsed everywhere below and can
-- no longer be answered; lapse_event_requests only writes that down.
--
-- Not here yet: pushes (no table for them exists), announcements, perks, the community board, and
-- the counter refusing a walk-in at an event that needs approval.

-- ---------------------------------------------------------------------------
-- RSVP statuses: waitlist, pending (asked, at an event that needs approval) and declined (by the
-- organiser). The type is made again, because a value added to it cannot be used in the same
-- transaction.
-- ---------------------------------------------------------------------------
drop index public.event_rsvps_going_idx;
alter type public.rsvp_status rename to rsvp_status_old;
create type public.rsvp_status as enum ('going', 'cancelled', 'waitlist', 'pending', 'declined');
alter table public.event_rsvps
  alter column status type public.rsvp_status using status::text::public.rsvp_status;
drop type public.rsvp_status_old;
create index event_rsvps_going_idx on public.event_rsvps (event_id) where status = 'going';

-- The place in the queue: when they joined the waitlist, or when the organiser put them on it.
alter table public.event_rsvps
  add column queued_at timestamptz,
  add constraint event_rsvps_queued check ((status = 'waitlist') = (queued_at is not null));
create index event_rsvps_waitlist_idx on public.event_rsvps (event_id, queued_at) where status = 'waitlist';

comment on table public.event_rsvps is
  'Written only by rsvp_going, rsvp_cancel, answer_join_request and the waitlist moving up.';

-- ---------------------------------------------------------------------------
-- events: what the event's page shows. Anything only the organiser and the café may read is in
-- event_requests.
-- ---------------------------------------------------------------------------
alter table public.events
  -- open: anyone. women, adults: the organiser approves each person.
  add column audience text not null default 'open'
    constraint events_audience_check check (audience in ('open', 'women', 'adults')),
  add column repeats text not null default 'none'
    constraint events_repeats_check check (repeats in ('none', 'weekly', 'monthly')),
  -- The events of one repeating proposal share it.
  add column series_id uuid,
  -- Cancelled before the café said yes: never public.
  add column withdrawn boolean not null default false,
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references public.users (id) on delete set null,
  -- Shown to the people who were going.
  add column cancel_reason text
    constraint events_cancel_reason_check check (char_length(cancel_reason) <= 300);

create index events_series_id_idx on public.events (series_id) where series_id is not null;

drop policy "events: signed-in people read confirmed and after" on public.events;
create policy "events: signed-in people read confirmed and after"
  on public.events for select to authenticated
  using (status in ('confirmed', 'cancelled', 'done') and not withdrawn);

-- ---------------------------------------------------------------------------
-- event_requests: each time a café was asked. 'new' is a proposed event; 'change' is a new time or
-- café for a confirmed one, which stands as it is until the café says yes. An event has at most
-- one open request. A repeating proposal has one per event, and one answer covers them all.
-- An event with status requested and no open request here counts as lapsed.
-- ---------------------------------------------------------------------------
create table public.event_requests (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events (id) on delete cascade,
  kind text not null check (kind in ('new', 'change')),
  -- What was asked for.
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text not null default '' check (char_length(note) <= 300),
  requested_by uuid references public.users (id) on delete set null,
  requested_at timestamptz not null default now(),
  answer_by timestamptz not null,
  -- withdrawn: replaced by a later request, or the event was cancelled.
  status text not null default 'open'
    check (status in ('open', 'accepted', 'declined', 'lapsed', 'withdrawn')),
  answered_at timestamptz,
  answered_by uuid references public.cafe_staff (id) on delete set null,
  -- Why the café said no, if it said why.
  reason text check (char_length(reason) <= 300),
  check (ends_at > starts_at)
);

create unique index event_requests_one_open_idx on public.event_requests (event_id) where status = 'open';
create index event_requests_event_id_idx on public.event_requests (event_id, id);
create index event_requests_cafe_open_idx on public.event_requests (cafe_id) where status = 'open';

comment on table public.event_requests is 'Written only by the event functions.';

alter table public.event_requests enable row level security;
revoke all on table public.event_requests from anon, authenticated;
grant all on table public.event_requests to service_role;
grant select on table public.event_requests to authenticated;

create policy "event_requests: admins read all"
  on public.event_requests for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Helpers. No client can call them.
-- ---------------------------------------------------------------------------
create function private.refuse_event(p_code text, p_reason text, p_message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = p_code, message = p_message, detail = p_reason;
end;
$$;

-- An event's status at this moment.
create function private.event_state(p_event public.events)
returns public.event_status
language sql
stable
set search_path = ''
as $$
  select case
    when p_event.status = 'requested' and not exists (
      select 1 from public.event_requests q
       where q.event_id = p_event.id and q.status = 'open' and q.answer_by > now()
    ) then 'lapsed'::public.event_status
    when p_event.status = 'confirmed' and p_event.ends_at <= now() then 'done'::public.event_status
    else p_event.status
  end
$$;

-- Organisers and co-hosts both run a community.
create function private.runs_community(p_community_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.community_roles r
     where r.community_id = p_community_id and r.user_id = (select auth.uid())
  )
$$;

-- Locks an event, or with p_whole_run every event proposed with it, always in the same order.
create function private.lock_event_run(p_event_id uuid, p_whole_run boolean)
returns public.events
language plpgsql
set search_path = ''
as $$
declare
  v_series uuid;
  v_event public.events;
begin
  select e.series_id into v_series from public.events e where e.id = p_event_id;
  perform 1 from public.events e
    where e.id = p_event_id or (p_whole_run and e.series_id = v_series)
    order by e.id for update;
  select e.* into v_event from public.events e where e.id = p_event_id;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such event');
  end if;
  return v_event;
end;
$$;

create function private.lock_event_as_organiser(p_event_id uuid, p_whole_run boolean)
returns public.events
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
begin
  if (select auth.uid()) is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to run an event');
  end if;
  v_event := private.lock_event_run(p_event_id, p_whole_run);
  if not private.runs_community(v_event.community_id) then
    perform private.refuse_event('42501', 'not_organiser', 'only this community''s organisers can do this');
  end if;
  return v_event;
end;
$$;

-- As in 20261222120000, now with the reason in DETAIL.
create or replace function private.lock_event_before_start(p_event_id uuid)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  if (select auth.uid()) is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to answer an event');
  end if;
  v_event := private.lock_event_run(p_event_id, false);
  if clock_timestamp() >= v_event.starts_at then
    perform private.refuse_event('CF012', 'started', 'this event has started');
  end if;
  return v_event;
end;
$$;

-- Whether a time sits inside a café's opening hours (13.5). Hours are as in cafes.hours: Lahore
-- time, by the day the café opens, and a close at or before the open is after midnight. A café
-- whose hours nobody has filled in takes any time.
create function private.inside_cafe_hours(p_hours jsonb, p_starts_at timestamptz, p_ends_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_hours = '{}'::jsonb or exists (
    select 1
      from (select p_starts_at at time zone 'Asia/Karachi' as starts,
                   p_ends_at at time zone 'Asia/Karachi' as ends) l
      -- The day it starts, or the day before for a café still open after midnight.
      cross join lateral (values (l.starts::date), (l.starts::date - 1)) d(day)
      cross join lateral (
        select p_hours -> (array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])
                 [extract(isodow from d.day)::integer] as spans) w
      cross join lateral jsonb_array_elements(
        case jsonb_typeof(w.spans) when 'array' then w.spans else '[]'::jsonb end) h(span)
      cross join lateral (select d.day + (h.span ->> 0)::time as opens,
                                 d.day + (h.span ->> 1)::time as closes) t
     where l.starts >= t.opens
       and l.ends <= t.closes + case when t.closes <= t.opens then interval '1 day' else interval '0' end
  )
$$;

create function private.check_event_time(p_cafe_id uuid, p_starts_at timestamptz, p_ends_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_hours jsonb;
begin
  select c.hours into v_hours from public.cafes c where c.id = p_cafe_id and c.status = 'live';
  if not found then
    perform private.refuse_event('22023', 'not_partner', 'an event is at a partner café');
  elsif p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    perform private.refuse_event('22023', 'ends_before_start', 'an event ends after it starts');
  elsif p_starts_at <= clock_timestamp() then
    perform private.refuse_event('22023', 'in_the_past', 'an event starts in the future');
  elsif not private.inside_cafe_hours(v_hours, p_starts_at, p_ends_at) then
    perform private.refuse_event('22023', 'cafe_closed', 'the café is closed then');
  end if;
end;
$$;

create function private.check_event_text(p_text text, p_max integer, p_reason text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if char_length(p_text) > p_max then
    perform private.refuse_event('22023', p_reason, format('%s has at most %s characters', p_reason, p_max));
  end if;
end;
$$;

-- 1 for the first on the waitlist; null for anyone not on it.
create function private.waitlist_position(p_event_id uuid, p_user_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select w.place from (
    select r.user_id, row_number() over (order by r.queued_at, r.user_id)::integer as place
      from public.event_rsvps r
     where r.event_id = p_event_id and r.status = 'waitlist'
  ) w where w.user_id = p_user_id
$$;

-- Gives free places to the first on the waitlist. The caller holds the event's row.
create function private.move_up_waitlist(p_event_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
begin
  select e.* into v_event from public.events e where e.id = p_event_id;
  if not found or v_event.status <> 'confirmed' or clock_timestamp() >= v_event.starts_at then
    return;
  end if;
  update public.event_rsvps r
     set status = 'going', queued_at = null, updated_at = clock_timestamp()
    from (
      select w.user_id from public.event_rsvps w
       where w.event_id = p_event_id and w.status = 'waitlist'
       order by w.queued_at, w.user_id
       limit public.places_left(v_event)
    ) n
   where r.event_id = p_event_id and r.user_id = n.user_id;
end;
$$;

-- What a person's RSVP is now, as rsvp_going and rsvp_cancel return it. The caller holds the
-- event's row.
create function private.rsvp_answer(p_event public.events, p_user_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('status', r.status, 'going', public.going_count(p_event),
                            'places_left', public.places_left(p_event))
         || case when r.status = 'waitlist'
              then jsonb_build_object('position', private.waitlist_position(r.event_id, r.user_id))
              else '{}'::jsonb end
    from public.event_rsvps r
   where r.event_id = p_event.id and r.user_id = p_user_id
$$;

-- A deleted account gives its place to the first on the waitlist, as a cancel does.
create function private.event_rsvps_place_freed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.events e where e.id = old.event_id for update;
  perform private.move_up_waitlist(old.event_id);
  return null;
end;
$$;

create trigger event_rsvps_place_freed
  after delete on public.event_rsvps
  for each row when (old.status = 'going')
  execute function private.event_rsvps_place_freed();

-- ---------------------------------------------------------------------------
-- Going and Cancel (12.7). The names and what they return are as before:
--   {"status", "going": n, "places_left": n}, and with status waitlist also "position": n
-- rsvp_going is the button's main tap: Going where there is a place, the waitlist where it is
-- full, and a request (pending) where the organiser approves each person. rsvp_cancel gives up a
-- place, a waitlist spot or a request, until the start; a place goes to the first on the waitlist.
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
begin
  v_event := private.lock_event_before_start(p_event_id);
  if v_event.status <> 'confirmed' then
    perform private.refuse_event('CF011', 'not_open', 'this event is not open');
  end if;

  select r.status into v_status
    from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user;
  if v_status = 'declined' then
    perform private.refuse_event('CF015', 'declined', 'the organisers could not give you a place');
  end if;

  if v_status is null or v_status = 'cancelled' then
    -- Nobody passes the people already waiting.
    perform private.move_up_waitlist(p_event_id);
    if v_event.audience <> 'open' then
      v_status := 'pending';
    elsif public.places_left(v_event) > 0 then
      v_status := 'going';
    else
      v_status := 'waitlist';
    end if;
    -- The time after the lock, so the order people joined is the order they got their places.
    insert into public.event_rsvps (event_id, user_id, status, updated_at, queued_at)
    values (p_event_id, v_user, v_status, clock_timestamp(),
            case when v_status = 'waitlist' then clock_timestamp() end)
    on conflict (event_id, user_id)
      do update set status = excluded.status, updated_at = excluded.updated_at,
                    queued_at = excluded.queued_at;
  end if;

  return private.rsvp_answer(v_event, v_user);
end;
$$;

create or replace function public.rsvp_cancel(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
  v_status public.rsvp_status;
begin
  v_event := private.lock_event_before_start(p_event_id);

  select r.status into v_status
    from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user;
  if v_status is null or v_status = 'declined' then
    perform private.refuse_event('CF014', 'not_going', 'you are not going to this event');
  end if;

  if v_status <> 'cancelled' then
    update public.event_rsvps r
       set status = 'cancelled', queued_at = null, updated_at = clock_timestamp()
     where r.event_id = p_event_id and r.user_id = v_user;
    perform private.move_up_waitlist(p_event_id);
  end if;

  return private.rsvp_answer(v_event, v_user);
end;
$$;

-- Everything the event button and its line need (12.7), for the person asking; null for an event
-- people cannot read.
--   status       the event's: confirmed, cancelled or done
--   audience, going, capacity, places_left
--   mine         {status, position}: MyRsvp. status is none, going, waitlist, pending, declined, or
--                closed for a request nobody answered before the start; position only on waitlist
--   button       EventButtonState: {kind, places_left?, position?}, or null once it has started.
--                kind is going, youAreGoing, joinWaitlist, onWaitlist, request, requestSent or
--                cancelled
--   cancelled    {by, at, reason} or null; by is the organiser's name, null if it is not kept
create function public.event_button(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
  v_state public.event_status;
  v_mine text;
  v_place integer;
  v_left integer;
  v_started boolean;
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to see events');
  end if;
  select e.* into v_event from public.events e
   where e.id = p_event_id and e.status in ('confirmed', 'cancelled', 'done') and not e.withdrawn;
  if not found then
    return null;
  end if;
  v_state := private.event_state(v_event);
  v_started := v_event.starts_at <= now();
  v_left := public.places_left(v_event);
  v_place := private.waitlist_position(p_event_id, v_user);
  select case r.status when 'cancelled' then 'none'
                       when 'pending' then case when v_started then 'closed' else 'pending' end
                       else r.status::text end
    into v_mine
    from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user;
  v_mine := coalesce(v_mine, 'none');

  return jsonb_build_object(
    'status', v_state,
    'audience', v_event.audience,
    'going', public.going_count(v_event),
    'capacity', v_event.capacity,
    'places_left', v_left,
    'mine', jsonb_build_object('status', v_mine)
      || case when v_mine = 'waitlist' then jsonb_build_object('position', v_place) else '{}'::jsonb end,
    'button', case
      when v_state = 'cancelled' then jsonb_build_object('kind', 'cancelled')
      when v_started or v_state = 'done' then null
      when v_mine = 'going' then jsonb_build_object('kind', 'youAreGoing')
      when v_mine = 'waitlist' then jsonb_build_object('kind', 'onWaitlist', 'position', v_place)
      when v_mine = 'pending' then jsonb_build_object('kind', 'requestSent')
      when v_event.audience <> 'open' then jsonb_build_object('kind', 'request')
      when v_left > 0 then jsonb_build_object('kind', 'going', 'places_left', v_left)
      else jsonb_build_object('kind', 'joinWaitlist') end,
    'cancelled', case when v_state = 'cancelled' and v_event.cancelled_at is not null then
      jsonb_build_object(
        'by', (select r.display_name from public.community_roles r
                where r.community_id = v_event.community_id and r.user_id = v_event.cancelled_by),
        'at', v_event.cancelled_at,
        'reason', v_event.cancel_reason) end);
end;
$$;

-- The caller's own places, waitlist spots and requests at events not over yet, for lists of
-- events. status as `mine` in event_button; an event not here is none.
create function public.my_rsvps()
returns table (event_id uuid, status text, queue_position integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.event_id,
         case when r.status = 'pending' and e.starts_at <= now() then 'closed' else r.status::text end,
         private.waitlist_position(r.event_id, r.user_id)
    from public.event_rsvps r
    join public.events e on e.id = r.event_id
   where r.user_id = (select auth.uid())
     and r.status <> 'cancelled'
     and e.ends_at > now()
   order by e.starts_at, e.id
$$;

-- ---------------------------------------------------------------------------
-- Organisers and co-hosts (13.5 to 13.12)
-- ---------------------------------------------------------------------------

-- One event as its organiser reads it: OrganiserEvent, less what its card already has.
create function private.organiser_event_item(p_event public.events)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_event.id,
    'title', p_event.title,
    'description', p_event.description,
    'cafe_id', p_event.cafe_id,
    'starts_at', p_event.starts_at,
    'ends_at', p_event.ends_at,
    'capacity', p_event.capacity,
    'going', public.going_count(p_event),
    'places_left', public.places_left(p_event),
    'audience', p_event.audience,
    'repeat', p_event.repeats,
    'series_id', p_event.series_id,
    'state', private.event_state(p_event),
    'pending', (select count(*) from public.event_rsvps r
                 where r.event_id = p_event.id and r.status = 'pending' and p_event.starts_at > now()),
    'waitlist', (select count(*) from public.event_rsvps r
                  where r.event_id = p_event.id and r.status = 'waitlist'),
    'attended', (select count(*) from public.event_attendance a where a.event_id = p_event.id),
    -- Time and café can no longer change.
    'locked', now() >= p_event.starts_at - interval '3 hours',
    'note', coalesce(latest.note, ''),
    'answer_by', latest.answer_by,
    -- Why the café said no the last time it was asked, about the event or a change to it.
    'decline_reason', case when latest.status = 'declined' then latest.reason end,
    -- A new time or café the café has not answered yet.
    'change', case when latest.kind = 'change' and latest.status = 'open' and latest.answer_by > now()
      then jsonb_build_object('cafe_id', latest.cafe_id, 'starts_at', latest.starts_at,
                              'ends_at', latest.ends_at, 'answer_by', latest.answer_by) end,
    'cancel_reason', p_event.cancel_reason)
    from (select 1) one
    left join lateral (
      select q.* from public.event_requests q where q.event_id = p_event.id order by q.id desc limit 1
    ) latest on true
$$;

-- Every event of a community, soonest first, for the people who run it. One that ended more than a
-- day ago is left out.
create function public.organiser_events(p_community_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.runs_community(p_community_id) then
    perform private.refuse_event('42501', 'not_organiser', 'only this community''s organisers can read this');
  end if;
  return coalesce((
    select jsonb_agg(private.organiser_event_item(e) order by e.starts_at, e.id)
      from public.events e
     where e.community_id = p_community_id and e.ends_at > now() - interval '1 day'
  ), '[]'::jsonb);
end;
$$;

-- Propose an event: the café has 48 hours to answer, and never past the first start. Weekly makes
-- 4 events and monthly 3, answered as one. The café's hours are checked for the first.
-- The same proposal again, while the first is waiting or confirmed, returns the first.
--   {event_ids: [...], answer_by}
create function public.propose_event(
  p_community_id uuid,
  p_cafe_id uuid,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_capacity integer,
  p_description text default '',
  p_audience text default 'open',
  p_repeat text default 'none',
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''), E' \t\r\n');
  v_description text := btrim(coalesce(p_description, ''), E' \t\r\n');
  v_note text := btrim(coalesce(p_note, ''), E' \t\r\n');
  v_event public.events;
  v_series uuid;
  v_answer_by timestamptz;
  v_start timestamptz;
  v_id uuid;
  v_ids uuid[] := '{}';
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to propose an event');
  end if;
  -- One proposal at a time per community, so a second tap finds the first.
  perform 1 from public.communities c where c.id = p_community_id for no key update;
  if not private.runs_community(p_community_id) then
    perform private.refuse_event('42501', 'not_organiser', 'only this community''s organisers can propose events');
  end if;
  if v_title = '' then
    perform private.refuse_event('22023', 'no_title', 'an event has a title');
  end if;
  perform private.check_event_text(v_title, 60, 'title');
  perform private.check_event_text(v_description, 400, 'description');
  perform private.check_event_text(v_note, 300, 'note');
  if p_capacity is null or p_capacity not between 4 and 60 then
    perform private.refuse_event('22023', 'capacity', 'an event has 4 to 60 places');
  end if;
  if p_audience is null or p_audience not in ('open', 'women', 'adults') then
    perform private.refuse_event('22023', 'audience', 'audience is open, women or adults');
  end if;
  if p_repeat is null or p_repeat not in ('none', 'weekly', 'monthly') then
    perform private.refuse_event('22023', 'repeat', 'repeat is none, weekly or monthly');
  end if;

  select e.* into v_event from public.events e
   where e.community_id = p_community_id and e.cafe_id = p_cafe_id and e.title = v_title
     and e.starts_at = p_starts_at and e.ends_at = p_ends_at
     and private.event_state(e) in ('requested', 'confirmed')
   order by e.created_at, e.id
   limit 1;
  if found then
    return (
      select jsonb_build_object(
               'event_ids', jsonb_agg(e.id order by e.starts_at, e.id),
               'answer_by', (select q.answer_by from public.event_requests q
                              where q.event_id = v_event.id order by q.id desc limit 1))
        from public.events e
       where e.id = v_event.id or e.series_id = v_event.series_id);
  end if;

  perform private.check_event_time(p_cafe_id, p_starts_at, p_ends_at);

  v_answer_by := least(now() + interval '48 hours', p_starts_at);
  if p_repeat <> 'none' then
    v_series := gen_random_uuid();
  end if;
  for i in 0 .. case p_repeat when 'weekly' then 3 when 'monthly' then 2 else 0 end loop
    v_start := (p_starts_at at time zone c_tz
      + i * case p_repeat when 'monthly' then interval '1 month' else interval '7 days' end) at time zone c_tz;
    insert into public.events (community_id, cafe_id, title, description, starts_at, ends_at, capacity,
                               status, audience, repeats, series_id)
    values (p_community_id, p_cafe_id, v_title, v_description, v_start, v_start + (p_ends_at - p_starts_at),
            p_capacity, 'requested', p_audience, p_repeat, v_series)
    returning id into v_id;
    insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, note, requested_by, answer_by)
    values (v_id, 'new', p_cafe_id, v_start, v_start + (p_ends_at - p_starts_at), v_note, v_user, v_answer_by);
    v_ids := v_ids || v_id;
  end loop;

  return jsonb_build_object('event_ids', to_jsonb(v_ids), 'answer_by', v_answer_by);
end;
$$;

-- Change an event (13.8); a null leaves that part as it is. Places and description change at once,
-- and more places move the waitlist up. A new time or café is a new request to the café: a
-- confirmed event stands as it was until the café says yes, and one still waiting changes with its
-- request, whose 48 hours start again. A repeating event changes by itself.
--   {requested, answer_by}  requested: a new time or café is with the café
create function public.change_event(
  p_event_id uuid,
  p_capacity integer default null,
  p_description text default null,
  p_cafe_id uuid default null,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_counting public.events;
  v_state public.event_status;
  v_open public.event_requests;
  v_description text := btrim(p_description, E' \t\r\n');
  v_cafe uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_moves boolean;
  v_requested boolean;
begin
  v_event := private.lock_event_as_organiser(p_event_id, false);
  v_state := private.event_state(v_event);
  if v_state not in ('confirmed', 'requested') then
    perform private.refuse_event('CF011', 'not_open', 'this event can no longer change');
  end if;

  if p_capacity is not null then
    if p_capacity not between 4 and 60 then
      perform private.refuse_event('22023', 'capacity', 'an event has 4 to 60 places');
    end if;
    -- Places taken, walk-ins included: what is gone from a very large capacity.
    v_counting := v_event;
    v_counting.capacity := 32000;
    if p_capacity < 32000 - public.places_left(v_counting) then
      perform private.refuse_event('22023', 'below_going', 'more people than that are going');
    end if;
  end if;
  perform private.check_event_text(v_description, 400, 'description');

  v_cafe := coalesce(p_cafe_id, v_event.cafe_id);
  v_start := coalesce(p_starts_at, v_event.starts_at);
  v_end := coalesce(p_ends_at, v_event.ends_at);
  v_moves := (v_cafe, v_start, v_end) is distinct from (v_event.cafe_id, v_event.starts_at, v_event.ends_at);
  v_requested := v_moves or (v_state = 'requested'
    and (p_cafe_id is not null or p_starts_at is not null or p_ends_at is not null));

  select q.* into v_open from public.event_requests q
   where q.event_id = p_event_id and q.status = 'open' and q.answer_by > clock_timestamp();

  -- The same change again keeps the request that is waiting.
  if v_moves and (v_open.id is null
      or (v_cafe, v_start, v_end) is distinct from (v_open.cafe_id, v_open.starts_at, v_open.ends_at)) then
    if clock_timestamp() >= v_event.starts_at - interval '3 hours' then
      perform private.refuse_event('CF016', 'locked', 'time and café are locked in the last 3 hours');
    end if;
    perform private.check_event_time(v_cafe, v_start, v_end);
    update public.event_requests q set status = 'withdrawn'
     where q.event_id = p_event_id and q.status = 'open';
    insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, note, requested_by, answer_by)
    values (p_event_id, case v_state when 'confirmed' then 'change' else 'new' end, v_cafe, v_start, v_end,
            coalesce((select q.note from public.event_requests q
                       where q.event_id = p_event_id order by q.id desc limit 1), ''),
            (select auth.uid()),
            -- A change to a confirmed event is answered before its time and café lock.
            case v_state when 'confirmed'
              then least(now() + interval '48 hours', v_event.starts_at - interval '3 hours', v_start)
              else least(now() + interval '48 hours', v_start) end)
    returning * into v_open;
    if v_state = 'requested' then
      update public.events e set cafe_id = v_cafe, starts_at = v_start, ends_at = v_end
       where e.id = p_event_id;
    end if;
  end if;

  update public.events e
     set capacity = coalesce(p_capacity, e.capacity), description = coalesce(v_description, e.description)
   where e.id = p_event_id;
  perform private.move_up_waitlist(p_event_id);

  return jsonb_build_object('requested', v_requested,
    'answer_by', case when v_requested then v_open.answer_by end);
end;
$$;

-- Cancel an event (13.9), waiting or confirmed, at any time until it ends. It cannot be undone.
-- 'rest' also cancels the later events of a repeating one. Everyone keeps their RSVP row.
--   {cancelled: [ids]}
create function public.cancel_event(p_event_id uuid, p_reason text default '', p_scope text default 'one')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_reason text := nullif(btrim(coalesce(p_reason, ''), E' \t\r\n'), '');
  v_ids uuid[];
begin
  if p_scope is null or p_scope not in ('one', 'rest') then
    perform private.refuse_event('22023', 'scope', 'scope is one or rest');
  end if;
  perform private.check_event_text(v_reason, 300, 'reason');
  v_event := private.lock_event_as_organiser(p_event_id, p_scope = 'rest');
  if v_event.status <> 'cancelled' and private.event_state(v_event) not in ('confirmed', 'requested') then
    perform private.refuse_event('CF011', 'not_open', 'this event can no longer be cancelled');
  end if;

  with gone as (
    update public.events e
       set status = 'cancelled', withdrawn = (e.status = 'requested'), cancelled_at = clock_timestamp(),
           cancelled_by = (select auth.uid()), cancel_reason = v_reason
     where (e.id = p_event_id
            or (p_scope = 'rest' and e.series_id = v_event.series_id and e.starts_at > v_event.starts_at))
       and private.event_state(e) in ('confirmed', 'requested')
    returning e.id, e.starts_at
  )
  select array_agg(g.id order by g.starts_at, g.id) into v_ids from gone g;
  update public.event_requests q set status = 'withdrawn'
   where q.event_id = any (v_ids) and q.status = 'open';

  return jsonb_build_object('cancelled', to_jsonb(coalesce(v_ids, array[p_event_id])));
end;
$$;

-- People asking to join an approval event (13.10), in the order they asked: a name, and how many of
-- the community's events they came to. Never a number. Empty once the event has started.
--   [{user_id, name, came_to}]
create function public.event_join_requests(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  select e.* into v_event from public.events e where e.id = p_event_id;
  if not found or not private.runs_community(v_event.community_id) then
    perform private.refuse_event('42501', 'not_organiser', 'only this event''s organisers can read this');
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'user_id', r.user_id,
             'name', private.customer_name(r.user_id),
             'came_to', (select count(*) from public.event_attendance a
                           join public.events o on o.id = a.event_id
                          where a.user_id = r.user_id and o.community_id = v_event.community_id)
           ) order by r.updated_at, r.user_id)
      from public.event_rsvps r
     where r.event_id = p_event_id and r.status = 'pending'
       and v_event.status = 'confirmed' and v_event.starts_at > now()
  ), '[]'::jsonb);
end;
$$;

-- Answer one of them: 'approve' while there is a place, 'waitlist' when it is full (13.11; the
-- queue is the order of these answers), or 'decline'. Putting someone on the waitlist when a place
-- has come free gives them the place. Returns their RSVP as rsvp_going does.
create function public.answer_join_request(p_event_id uuid, p_user_id uuid, p_answer text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_was public.rsvp_status;
  v_now public.rsvp_status;
begin
  v_event := private.lock_event_as_organiser(p_event_id, false);
  if p_answer = 'approve' then v_now := 'going';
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

  select r.status into v_was
    from public.event_rsvps r where r.event_id = p_event_id and r.user_id = p_user_id;
  -- Already answered this way, and perhaps moved up since.
  if v_was = v_now or (v_now = 'waitlist' and v_was = 'going') then
    return private.rsvp_answer(v_event, p_user_id);
  end if;
  if v_was is distinct from 'pending' then
    perform private.refuse_event('CF018', 'no_request', 'this person is not asking to join');
  end if;

  perform private.move_up_waitlist(p_event_id);
  if v_now = 'going' and public.places_left(v_event) = 0 then
    perform private.refuse_event('CF013', 'full', 'this event is full');
  end if;
  update public.event_rsvps r
     set status = v_now, updated_at = clock_timestamp(),
         queued_at = case when v_now = 'waitlist' then clock_timestamp() end
   where r.event_id = p_event_id and r.user_id = p_user_id;
  perform private.move_up_waitlist(p_event_id);
  return private.rsvp_answer(v_event, p_user_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- The host café (14.3, 17.1). Owners only: on their own phone (owner_...) as the signed-in owner of
-- that café, or on the counter phone (counter_...) with an owner's shift. A barista's shift sees no
-- requests and answers none.
-- ---------------------------------------------------------------------------

-- One request as the café reads it: EventRequest. open is false once it lapsed or was taken back.
create function private.event_request_item(p_request public.event_requests)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'event_id', e.id,
    'community', jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind,
      'past_events', (select count(*) from public.events o
                       where o.community_id = m.id and o.status in ('confirmed', 'done') and o.ends_at <= now())),
    'organiser', (select r.display_name from public.community_roles r
                   where r.community_id = m.id
                   order by (r.user_id = p_request.requested_by) desc nulls last, r.created_at, r.user_id
                   limit 1),
    'title', e.title,
    'starts_at', p_request.starts_at,
    'ends_at', p_request.ends_at,
    'capacity', e.capacity,
    'audience', e.audience,
    'repeat', e.repeats,
    'note', p_request.note,
    'answer_by', p_request.answer_by,
    'is_change', p_request.kind = 'change',
    'open', p_request.status = 'open' and p_request.answer_by > now(),
    'answered', case when p_request.status in ('accepted', 'declined') then jsonb_build_object(
      'by', (select s.display_name from public.cafe_staff s where s.id = p_request.answered_by),
      'at', p_request.answered_at,
      'accepted', p_request.status = 'accepted') end)
    from public.events e
    join public.communities m on m.id = e.community_id
   where e.id = p_request.event_id
$$;

-- The requests a café still has to answer, soonest event first; a repeating proposal once.
create function private.event_requests_at(p_cafe_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(private.event_request_item(o.request)
                            order by (o.request).starts_at, (o.request).id), '[]'::jsonb)
    from (
      select distinct on (case q.kind when 'new' then coalesce(e.series_id, e.id) else e.id end, q.kind)
             q as request
        from public.event_requests q
        join public.events e on e.id = q.event_id
       where q.cafe_id = p_cafe_id and q.status = 'open' and q.answer_by > now()
         and e.status = case q.kind when 'new' then 'requested'::public.event_status
                                    else 'confirmed'::public.event_status end
       order by case q.kind when 'new' then coalesce(e.series_id, e.id) else e.id end, q.kind, q.starts_at
    ) o
$$;

-- The last time a café was asked about an event. No row gives a null id.
create function private.last_event_request(p_event_id uuid, p_cafe_id uuid)
returns public.event_requests
language sql
stable
set search_path = ''
as $$
  select q.* from public.event_requests q
   where q.event_id = p_event_id and q.cafe_id = p_cafe_id
   order by q.id desc limit 1
$$;

-- The café where the signed-in person, as its owner, was last asked about this event, or null.
create function private.asked_cafe_of_owner(p_event_id uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  select q.cafe_id from public.event_requests q
   where q.event_id = p_event_id and public.is_owner_at(q.cafe_id)
   order by q.id desc limit 1
$$;

-- The live shift of an owner, or 42501.
create function private.live_owner_shift(p_shift_token text)
returns private.staff_shifts
language plpgsql
stable
set search_path = ''
as $$
declare
  v_shift private.staff_shifts := private.live_shift(p_shift_token);
begin
  if not exists (
    select 1 from public.cafe_staff s where s.id = v_shift.cafe_staff_id and s.role = 'owner'
  ) then
    perform private.refuse_event('42501', 'not_owner', 'only an owner answers event requests');
  end if;
  return v_shift;
end;
$$;

-- The first answer counts. A later one, or a second tap, changes nothing and hears who answered.
--   {already: {by, at, accepted} or null, state}  state: the event's status now
-- One answer covers every event of a repeating proposal that is still waiting on this café.
create function private.answer_event_request(
  p_event_id uuid, p_cafe_id uuid, p_staff_id uuid, p_accept boolean, p_reason text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
  v_request public.event_requests;
  v_reason text := case when not p_accept then nullif(btrim(coalesce(p_reason, ''), E' \t\r\n'), '') end;
begin
  if p_accept is null then
    perform private.refuse_event('22023', 'answer', 'accept is true or false');
  end if;
  perform private.check_event_text(v_reason, 300, 'reason');
  v_event := private.lock_event_run(p_event_id, true);
  v_request := private.last_event_request(p_event_id, p_cafe_id);
  if v_request.id is null then
    perform private.refuse_event('P0002', 'not_found', 'no such request at this café');
  end if;

  if v_request.status in ('accepted', 'declined') then
    return jsonb_build_object('already', private.event_request_item(v_request) -> 'answered',
                              'state', private.event_state(v_event));
  end if;
  if v_request.status = 'lapsed'
     or (v_request.status = 'open' and v_request.answer_by <= clock_timestamp()) then
    perform private.refuse_event('CF017', 'lapsed', 'this request was not answered in time');
  end if;
  if v_request.status = 'withdrawn'
     or v_event.status <> case v_request.kind when 'new' then 'requested'::public.event_status
                                              else 'confirmed'::public.event_status end then
    perform private.refuse_event('CF011', 'not_open', 'this request was taken back');
  end if;

  if v_request.kind = 'new' then
    with answered as (
      update public.event_requests q
         set status = case when p_accept then 'accepted' else 'declined' end,
             answered_at = clock_timestamp(), answered_by = p_staff_id, reason = v_reason
        from public.events e
       where e.id = q.event_id and e.status = 'requested'
         and (e.id = p_event_id or e.series_id = v_event.series_id)
         and q.cafe_id = p_cafe_id and q.kind = 'new' and q.status = 'open'
         and q.answer_by > clock_timestamp()
      returning q.event_id
    )
    update public.events e
       set status = case when p_accept then 'confirmed'::public.event_status
                         else 'declined'::public.event_status end
      from answered a
     where e.id = a.event_id;
  else
    update public.event_requests q
       set status = case when p_accept then 'accepted' else 'declined' end,
           answered_at = clock_timestamp(), answered_by = p_staff_id, reason = v_reason
     where q.id = v_request.id;
    if p_accept then
      -- Everyone keeps their place at the new time.
      update public.events e
         set cafe_id = v_request.cafe_id, starts_at = v_request.starts_at, ends_at = v_request.ends_at
       where e.id = p_event_id;
    end if;
  end if;

  return jsonb_build_object('already', null, 'state',
    (select private.event_state(e) from public.events e where e.id = p_event_id));
end;
$$;

create function public.owner_event_requests(p_cafe_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner_at(p_cafe_id) then
    perform private.refuse_event('42501', 'not_owner', 'only an owner of this café can read this');
  end if;
  return private.event_requests_at(p_cafe_id);
end;
$$;

-- One request, also after it was answered; null when the caller's café was never asked.
create function public.owner_event_request(p_event_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.event_request_item(private.last_event_request(p_event_id, c.id))
    from (select private.asked_cafe_of_owner(p_event_id) as id) c
   where c.id is not null
$$;

create function public.owner_answer_event(p_event_id uuid, p_accept boolean, p_reason text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cafe uuid := private.asked_cafe_of_owner(p_event_id);
begin
  if v_cafe is null then
    perform private.refuse_event('42501', 'not_owner', 'only an owner of the café that was asked can answer');
  end if;
  return private.answer_event_request(p_event_id, v_cafe, (
    select s.id from public.cafe_staff s
     where s.cafe_id = v_cafe and s.user_id = (select auth.uid()) and s.role = 'owner' and s.removed_at is null
     order by s.created_at, s.id limit 1
  ), p_accept, p_reason);
end;
$$;

create function public.counter_event_requests(p_shift_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts := private.live_owner_shift(p_shift_token);
begin
  return private.event_requests_at(v_shift.cafe_id);
end;
$$;

create function public.counter_event_request(p_shift_token text, p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts := private.live_owner_shift(p_shift_token);
begin
  return private.event_request_item(private.last_event_request(p_event_id, v_shift.cafe_id));
end;
$$;

create function public.counter_answer_event(
  p_shift_token text, p_event_id uuid, p_accept boolean, p_reason text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts := private.live_owner_shift(p_shift_token);
begin
  return private.answer_event_request(p_event_id, v_shift.cafe_id, v_shift.cafe_staff_id, p_accept, p_reason);
end;
$$;

-- ---------------------------------------------------------------------------
-- For a daily job: writes down what already reads as lapsed. Returns how many events lapsed.
-- A confirmed event whose change ran out stays as it was.
-- ---------------------------------------------------------------------------
create function public.lapse_event_requests()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lapsed integer;
begin
  perform 1 from public.events e
    where exists (select 1 from public.event_requests q
                   where q.event_id = e.id and q.status = 'open' and q.answer_by <= now())
    order by e.id for update;
  update public.event_requests q set status = 'lapsed' where q.status = 'open' and q.answer_by <= now();
  update public.events e set status = 'lapsed'
   where e.status = 'requested' and private.event_state(e) = 'lapsed';
  get diagnostics v_lapsed = row_count;
  return v_lapsed;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke all on function private.refuse_event(text, text, text) from public, anon, authenticated;
revoke all on function private.event_state(public.events) from public, anon, authenticated;
revoke all on function private.runs_community(uuid) from public, anon, authenticated;
revoke all on function private.lock_event_run(uuid, boolean) from public, anon, authenticated;
revoke all on function private.lock_event_as_organiser(uuid, boolean) from public, anon, authenticated;
revoke all on function private.inside_cafe_hours(jsonb, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function private.check_event_time(uuid, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function private.check_event_text(text, integer, text) from public, anon, authenticated;
revoke all on function private.waitlist_position(uuid, uuid) from public, anon, authenticated;
revoke all on function private.move_up_waitlist(uuid) from public, anon, authenticated;
revoke all on function private.rsvp_answer(public.events, uuid) from public, anon, authenticated;
revoke all on function private.event_rsvps_place_freed() from public, anon, authenticated;
revoke all on function private.organiser_event_item(public.events) from public, anon, authenticated;
revoke all on function private.event_request_item(public.event_requests) from public, anon, authenticated;
revoke all on function private.event_requests_at(uuid) from public, anon, authenticated;
revoke all on function private.last_event_request(uuid, uuid) from public, anon, authenticated;
revoke all on function private.asked_cafe_of_owner(uuid) from public, anon, authenticated;
revoke all on function private.live_owner_shift(text) from public, anon, authenticated;
revoke all on function private.answer_event_request(uuid, uuid, uuid, boolean, text) from public, anon, authenticated;

revoke all on function public.event_button(uuid) from public, anon, authenticated;
revoke all on function public.my_rsvps() from public, anon, authenticated;
revoke all on function public.organiser_events(uuid) from public, anon, authenticated;
revoke all on function public.propose_event(uuid, uuid, text, timestamptz, timestamptz, integer, text, text, text, text)
  from public, anon, authenticated;
revoke all on function public.change_event(uuid, integer, text, uuid, timestamptz, timestamptz)
  from public, anon, authenticated;
revoke all on function public.cancel_event(uuid, text, text) from public, anon, authenticated;
revoke all on function public.event_join_requests(uuid) from public, anon, authenticated;
revoke all on function public.answer_join_request(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.owner_event_requests(uuid) from public, anon, authenticated;
revoke all on function public.owner_event_request(uuid) from public, anon, authenticated;
revoke all on function public.owner_answer_event(uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.counter_event_requests(text) from public, anon, authenticated;
revoke all on function public.counter_event_request(text, uuid) from public, anon, authenticated;
revoke all on function public.counter_answer_event(text, uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.lapse_event_requests() from public, anon, authenticated;

grant execute on function public.event_button(uuid) to authenticated, service_role;
grant execute on function public.my_rsvps() to authenticated, service_role;
grant execute on function public.organiser_events(uuid) to authenticated, service_role;
grant execute on function public.propose_event(uuid, uuid, text, timestamptz, timestamptz, integer, text, text, text, text)
  to authenticated, service_role;
grant execute on function public.change_event(uuid, integer, text, uuid, timestamptz, timestamptz)
  to authenticated, service_role;
grant execute on function public.cancel_event(uuid, text, text) to authenticated, service_role;
grant execute on function public.event_join_requests(uuid) to authenticated, service_role;
grant execute on function public.answer_join_request(uuid, uuid, text) to authenticated, service_role;
grant execute on function public.owner_event_requests(uuid) to authenticated, service_role;
grant execute on function public.owner_event_request(uuid) to authenticated, service_role;
grant execute on function public.owner_answer_event(uuid, boolean, text) to authenticated, service_role;
-- The counter phone has no user session: the shift token is what authorises it.
grant execute on function public.counter_event_requests(text) to anon, authenticated, service_role;
grant execute on function public.counter_event_request(text, uuid) to anon, authenticated, service_role;
grant execute on function public.counter_answer_event(text, uuid, boolean, text) to anon, authenticated, service_role;
grant execute on function public.lapse_event_requests() to service_role;
