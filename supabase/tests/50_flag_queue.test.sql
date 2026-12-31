-- The team's queue of flags (M12): three patterns looked for once a night, one flag for each, the
-- queue, and an answer with a note. All cafés and people are invented.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.refusal(p_sql text) returns text language plpgsql as $$
declare v_code text; v_detail text;
begin
  execute p_sql;
  return 'none';
exception when others then
  get stacked diagnostics v_code = returned_sqlstate, v_detail = pg_exception_detail;
  return btrim(v_code || ' ' || coalesce(v_detail, ''));
end $$;
-- Midday in Lahore, n days from today.
create function pg_temp.noon(n integer) returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Karachi') + make_interval(days => n, hours => 12))
         at time zone 'Asia/Karachi'
$$;
create temporary sequence windows start 500000;
-- A visit of one drink, given by barista s of café 1; with e, also an attendance at event e.
create function pg_temp.visit(p integer, s integer, moment timestamptz, e integer default null) returns uuid language sql as $$
  with v as (
    insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, event_id, created_at)
    values (pg_temp.uid(p), pg_temp.id('c1', 1), pg_temp.id('f1', s), 1, nextval('windows'), pg_temp.id('e1', e), moment)
    returning id
  ), a as (
    insert into public.event_attendance (event_id, user_id, visit_id, created_at)
    select pg_temp.id('e1', e), pg_temp.uid(p), v.id, moment from v where e is not null
  )
  select id from v
$$;
create function pg_temp.flags(p_kind text) returns table (person uuid, barista uuid, event uuid, status text, detail jsonb) language sql as $$
  select f.user_id, f.staff_id, f.event_id, f.status, f.detail from public.flags f
   where f.kind = p_kind and f.cafe_id = pg_temp.id('c1', 1) order by f.created_at, f.status, f.id
$$;
-- The queue's flags of one kind at café 1.
create function pg_temp.queue(p_list text, p_kind text) returns jsonb language sql stable as $$
  select jsonb_agg(x) from jsonb_array_elements(public.team_flags() -> p_list) x
   where x ->> 'kind' = p_kind and x -> 'cafe' ->> 'id' = pg_temp.id('c1', 1)::text
$$;

-- Person 9 is on the team, 8 organises the community and owns café 2, where 11 to 13 work.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230050000' || lpad(n::text, 2, '0') from generate_series(1, 20) n;
update public.users set display_name = 'Sara Test' where id = pg_temp.uid(1);
update public.users set display_name = 'Team Person' where id = pg_temp.uid(9);
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.brands (id, name, card_slots, reward_text)
select pg_temp.id('b1', n), 'Flag Brand ' || n, 6, '6 punches = 1 free drink' from generate_series(1, 2) n;
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.id('c1', n), pg_temp.id('b1', n), 'Flag Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Flag Area', 'Flagtown', 'live'
  from generate_series(1, 2) n;
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), null, 'Barista One', 'barista'),
  (pg_temp.id('f1', 2), pg_temp.id('c1', 1), null, 'Barista Two', 'barista'),
  (pg_temp.id('f1', 3), pg_temp.id('c1', 2), pg_temp.uid(8), 'Boss', 'owner'),
  (pg_temp.id('f1', 4), pg_temp.id('c1', 2), pg_temp.uid(11), 'Eleven', 'barista'),
  (pg_temp.id('f1', 5), pg_temp.id('c1', 2), pg_temp.uid(12), 'Twelve', 'barista'),
  (pg_temp.id('f1', 6), pg_temp.id('c1', 2), pg_temp.uid(13), 'Thirteen', 'barista');
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.id('a1', 1), 'Flag Circle', 'flag-circle-50', 'Book circle', 'Books', 'Flag Area', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name)
values (pg_temp.id('a1', 1), pg_temp.uid(8), 'organiser', 'Boss');
-- 1 and 2 ended an hour ago, 3 three days ago, 4 is on now.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.id('e1', n), pg_temp.id('a1', 1), pg_temp.id('c1', 1), 'Flag Evening ' || n, now() + ends - interval '2 hours', now() + ends, 40, 'confirmed'
  from (values (1, interval '-1 hour'), (2, interval '-1 hour'), (3, interval '-3 days'), (4, interval '5 minutes')) t(n, ends);

