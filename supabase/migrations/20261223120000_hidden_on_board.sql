-- D108: people who hide from public boards (users.hidden_from_boards) keep their place on them. The
-- owner, 22 Dec 2026: "Show them but no image and dont allow users to click on their profile".
--
-- A hidden person is ranked and counted like anyone else, in the running season and in closed ones.
-- To everyone but themselves their row is a rank, XP and "hidden": true, with no name or anything
-- else that says who it is. The setting as it is now decides that, for closed seasons too.
-- private.season_ranking says who is where, private.board_place what a row gives away.
--
-- This replaces the rule of 20261222220000_leaderboard_seasons.sql, which left hidden people off.

-- ---------------------------------------------------------------------------
-- Closed seasons. Until now a result with on_board false held the place the person would have had:
-- one more than the number of shown people ahead, the same number as the shown person right behind
-- them. Hidden people now take that place, and everyone behind moves down by one for each. A gap
-- left by a deleted account stays, and the order does not change.
-- ---------------------------------------------------------------------------
drop index public.season_results_board_idx;

update public.season_results r
   set rank = p.rank
  from (
    select o.season_id, o.user_id,
           o.rank + (count(*) filter (where not o.on_board) over (
             partition by o.season_id
             order by o.rank, o.on_board, o.xp desc, t.reached_at, o.user_id
             rows between unbounded preceding and 1 preceding
           ))::integer as rank
      from public.season_results o
      left join public.season_totals t on t.season_id = o.season_id and t.user_id = o.user_id
  ) p
 where p.season_id = r.season_id and p.user_id = r.user_id and p.rank <> r.rank;

-- The count and the top XP take them in as well.
update public.seasons s
   set people = s.people + h.people,
       top_xp = greatest(s.top_xp, h.top_xp)
  from (
    select r.season_id, count(*)::integer as people, max(r.xp) as top_xp
      from public.season_results r where not r.on_board group by r.season_id
  ) h
 where h.season_id = s.id and s.closed_at is not null;

-- Everyone is on the board now.
alter table public.season_results drop column on_board;
create unique index season_results_board_idx on public.season_results (season_id, rank);

-- ---------------------------------------------------------------------------
-- Private helpers
-- ---------------------------------------------------------------------------

-- Everyone on a season's board, the same for every viewer. While the season runs it comes from the
-- totals: most XP first, ties to whoever reached it first. Once closed it comes from the frozen
-- results.
drop function private.season_ranking(uuid, uuid);
create function private.season_ranking(p_season_id uuid)
returns table (user_id uuid, rank integer, xp integer)
language sql
stable
set search_path = ''
as $$
  select t.user_id,
         (row_number() over (order by t.xp desc, t.reached_at, t.user_id))::integer,
         t.xp
    from public.season_totals t
    join public.seasons s on s.id = t.season_id and s.closed_at is null
   where t.season_id = p_season_id and t.xp > 0
  union all
  select r.user_id, r.rank, r.xp
    from public.season_results r
   where r.season_id = p_season_id
$$;
revoke all on function private.season_ranking(uuid) from public, anon, authenticated;

-- A place on a board as p_viewer sees it. Never an id or a phone number, and for a hidden person no
-- name either, unless it is the viewer.
create or replace function private.board_place(p_user_id uuid, p_rank integer, p_xp integer, p_viewer uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case
    when p_user_id is distinct from p_viewer
         and coalesce((select u.hidden_from_boards from public.users u where u.id = p_user_id), true)
    then jsonb_build_object('rank', p_rank, 'xp', p_xp, 'you', false, 'hidden', true)
    else jsonb_build_object(
      'rank', p_rank,
      'name', private.customer_name(p_user_id),
      'xp', p_xp,
      'you', p_user_id is not distinct from p_viewer,
      'hidden', false
    )
  end
$$;

-- As before, with hidden people in their places.
create or replace function private.close_seasons(p_at timestamptz)
returns integer
language plpgsql
volatile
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
              join public.visits v on v.id = a.visit_id
              join public.cafes c on c.id = v.cafe_id
             where a.user_id = b.user_id and c.city = v_season.city
               and v.created_at >= v_season.starts_at and v.created_at < v_season.ends_at)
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
       select c.city from public.cafes c where c.status = 'live'
       union
       select s.city from public.seasons s
     ) k;

  return v_closed;
