-- C4, server half: the people leaderboard, closing a season, past seasons and the season result
-- (boards 11.1, 11.5 and 11.6). Nothing here writes XP: season_totals stays the work of the visit
-- functions, which already keep reached_at for ties.
--
-- A season is one calendar month (Asia/Karachi) in one city. In and out of these functions it is
-- named by its city and its month, "2026-12".
--
-- Hidden people (users.hidden_from_boards) are on nobody else's board and take no place on it.
-- They see their own board with themselves on it, at the place they would hold if they showed.
-- private.season_ranking is the one place that decides who is on a board, and for whom.
--
-- Errors by SQLSTATE: 42501 nobody is signed in; 22023 a month not written as YYYY-MM.

-- ---------------------------------------------------------------------------
-- seasons: whole months only, so with the unique (city, starts_at) two seasons of a city never
-- overlap and exactly one is open at any moment. The rest is set once, when the season closes.
-- ---------------------------------------------------------------------------
alter table public.seasons
  add column closed_at timestamptz,
  -- How many people were on the public board, and its highest XP (null if nobody was).
  add column people integer check (people >= 0),
  add column top_xp integer check (top_xp > 0),
  add constraint seasons_one_month check (
    starts_at = date_trunc('month', starts_at at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
    and ends_at = (date_trunc('month', starts_at at time zone 'Asia/Karachi') + interval '1 month')
                  at time zone 'Asia/Karachi'
  ),
  add constraint seasons_closed_after_end check (closed_at is null or closed_at >= ends_at),
  add constraint seasons_closed_has_people check ((closed_at is null) = (people is null));

create index seasons_not_closed_idx on public.seasons (ends_at) where closed_at is null;

-- ---------------------------------------------------------------------------
-- season_results: each person's final place, frozen when the season closes. Only seen_at changes
-- after that. A row goes with its account; the other places stay as they were.
-- ---------------------------------------------------------------------------
create table public.season_results (
  season_id uuid not null references public.seasons (id),
  user_id uuid not null references public.users (id) on delete cascade,
  -- For someone hidden when the season closed (on_board false), the place they would have held.
  rank integer not null check (rank > 0),
  xp integer not null check (xp > 0),
  on_board boolean not null,
  -- What they did: different cafés visited and events attended, in the season's city.
  cafes integer not null default 0 check (cafes >= 0),
  events integer not null default 0 check (events >= 0),
  -- When the result was shown to the person (11.6 opens by itself once).
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (season_id, user_id)
);

create unique index season_results_board_idx on public.season_results (season_id, rank) where on_board;
create index season_results_user_idx on public.season_results (user_id);

comment on table public.season_results is 'Written only by private.close_seasons; seen_at by mark_season_result_seen.';

alter table public.season_results enable row level security;
revoke all on table public.season_results from anon, authenticated;
grant all on table public.season_results to service_role;
grant select on table public.season_results to authenticated;

create policy "season_results: read own"
  on public.season_results for select to authenticated
  using (user_id = (select auth.uid()));
create policy "season_results: admins read all"
  on public.season_results for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Private helpers
-- ---------------------------------------------------------------------------

-- The first moment of a month written "2026-12"; of this month for null.
create or replace function private.season_start(p_season text)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_season is null then
    return date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi';
  end if;
  if p_season !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or p_season like '0000%' then
    raise exception 'a season is written YYYY-MM' using errcode = '22023';
  end if;
  return (p_season || '-01')::timestamp at time zone 'Asia/Karachi';
end;
$$;

create or replace function private.season_month(p_starts_at timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select to_char(p_starts_at at time zone 'Asia/Karachi', 'YYYY-MM')
$$;

-- The signed-in person, or an error.
create or replace function private.board_viewer()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return (select auth.uid());
end;
$$;

-- Everyone on a season's board as p_viewer sees it. While the season runs it comes from the
-- totals: most XP first, ties to whoever reached it first. Once closed it comes from the frozen
-- results; someone who has hidden since then leaves a gap, and nobody else's place moves.
create or replace function private.season_ranking(p_season_id uuid, p_viewer uuid)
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
    join public.users u on u.id = t.user_id
   where t.season_id = p_season_id
     and t.xp > 0
     and (not u.hidden_from_boards or t.user_id = p_viewer)
  union all
  -- A viewer who was hidden is put in at their own place, so those behind them read one lower.
  select r.user_id,
         r.rank + case
           when me.on_board = false and r.user_id <> p_viewer and r.rank >= me.rank then 1 else 0
         end,
         r.xp
    from public.season_results r
    join public.users u on u.id = r.user_id
    left join public.season_results me on me.season_id = r.season_id and me.user_id = p_viewer
   where r.season_id = p_season_id
     and (r.user_id = p_viewer or (r.on_board and not u.hidden_from_boards))
$$;

-- Places on a board as the app shows them. Names only: never an id or a phone number.
create or replace function private.board_place(p_user_id uuid, p_rank integer, p_xp integer, p_viewer uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'rank', p_rank,
    'name', private.customer_name(p_user_id),
    'xp', p_xp,
    'you', p_user_id is not distinct from p_viewer
  )
$$;

-- Closes every season that had ended by p_at, and opens the running month in every city that has
-- a live café or has had a season. Returns how many it closed.
-- A season closes 10 minutes after its end, because a visit can be undone for 10 minutes. No XP
-- is written to a season after its end, so closing late gives the same result as closing on time.
-- Two calls at once: the second waits on the row locks and then finds nothing left to close.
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
    insert into public.season_results (season_id, user_id, rank, xp, on_board, cafes, events)
    select v_season.id, b.user_id, b.rank, b.xp, b.on_board,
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
        select t.user_id, t.xp, not u.hidden_from_boards as on_board,
               -- Hidden people take no place: only those on the board count as ahead.
               1 + (count(*) filter (where not u.hidden_from_boards) over (
                 order by t.xp desc, t.reached_at, t.user_id
                 rows between unbounded preceding and 1 preceding
               ))::integer as rank
          from public.season_totals t
          join public.users u on u.id = t.user_id
         where t.season_id = v_season.id and t.xp > 0
      ) b;

    update public.seasons s
       set closed_at = p_at,
           people = (select count(*) from public.season_results r where r.season_id = s.id and r.on_board),
           top_xp = (select max(r.xp) from public.season_results r where r.season_id = s.id and r.on_board)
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

revoke all on function private.season_start(text) from public, anon, authenticated;
revoke all on function private.season_month(timestamptz) from public, anon, authenticated;
revoke all on function private.board_viewer() from public, anon, authenticated;
revoke all on function private.season_ranking(uuid, uuid) from public, anon, authenticated;
revoke all on function private.board_place(uuid, integer, integer, uuid) from public, anon, authenticated;
revoke all on function private.close_seasons(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- What the scheduler and the app call
-- ---------------------------------------------------------------------------

-- For the scheduler (service role). Safe to call as often as you like, and late.
create or replace function public.close_ended_seasons()
returns integer
language sql
volatile
security definer
set search_path = ''
as $$
  select private.close_seasons(now())
$$;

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
  v_people integer;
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

  -- A closed season's count is frozen; a person who was hidden counts themselves on their own.
  if v_season.closed_at is not null then
    v_people := v_season.people + (
      select count(*) from public.season_results r
       where r.season_id = v_season.id and r.user_id = v_viewer and not r.on_board
    );
  end if;

  with board as materialized (
    select b.user_id, b.rank, b.xp from private.season_ranking(v_season.id, v_viewer) b
  ),
  me as (
    select b.rank, b.xp from board b where b.user_id = v_viewer
  ),
  n as (
    select coalesce(v_people, (select count(*) from board)::integer) as people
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
           s.people + case when r.on_board then 0 else 1 end as people,
           greatest(s.top_xp, r.xp) as top_xp,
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
            from private.season_ranking(m.id, v_viewer) b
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

-- 11.6 opens by itself once: the month that ended last, if the person has a result for it and has
-- not seen it. Null otherwise, and until that season is closed.
create or replace function public.season_result_to_open(p_city text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := private.board_viewer();
begin
  return (
    select private.season_month(s.starts_at)
      from public.season_results r
      join public.seasons s on s.id = r.season_id
     where r.user_id = v_viewer and r.seen_at is null
       and s.city = p_city and s.ends_at = private.season_start(null)
  );
end;
$$;

-- Marks the signed-in person's own result seen. True the first time; false if it was seen before
-- or there is no such result.
create or replace function public.mark_season_result_seen(p_city text, p_season text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := private.board_viewer();
begin
  if p_season is null then
    raise exception 'a season is written YYYY-MM' using errcode = '22023';
  end if;
  update public.season_results r
     set seen_at = now()
    from public.seasons s
   where s.id = r.season_id and s.city = p_city and s.starts_at = private.season_start(p_season)
     and r.user_id = v_viewer and r.seen_at is null;
  return found;
end;
$$;

-- Hide from public boards, or show again. XP is kept either way. Returns the setting.
create or replace function public.set_hidden_from_boards(p_hidden boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := private.board_viewer();
begin
  if p_hidden is null then
    raise exception 'say true or false' using errcode = '22023';
  end if;
  update public.users u set hidden_from_boards = p_hidden where u.id = v_viewer;
  return p_hidden;
end;
$$;

revoke all on function public.close_ended_seasons() from public, anon, authenticated;
revoke all on function public.season_board(text, text) from public, anon, authenticated;
revoke all on function public.my_past_seasons(text) from public, anon, authenticated;
revoke all on function public.season_result_to_open(text) from public, anon, authenticated;
revoke all on function public.mark_season_result_seen(text, text) from public, anon, authenticated;
revoke all on function public.set_hidden_from_boards(boolean) from public, anon, authenticated;
grant execute on function public.close_ended_seasons() to service_role;
grant execute on function public.season_board(text, text) to authenticated;
grant execute on function public.my_past_seasons(text) to authenticated;
grant execute on function public.season_result_to_open(text) to authenticated;
grant execute on function public.mark_season_result_seen(text, text) to authenticated;
grant execute on function public.set_hidden_from_boards(boolean) to authenticated;
