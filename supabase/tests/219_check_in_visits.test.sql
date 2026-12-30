-- Check-ins as the visits of a café without a card: one a person and day, in "busy", "popular" and the 30 days, in the
-- team's numbers per month, and from nothing again once the café has its card (20270123100000). And that nobody can tell
-- from a number that one person arrived (20270123130000). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('21900000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- Person n checks in, by the app's own call. Answers how often it was refused.
create function pg_temp.go(n integer, p_cafe integer) returns integer language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform public.check_in(pg_temp.uid(200 + p_cafe), gen_random_uuid());
  return 0;
exception when others then
  return 1;
end $$;
create function pg_temp.leave(n integer) returns void language sql as $$
  update private.check_ins k set left_at = now() where k.user_id = pg_temp.uid(n) and k.left_at is null
$$;
-- What the map says of each café with something to say, signed out.
create function pg_temp.seen(p_field text) returns text language sql as $$
  select string_agg(right(c ->> 'name', 2) || ' ' || (c ->> p_field), ', ' order by c ->> 'name')
    from jsonb_array_elements(public.explore_map('Countville')::jsonb) c where c ->> p_field not in ('0', 'false')
$$;
create function pg_temp.months(p_cafe integer) returns text language sql as $$
  select string_agg(to_char(m.month, 'YYYY-MM') || ' ' || m.visits, ', ' order by m.month) from private.cafe_visit_months m where m.cafe_id = pg_temp.uid(200 + p_cafe)
$$;

-- One area of 10 cafés. Only the tenth has a card.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300219' || lpad(n::text, 4, '0') from generate_series(1, 30) n;
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(100), 'Count Brand', 8, 'A free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card)
select pg_temp.uid(200 + n), pg_temp.uid(100), 'Count Café ' || lpad(n::text, 2, '0'), extensions.st_point(31, 31, 4326)::extensions.geography,
       'Count Area', 'Countville', 'live', n = 10
  from generate_series(1, 10) n;

-- The brand's owner, a barista, and one who left: all three by their own account.
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id, removed_at)
values (pg_temp.uid(301), pg_temp.uid(210), 'Owner', 'owner', pg_temp.uid(27), null), (pg_temp.uid(302), pg_temp.uid(210), 'Barista', 'barista', pg_temp.uid(28), null),
       (pg_temp.uid(303), pg_temp.uid(210), 'Left', 'barista', pg_temp.uid(29), now());
create function pg_temp.counted(p_cafe integer) returns bigint language sql as $$
  select count(*) from private.cafe_visits v where v.cafe_id = pg_temp.uid(200 + p_cafe)
$$;
-- As if everything so far had been so much earlier.
create function pg_temp.later(p_by interval) returns void language sql as $$
  update private.check_ins k set created_at = k.created_at - p_by, ends_at = k.ends_at - p_by, left_at = k.left_at - p_by
$$;
create function pg_temp.map() returns jsonb language sql as $$ select public.explore_map('Countville')::jsonb $$;
create function pg_temp.month(p_visits integer) returns text language sql as $$ select to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM') || ' ' || p_visits $$;

-- ---------------------------------------------------------------------------
-- What one person who arrives changes: nothing anybody can see
-- ---------------------------------------------------------------------------
create temporary table was as select pg_temp.map() as map;
select is(pg_temp.go(1, 2), 0, 'one person checks in at an empty café');
select is(pg_temp.map(), (select map from was), 'and nothing on the map moves');
select is((select sum(pg_temp.go(n, 1)) from generate_series(1, 9) n), 0::bigint, 'nine people check in at another');
select is(pg_temp.map(), (select map from was), 'still nothing');
select pg_temp.go(10, 1);
select is(pg_temp.seen('check_ins_last_hour'), '01 10', 'ten within the hour: busy');
select is(coalesce(pg_temp.seen('visits_30_days'), pg_temp.seen('popular_place'), pg_temp.seen('is_popular')), null, 'and nothing else is said of today');
update was set map = pg_temp.map();
select pg_temp.go(11, 1);
select is(pg_temp.map(), (select map from was), 'the eleventh moves nothing: how many is not said');
select is(pg_temp.counted(1) || ' ' || pg_temp.counted(2) || ' | ' || pg_temp.months(1), '11 1 | ' || pg_temp.month(11), 'they are all counted, by the team''s number too');