-- One barista and one customer ----------------------------------------------------------------------
-- 1: 5 days, twice on one of them. 2: 4 days, today and 8 days ago. 3: 5 days, one undone. 4: 5 days, two baristas.
select pg_temp.visit(1, 1, pg_temp.noon(-n)) from generate_series(1, 5) n;
select pg_temp.visit(1, 1, pg_temp.noon(-1) + interval '1 hour');
select pg_temp.visit(2, 1, pg_temp.noon(-n)) from unnest(array[1, 2, 3, 4, 8]) n;
select pg_temp.visit(2, 1, now());
select pg_temp.visit(3, 1, pg_temp.noon(-n)) from generate_series(1, 5) n;
update public.visits set undone_at = created_at, undone_staff_id = staff_id
 where user_id = pg_temp.uid(3) and created_at = pg_temp.noon(-2);
select pg_temp.visit(4, 1 + n % 2, pg_temp.noon(-n)) from generate_series(1, 5) n;

-- Attendance ------------------------------------------------------------------------------------------
-- Event 1: five in the last 10 minutes and one earlier. Event 2: four late, and 3 colleagues, the
-- organiser and a stranger early. Event 3: five late, long ago. Event 4: five now, not over.
select pg_temp.visit(p, 1, now() - interval '65 minutes', 1) from generate_series(14, 18) p;
select pg_temp.visit(19, 1, now() - interval '90 minutes', 1);
select pg_temp.visit(p, 2, now() - interval '66 minutes', 2) from generate_series(14, 17) p;
select pg_temp.visit(p, 2, now() - interval '100 minutes', 2) from unnest(array[8, 11, 12, 13, 18]) p;
select pg_temp.visit(p, 1, now() - interval '3 days 5 minutes', 3) from generate_series(14, 18) p;
select pg_temp.visit(p, 1, now(), 4) from generate_series(14, 18) p;

select is((select count(*) from public.flags where cafe_id = pg_temp.id('c1', 1)), 0::bigint, 'recording a visit looks for none of these');
select is((select concat_ws(' ', step, error) from private.daily_step('find_flags')), 'find_flags', 'the nightly step goes well');
select results_eq($$ select person, barista, detail from pg_temp.flags('same_customer') $$,
  $$ values (pg_temp.uid(1), pg_temp.id('f1', 1), '{"days": 5, "visits": 6, "drinks": 6}'::jsonb) $$,
  '5 of the last 7 days with one barista: flagged; 4 days, an undone one or two baristas: not');
select results_eq($$ select person, barista, event, detail from pg_temp.flags('late_scans') $$,
  $$ values (null::uuid, pg_temp.id('f1', 1), pg_temp.id('e1', 1), '{"people": 5, "minutes": 10}'::jsonb) $$,
  'five in the last 10 minutes: flagged; four, an old event or one still on: not');
select results_eq($$ select person, barista, event, detail from pg_temp.flags('organiser_staff') $$,
  $$ values (null::uuid, null::uuid, pg_temp.id('e1', 2), '{"people": 3, "of": 9}'::jsonb) $$,
  'three colleagues of an organiser: flagged, the organiser not counted');
select private.find_flags();
select is((select count(*) from public.flags where cafe_id = pg_temp.id('c1', 1)), 3::bigint, 'a second run adds nothing');
select throws_ok($$ insert into public.flags (kind, cafe_id, user_id, staff_id)
  values ('same_customer', pg_temp.id('c1', 1), pg_temp.uid(1), pg_temp.id('f1', 1)) $$, '23505', null, 'nor can anything else add a second open one');

-- Who may read and answer --------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.team_flags()', 'execute')
  and not has_function_privilege('anon', 'public.team_answer_flag(uuid,text,text)', 'execute')
  and not has_function_privilege('authenticated', 'private.find_flags(timestamptz)', 'execute'), 'signed out: nothing');
create temporary table one as select f.id from public.flags f where f.kind = 'same_customer' and f.cafe_id = pg_temp.id('c1', 1);
grant select on one to authenticated;
select pg_temp.login(1);
select is(pg_temp.refusal('select public.team_flags()'), '42501', 'a customer does not see the queue');
select is(pg_temp.refusal(format('select public.team_answer_flag(%L, %L)', (select id from one), 'dismissed')), '42501', 'nor answer');
select is((select count(*) from public.flags), 0::bigint, 'nor read the table');
select pg_temp.login(8);
select is(pg_temp.refusal('select public.team_flags()'), '42501', 'nor does an owner');

