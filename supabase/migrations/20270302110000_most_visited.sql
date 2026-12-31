-- "Most visited this month" on the Communities tab, in place of the communities' ranking by season (piece 5b, D149).
-- It counts guests: everybody recorded at an event, scanned or marked by hand, once for each event, never its hosts.
-- docs/contracts/communities.md, tests 310 to 312.

-- When a guest counts: from the first 6 in the morning, Lahore, after both the event has ended and the guest was
-- recorded. For an event for women only it is the first Monday 6 in the morning after that, the moment the numbers of
-- people's pages move (private.counted_before), so that the list never shows on which day it was.
create function private.guest_counts_from(p_at timestamptz, p_women boolean)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select (case when p_women then date_trunc('week', t.d) + interval '7 days'
               else date_trunc('day', t.d) + interval '1 day' end + interval '6 hours') at time zone 'Asia/Karachi'
    from (select (p_at at time zone 'Asia/Karachi') - interval '6 hours' as d) t
$$;

-- The communities of a city by their guests in the month of p_at, the most first. The month of a guest is the month of
-- the morning they count from. A tie: who got there first. No community the team has hidden, no cancelled event, no host.
create function private.month_guests(p_city text, p_at timestamptz)
returns table (community_id uuid, guests integer, events integer, place integer)
language sql
stable
set search_path = ''
as $$
  with month as (
    select date_trunc('month', p_at at time zone 'Asia/Karachi') at time zone 'Asia/Karachi' as starts
  ), seen as (
    select e.community_id, e.id as event_id, x.counts,
           -- A guest for women only got there on the Monday, so that a tie tells no day either.
           case when e.audience = 'women' then x.counts else greatest(e.ends_at, a.created_at) end as got_there
      from month o
      -- Marking by hand closes a day after the end, and a Monday is at most a week later.
      join public.events e on e.ends_at > o.starts - interval '9 days' and e.ends_at <= p_at
      join public.communities m on m.id = e.community_id and m.hidden_at is null
      join public.cafes c on c.id = e.cafe_id and c.city = p_city
      join public.event_attendance a on a.event_id = e.id
      cross join lateral (select private.guest_counts_from(greatest(e.ends_at, a.created_at), e.audience = 'women') as counts) x
     where e.status = 'confirmed' and not e.withdrawn
       and x.counts >= o.starts and x.counts <= p_at
       and not exists (select 1 from public.community_roles h
                        where h.community_id = e.community_id and h.user_id = a.user_id and h.created_at <= e.ends_at)
  )
  select s.community_id, count(*)::integer, count(distinct s.event_id)::integer,
         (row_number() over (order by count(*) desc, max(s.counts), max(s.got_there), s.community_id))::integer
    from seen s
   group by s.community_id
$$;

-- The list of a month so far, all of it: the tab shows the first three. Empty until three communities have guests.
create function private.most_visited(p_city text, p_at timestamptz)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with places as materialized (select g.* from private.month_guests(p_city, p_at) g)
  select jsonb_build_object(
    'month', private.season_month(p_at),
    'communities', case when (select count(*) from places) >= 3 then (
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'name', m.name, 'kind', m.kind, 'mark', m.mark,
               'events', p.events, 'guests', p.guests,
               'yours', exists (select 1 from public.community_members x
                                 where x.community_id = m.id and x.user_id = (select auth.uid()))) order by p.place)
        from places p join public.communities m on m.id = p.community_id
    ) else '[]'::jsonb end)
$$;

create function public.most_visited(p_city text default 'Lahore')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.most_visited(coalesce(p_city, 'Lahore'), now())
$$;

revoke all on function private.guest_counts_from(timestamptz, boolean), private.month_guests(text, timestamptz),
  private.most_visited(text, timestamptz) from public, anon, authenticated;
revoke all on function public.most_visited(text) from public, anon, authenticated;
grant execute on function public.most_visited(text) to authenticated, service_role;

-- The ranking by season goes, with what closed seasons kept of it.
drop function public.community_board(text, text);
drop trigger seasons_community_results on public.seasons;
drop function private.seasons_community_results();
drop function private.freeze_community_board(uuid);
drop function private.community_totals(text, timestamptz, timestamptz, boolean);
drop table public.community_season_results;
drop index public.event_attendance_created_at_idx;

-- The people's seasons stay as kept code. The events of a person are those they were recorded at.
create or replace function private.close_seasons(p_at timestamp with time zone)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  c_undo_within constant interval := interval '10 minutes';
  v_season record;
  v_closed integer := 0;
