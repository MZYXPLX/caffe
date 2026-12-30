-- Somebody who is not verified reads the title, the community, the day and the area of an event, and nothing that says
-- what time it is at. So for them it is on until the end of its day in Lahore, whether it is over or not, and nothing
-- they can ask answers differently in the middle of that day. docs/contracts/events-access.md, "Nothing that moves with
-- the clock".

-- ---------------------------------------------------------------------------
-- 1. What depends on the clock, as one person may know it. p_access is what private.event_access said.
-- ---------------------------------------------------------------------------
create function private.event_over(p_event public.events, p_access text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_access is not distinct from 'full' then
    return p_event.ends_at <= now();
  end if;
  return private.lahore_date(p_event.starts_at) < private.lahore_date(now());
end;
$$;

-- As private.event_state, which is for who may know the time.
create function private.shown_state(p_event public.events, p_access text)
returns public.event_status
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_access is not distinct from 'full' or p_event.status not in ('confirmed', 'done') then
    return private.event_state(p_event);
  end if;
  return case when private.event_over(p_event, p_access) then 'done' else 'confirmed' end::public.event_status;
end;
$$;

-- As private.my_place: a request does not close at the start, and a place in the queue is a number.
create function private.shown_place(p_event public.events, p_user uuid, p_access text)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_mine constant jsonb := private.my_place(p_event, p_user);
begin
  if p_access is not distinct from 'full' then
    return v_mine;
  elsif v_mine ->> 'status' = 'closed' then
    return '{"status": "pending"}';
  end if;
  return v_mine - 'position';
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Who sees it. The café is no news to its own staff, and only a café with a card has staff: who worked at one that
--    lost its card stays on its list (20270119100000_cafe_card.sql), and is a guest like any other until it gets one.
-- ---------------------------------------------------------------------------
create or replace function private.audience_access(p_user uuid, p_event public.events)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return (
    select case
      when p_event.audience = 'women' and not (runs.it or works.there or private.is_verified_woman(p_user)) then 'none'
      when works.there or private.is_verified(p_user) then 'full'
      else 'locked'
    end
      from public.communities m
      cross join lateral (
        select exists (select 1 from public.community_roles r
                        where r.community_id = m.id and r.user_id = p_user) as it
      ) runs
      cross join lateral (
        select exists (select 1 from public.cafe_staff s join public.cafes c on c.id = s.cafe_id and c.has_card
                        where s.cafe_id = p_event.cafe_id and s.user_id = p_user and s.removed_at is null) as there
      ) works
     where m.id = p_event.community_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. An event as the lists and its page have it. New: whether its café has a card, for who sees it in full.
-- ---------------------------------------------------------------------------
create or replace function private.event_item(p_event public.events, p_user uuid, p_access text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return (
    select jsonb_build_object(
             'id', p_event.id,
             'title', private.shown_title(p_event, p_access),
             'verify', p_access is distinct from 'full',
             'status', private.shown_state(p_event, p_access),
             'community', jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind, 'mark', m.mark),
             'day', private.lahore_date(p_event.starts_at),
             'area', private.shown_area(p_event, p_access),
             'mine', private.shown_place(p_event, p_user, p_access))
           || case when p_access = 'full' then jsonb_build_object(
             'starts_at', p_event.starts_at,
             'ends_at', p_event.ends_at,
             'cafe', jsonb_build_object('id', c.id, 'brand_id', c.brand_id, 'name', c.name,
               'short_name', coalesce(c.short_name, c.name), 'area', c.area, 'city', c.city,
               'building', c.building, 'paint', c.paint, 'has_card', c.has_card),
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
     where m.id = p_event.community_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. The lists. By day; within a day the ones in full by their time, then the others by the community's name.
-- ---------------------------------------------------------------------------
create or replace function public.community_events(p_community_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(private.event_item(e, me.id, a.access)
           order by private.lahore_date(e.starts_at), case when a.access = 'full' then e.starts_at end, m.name, e.id), '[]'::jsonb)
    from (select (select auth.uid()) as id) me
    cross join public.events e
    join public.communities m on m.id = e.community_id
    cross join lateral (select private.event_access(me.id, e) as access) a
   where e.status = 'confirmed' and e.ends_at > (select private.lahore_midnight())
     and (p_community_id is null or e.community_id = p_community_id)
     and a.access <> 'none' and not private.event_over(e, a.access)
$$;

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
    select jsonb_agg(private.event_item(e, v_user, a.access)
             order by private.lahore_date(e.starts_at), case when a.access = 'full' then e.starts_at end, m.name, e.id)
      from public.event_rsvps r
      join public.events e on e.id = r.event_id
      join public.communities m on m.id = e.community_id
      cross join lateral (select private.event_access(v_user, e) as access) a
     where r.user_id = v_user and r.status in ('going', 'held', 'waitlist', 'pending')
       and e.status = 'confirmed' and e.ends_at > (select private.lahore_midnight())
       and a.access <> 'none' and not private.event_over(e, a.access)
  ), '[]'::jsonb);
end;
$$;

create or replace function public.my_rsvps()
returns table (event_id uuid, status text, queue_position integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.event_id,
         case when a.access = 'full' and r.status = 'pending' and e.starts_at <= now() then 'closed' else r.status::text end,
         case when a.access = 'full' then private.waitlist_position(r.event_id, r.user_id) end
    from public.event_rsvps r
    join public.events e on e.id = r.event_id
    join public.communities m on m.id = e.community_id
    cross join lateral (select private.event_access(r.user_id, e) as access) a
   where r.user_id = (select auth.uid())
     and r.status <> 'cancelled'
     and e.ends_at > (select private.lahore_midnight())
     and a.access <> 'none' and not private.event_over(e, a.access)
   order by private.lahore_date(e.starts_at), case when a.access = 'full' then e.starts_at end, m.name, e.id
$$;

-- ---------------------------------------------------------------------------
-- 5. What somebody can do: the refusals, and what a cancelled place answers.
-- ---------------------------------------------------------------------------
create or replace function private.lock_event_before_start(p_event_id uuid)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := (select auth.uid());
  v_event public.events;
  v_access text;
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to answer an event');
  end if;
  -- The person first, as when a verification is taken back: a place is never given while that happens.
  perform 1 from public.users u where u.id = v_user for key share;
  v_event := private.lock_event_run(p_event_id, false);
  v_access := private.event_access(v_user, v_event);
  if v_access = 'none' then
    perform private.refuse_event('P0002', 'not_found', 'no such event');
  elsif v_access <> 'full' then
    -- Before anything that the time decides.
    perform private.require_verified(v_user);
  end if;
  if clock_timestamp() >= v_event.starts_at then
    perform private.refuse_event('CF012', 'started', 'this event has started');
  end if;
  return v_event;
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
  v_mine public.event_rsvps;
  v_access text;
  p private.payments;
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to answer an event');
  end if;
  v_event := private.lock_event_run(p_event_id, false);
  v_access := private.event_access(v_user, v_event);
  select r.* into v_mine from public.event_rsvps r where r.event_id = p_event_id and r.user_id = v_user;
  if v_access = 'none' and (v_mine.status is null or v_mine.status not in ('going', 'held', 'waitlist', 'pending')) then
    perform private.refuse_event('P0002', 'not_found', 'no such event');
  end if;
  if v_access <> 'full' then
    -- They may not know the time, so they are not told that it has started: the answer is the same all day.
    if v_mine.status is null or v_mine.status = 'declined' then
      perform private.refuse_event('CF014', 'not_going', 'you are not going to this event');
    elsif private.event_over(v_event, v_access) then
      perform private.refuse_event('CF012', 'started', 'this event has started');
    end if;
  elsif clock_timestamp() >= v_event.starts_at and (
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

  -- How many are going is not for somebody who is not verified either.
  return case when v_access = 'full' then private.rsvp_answer(v_event, v_user) else '{"status": "cancelled"}'::jsonb end
    || case when p.id is not null then jsonb_build_object('refund', private.refund_of(p)) else '{}'::jsonb end;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Announcements. About an event, one that says at what time it is waits for the verification, as one that says where.
-- ---------------------------------------------------------------------------
create function private.says_time(p_text text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_text constant text := lower(normalize(coalesce(p_text, ''), nfkc));
begin
  return v_text ~ '(^|[^0-9a-z])([01]?[0-9]|2[0-3])([:.][0-5][0-9])? ?(am|pm|a\.m|p\.m|o.?clock)([^a-z]|$)'
      or v_text ~ '(^|[^0-9:.])([01]?[0-9]|2[0-3]):[0-5][0-9]([^0-9]|$)'
      or v_text ~ '\m(at|from|by|until|till|around) ([01]?[0-9]|2[0-3])([:.][0-5][0-9])?([^0-9a-z]|$)'
      or v_text ~ '\m(at|from|by|until|till|around) (half past |quarter (past|to) )?(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\M'
      or v_text ~ '\m(noon|midday|midnight)\M';
end;
$$;

create or replace function private.announcement_hidden(p_user uuid, p_announcement public.announcements)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not private.is_verified(p_user) and (
    (p_announcement.event_id is not null and private.says_time(p_announcement.text))
    or exists (
      select 1 from (select distinct e.cafe_id from public.events e where e.community_id = p_announcement.community_id) k
       where private.gives_away(p_announcement.text, k.cafe_id)))
$$;

-- ---------------------------------------------------------------------------
-- 7. A few words in other functions, which are otherwise as they were. A text that is not there exactly once stops the
--    migration.
-- ---------------------------------------------------------------------------
do $$
declare
  c_by_day constant text := 'private.lahore_date(e.starts_at), case when a.access = ''full'' then e.starts_at end, '
    || '(select k.name from public.communities k where k.id = e.community_id), e.id';
  v_body text;
  r record;
begin
  for r in
    select x.f, x.was, x.becomes from (values
      -- The button and the state of a locked event.
      (1, 'private.event_button_kind', 'v_state public.event_status := private.event_state(p_event);',
        'v_state public.event_status := private.shown_state(p_event, p_access);'),
      (2, 'public.event_button', '''status'', private.event_state(v_event)', '''status'', private.shown_state(v_event, v_access)'),
      (3, 'public.event_button', '''mine'', private.my_place(v_event, v_user)', '''mine'', private.shown_place(v_event, v_user, v_access)'),
      -- Walking in: not verified comes before what the time decides.
      (4, 'public.walk_in', '  if v_event.status <> ''confirmed'' then',
        '  if private.event_access(v_user, v_event) <> ''full'' then' || E'\n'
          || '    perform private.require_verified(v_user);' || E'\n'
          || '  end if;' || E'\n'
          || '  if v_event.status <> ''confirmed'' then'),
      -- Home: the first event of the person.
      (5, 'public.my_home', 'e.ends_at > now()', 'e.ends_at > (select private.lahore_midnight()) and not private.event_over(e, a.access)'),
      (6, 'public.my_home', 'order by e.starts_at, e.id', 'order by ' || c_by_day),
      -- The list over the map (20270125110000_hangouts_now_reads.sql). Its events are for people who are not verified.
      (7, 'public.hangouts_near', 'and private.event_state(e) = ''confirmed'' and', 'and'),
      (8, 'public.hangouts_near', 'order by private.lahore_date(e.starts_at), e.id', 'order by private.lahore_date(e.starts_at), m.name, e.id'),
      (9, 'public.hangouts_near', 'order by t.day, t.id', 'order by t.day, t.name, t.id'),
      (10, 'public.hangouts_near', 'select e.id, private.lahore_date(e.starts_at) as day,', 'select e.id, m.name, private.lahore_date(e.starts_at) as day,'),
      -- "Export my data", what deleting the account loses, and the payments of somebody whose verification was taken back.
      (11, 'public.my_data', '''starts_at'', e.starts_at,',
        '''day'', private.lahore_date(e.starts_at), ''starts_at'', case when a.access = ''full'' then e.starts_at end,'),
      (12, 'public.account_losses', 'and e.starts_at > now()',
        'and case when private.event_access(v_user, e) = ''full'' then e.starts_at > now() else not private.event_over(e, ''locked'') end'),
      (13, 'public.my_payments', '''status'', private.event_state(e)', '''status'', private.shown_state(e, private.event_access(v_user, e))'),
      -- The board grows with every scan, which says that an event is on. Not verified: up to yesterday.
      (14, 'public.community_board', 'private.community_totals(v_season.city, v_season.starts_at, v_season.ends_at, v_woman)',
        'private.community_totals(v_season.city, v_season.starts_at, '
          || 'case when v_verified then v_season.ends_at else least(v_season.ends_at, private.lahore_midnight()) end, v_woman)'),
      -- What stands in the notice for a text that waits.
      (15, 'private.tell_announcement', '''It says where an event is. Verify to read it.''', '''It says where or when an event is. Verify to read it.''')
    ) x(n, f, was, becomes) order by x.n
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.was;
    end if;
    execute replace(v_body, r.was, r.becomes);
  end loop;
end $$;

revoke all on function
  private.event_over(public.events, text), private.shown_state(public.events, text), private.shown_place(public.events, uuid, text),
  private.says_time(text)
  from public, anon, authenticated;