-- The queue -------------------------------------------------------------------------------------------
reset role;
insert into public.flags (kind, cafe_id, user_id, staff_id, visit_id, detail)
select 'large_order', v.cafe_id, v.user_id, v.staff_id, v.id, '{"drinks": 12}' from public.visits v
 where v.user_id = pg_temp.uid(3) and v.undone_at is not null;
select pg_temp.login(9);
select is((pg_temp.queue('open', 'same_customer') -> 0) - 'id' - 'created_at',
  jsonb_build_object('kind', 'same_customer', 'status', 'open', 'detail', '{"days": 5, "visits": 6, "drinks": 6}'::jsonb,
    'cafe', jsonb_build_object('id', pg_temp.id('c1', 1), 'name', 'Flag Café 1'), 'barista', 'Barista One', 'customer', 'Sara',
    'event', null, 'undone', false, 'note', null, 'resolved_at', null, 'resolved_by', null), 'what a flag says, with a first name only');
select is(pg_temp.queue('open', 'late_scans') -> 0 -> 'event' ->> 'title', 'Flag Evening 1', 'the event');
select is(pg_temp.queue('open', 'late_scans') -> 0 -> 'event' ->> 'community', 'Flag Circle', 'its community');
select is(pg_temp.queue('open', 'organiser_staff') -> 0 -> 'barista', 'null'::jsonb, 'no barista where there is none');
select is(pg_temp.queue('open', 'large_order') -> 0 -> 'undone', 'true'::jsonb, 'a visit undone since says so');
select is(pg_temp.queue('answered', 'same_customer'), null, 'nothing answered yet');

-- Answers ---------------------------------------------------------------------------------------------
select is(pg_temp.refusal(format('select public.team_answer_flag(%L, %L)', (select id from one), 'open')), '22023 answer', 'not an answer');
select is(pg_temp.refusal(format('select public.team_answer_flag(%L, %L, %L)', (select id from one), 'dismissed', repeat('n', 301))), '22023 note', 'a note over 300');
select is(pg_temp.refusal(format('select public.team_answer_flag(%L, %L)', pg_temp.uid(1), 'dismissed')), 'P0002 not_found', 'no such flag');
select is(pg_temp.refusal(format('select public.team_answer_flag(%L, %L, %L)', (select id from one), 'dismissed', ' A regular. ')), 'none', 'dismissed');
select is(pg_temp.refusal(format('select public.team_answer_flag(%L, %L)', (select id from one), 'actioned')), '55000 flag_answered', 'answered once');
select is(pg_temp.queue('open', 'same_customer'), null, 'it leaves the open ones');
select is(pg_temp.queue('answered', 'same_customer') -> 0 ->> 'note', 'A regular.', 'the note is kept');
select is(pg_temp.queue('answered', 'same_customer') -> 0 ->> 'resolved_by', 'Team Person', 'and who answered');
select is(pg_temp.refusal(format('select public.team_answer_flag(%L, %L)', pg_temp.queue('open', 'late_scans') -> 0 ->> 'id', 'actioned')), 'none', 'dealt with, without a note');

-- Afterwards ------------------------------------------------------------------------------------------
reset role;
select private.find_flags();
select results_eq($$ select f.kind, f.status from public.flags f where f.cafe_id = pg_temp.id('c1', 1) order by 1 $$,
  $$ values ('large_order', 'open'), ('late_scans', 'actioned'), ('organiser_staff', 'open'), ('same_customer', 'dismissed') $$,
  'what was answered is not flagged again');
select pg_temp.visit(1, 1, pg_temp.noon(n)) from generate_series(1, 4) n;
select private.find_flags(pg_temp.noon(6));
select is((select count(*) from pg_temp.flags('same_customer')), 1::bigint, 'the days before an answer do not count again');
select pg_temp.visit(1, 1, pg_temp.noon(5));
select private.find_flags(pg_temp.noon(6));
select results_eq($$ select status from pg_temp.flags('same_customer') order by 1 $$, $$ values ('dismissed'), ('open') $$, 'five new days are flagged again');

select * from finish();
rollback;