-- ---------------------------------------------------------------------------
-- One for each person and day
-- ---------------------------------------------------------------------------
select pg_temp.leave(1);
select pg_temp.go(1, 1), pg_temp.go(1, 2), pg_temp.go(1, 1);
select is(pg_temp.counted(1) || ' ' || pg_temp.counted(2), '11 1', 'out and in again, also from elsewhere, is one visit a day');
select pg_temp.later(interval '1 day');
select is(pg_temp.seen('visits_30_days'), '01 11', 'the next day they show');
select is(pg_temp.seen('popular_place') || ' | ' || pg_temp.seen('is_popular'), '01 1 | 01 true', 'and make the café popular, in an area of ten; one with a single visit is not');
select is(pg_temp.seen('check_ins_last_hour'), null, 'yesterday''s are not of the last hour');
select pg_temp.go(1, 1);
select is(pg_temp.counted(1) || ' ' || pg_temp.seen('visits_30_days'), '12 01 11', 'the same person counts again, and shows a day later');
select pg_temp.later(interval '1 day');
select is(pg_temp.seen('visits_30_days'), '01 12', 'then');

-- ---------------------------------------------------------------------------
-- Who works for the brand is no visit, and is there all the same
-- ---------------------------------------------------------------------------
select is(pg_temp.go(27, 3) + pg_temp.go(28, 3), 0, 'the owner and a barista check in at the brand''s café without a card');
select is(public.my_check_in() -> 'cafe' ->> 'name', 'Count Café 03', 'they are there');
insert into private.friends (person_a, person_b) values (pg_temp.uid(26), pg_temp.uid(28));
select is(public.share_check_in((public.my_check_in() ->> 'id')::uuid, true, 1) ->> 'share', 'true', 'and may show it');
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(26), 'role', 'authenticated')::text, true);
select is(public.friends_at_cafes() #>> '{friends,0,cafe,name}', 'Count Café 03', 'to their friends');
select is(pg_temp.counted(3) || coalesce(pg_temp.months(3), ''), '0', 'but neither is a visit, in any number');
select pg_temp.go(29, 3);
select is(pg_temp.counted(3) || ' ' || pg_temp.months(3), '1 ' || pg_temp.month(1), 'who left the job is a guest like others');

-- A check-in where there is a card is no visit: there a visit is an order with punches.
select is((select sum(pg_temp.go(n, 10)) from generate_series(11, 25) n), 0::bigint, 'fifteen people check in at the café with a card');
select is(pg_temp.counted(10) || coalesce(pg_temp.months(10), ''), '0', 'that is no visit there, nor in the team''s numbers');

-- ---------------------------------------------------------------------------
-- Thirty whole days, and nobody's name
-- ---------------------------------------------------------------------------
update private.check_ins k set created_at = d.at, ends_at = d.at + interval '1 hour', left_at = d.at
  from (select n, (date_trunc('day', now() at time zone 'Asia/Karachi') - interval '30 days') at time zone 'Asia/Karachi' - make_interval(secs => n - 2) as at from generate_series(2, 3) n) d
 where k.user_id = pg_temp.uid(d.n) and k.cafe_id = pg_temp.uid(201);
select is(pg_temp.seen('visits_30_days'), '01 11', 'the thirtieth day back counts from its first moment, and not the second before it');
select private.archive_account(pg_temp.uid(4));
select is(pg_temp.seen('visits_30_days'), '01 11', 'an account that is deleted stays as a visit');

-- ---------------------------------------------------------------------------
-- The café gets its card, loses it and gets it again
-- ---------------------------------------------------------------------------
create temporary table team as select pg_temp.months(1) as months;
update public.cafes set has_card = true where id = pg_temp.uid(201);
select is(pg_temp.counted(1), 0::bigint, 'with its card the count starts again');
select is(pg_temp.seen('visits_30_days'), null, 'for everybody');
select pg_temp.go(26, 1);
select is(pg_temp.counted(1) || ' ' || pg_temp.months(1), '0 ' || (select months from team), 'a check-in there counts no more, and the team keeps the old number');
update public.cafes set has_card = false where id = pg_temp.uid(201);
select is(pg_temp.counted(1), 0::bigint, 'without the card again, those from before it do not come back');
select pg_temp.go(12, 1);
select is(pg_temp.counted(1), 1::bigint, 'only new ones count');
update public.cafes set has_card = true where id = pg_temp.uid(201);
select is(pg_temp.counted(1), 0::bigint, 'and from nothing once more');

select * from finish();
rollback;
