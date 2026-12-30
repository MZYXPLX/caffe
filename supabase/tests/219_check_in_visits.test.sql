-- Check-ins as the visits of a café without a card: one a person and day, in "busy", "popular" and the 30 days, in the
-- team's numbers per month, and from nothing again once the café has its card (20270123100000). Names are invented.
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

select is((select sum(pg_temp.go(n, 1)) from generate_series(1, 9) n), 0::bigint, 'nine people check in');
select is(pg_temp.seen('visits_30_days'), null, 'nine visits are not said');
select is(pg_temp.seen('check_ins_last_hour'), '01 9', 'busy counts them');
select pg_temp.go(1, 1);
select pg_temp.leave(1);
select pg_temp.go(1, 1);
select is(pg_temp.seen('check_ins_last_hour'), '01 9', 'the same person twice on one day is one visit');
select pg_temp.go(1, 2);
select pg_temp.go(1, 1);
select is(pg_temp.seen('check_ins_last_hour'), '01 9, 02 1', 'also back from elsewhere');
select pg_temp.go(10, 1);
select is(pg_temp.seen('visits_30_days'), '01 10', 'the tenth person makes ten visits');
select is(pg_temp.seen('popular_place'), '01 1, 02 2', 'the place in the area is by the same visits');
select is(pg_temp.seen('is_popular'), '01 true, 02 true', 'and so is popular, in an area of ten');
select is(pg_temp.months(1), to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM') || ' 10', 'the team''s number of the month is the same');

-- The next day the same person counts again.
update private.check_ins k set created_at = k.created_at - interval '1 day', ends_at = k.ends_at - interval '1 day', left_at = k.left_at - interval '1 day'
 where k.user_id = pg_temp.uid(1);
select pg_temp.go(1, 1);
select is(pg_temp.seen('visits_30_days'), '01 11', 'one more, a day later');
select is(pg_temp.seen('check_ins_last_hour'), '01 10', 'and yesterday''s is not of the last hour');

-- A check-in where there is a card is no visit: there a visit is an order with punches.
select is((select sum(pg_temp.go(n, 10)) from generate_series(11, 25) n), 0::bigint, 'fifteen people check in at the café with a card');
select is(pg_temp.seen('visits_30_days'), '01 11', 'that is no visit there');
select is(pg_temp.months(10), null, 'nor in the team''s numbers');

-- Not from over 30 days ago, and without the name of whoever is gone.
update private.check_ins k set created_at = now() - interval '30 days', ends_at = now() - interval '29 days 23 hours', left_at = null
 where k.user_id = pg_temp.uid(2);
select is(pg_temp.seen('visits_30_days'), '01 10', 'thirty days ago counts no more');
select private.archive_account(pg_temp.uid(3));
select is(pg_temp.seen('visits_30_days'), '01 10', 'an account that is deleted stays as a visit');

-- The café gets its card.
update public.cafes set has_card = true where id = pg_temp.uid(201);
select is(pg_temp.seen('visits_30_days'), null, 'with its card the count starts again');
select is(pg_temp.seen('check_ins_last_hour'), null, 'busy too');
select is(pg_temp.months(1), to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM') || ' 11', 'and the team keeps the old number');
select pg_temp.go(26, 1);
select is(pg_temp.months(1), to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM') || ' 11', 'which a check-in there no longer moves');

select * from finish();
rollback;