begin
  for v_season in
    select s.id, s.city, s.starts_at, s.ends_at
      from public.seasons s
     where s.closed_at is null and s.ends_at <= p_at - c_undo_within
     order by s.starts_at, s.city
       for update
  loop
    insert into public.season_results (season_id, user_id, rank, xp, cafes, events)
    select v_season.id, b.user_id, b.rank, b.xp,
           (select count(distinct v.cafe_id)
              from public.visits v
              join public.cafes c on c.id = v.cafe_id
             where v.user_id = b.user_id and v.undone_at is null and c.city = v_season.city
               and v.created_at >= v_season.starts_at and v.created_at < v_season.ends_at),
           (select count(*)
              from public.event_attendance a
              join public.events e on e.id = a.event_id
              join public.cafes c on c.id = e.cafe_id
             where a.user_id = b.user_id and c.city = v_season.city
               and a.created_at >= v_season.starts_at and a.created_at < v_season.ends_at)
      from (
        select t.user_id, t.xp,
               (row_number() over (order by t.xp desc, t.reached_at, t.user_id))::integer as rank
          from public.season_totals t
         where t.season_id = v_season.id and t.xp > 0
      ) b;

    update public.seasons s
       set closed_at = p_at,
           people = (select count(*) from public.season_results r where r.season_id = s.id),
           top_xp = (select max(r.xp) from public.season_results r where r.season_id = s.id)
     where s.id = v_season.id;
    v_closed := v_closed + 1;
  end loop;

  perform private.season_for(k.city, p_at)
     from (
       select c.city from public.cafes c where c.status = 'live' and c.has_card
       union
       select s.city from public.seasons s
     ) k;

  return v_closed;
end;
$$;

-- The invented world -------------------------------------------------------------------------------------------------
-- Its hosts scan the guests, and an order is an order: who had no drink has no visit.
create or replace function private.sample_visit(
  p_visit_id uuid,
  p_cafe public.cafes,
  p_brand public.brands,
  p_staff_id uuid,
  p_user_id uuid,
  p_drinks integer,
  p_at timestamptz,
  p_event_id uuid default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_day_start timestamptz := date_trunc('day', p_at at time zone c_tz) at time zone c_tz;
  v_checkins integer;
  v_counted integer;
  v_first boolean;
  v_xp integer := 0;
  v_doubled integer := 0;
  v_season uuid;
  v_challenges jsonb;
  v_reached timestamptz := p_at;
begin
  -- Who came to an event, as its host scanned them at the door. Hosts have no ticket. No drinks, no visit.
  if p_event_id is not null then
    insert into public.event_attendance (event_id, user_id, how, set_by, created_at)
    select e.id, p_user_id, 'scan',
           (select o.user_id from public.community_roles o where o.community_id = e.community_id order by o.created_at, o.user_id limit 1), p_at
      from public.events e
     where e.id = p_event_id and not exists (
       select 1 from public.community_roles o where o.community_id = e.community_id and o.user_id = p_user_id)
    on conflict (event_id, user_id) do nothing;
    if found and p_drinks > 0 then
      select least(p_drinks, private.doubled_left(e.id, p_user_id)) into v_doubled
        from public.events e where e.id = p_event_id and public.perk(e) = 'double_punch';
      v_doubled := coalesce(v_doubled, 0);
    end if;
  end if;
  if p_drinks = 0 then
    return;
  end if;

  -- Today's earlier check-ins with drinks here, the drinks that already counted, and whether this is the
  -- customer's first live visit to the café.
  select count(*) filter (where v.drinks > 0 and v.created_at >= v_day_start
                            and v.created_at < v_day_start + interval '1 day'),
         count(*) = 0
    into v_checkins, v_first
    from public.visits v
   where v.user_id = p_user_id and v.cafe_id = p_cafe.id and v.undone_at is null;
  select coalesce(sum(x.delta), 0) / 10 into v_counted
    from public.xp_ledger x
    join public.visits v on v.id = x.visit_id
   where x.source = 'visit' and v.user_id = p_user_id and v.cafe_id = p_cafe.id
     and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
     and v.undone_at is null;

  insert into public.visits (id, user_id, cafe_id, staff_id, drinks, method, code_window, event_id, created_at)
  values (p_visit_id, p_user_id, p_cafe.id, p_staff_id, p_drinks, 'pass', private.code_window(p_at),
          case when v_doubled > 0 then p_event_id end, p_at);

  -- Punches and full cards.
  perform private.punch_card(p_user_id, p_brand, p_cafe.id, p_visit_id, p_staff_id, p_drinks, p_at,
                             'reward/' || p_visit_id, v_doubled);

  -- XP: 10 per drink, for 3 drinks and 2 check-ins per café per day; 40 for a first visit.
  if v_checkins < 2 then
    v_xp := 10 * greatest(0, least(p_drinks, 3 - v_counted));
  end if;

  if v_xp > 0 or v_first then
    v_season := private.season_for(p_cafe.city, p_at);
    if v_xp > 0 then
      insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id, created_at)
      values (p_user_id, v_season, p_cafe.city, v_xp, 'visit', p_visit_id::text, p_cafe.id, p_visit_id, p_at);
    end if;
    if v_first then
      insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id, created_at)
      values (p_user_id, v_season, p_cafe.city, 40, 'first_visit', p_visit_id::text, p_cafe.id, p_visit_id, p_at);
      v_xp := v_xp + 40;
    end if;
  end if;

  -- Challenges this visit moves, and the XP of any it completes. That XP dates from the visit that
  -- made the last step, which can be a later one.
  v_challenges := private.update_challenges(p_user_id, p_cafe.city, p_at);
  if v_challenges <> '[]'::jsonb then
    v_season := coalesce(v_season, private.season_for(p_cafe.city, p_at));
    v_xp := v_xp + (select sum((c.c ->> 'xp')::integer)::integer from jsonb_array_elements(v_challenges) c(c));
    select greatest(p_at, max(x.created_at)) into v_reached
      from public.xp_ledger x
     where x.user_id = p_user_id and x.season_id = v_season and x.source = 'challenge';
  end if;

  if v_xp > 0 then
    insert into public.season_totals (user_id, season_id, xp, reached_at)
    values (p_user_id, v_season, v_xp, v_reached)
    on conflict (user_id, season_id) do update
      set xp = public.season_totals.xp + excluded.xp,
          reached_at = greatest(public.season_totals.reached_at, excluded.reached_at);
  end if;

  if p_drinks > 10 then
    insert into public.flags (id, kind, cafe_id, user_id, staff_id, visit_id, detail, created_at)
    values (private.sample_uuid('flag/' || p_visit_id), 'large_order', p_cafe.id, p_user_id, p_staff_id,
            p_visit_id, jsonb_build_object('drinks', p_drinks), p_at);
  end if;
