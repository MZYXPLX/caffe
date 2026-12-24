-- What the load test found slow (supabase/load/, supabase/README.md). No answer changes, and nobody sees more or less.
--
--   1. Questions that are asked for every row keep their plan.
--   2. A person's hangouts are looked up, instead of all hangouts there ever were.
--   3. The leaderboard reads the places it shows, instead of ranking everybody.

-- ---------------------------------------------------------------------------
-- 1. May this person see it, how many are going, what is the first name: a screen asks such things for
--    every event, hangout or person on it, and they ask each other. Postgres plans a function written in
--    sql again every time the statement around it starts, which took many times longer than the reading.
--    One written in plpgsql keeps its plan as long as the connection. So these are the same words in plpgsql.
--    Whoever replaces one of them keeps it that way: supabase/tests/185_load_fixes.test.sql has the list too.
-- ---------------------------------------------------------------------------
do $$
declare
  f record;
begin
  for f in
    select pg_get_functiondef(p.oid) as whole, p.prosrc as body, p.proretset as many
      from pg_proc p join pg_language l on l.oid = p.prolang and l.lanname = 'sql'
     where p.pronamespace in ('private'::regnamespace, 'public'::regnamespace) and p.proname = any (array[
    'is_person', 'is_banned', 'is_suspended', 'may_have_verification', 'is_verified', 'is_verified_woman',
    'blocked_between', 'kept_apart', 'are_friends', 'customer_name', 'first_name', 'initials', 'person_tag',
    'photo_held', 'profile_picture', 'may_open_page', 'hangout_status', 'hangout_closes_at', 'hangout_state_of',
    'hangout_going', 'hangout_access', 'hangout_tie', 'audience_access', 'event_access', 'event_opens_at',
    'event_state', 'event_item', 'lahore_date', 'season_month', 'may_attend', 'may_check_in', 'my_place',
    'waitlist_position', 'walk_in_open', 'is_host', 'paid_allowed', 'may_collect', 'paid_taking', 'price_of',
    'last_payment', 'payment_short', 'place_text', 'names_place', 'area_tells', 'gives_away', 'shown_title',
    'shown_area', 'going_count', 'places_left', 'perk', 'chat_blocked', 'chat_is_open', 'chat_title',
    'chat_unread', 'chat_view', 'chat_message_view', 'shows_read', 'chat_sees', 'chat_photo_held',
    'chat_photo_reported', 'board_place', 'challenge_card', 'card_state', 'is_brand_staff', 'challenge_steps',
    'challenge_cafes_left', 'hangouts_with', 'chats_of', 'chat_visible', 'person_communities', 'push_phone',
    'push_refusal', 'push_text', 'switch_on'])
  loop
    -- As in sql, a name that is a column and a parameter means the column.
    execute replace(replace(f.whole, E'\n LANGUAGE sql\n', E'\n LANGUAGE plpgsql\n'), f.body,
      E'\n#variable_conflict use_column\nbegin\n  return '
        || case when f.many then 'query' || f.body || ';' else '(' || f.body || ');' end || E'\nend;\n');
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Whether two people may open each other's page depends on the hangouts of one of them: a few, not a
--    thousand, which is what Postgres takes for granted. It read every hangout and asked each for its status.
-- ---------------------------------------------------------------------------
alter function private.hangouts_with(uuid) rows 10;
alter function private.hangout_status(private.hangouts) cost 1000;

-- ---------------------------------------------------------------------------
-- 3. Home, the leaderboard and every scan read the board, and each time everybody with XP was ranked:
--    18,000 people. Now a place is counted and the rows around it are read, both along this index.
--    private.season_ranking stays for telling everybody that a season ends.
-- ---------------------------------------------------------------------------
drop index public.season_totals_board_idx;
create index season_totals_board_idx on public.season_totals (season_id, xp desc, reached_at, user_id);

-- One person's place, as private.season_ranking gives it, and the nearest place with more XP: 0 at the top.
-- No row for somebody without XP.
create function private.season_place(p_season_id uuid, p_user uuid)
returns table (rank integer, xp integer, behind integer)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_me public.season_totals;
  v_more integer;
