-- Visits counted by the day (20270219110000): the days hold what the visits hold, whatever happens to a visit, and the map says
-- the same as when it counted every visit itself. The numbers a person reads are in 206_cafe_visits.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('36100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- So many days ago in Lahore, at that time of the day.
create function pg_temp.day(p_ago integer, p_time interval) returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Karachi') - make_interval(days => p_ago) + p_time) at time zone 'Asia/Karachi'
$$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300361000' || n from generate_series(1, 3) n;
insert into public.brands (id, name, card_slots, reward_text) select pg_temp.uid(100 + n), 'Day Brand ' || n, 8, 'A free drink' from generate_series(1, 12) n;
-- 12 cafés in one area. 1 to 8 have a card: since long ago, since noon some days ago, since midnight, since this morning, and on
-- both edges of the 30 days. 9 to 12 have none: 9 and 10 never had one, 11 and 12 lost it at noon, 4 and 30 days ago.
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card, card_since)
select pg_temp.uid(200 + n), case when n not in (9, 10) then pg_temp.uid(100 + n) end, 'Day Café ' || lpad(n::text, 2, '0'),
       extensions.st_point(31, 31, 4326)::extensions.geography, 'Day Area', 'Dayville', 'live', n not in (9, 10),
       case n when 1 then now() - interval '200 days' when 2 then pg_temp.day(5, '12 hours') when 3 then pg_temp.day(5, '0 hours') when 4 then pg_temp.day(1, '23 hours')
              when 5 then pg_temp.day(30, '0 hours') when 6 then pg_temp.day(30, '12 hours') when 7 then pg_temp.day(31, '12 hours') when 8 then pg_temp.day(0, '0 hours')
              when 11 then now() - interval '200 days' when 12 then now() - interval '200 days' end
  from generate_series(1, 12) n;
insert into public.cafe_staff (id, cafe_id, display_name) select pg_temp.uid(300 + n), pg_temp.uid(200 + n), 'Barista' from generate_series(1, 12) n where n not in (9, 10);

-- At every café, scanned and by "I'm at this café": on each of the last 33 days, just after midnight, at noon and just before
-- midnight, more on some days than on others. And some of the last hour.
create sequence pg_temp.windows;
create temporary table moments as
  select c, pg_temp.day(d, t) as at from generate_series(1, 12) c, generate_series(0, 33) d,
         unnest(array[interval '1 second', interval '12 hours', interval '23 hours 59 minutes 59 seconds']) t, generate_series(1, 1 + (c * 5 + d) % 3)
   where pg_temp.day(d, t) <= now()
  union all select c, now() - interval '20 minutes' from generate_series(1, 12) c, generate_series(1, c);
insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, created_at)
select pg_temp.uid(1), pg_temp.uid(200 + c), pg_temp.uid(300 + c), 1, nextval('pg_temp.windows'), at from moments where c not in (9, 10);
update public.cafes set has_card = false where id in (pg_temp.uid(211), pg_temp.uid(212));
update public.cafes set card_since = pg_temp.day(case id when pg_temp.uid(211) then 4 else 30 end, '12 hours') where id in (pg_temp.uid(211), pg_temp.uid(212));
insert into private.check_ins (user_id, id, cafe_id, created_at, ends_at, left_at, share, answer, counted)
select pg_temp.uid(2), gen_random_uuid(), pg_temp.uid(200 + c), at, at + interval '2 hours', at, false, 0, row_number() over (partition by c order by at) % 4 <> 0 from moments;

-- What the days should hold, and what the map should say, both counted visit by visit.
create function pg_temp.days_wrong() returns bigint language sql as $$
  select count(*) from (
    select cafe_id, private.lahore_date(created_at) as day, true as scanned, count(*) as n from public.visits where drinks > 0 and undone_at is null group by 1, 2
    union all
    select cafe_id, private.lahore_date(created_at), false, count(*) from private.check_ins where counted group by 1, 2) v
  full join (select cafe_id, day, scanned, sum(visits) as n from private.cafe_day_visits group by 1, 2, 3) k using (cafe_id, day, scanned)
 where day >= private.lahore_date(now()) - 35 and coalesce(v.n, 0) <> coalesce(k.n, 0)