end;
$$;

-- Events of last month and of this one, where a community has had none. It was the sample of the old ranking.
drop function private.sample_community_board(integer);
create or replace function private.sample_month_events(p_seed integer DEFAULT 1)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_this timestamp := date_trunc('month', now() at time zone c_tz);
  v_today date := (now() at time zone c_tz)::date;
  v_month timestamp;
  v_first date;
  v_days integer;
  v_key text;
  v_event public.events;
  v_cafe public.cafes;
  v_brand public.brands;
  v_season uuid;
  v_staff uuid;
  v_came integer;
  v_redo uuid[] := '{}';
  v_events integer := 0;
  v_attended integer := 0;
  r record;
  h record;
  p record;
begin
  perform private.sample_ready(p_seed);
  foreach v_month in array array[v_this - interval '1 month', v_this] loop
    v_first := v_month::date;
    -- Days in the month that are over.
    v_days := least((v_month + interval '1 month')::date, v_today) - v_first;
    continue when v_days < 1;

    for r in
      select s.n, m.id, m.tag
        from private.sample_rows s join public.communities m on m.id = s.id
       where s.kind = 'community'
         and exists (select 1 from public.community_roles o where o.community_id = m.id)
         and not exists (
           select 1 from public.event_attendance a join public.events e on e.id = a.event_id
            where e.community_id = m.id and a.created_at >= v_month at time zone c_tz
              and a.created_at < (v_month + interval '1 month') at time zone c_tz)
       order by s.n
    loop
      v_key := r.n || '/' || v_first;
      v_event.id := private.sample_uuid('event/' || r.id || '/' || v_first);
      continue when exists (select 1 from public.events e where e.id = v_event.id);

      -- A café and a day: open for two hours that evening if any is, and one that already had guests.
      select k.id, t.day, t.start into h
        from (
          select c.id, c.hours, c.created_at, x.n,
                 (select min(v.created_at) from public.visits v where v.cafe_id = c.id) as first_at
            from private.sample_rows x join public.cafes c on c.id = x.id
           where x.kind = 'cafe' and c.status = 'live' and c.has_card
             and x.n <= (select count(*) - count(*) / 5 from private.sample_rows q where q.kind = 'cafe')
        ) k
        cross join generate_series(1, 4) j(j)
        cross join lateral (
          select v_first + floor(private.sample_rand(p_seed, 'board day/' || v_key || '/' || k.n || '/' || j.j) * v_days)::integer as day
        ) d
        cross join lateral (select private.sample_day_hours(k.hours, d.day) as o) o
        cross join lateral (
          select d.day, case when o.o[1] <= 1080 and o.o[2] >= 1200 then 1080 else ((o.o[1] + 59) / 60) * 60 end as start
        ) t
       where k.first_at is not null and o.o is not null and o.o[2] >= t.start + 120 and t.start + 120 <= 1440
         and private.sample_at(t.day, t.start - 30) >= greatest(k.first_at, k.created_at, v_month at time zone c_tz)
         and private.sample_at(t.day, t.start + 120) < least(now(), (v_month + interval '1 month') at time zone c_tz)
       order by t.start = 1080 desc, private.sample_rand(p_seed, 'board host/' || v_key || '/' || k.n || '/' || j.j), k.n, j.j
       limit 1;
      continue when not found;

      select c.* into v_cafe from public.cafes c where c.id = h.id;
      select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;
      v_season := private.sample_season_at(v_cafe.city, private.sample_at(h.day, h.start));
      if (select s.closed_at from public.seasons s where s.id = v_season) is not null then
        continue when not exists (select 1 from private.sample_rows x where x.kind = 'closed' and x.id = v_season);
        v_redo := v_redo || v_season;
      end if;

      select s.id into v_staff
        from public.cafe_staff s join private.sample_rows x on x.kind = 'staff' and x.id = s.id
       where s.cafe_id = v_cafe.id and s.role = 'barista' and s.removed_at is null
       order by private.sample_rand(p_seed, 'shift/' || s.id || '/' || h.day), s.id
       limit 1;
      continue when not found;

      insert into public.events (id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, created_at)
      values (v_event.id, r.id, v_cafe.id,
              case r.tag when 'Books' then 'Reading by the window' when 'Running' then 'Morning route, evening coffee'
                         when 'Poetry' then 'Two poems each' when 'Writing' then 'One page each'
                         else 'Quick games evening' end,
              'An easy evening at the café. New people are welcome.',
              private.sample_at(h.day, h.start), private.sample_at(h.day, h.start + 120), 24, 'confirmed',
              private.sample_at(h.day, h.start) - interval '7 days')
      returning * into v_event;
      insert into private.sample_rows (kind, id, n) values ('event', v_event.id, r.n * 10 + 8)
      on conflict (kind, id) do nothing;
      v_events := v_events + 1;
      update public.communities m set created_at = v_event.created_at - interval '1 day'
       where m.id = r.id and m.created_at > v_event.created_at - interval '1 day';

      -- Three to fourteen came, and two more had said yes.
      v_came := 3 + floor(private.sample_rand(p_seed, 'board size/' || v_key) * 12)::integer;
      for p in
        select w.id, w.n, row_number() over (order by w.member desc, w.x, w.n) as place,
               date_trunc('second', v_event.starts_at
                 + (private.sample_rand(p_seed, 'board came/' || v_key || '/' || w.n) * 70 - 25) * interval '1 minute') as at,
               v_event.starts_at - (1 + private.sample_rand(p_seed, 'board said/' || v_key || '/' || w.n) * 5) * interval '1 day' as said,
               private.sample_rand(p_seed, 'board round/' || v_key || '/' || w.n) as drinks
          from (
            select s.id, s.n, exists (select 1 from public.community_members m where m.community_id = r.id and m.user_id = s.id) as member,
                   private.sample_rand(p_seed, 'board who/' || v_key || '/' || s.n) as x
              from private.sample_rows s
             where s.kind = 'user' and s.n between 19 and 135
               and not private.is_brand_staff(s.id, v_brand.id)
               and not exists (select 1 from public.visits v join public.cafes c on c.id = v.cafe_id
                                where v.user_id = s.id and c.brand_id = v_brand.id)
               and not exists (select 1 from public.visits v
                                where v.user_id = s.id and v.created_at between v_event.starts_at - interval '1 hour'
                                                                            and v_event.ends_at + interval '1 hour')
               and not exists (select 1 from public.event_rsvps o join public.events e on e.id = o.event_id
                                where o.user_id = s.id and o.status = 'going'
                                  and e.starts_at < v_event.ends_at and e.ends_at > v_event.starts_at)
          ) w
         order by place
         limit v_came + 2
      loop
        -- An account is older than its first answer.
        update public.users u set created_at = p.said - interval '5 minutes', show_name_asked = true
         where u.id = p.id and u.created_at > p.said - interval '5 minutes';
        update public.users u set show_name_asked = true where u.id = p.id and not u.show_name_asked;
        update auth.users a set created_at = u.created_at, phone_confirmed_at = u.created_at
          from public.users u where u.id = p.id and a.id = u.id and a.created_at > u.created_at;

        insert into public.event_rsvps (event_id, user_id, status, created_at, updated_at)
        values (v_event.id, p.id, 'going', p.said, p.said);
        if p.place <= v_came then
          perform private.sample_visit(private.sample_uuid('visit/' || v_event.id || '/' || p.n), v_cafe, v_brand,
            v_staff, p.id, case when p.drinks < 0.35 then 0 when p.drinks < 0.85 then 1 else 2 end, p.at, v_event.id);
          v_attended := v_attended + 1;
        end if;
      end loop;
    end loop;
  end loop;

  perform private.sample_reclose(v_redo);
  return jsonb_build_object('events', v_events, 'attended', v_attended);
