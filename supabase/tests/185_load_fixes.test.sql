-- What the load test corrected (20270116100000): the same answers, found faster.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Asked for every row on a screen. Written in sql, Postgres plans it again each time, so it stays plpgsql.
create temporary table per_row as select unnest(array[
    'is_person', 'is_banned', 'is_suspended', 'may_have_verification', 'is_verified', 'is_verified_woman',
    'blocked_between', 'kept_apart', 'are_friends', 'customer_name', 'first_name', 'initials', 'person_tag',
    'photo_held', 'profile_picture', 'may_see_picture', 'may_open_page', 'hangout_status', 'hangout_closes_at', 'hangout_state_of',
    'hangout_going', 'hangout_access', 'hangout_tie', 'audience_access', 'event_access', 'event_opens_at',
    'event_state', 'event_item', 'lahore_date', 'season_month', 'may_attend', 'may_check_in', 'my_place',
    'waitlist_position', 'walk_in_open', 'is_host', 'paid_allowed', 'may_collect', 'paid_taking', 'price_of',
    'last_payment', 'payment_short', 'place_text', 'names_place', 'area_tells', 'gives_away', 'shown_title',
    'shown_area', 'going_count', 'places_left', 'perk', 'chat_blocked', 'chat_is_open', 'chat_title',
    'chat_unread', 'chat_view', 'chat_message_view', 'shows_read', 'chat_sees', 'chat_photo_held',
    'chat_photo_reported', 'board_place', 'challenge_card', 'card_state', 'is_brand_staff', 'challenge_steps',
    'challenge_cafes_left', 'hangouts_with', 'chats_of', 'chat_visible', 'person_communities', 'push_phone',
    'push_refusal', 'push_text', 'switch_on', 'event_viewer_of', 'audience_access_of', 'event_item_of', 'has_ticket_of',
    'places_left_of']) as name;
select is((
  select string_agg(p.name, ', ' order by p.name) from per_row p
   where not exists (select 1 from pg_proc f join pg_language l on l.oid = f.prolang
                      where f.proname = p.name and f.pronamespace in ('private'::regnamespace, 'public'::regnamespace)
                      group by f.proname having bool_and(l.lanname = 'plpgsql'))),
  null, 'what is asked for every row keeps its plan');

-- 300 people with few different totals, so that many are level, and two of them without XP.
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('18500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
insert into auth.users (id, phone) select pg_temp.uid(n), '923001850' || lpad(n::text, 3, '0') from generate_series(1, 302) n;
create temporary table season as select private.season_for('Loadville', now()) as id;
insert into public.season_totals (user_id, season_id, xp, reached_at)
select pg_temp.uid(n), (select id from season), 10 * (n * 7 % 23), date_trunc('hour', now()) - (n % 5) * interval '1 minute'
  from generate_series(1, 301) n;

create temporary table ranked as select r.*, (select max(o.rank) from private.season_ranking((select id from season)) o where o.xp > r.xp) as behind
  from private.season_ranking((select id from season)) r;
select cmp_ok((select count(*) from ranked), '>', 280::bigint, 'nearly everybody has XP');
select is_empty($$
  select r.user_id, r.rank, r.xp, coalesce(r.behind, 0) from ranked r
  except select r.user_id, p.rank, p.xp, p.behind from ranked r, private.season_place((select id from season), r.user_id) p $$,
  'everybody has the place the ranking gives');
select is_empty($$ select * from private.season_place((select id from season), pg_temp.uid(302)) $$, 'nobody without XP has a place');
select results_eq($$ select user_id, rank, xp from private.season_places((select id from season), 1, 1000) $$,
  $$ select user_id, rank, xp from ranked order by rank $$, 'all places, in the order of the ranking');
select results_eq($$ select user_id, rank, xp from private.season_places((select id from season), 57, 156) $$,
  $$ select user_id, rank, xp from ranked where rank between 57 and 156 order by rank $$, 'and those from one to another');
select is_empty($$ select * from private.season_places((select id from season), 0, 0) $$, 'nobody stands before the first');

-- The same once the season has closed.
update public.seasons
   set starts_at = ((starts_at at time zone 'Asia/Karachi') - interval '1 year') at time zone 'Asia/Karachi',
       ends_at = ((starts_at at time zone 'Asia/Karachi') - interval '11 months') at time zone 'Asia/Karachi'
 where id = (select id from season);
set local commotion.tell_nobody = 'on';
do $$ begin perform private.close_seasons(now()); end $$;
select isnt((select closed_at from public.seasons where id = (select id from season)), null, 'the season is closed');
select is_empty($$
  select r.user_id, r.rank, r.xp, coalesce(r.behind, 0) from ranked r
  except select r.user_id, p.rank, p.xp, p.behind from ranked r, private.season_place((select id from season), r.user_id) p $$,
  'closed: everybody keeps the place');
select results_eq($$ select user_id, rank, xp from private.season_places((select id from season), 57, 156) $$,
  $$ select user_id, rank, xp from ranked where rank between 57 and 156 order by rank $$, 'closed: the places from one to another');

select is((select count(*) from unnest(array['anon', 'authenticated']) r(role),
             unnest(array['private.season_place(uuid, uuid)', 'private.season_places(uuid, integer, integer)']) f(name)
            where has_function_privilege(r.role, f.name, 'execute')), 0::bigint, 'the app reaches the board through its own functions only');

select * from finish();
rollback;