begin
  if exists (select 1 from public.seasons s where s.id = p_season_id and s.closed_at is null) then
    select t.* into v_me from public.season_totals t
     where t.season_id = p_season_id and t.user_id = p_user and t.xp > 0;
    if not found then
      return;
    end if;
    select count(*) into v_more from public.season_totals t where t.season_id = p_season_id and t.xp > v_me.xp;
    return query
      select v_more + 1 + count(*)::integer, v_me.xp, v_more
        from public.season_totals t
       where t.season_id = p_season_id and t.xp = v_me.xp and (t.reached_at, t.user_id) < (v_me.reached_at, v_me.user_id);
  else
    return query
      select r.rank, r.xp, coalesce((
               select o.rank from public.season_results o
                where o.season_id = p_season_id and o.rank < r.rank and o.xp > r.xp order by o.rank desc limit 1), 0)
        from public.season_results r where r.season_id = p_season_id and r.user_id = p_user;
  end if;
end;
$$;

-- The places from one number to another, as private.season_ranking gives them. None for null: strict.
create function private.season_places(p_season_id uuid, p_from integer, p_to integer)
returns table (user_id uuid, rank integer, xp integer)
language plpgsql
stable
strict
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_from < 1 or p_to < p_from then
    return;
  end if;
  if exists (select 1 from public.seasons s where s.id = p_season_id and s.closed_at is null) then
    return query
      select t.user_id, p_from - 1 + (row_number() over (order by t.xp desc, t.reached_at, t.user_id))::integer, t.xp
        from (select x.user_id, x.xp, x.reached_at
                from public.season_totals x
               where x.season_id = p_season_id and x.xp > 0
               order by x.xp desc, x.reached_at, x.user_id
              offset p_from - 1 limit p_to - p_from + 1) t;
  else
    return query
      select r.user_id, r.rank, r.xp from public.season_results r
       where r.season_id = p_season_id and r.rank between p_from and p_to;
  end if;
end;
$$;

revoke all on function private.season_place(uuid, uuid), private.season_places(uuid, integer, integer)
  from public, anon, authenticated;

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
  v_rank integer;
  v_xp integer;
  v_behind integer;
  v_from integer;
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

  if v_season.closed_at is null then
    select count(*) into v_people from public.season_totals t where t.season_id = v_season.id and t.xp > 0;
  else
    v_people := v_season.people;
  end if;
  select p.rank, p.xp, p.behind into v_rank, v_xp, v_behind from private.season_place(v_season.id, v_viewer) p;
  -- Somebody with no XP yet stands below everybody.
  v_from := coalesce(v_rank, v_people + 1);

  return jsonb_build_object(
    'season', private.season_month(v_season.starts_at),
    'city', v_season.city,
    'starts_at', v_season.starts_at,
    'ends_at', v_season.ends_at,
    'closed', v_season.closed_at is not null,
    'people', v_people,
    'top', coalesce((
      select jsonb_agg(private.board_place(b.user_id, b.rank, b.xp, v_viewer) order by b.rank)
        from private.season_places(v_season.id, 1, 3) b
    ), '[]'::jsonb),
    'you', jsonb_build_object(
      'name', private.customer_name(v_viewer),
      'hidden', (select u.hidden_from_boards from public.users u where u.id = v_viewer),
      'rank', v_rank,
      'xp', coalesce(v_xp, 0),
      -- The nearest place with more XP; null at the top and with no XP.
      'ahead', (
        select jsonb_build_object('rank', b.rank, 'xp', b.xp - v_xp)
          from private.season_places(v_season.id, v_behind, v_behind) b
      )
    ),
    'above', v_from - 1,
    'below', greatest(v_people - v_from, 0),
    'list', coalesce((
      select jsonb_agg(private.board_place(b.user_id, b.rank, b.xp, v_viewer) order by b.rank)
        from private.season_places(v_season.id, greatest(v_from - 49, 4), v_from + 50) b
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function private.page_season(p_person uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('xp', coalesce(t.xp, 0),
           'rank', (select r.rank from private.season_place(t.season_id, p_person) r))
    from public.users u
    left join lateral (
      select s.season_id, s.xp from public.season_totals s
        join public.seasons e on e.id = s.season_id and e.starts_at = private.season_start(null)
       where s.user_id = u.id
       order by s.xp desc, e.city limit 1) t on true
   where u.id = p_person and not u.hidden_from_boards
$$;

-- The top three of every past season, without reading everybody in it.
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
            from private.season_places(m.id, 1, 3) b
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