end;
$$;

create or replace function private.sample_adopt(p_phone text, p_seed integer default 1)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_today date := (now() at time zone c_tz)::date;
  v_month date := date_trunc('month', now() at time zone c_tz)::date;
  v_user uuid;
  v_past public.events;
  v_next public.events;
  v_host public.cafes;
  v_cafes uuid[];
  v_slots integer[];
  v_cards integer[] := '{}';
  v_drinks integer[] := '{}';
  v_card integer;
  v_left integer;
  v_cups integer;
  v_event_at timestamptz;
  v_event_day date;
  v_single_at timestamptz;
  v_hours integer[];
  v_minute integer;
  v_before date[];
  v_season date[];
  v_new integer;
  v_at timestamptz;
  v_cafe public.cafes;
  v_brand public.brands;
  v_staff uuid;
  v_visits uuid[] := '{}';
  v_place integer;
  v_people integer;
  r record;
begin
  perform private.sample_guard();
  if p_seed is null then
    raise exception 'give a seed number' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('commotion.sample'));
  if not exists (select 1 from private.sample_rows s where s.kind = 'user') then
    raise exception 'the sample world is not loaded' using errcode = '55000';
  end if;
  v_user := private.sample_account(p_phone);
  if exists (select 1 from private.sample_rows s where s.kind = 'user' and s.id = v_user) then
    raise exception 'this is one of the sample people' using errcode = '55000';
  end if;
  if exists (select 1 from private.sample_adoptions a where a.user_id = v_user) then
    raise exception 'this account already has a sample history; run private.sample_unadopt first' using errcode = '55000';
  end if;

  -- An event that is over, at a café that suits, and the next event of another community. Both with
  -- room, neither at a time the person has already said yes to.
  with free as (
    select e.*
      from public.events e
      join private.sample_rows x on x.kind = 'event' and x.id = e.id
      join private.sample_rows m on m.kind = 'community' and m.id = e.community_id
     where e.status = 'confirmed' and public.places_left(e) > 0
       and not exists (select 1 from public.community_roles o where o.community_id = e.community_id and o.user_id = v_user)
       and not exists (select 1 from public.community_members o where o.community_id = e.community_id and o.user_id = v_user)
       and not exists (
         select 1 from public.event_rsvps o join public.events b on b.id = o.event_id
          where o.user_id = v_user and (b.id = e.id or (o.status = 'going' and b.starts_at < e.ends_at and b.ends_at > e.starts_at)))
  )
  select p.id as past_id, n.id as next_id into r
    from free p
    join free n on n.community_id <> p.community_id and n.starts_at > now()
   where p.ends_at < now() and p.starts_at > now() - interval '40 days'
     and p.cafe_id in (select c.id from private.sample_adopt_cafes(v_user) c)
   order by (p.starts_at at time zone c_tz)::date >= v_today - 1, private.sample_rand(p_seed, 'adopt/past/' || p.id),
            private.sample_rand(p_seed, 'adopt/next/' || n.community_id), n.starts_at, n.id
   limit 1;
  if not found then
    raise exception 'no event that is over and no event to come suit this account; load the sample world again'
      using errcode = '55000';
  end if;
  perform 1 from public.events e where e.id in (r.past_id, r.next_id) order by e.id for update;
  select e.* into v_past from public.events e where e.id = r.past_id;
  select e.* into v_next from public.events e where e.id = r.next_id;
  if public.places_left(v_past) = 0 or public.places_left(v_next) = 0 then
    raise exception 'an event filled up just now; run this again' using errcode = '55000';
  end if;
  select c.* into v_host from public.cafes c where c.id = v_past.cafe_id;

  -- Five more brands. The two shortest cards are the full one and the nearly full one.
  select array_agg(t.id order by t.card_slots, t.x), array_agg(t.card_slots::integer order by t.card_slots, t.x) into v_cafes, v_slots
    from (select o.id, o.x, b.card_slots
            from (select distinct on (c.brand_id) c.id, c.brand_id, private.sample_rand(p_seed, 'adopt/cafe/' || c.id) as x
                    from private.sample_adopt_cafes(v_user) c
                   where c.brand_id <> v_host.brand_id and c.city = v_host.city
                   order by c.brand_id, x) o
            join public.brands b on b.id = o.brand_id
           order by o.x, o.id
           limit 5) t;
  if coalesce(cardinality(v_cafes), 0) < 5 then
    raise exception 'fewer than six sample brands suit this account' using errcode = '55000';
  end if;
  v_cafes := v_cafes || v_host.id;
  v_slots := v_slots || (select b.card_slots::integer from public.brands b where b.id = v_host.brand_id);

  -- The drinks on each card, in visits of one to three. The visit to card 3 and the one to the
  -- event are added below.
  foreach v_card in array array[1, 2, 4, 5, 6] loop
    v_left := case v_card
      when 1 then v_slots[1]
      when 2 then v_slots[2] - 2
      else 2 + floor(private.sample_rand(p_seed, 'adopt/punches/' || v_card) * least(v_slots[v_card] - 4, 4))::integer
             - case when v_card = 6 then 1 else 0 end end;
    while v_left > 0 loop
      v_cups := least(v_left, private.sample_pick(
        private.sample_rand(p_seed, 'adopt/drinks/' || v_card || '/' || v_left), array[0.5, 0.35, 0.15]));
      v_cards := v_cards || v_card;
      v_drinks := v_drinks || v_cups;
      v_left := v_left - v_cups;
    end loop;
  end loop;
  select array_agg(t.card order by t.x, t.i), array_agg(t.drinks order by t.x, t.i) into v_cards, v_drinks
    from (select s.*, private.sample_rand(p_seed, 'adopt/order/' || s.i) as x
            from unnest(v_cards, v_drinks) with ordinality s(card, drinks, i)) t;

  -- Scanned at the event from 25 minutes before its start to 45 after it.
  v_event_at := date_trunc('second', v_past.starts_at
    + (private.sample_rand(p_seed, 'adopt/came at') * 70 - 25) * interval '1 minute');
  v_event_day := (v_event_at at time zone c_tz)::date;

  -- Card 3: today if the café has been open for a while, otherwise yesterday. At least 20 minutes
  -- ago, so that no counter can still undo it.
  v_minute := floor(extract(epoch from (now() at time zone c_tz) - v_today::timestamp) / 60)::integer - 20;
  select private.sample_day_hours(c.hours, v_today) into v_hours from public.cafes c where c.id = v_cafes[3];
  if least(v_minute, v_hours[2] - 10) >= v_hours[1] + 30 then
    v_single_at := private.sample_at(v_today, v_hours[1] + 5
      + private.sample_rand(p_seed, 'adopt/single') * (least(v_minute, v_hours[2] - 10) - v_hours[1] - 5));
  else
    select private.sample_day_hours(c.hours, v_today - 1) into v_hours from public.cafes c where c.id = v_cafes[3];
    v_single_at := least(now() - interval '20 minutes', private.sample_at(v_today - 1, v_hours[1] + 5
      + private.sample_rand(p_seed, 'adopt/single') * (least(v_hours[2], 1440) - v_hours[1] - 15)));
  end if;

  -- How many of the other visits fall in this season: whatever ends nearest the middle.
  select coalesce(array_agg(t.day order by t.day) filter (where t.day < v_month), '{}'),
         coalesce(array_agg(t.day order by t.day) filter (where t.day >= v_month), '{}')
    into v_before, v_season
    from (select v_today - i as day from generate_series(2, 41) i) t
   where t.day <> v_event_day;
  with board as (
    select t.xp
      from public.season_totals t
      join public.seasons s on s.id = t.season_id
      join public.users u on u.id = t.user_id
     where s.city = v_host.city and s.starts_at = v_month::timestamp at time zone c_tz
       and t.xp > 0 and t.user_id <> v_user and not u.hidden_from_boards
  ), planned as (
    select m.m, d.card, d.drinks, d.day
      from generate_series(greatest(0, cardinality(v_cards) - cardinality(v_before)),
                           least(cardinality(v_cards), cardinality(v_season))) m(m)
      cross join lateral private.sample_adopt_days(v_cards, v_drinks, v_before, v_season, m.m) d
    union all
    select m.m, x.card, 1, x.day
      from generate_series(0, cardinality(v_cards)) m(m)
      cross join (values (3, (v_single_at at time zone c_tz)::date), (6, v_event_day)) x(card, day)
  ), card as (
    select p.m, p.card, min(p.day) as first_day,
           coalesce(sum(least(p.drinks, 3)) filter (where p.day >= v_month), 0) * 10 as xp
      from planned p group by p.m, p.card
  ), earned as (
    select c.m, sum(c.xp + case when c.first_day >= v_month then 40 else 0 end)
             + case when v_event_day >= v_month then 30 else 0 end
             + coalesce((select sum(x.delta) from public.xp_ledger x join public.seasons s on s.id = x.season_id
                          where x.user_id = v_user and s.city = v_host.city
                            and s.starts_at = v_month::timestamp at time zone c_tz), 0) as xp
      from card c group by c.m having count(*) = 6
  )
  select e.m into v_new
    from earned e
   order by abs((1 + (select count(*) from board b where b.xp >= e.xp))::numeric
                / (1 + (select count(*) from board)) - 0.5), e.m
   limit 1;

  -- Both communities, and both events. The first Going is not an answer about showing the name,
  -- so the app still asks.
  insert into public.community_members (community_id, user_id, created_at)
  select m.id, v_user, greatest(m.created_at, e.created_at) + case when e.id = v_past.id then interval '0'
           else (now() - greatest(m.created_at, e.created_at)) * private.sample_rand(p_seed, 'adopt/since') end
    from public.events e join public.communities m on m.id = e.community_id
   where e.id in (v_past.id, v_next.id);
  insert into public.event_rsvps (event_id, user_id, status, created_at, updated_at)
  select t.id, v_user, 'going', t.at, t.at
    from (select e.id, m.created_at + (least(now(), e.starts_at) - m.created_at)
                   * private.sample_rand(p_seed, 'adopt/said/' || e.id) as at
            from public.events e
            join public.community_members m on m.community_id = e.community_id and m.user_id = v_user
           where e.id in (v_past.id, v_next.id)) t;

  -- The visits, oldest first.
  for r in
    select d.k, d.card, d.drinks, null::uuid as event_id,
           private.sample_at(d.day, h.h[1] + 5 + (least(h.h[2], 1440) - h.h[1] - 15)
             * (private.sample_rand(p_seed, 'adopt/time/' || d.k) + private.sample_rand(p_seed, 'adopt/more/' || d.k)) / 2) as at
      from private.sample_adopt_days(v_cards, v_drinks, v_before, v_season, v_new) d
      join public.cafes c on c.id = v_cafes[d.card]
      cross join lateral (select private.sample_day_hours(c.hours, d.day) as h) h
    union all select 101, 6, 1, v_past.id, v_event_at
    union all select 102, 3, 1, null, v_single_at
    order by 5, 1
  loop
    select c.* into v_cafe from public.cafes c where c.id = v_cafes[r.card];
    select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;

    -- Nobody is in two places within 20 minutes; the event keeps its time.
    v_at := r.at;
    while r.event_id is null and (abs(extract(epoch from v_at - v_event_at)) <= 1200 or exists (
      select 1 from public.visits v
       where v.user_id = v_user and v.created_at between v_at - interval '20 minutes' and v_at + interval '20 minutes'))
    loop
      v_at := v_at - interval '25 minutes';
    end loop;

    -- The season, on record as the loader's are, if no visit has needed it yet.
    with made as (
      insert into public.seasons (id, city, starts_at, ends_at)
      select private.sample_uuid('season/' || v_cafe.city || '/' || t.m::date), v_cafe.city,
             t.m at time zone c_tz, (t.m + interval '1 month') at time zone c_tz
        from (select date_trunc('month', v_at at time zone c_tz) as m) t
      on conflict (city, starts_at) do nothing
      returning id
    )
    insert into private.sample_rows (kind, id, n) select 'season', made.id, 1 from made;

    select s.id into v_staff
      from public.cafe_staff s
      join private.sample_rows x on x.kind = 'staff' and x.id = s.id
     where s.cafe_id = v_cafe.id and s.role = 'barista' and s.removed_at is null
     order by private.sample_rand(p_seed, 'shift/' || s.id || '/' || (v_at at time zone c_tz)::date), s.id
     limit 1;

    v_visits := v_visits || private.sample_uuid('adopt/' || v_user || '/' || r.k);
    perform private.sample_visit(v_visits[cardinality(v_visits)], v_cafe, v_brand, v_staff, v_user, r.drinks, v_at, r.event_id);
  end loop;

  insert into private.sample_adoptions (user_id, seed, visits, communities, events)
  values (v_user, p_seed, v_visits, array[v_past.community_id, v_next.community_id], array[v_past.id, v_next.id]);

  select k.place, k.people into v_place, v_people from private.sample_rank(v_user, v_host.city) k;
  return (
    select jsonb_build_object(
      'visits', count(*), 'drinks', sum(v.drinks), 'cafes', count(distinct v.cafe_id),
      'cards', (select count(distinct p.brand_id) from public.punch_ledger p where p.visit_id = any (v_visits)),
      'rewards_ready', (select count(*) from public.rewards w where w.visit_id = any (v_visits)),
      'xp', (select sum(x.delta) from public.xp_ledger x where x.visit_id = any (v_visits)),
      'communities', 2, 'going', 1, 'attended', (
        select count(*) from public.event_attendance a where a.user_id = v_user and a.event_id = v_past.id),
      -- Null when nothing falls in this season yet.
      'rank', v_place, 'rank_of', v_people,
      'rank_in_middle', coalesce(v_place between 0.3 * v_people and 0.7 * v_people, false))
      from public.visits v where v.id = any (v_visits));