end;
$$;

-- ---------------------------------------------------------------------------
-- What the app calls: as before, on the one ranking
-- ---------------------------------------------------------------------------

-- 11.1: a season's board for the signed-in person. p_season null is the running month.
-- Null when the city has no such season. A person with no XP is below everyone: their rank is
-- null and the list is the last 49 places.
create or replace function public.season_board(p_city text, p_season text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := private.board_viewer();
  v_starts timestamptz := private.season_start(p_season);
  v_season public.seasons;
  v_result jsonb;
begin
  select s.* into v_season from public.seasons s where s.city = p_city and s.starts_at = v_starts;
  if not found then
    -- A new month nobody has earned XP in yet still has a board, in a city Commotion is in.
    if v_starts <> private.season_start(null)
       or not exists (select 1 from public.cafes c where c.city = p_city and c.status = 'live') then
      return null;
    end if;
    v_season.city := p_city;
    v_season.starts_at := v_starts;
    v_season.ends_at := ((v_starts at time zone 'Asia/Karachi') + interval '1 month')
                        at time zone 'Asia/Karachi';
  end if;

  with board as materialized (
    select b.user_id, b.rank, b.xp from private.season_ranking(v_season.id) b
  ),
  me as (
    select b.rank, b.xp from board b where b.user_id = v_viewer
  ),
  n as (
    -- A closed season's count is frozen.
    select coalesce(v_season.people, (select count(*) from board)::integer) as people
  ),
  place as (
    select n.people, coalesce((select me.rank from me), n.people + 1) as rank from n
  )
  select jsonb_build_object(
    'season', private.season_month(v_season.starts_at),
    'city', v_season.city,
    'starts_at', v_season.starts_at,
    'ends_at', v_season.ends_at,
    'closed', v_season.closed_at is not null,
    'people', place.people,
    'top', coalesce((
      select jsonb_agg(private.board_place(b.user_id, b.rank, b.xp, v_viewer) order by b.rank)
        from board b where b.rank <= 3
    ), '[]'::jsonb),
    'you', jsonb_build_object(
      'name', private.customer_name(v_viewer),
      'hidden', (select u.hidden_from_boards from public.users u where u.id = v_viewer),
      'rank', (select me.rank from me),
      'xp', coalesce((select me.xp from me), 0),
      -- The nearest place with more XP; null at the top and with no XP.
      'ahead', (
        select jsonb_build_object('rank', b.rank, 'xp', b.xp - me.xp)
          from board b join me on b.xp > me.xp
         order by b.rank desc limit 1
      )
    ),
    'above', place.rank - 1,
    'below', greatest(place.people - place.rank, 0),
    'list', coalesce((
      select jsonb_agg(private.board_place(b.user_id, b.rank, b.xp, v_viewer) order by b.rank)
        from board b
       where b.rank > 3 and b.rank between place.rank - 49 and place.rank + 50
    ), '[]'::jsonb)
  ) into v_result
  from place;
  return v_result;
end;
$$;

-- 11.5 and 11.6: the signed-in person's closed seasons in a city, newest first. One row is all
-- that 11.6 shows for that month.
create or replace function public.my_past_seasons(p_city text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := private.board_viewer();
  v_starts timestamptz := private.season_start(null);
  v_result jsonb;
begin
  with mine as (
    select s.id, s.city, s.starts_at, s.ends_at, r.rank, r.xp, r.cafes, r.events, r.seen_at,
           s.people, s.top_xp,
           min(r.rank) over (order by s.starts_at rows between unbounded preceding and 1 preceding) as best_before,
           lag(r.rank) over (order by s.starts_at) as last_rank,
           lag(s.starts_at) over (order by s.starts_at) as last_starts,
           lag(s.ends_at) over (order by s.starts_at) as last_ends
      from public.season_results r
      join public.seasons s on s.id = r.season_id
     where r.user_id = v_viewer and s.city = p_city
  )
  select jsonb_build_object(
    'best_rank', (select min(m.rank) from mine m),
    -- The first XP that still stands, in any city.
    'joined_on', (
      select min(x.created_at) from public.xp_ledger x
       where x.user_id = v_viewer and x.source <> 'undo'
         and not exists (
           select 1 from public.xp_ledger u where u.source = 'undo' and u.source_id = x.id::text
         )
    ),
    'current', jsonb_build_object(
      'season', private.season_month(v_starts),
      'starts_at', v_starts,
      'ends_at', ((v_starts at time zone 'Asia/Karachi') + interval '1 month') at time zone 'Asia/Karachi'
    ),
    'seasons', coalesce((
      select jsonb_agg(jsonb_build_object(
        'season', private.season_month(m.starts_at),
        'city', m.city,
        'starts_at', m.starts_at,
        'ends_at', m.ends_at,
        'rank', m.rank,
        'xp', m.xp,
        'people', m.people,
        'top_xp', m.top_xp,
        'top', coalesce((
          select jsonb_agg(private.board_place(b.user_id, b.rank, b.xp, v_viewer) order by b.rank)
            from private.season_ranking(m.id) b
           where b.rank <= 3
        ), '[]'::jsonb),
        'cafes', m.cafes,
        'events', m.events,
        -- Only the month directly before; best means better than every season before.
        'before', case when m.last_ends = m.starts_at then jsonb_build_object(
          'season', private.season_month(m.last_starts), 'rank', m.last_rank
        ) end,
        'best', coalesce(m.rank < m.best_before, false),
        'seen', m.seen_at is not null
      ) order by m.starts_at desc) from mine m
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- The sample world's counts agree with the board
-- ---------------------------------------------------------------------------

-- This season's board in a city: the person's place, and how many people are on it.
create or replace function private.sample_rank(p_user_id uuid, p_city text)
returns table (place integer, people integer)
language sql
stable
set search_path = ''
as $$
  select r.place::integer, r.people::integer
    from (select t.user_id, row_number() over (order by t.xp desc, t.reached_at, t.user_id) as place, count(*) over () as people
            from public.season_totals t
            join public.seasons s on s.id = t.season_id
           where s.city = p_city and s.starts_at <= now() and s.ends_at > now() and t.xp > 0) r
   where r.user_id = p_user_id
$$;

-- As in 20261222270000_sample_reviews_season_challenges.sql; this month's people now count the hidden.
create or replace function private.sample_season(p_seed integer default 1)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_loaded timestamptz := private.sample_ready(p_seed);
  v_start constant timestamptz := date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi';
  v_added integer;
  v_open uuid[];
  v_closed integer;
begin
  v_added := private.sample_fill(p_seed, v_loaded);

  select array_agg(s.id) into v_open from public.seasons s where s.closed_at is null;
  v_closed := private.close_seasons(now());
  insert into private.sample_rows (kind, id, n)
  select 'closed', s.id, row_number() over (order by s.starts_at, s.id)::integer
    from public.seasons s where s.id = any (v_open) and s.closed_at is not null
  on conflict (kind, id) do nothing;

  return jsonb_build_object(
    'visits_added', v_added,
    'closed', v_closed,
    'last_season_people', (select max(s.people) from public.seasons s where s.ends_at = v_start),
    'this_season_people', (
      select max(t.people) from (
        select count(*) as people
          from public.season_totals o
          join public.seasons s on s.id = o.season_id and s.starts_at = v_start
         where o.xp > 0
         group by s.id) t));
end;
$$;