$$;
create function pg_temp.map() returns text language sql as $$
  select string_agg(format('%s %s %s', right(e.name, 2), e.visits_30_days, e.check_ins_last_hour), ', ' order by e.name) from public.explore_cafes('Dayville') e
$$;
create function pg_temp.by_visit() returns text language sql as $$
  select string_agg(format('%s %s %s', right(c.name, 2), case when v.month >= 10 then v.month end, case when v.hour >= 10 then 10 else 0 end), ', ' order by c.name)
    from public.cafes c cross join lateral (
      select count(*) filter (where v.at >= pg_temp.day(30, '0 hours') and v.at < pg_temp.day(0, '0 hours')) as month,
             count(*) filter (where v.at > now() - interval '1 hour') as hour from private.cafe_visits v where v.cafe_id = c.id) v
   where c.city = 'Dayville'
$$;
select is(pg_temp.days_wrong(), 0::bigint, 'the days hold every visit');
select is(pg_temp.map(), pg_temp.by_visit(), 'the map says what counting every visit says');

-- A barista undoes some, a visit loses its drinks, one goes to another café and another day.
update public.visits set undone_at = now(), undone_staff_id = staff_id where user_id = pg_temp.uid(1) and code_window % 5 = 0;
select is(pg_temp.days_wrong(), 0::bigint, 'an undone visit is taken off its day');
update private.check_ins set counted = not counted where user_id = pg_temp.uid(2) and extract(hour from created_at at time zone 'Asia/Karachi') = 12;
select is(pg_temp.days_wrong(), 0::bigint, 'and a check-in that no longer counts, or counts now');
update public.visits set cafe_id = pg_temp.uid(201), staff_id = pg_temp.uid(301), created_at = created_at - interval '1 day' where user_id = pg_temp.uid(1) and code_window % 7 = 0;
select is(pg_temp.days_wrong(), 0::bigint, 'a corrected visit counts where and when it was');
delete from public.visits where user_id = pg_temp.uid(1) and code_window % 11 = 0;
delete from private.check_ins where user_id = pg_temp.uid(2) and cafe_id = pg_temp.uid(209);
select is(pg_temp.days_wrong(), 0::bigint, 'an erased one is gone from its day');
select is(pg_temp.map(), pg_temp.by_visit(), 'after all that the map still says what counting every visit says');

select is((select count(*) from private.cafe_day_visits where visits = 0), 0::bigint, 'a day with none left has no row');

-- Two counters at one café: the second does not wait for the row the first holds, so a day can have more than one row.
insert into private.cafe_day_visits (cafe_id, day, scanned, visits) values (pg_temp.uid(201), private.lahore_date(now()) - 3, true, 4), (pg_temp.uid(201), private.lahore_date(now()) - 3, true, -4);
select is(pg_temp.map(), pg_temp.by_visit(), 'more rows for one day add up');

-- Gone after 40 days, when the old check-ins go.
insert into private.cafe_day_visits (cafe_id, day, scanned, visits)
values (pg_temp.uid(202), private.lahore_date(now()) - 41, true, 9), (pg_temp.uid(202), private.lahore_date(now()) - 40, true, 9);
select private.delete_old_check_ins();
select is((select count(*) from private.cafe_day_visits where day < private.lahore_date(now()) - 30 and visits = 9), 1::bigint, 'days nobody asks for go at night');
select is(pg_temp.days_wrong(), 0::bigint, 'and the days of 30 days stay right when old check-ins are deleted');

delete from public.cafes where id = pg_temp.uid(210);
select is((select count(*) from private.cafe_day_visits where cafe_id = pg_temp.uid(210)), 0::bigint, 'a café that is deleted takes its days along');
select is((select string_agg(r.rolname || ' ' || p.what, ', ') from (values ('anon'), ('authenticated')) r(rolname),
           (values ('select'), ('insert'), ('update'), ('delete')) p(what) where has_table_privilege(r.rolname, 'private.cafe_day_visits', p.what)),
          null, 'nobody reads or writes the days from outside');
select * from finish();
rollback;