end;
$$;

create or replace function private.sample_adoption_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_brands uuid[];
  v_seasons uuid[];
  v_season record;
begin
  -- The whole account is going, and everything goes with it.
  if not exists (select 1 from public.users u where u.id = old.user_id) then
    return null;
  end if;

  select array_agg(distinct p.brand_id) into v_brands
    from public.punch_ledger p where p.visit_id = any (old.visits);
  select array_agg(distinct x.season_id) into v_seasons
    from public.xp_ledger x where x.visit_id = any (old.visits);

  delete from public.punch_ledger p where p.visit_id = any (old.visits);
  perform private.sample_forget_challenges(old.user_id,
    array(select h.id from public.challenges h where h.season_id = any (v_seasons)));
  delete from public.xp_ledger x where x.visit_id = any (old.visits);
  delete from public.event_attendance a where a.user_id = old.user_id and a.event_id = any (old.events);
  delete from public.rewards w where w.visit_id = any (old.visits);
  delete from public.visits v where v.id = any (old.visits);
  delete from public.event_rsvps r where r.user_id = old.user_id and r.event_id = any (old.events);
  delete from public.community_members m where m.user_id = old.user_id and m.community_id = any (old.communities);

  for v_season in
    select s.city, greatest(s.starts_at, least(now(), s.ends_at - interval '1 second')) as at
      from public.seasons s where s.id = any (v_seasons) order by s.starts_at, s.city
  loop
    perform private.update_challenges(old.user_id, v_season.city, v_season.at);
  end loop;
  perform private.sample_forget_challenges(old.user_id, array(
    select h.id from public.challenges h
     where h.season_id = any (v_seasons)
       and not exists (select 1 from public.visits v
                        where v.user_id = old.user_id and v.undone_at is null and v.created_at > h.created_at)));

  delete from public.cards c
   where c.user_id = old.user_id and c.brand_id = any (v_brands)
     and not exists (select 1 from public.punch_ledger p where p.user_id = c.user_id and p.brand_id = c.brand_id);
  update public.cards c
     set punches = greatest(0, l.punches), updated_at = l.last_at,
         slots = case when l.punches > 0 then coalesce(c.slots, (
           select b.card_slots from public.brands b where b.id = c.brand_id)) end
    from (select p.brand_id, sum(p.delta)::integer as punches, max(p.created_at) as last_at
            from public.punch_ledger p where p.user_id = old.user_id group by p.brand_id) l
   where c.user_id = old.user_id and c.brand_id = any (v_brands) and l.brand_id = c.brand_id;

  delete from public.season_totals t
   where t.user_id = old.user_id and t.season_id = any (v_seasons)
     and not exists (select 1 from public.xp_ledger x where x.user_id = t.user_id and x.season_id = t.season_id);
  update public.season_totals t set xp = greatest(0, l.xp), reached_at = coalesce(l.last_at, t.reached_at)
    from (select x.season_id, sum(x.delta)::integer as xp, max(x.created_at) filter (where x.delta > 0) as last_at
            from public.xp_ledger x where x.user_id = old.user_id group by x.season_id) l
   where t.user_id = old.user_id and t.season_id = any (v_seasons) and l.season_id = t.season_id;

  perform private.sample_reclose(v_seasons);
  return null;
end;
$$;

revoke all on function private.sample_month_events(integer) from public, anon, authenticated;
