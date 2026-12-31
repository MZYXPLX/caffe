-- Hangouts: reports, the team, the number on the person page, the export, what is kept, and two at once.
-- docs/contracts/hangouts.md. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('12900000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- As person n in the app; 0 is signed out. What it answers, or "code word" of the refusal.
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- "ok" when it answered, or the refusal.
create function pg_temp.short(r text) returns text language sql immutable as $$
  select case when r like '{%' then 'ok' else coalesce(r, 'null') end
$$;
-- A team approval, as a reviewer gives it.
create function pg_temp.verify(n integer, p_woman boolean default false) returns void language sql as $$
  update private.verification_tries set state = 'replaced' where user_id = pg_temp.uid(n) and state = 'approved';
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
  values (pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', p_woman, 5, now(), p_woman, now())
$$;
-- Two cafés 5.5 km apart, far from every other one. The secret place is 1.4 km from the first.
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(900), 'Corner Brand', 6, 'One free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, city, address, status) values
  (true, pg_temp.uid(901), pg_temp.uid(900), 'Café Quiet Corner', 'Quiet Corner', extensions.st_point(10, 10, 4326)::extensions.geography, 'North Side', 'Testville', 'Shop 5, Secret Street, North Side', 'live'),
  (true, pg_temp.uid(904), pg_temp.uid(900), 'Second Room', null, extensions.st_point(9.999, 10, 4326)::extensions.geography, 'North Side', 'Testville', null, 'live'),
  (true, pg_temp.uid(905), pg_temp.uid(900), 'Third Room', null, extensions.st_point(9.998, 10, 4326)::extensions.geography, 'North Side', 'Testville', null, 'live'),
  (true, pg_temp.uid(902), pg_temp.uid(900), 'South Room', null, extensions.st_point(10, 10.05, 4326)::extensions.geography, 'South Side', 'Testville', null, 'live'),
  (true, pg_temp.uid(903), pg_temp.uid(900), 'Not Yet', null, extensions.st_point(10, 10.01, 4326)::extensions.geography, 'Nowhere', 'Testville', null, 'draft');
create function pg_temp.start(
  n integer, title text default 'Board games', at timestamptz default now() + interval '1 day', people integer default 4,
  women boolean default false, place text default 'House 77, Hidden Lane', lat double precision default 10.0123,
  lon double precision default 10.0045, cafe uuid default null
) returns text language sql as $$
  select pg_temp.act(n, format('select public.start_hangout(%L, %L, %L, %L, %L, %L, %L, %L)', title, at, people, women, cafe, place, lat, lon))
$$;
-- The hangout of person n that was not cancelled.
create function pg_temp.h(n integer) returns uuid language sql as $$
  select h.id from private.hangouts h where h.starter_id = pg_temp.uid(n) and h.cancelled_at is null
$$;
create function pg_temp.page(n integer, hangout uuid) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.hangout_page(%L)', hangout))::jsonb
$$;
create function pg_temp.do_(n integer, what text, hangout uuid) returns text language sql as $$
  select pg_temp.act(n, format('select public.%I(%L)', what, hangout))
$$;
create function pg_temp.answer(n integer, hangout uuid, person integer, yes boolean) returns text language sql as $$
  select pg_temp.act(n, format('select public.answer_hangout_request(%L, %L, %L)', hangout, pg_temp.uid(person), yes))
$$;
-- Person n asks and the starter says yes.
create function pg_temp.let_in(starter integer, hangout uuid, variadic people integer[]) returns text language plpgsql as $$
declare
  n integer;
  r text := 'ok';
begin
  foreach n in array people loop
    if pg_temp.short(pg_temp.do_(n, 'ask_hangout', hangout)) <> 'ok' then return n || ' could not ask'; end if;
    if pg_temp.short(pg_temp.answer(starter, hangout, n, true)) <> 'ok' then return n || ' was not let in'; end if;
  end loop;
  return r;
end $$;
-- What a hangout looks like for person n: status, their own state, the button, and whether the place is in it.
create function pg_temp.look(n integer, hangout uuid) returns text language sql as $$
  select coalesce((select concat_ws(' ', p ->> 'status', p #>> '{mine,status}', coalesce(p #>> '{button,kind}', '-'),
                     case when jsonb_typeof(p -> 'place') = 'object' then 'place' else 'no place' end)
                     from pg_temp.page(n, hangout) p where jsonb_typeof(p) = 'object'), 'nothing')
$$;
-- The state of each person's row, by number.
create function pg_temp.states(hangout uuid) returns text language sql as $$
  select coalesce(string_agg(ltrim(right(p.user_id::text, 4), '0') || ' ' || p.state, ', ' order by p.user_id), 'nobody')
    from private.hangout_people p where p.hangout_id = hangout and p.user_id is not null
$$;
-- Who is in the chat of a hangout now.
create function pg_temp.chat(hangout uuid) returns text language sql as $$
  select coalesce(string_agg(ltrim(right(m.user_id::text, 4), '0'), ' ' order by m.user_id), 'nobody')
    from private.chats c join private.chat_members m on m.chat_id = c.id where c.hangout_id = hangout and m.left_at is null and m.user_id is not null
$$;
-- The titles of person n's notices about hangouts since the last time, by title.
create table pg_temp.told_before (id bigint);
create function pg_temp.told(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  select coalesce(string_agg(x.title, ' + ' order by x.title, x.id), 'nothing') into r
    from public.notifications x where x.user_id = pg_temp.uid(n) and x.kind = 'hangout' and x.id not in (select b.id from pg_temp.told_before b);
  insert into pg_temp.told_before select x.id from public.notifications x where x.user_id = pg_temp.uid(n);
  return r;
end $$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300129' || lpad(n::text, 4, '0') from generate_series(1, 20) n;
update public.users set display_name = 'Person' || ltrim(right(id::text, 4), '0') || ' Example' where id::text like '12900000%';
insert into public.admins (user_id) values (pg_temp.uid(20));
insert into private.meeting_terms_acceptances (user_id, version, adult)
select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 20) n;

-- Reports, the team, the number on the person page, the export, how long things are kept, who may call what,
-- and two answers at the same moment.
select pg_temp.verify(n, n in (8, 9)) from generate_series(1, 12) n;
create function pg_temp.report(n integer, hangout uuid, person integer default null, reason text default 'Makes me feel unsafe') returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, case when person is null then format('select public.report_hangout(%L, %L, ''A note'')', hangout, reason)
    else format('select public.report_from_hangout(%L, %L, %L)', hangout, pg_temp.uid(person), reason) end))
$$;
select is(pg_temp.short(pg_temp.start(1)), 'ok', 'a hangout');
create table pg_temp.ids as select pg_temp.h(1) as id;
create function pg_temp.x() returns uuid language sql as $$ select id from pg_temp.ids $$;
select is(pg_temp.let_in(1, pg_temp.x(), 2, 3), 'ok', 'two go');
select is(pg_temp.short(pg_temp.do_(4, 'ask_hangout', pg_temp.x())), 'ok', 'one waits');

-- Reporting the hangout -----------------------------------------------------------------------------
select is(pg_temp.report(5, pg_temp.x()), 'ok', 'whoever sees it can report it');
select is(pg_temp.report(13, pg_temp.x()), 'ok', 'somebody not verified too: they read the title');
select is(pg_temp.report(1, pg_temp.x()), '22023 yourself', 'the starter cannot');
select is(pg_temp.report(5, pg_temp.uid(999)), 'P0002 not_found', 'nor anybody one that is not there');
select is(pg_temp.report(5, pg_temp.x(), reason => 'No reason'), '22023 reason', 'the reasons are the ones there are');
select is(pg_temp.report(0, pg_temp.x()), '42501', 'signed out: refused');
select is((select r.snapshot - 'starts_at' from private.people_reports r where r.reporter_id = pg_temp.uid(5)),
  '{"now": false, "name": "Person1 Example", "title": "Board games", "area": "North Side", "city": "Testville", "women_only": false, "people": 4, "going": 2}', 'the copy says what was planned, and not where');
select is((select concat_ws(' ', r.kind, r.thing = pg_temp.x()::text, r.person_id = pg_temp.uid(1)) from private.people_reports r where r.reporter_id = pg_temp.uid(5)), 'hangout t t', 'it is about who started it');
select is((select count(*)::integer from public.notifications n where n.user_id = pg_temp.uid(1) and n.kind <> 'hangout'), 0, 'who is not told');

-- Reporting a person met there, also after a block, leaving or a removal --------------------------------
select pg_temp.act(1, format('select public.remove_from_hangout(%L, %L)', pg_temp.x(), pg_temp.uid(2)));
select is(pg_temp.report(2, pg_temp.x()) || ', ' || pg_temp.report(2, pg_temp.x(), 1) || ', ' || pg_temp.report(2, pg_temp.x(), 3), 'ok, ok, ok', 'somebody who was removed can still report');
select is(pg_temp.report(1, pg_temp.x(), 2), 'ok', 'and the starter can report whom they removed');
select pg_temp.act(3, format('select public.block_person(%L)', pg_temp.uid(1)));
select is(pg_temp.report(1, pg_temp.x(), 3) || ', ' || pg_temp.report(3, pg_temp.x()), 'ok, ok', 'a block stops neither of the two');
select is(pg_temp.report(1, pg_temp.x(), 4), 'ok', 'the starter also somebody who asked');
select is(pg_temp.report(2, pg_temp.x(), 4) || ', ' || pg_temp.report(4, pg_temp.x(), 1) || ', ' || pg_temp.report(5, pg_temp.x(), 1),
  'P0002 not_found, P0002 not_found, P0002 not_found', 'nobody else: those two never met');
select is((select string_agg(k, ' ' order by k) from private.people_reports r, jsonb_object_keys(r.snapshot) k where r.reporter_id = pg_temp.uid(1) and r.person_id = pg_temp.uid(2)), 'name photos prompts', 'the copy is that of a person');

-- The team ends it ----------------------------------------------------------------------------------
create function pg_temp.end_it(n integer, hangout uuid, reason text default 'This is not a plan to meet') returns text language sql as $$
  select coalesce(pg_temp.act(n, format('select public.team_end_hangout(%L, %L)', hangout, reason)), '')
$$;
select is(pg_temp.let_in(1, pg_temp.x(), 6), 'ok', 'one more goes');
select pg_temp.told(n) from unnest(array[1, 4, 6]) n;
select is(pg_temp.end_it(1, pg_temp.x()) || ', ' || pg_temp.end_it(0, pg_temp.x()), '42501, 42501', 'only the team');
select is(pg_temp.end_it(20, pg_temp.x(), ' ') || ', ' || pg_temp.end_it(20, pg_temp.uid(999)), '22023 reason, P0002 not_found', 'with a reason, and one that is there');
select is((select e.value ->> 'name' from jsonb_array_elements(pg_temp.act(20, 'select public.team_people_reports()')::jsonb -> 'open') e where e.value ->> 'kind' = 'hangout'), 'Person1 Example', 'its reports are in the queue');
select is(pg_temp.end_it(20, pg_temp.x()), '', 'ended');
select is(pg_temp.look(6, pg_temp.x()), 'cancelled going cancelled no place', 'for everybody it is cancelled');
select is(pg_temp.told(6) || ', ' || pg_temp.told(4), 'Board games is cancelled, Board games is cancelled', 'which is what they are told');
select is((select n.title || ': ' || n.body from public.notifications n where n.user_id = pg_temp.uid(1) and n.source_key like 'hangout_ended:%'), 'The Commotion team ended your hangout: This is not a plan to meet', 'the starter reads the reason');
select is((select string_agg(distinct r.status, ' ') from private.people_reports r where r.kind = 'hangout'), 'hangout_removed', 'the reports are answered');
select is((select count(*)::integer from private.people_reports r where r.kind = 'person' and r.status <> 'open'), 0, 'those about people are not');
select is((select concat_ws(' ', h.ended_by = pg_temp.uid(20), h.ended_reason) from private.hangouts h where h.id = pg_temp.x()), 't This is not a plan to meet', 'who and why is kept');
select is(pg_temp.end_it(20, pg_temp.x()), '55000 cancelled', 'once');
select is(pg_temp.short(pg_temp.start(7)), 'ok', 'another one');
update private.hangouts set starts_at = now() - interval '1 hour' where id = pg_temp.h(7);
create table pg_temp.on_ as select pg_temp.h(7) as id;
select is(pg_temp.end_it(20, (select id from pg_temp.on_)), '', 'one that is on can be ended too');
select is((select c.closes_at <= now() from private.chats c where c.hangout_id = (select id from pg_temp.on_)), true, 'and its chat closes');

-- The number on the page ----------------------------------------------------------------------------
create function pg_temp.past(k integer, starter integer, women boolean, cancelled boolean, variadic people integer[]) returns void language sql as $$
  insert into private.hangouts (id, starter_id, title, starts_at, people, women_only, city, cancelled_at)
  values (pg_temp.uid(k), pg_temp.uid(starter), 'Past', now() - interval '40 days', 8, women, 'Testville', case when cancelled then now() - interval '41 days' end);
  insert into private.hangout_people (hangout_id, user_id, state, accepted_at)
  select pg_temp.uid(k), pg_temp.uid(p), 'accepted', now() - interval '42 days' from unnest(people) p where p > 0
$$;
create function pg_temp.count_(viewer integer, person integer) returns integer language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(viewer), 'role', 'authenticated')::text, true);
  return (select count(*) from private.page_hangouts(pg_temp.uid(viewer), pg_temp.uid(person)));
end $$;
select is(pg_temp.count_(5, 8), 0, 'none yet');
select pg_temp.past(501, 8, false, false, 10, 11);
select pg_temp.past(502, 8, false, false, 0);
select pg_temp.past(503, 8, false, true, 10);
select pg_temp.past(504, 10, false, false, 8);
select is(pg_temp.count_(5, 8), 2, 'one of their own and one they went to: not the one nobody came to, nor the cancelled one');
select is(pg_temp.count_(5, 10) || ' ' || pg_temp.count_(5, 11), '2 1', 'the others theirs');
update private.hangout_people set state = 'left', ended_at = now() - interval '41 days' where hangout_id = pg_temp.uid(501) and user_id = pg_temp.uid(10);
select is(pg_temp.count_(5, 10), 1, 'not one they left before it began');
update private.hangout_people set ended_at = now() - interval '40 days' + interval '1 hour' where hangout_id = pg_temp.uid(501) and user_id = pg_temp.uid(10);
select is(pg_temp.count_(5, 10), 2, 'but one they left after');
update private.hangouts set cancelled_at = starts_at + interval '1 hour' where id = pg_temp.uid(501);
select is(pg_temp.count_(5, 8), 2, 'one that was ended after it began took place');
update private.hangouts set ended_reason = 'Not a hangout' where id = pg_temp.uid(501);
select is(pg_temp.count_(5, 8), 1, 'not one the team ended');
update private.hangouts set cancelled_at = null, ended_reason = null where id = pg_temp.uid(501);
insert into private.hangouts (id, starter_id, title, starts_at, people, city) values (pg_temp.uid(506), pg_temp.uid(8), 'Today', now() - interval '1 second', 8, 'Testville');
insert into private.hangout_people (hangout_id, user_id, state, accepted_at) values (pg_temp.uid(506), pg_temp.uid(10), 'accepted', now() - interval '1 day');
select is(pg_temp.count_(5, 8) || ' ' || pg_temp.count_(8, 8), '2 2', 'one of today counts tomorrow, for themselves too');
select pg_temp.past(505, 8, true, false, 9);
select is(pg_temp.count_(5, 8) || ' ' || pg_temp.count_(9, 8) || ' ' || pg_temp.count_(8, 8), '2 3 3', 'a women-only one is counted for women and for the person');
update private.hangout_people set user_id = null where hangout_id = pg_temp.uid(504);
select is(pg_temp.count_(5, 10), 2, 'somebody who deleted the account was there all the same');
select is((select sum(x.delta)::integer from public.xp_ledger x where x.user_id::text like '12900000%'), null, 'no XP');
select is((select count(*)::integer from public.punch_ledger p where p.user_id::text like '12900000%'), 0, 'and no punches');

-- The export ----------------------------------------------------------------------------------------
select is((private.my_hangouts_data(pg_temp.uid(1)) #> '{started,0}') - array['starts_at', 'ends_at', 'created_at', 'cancelled_at'],
  '{"title": "Board games", "people": 4, "women_only": false, "area": "North Side", "city": "Testville", "place": "House 77, Hidden Lane", "lat": 10.0123, "lon": 10.0045}', 'their own, whole');
select is(private.my_hangouts_data(pg_temp.uid(6)) #> '{started}', '[]', 'nothing that is not theirs');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(private.my_hangouts_data(pg_temp.uid(6)) #> '{asked,0}') k), 'accepted_at area asked_at city day ended_at state', 'where they went: no title and no place');
select is(private.my_hangouts_data(pg_temp.uid(2)) #>> '{asked,0,state}', 'declined', 'a removal is not told here either');

-- What is kept --------------------------------------------------------------------------------------
insert into private.hangout_places (hangout_id, cafe_id) values (pg_temp.uid(501), pg_temp.uid(901));
select is((select concat_ws(' ', step, error) from private.clean_hangouts_job()), 'clean_hangouts', 'the night job runs');
select is((select string_agg(p.hangout_id::text, ' ') from private.hangout_places p where p.hangout_id = pg_temp.uid(501)), null, 'a place goes 30 days after the start');
select ok(exists (select 1 from private.hangout_places p where p.hangout_id = pg_temp.x()), 'and not before');
select ok(exists (select 1 from private.hangouts h where h.id = pg_temp.uid(501)), 'the hangout stays, for the number');
select is((select concat_ws(' | ', j.schedule, j.command, j.active) from cron.job j where j.jobname = 'hangouts-cleanup'), '45 19 * * * | select private.clean_hangouts_job() | t', 'every night');

-- Who may call what ---------------------------------------------------------------------------------
select is((select string_agg(p.oid::regprocedure::text, ', ') from pg_proc p
            where p.pronamespace = 'private'::regnamespace and p.proname ~ 'hangout'
              and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), null, 'no client calls a private function');
select is((select string_agg(p.oid::regprocedure::text, ', ') from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname ~ 'hangout'
              and (has_function_privilege('anon', p.oid, 'execute') or not has_function_privilege('authenticated', p.oid, 'execute') or not p.prosecdef or p.proconfig is null)), null, 'the app''s are for whoever is signed in');
select is((select count(*)::integer from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname ~ 'hangout'), 16, 'which are these');
select is((select string_agg(c.relname, ' ' order by c.relname) from pg_class c where c.relnamespace = 'private'::regnamespace and c.relkind = 'r' and c.relname ~ '^hangout' and c.relrowsecurity
              and not has_table_privilege('anon', c.oid, 'select') and not has_table_privilege('authenticated', c.oid, 'select') and not has_table_privilege('service_role', c.oid, 'select')), 'hangout_people hangout_places hangouts', 'the tables are closed');

-- Two at the same moment ----------------------------------------------------------------------------
-- One session cannot test a lock, so two more are opened with dblink, as in test 114. What they write is
-- really written, and is cleared away at the start and at the end.
create extension if not exists dblink with schema extensions;
select dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres password=postgres',
                                host(inet_server_addr()), inet_server_port(), current_database()))
  from unnest(array['a', 'b']) c;
select dblink_exec(c, $do$
  create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
    select ('b1290000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
  $$;
  create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
  declare
    r text;
    v_state text;
    v_detail text;
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
    begin
      execute q into r;
    exception when others then
      get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
      return btrim(v_state || ' ' || coalesce(v_detail, ''));
    end;
    return 'ok';
  end $$;
  create function pg_temp.begin_one(n integer) returns text language sql as $$
    select pg_temp.act(n, format('select public.start_hangout(''Race'', %L, 2, false, %L)', now() + interval '1 day', pg_temp.uid(201)))
  $$;
  create function pg_temp.h(n integer) returns uuid language sql as $$
    select h.id from private.hangouts h where h.starter_id = pg_temp.uid(n)
  $$;
  create function pg_temp.call(n integer, what text, starter integer) returns text language sql as $$
    select pg_temp.act(n, format('select public.%I(%L)', what, pg_temp.h(starter)))
  $$;
  create function pg_temp.accept(starter integer, n integer) returns text language sql as $$
    select pg_temp.act(starter, format('select public.answer_hangout_request(%L, %L, true)', pg_temp.h(starter), pg_temp.uid(n)))
  $$;
$do$) from unnest(array['a', 'b']) c;
create function pg_temp.clear() returns text language sql as $$
  select dblink_exec('a', $do$
    begin;
    delete from private.chats c using private.hangouts h where h.id = c.hangout_id and h.starter_id::text like 'b1290000%';
    delete from private.hangouts where starter_id::text like 'b1290000%';
    delete from auth.users where id::text like 'b1290000%';
    delete from private.verification_deletions where path like 'b1290000%';
    delete from public.cafes where id = pg_temp.uid(201);
    delete from public.brands where id = pg_temp.uid(101);
    commit;
  $do$)
$$;
select pg_temp.clear();
select dblink_exec('a', $do$
  begin;
  insert into auth.users (id, phone) select pg_temp.uid(n), '92301290' || lpad(n::text, 4, '0') from generate_series(1, 6) n;
  insert into private.meeting_terms_acceptances (user_id, version, adult) select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 6) n;
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
  select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', false, 5, now(), false, now() from generate_series(1, 6) n;
  insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(101), 'Race Brand', 6, 'One free drink');
  insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
  values (true, pg_temp.uid(201), pg_temp.uid(101), 'Lock Room', extensions.st_point(20, 20, 4326)::extensions.geography, 'Race Area', 'Raceville', 'live');
  commit;
$do$);
-- "waited" when the second could not go on before the first was done, then what each of them got.
create function pg_temp.race(first text, second text) returns text language plpgsql as $$
declare
  v_first text;
  v_second text;
  v_waits boolean := false;
begin
  perform dblink_exec('a', 'begin');
  select r into v_first from dblink('a', 'select ' || first) x(r text);
  perform dblink_send_query('b', 'select ' || second);
  for i in 1..50 loop
    perform pg_sleep(0.1);
    v_waits := exists (select 1 from pg_locks l where not l.granted);
    exit when v_waits or dblink_is_busy('b') = 0;
  end loop;
  perform dblink_exec('a', 'commit');
  select r into v_second from dblink_get_result('b') x(r text);
  perform * from dblink_get_result('b') x(r text);
  return concat_ws(' | ', case when v_waits then 'waited' else 'did not wait' end, v_first, v_second);
end $$;
select is(pg_temp.race('pg_temp.begin_one(1)', 'pg_temp.begin_one(1)'), 'waited | ok | CF180 one_open', 'started twice at once: one hangout');
select is((select string_agg(r, ' ') from dblink('a', 'select pg_temp.call(n, ''ask_hangout'', 1) from generate_series(2, 5) n') x(r text)), 'ok ok ok ok', 'four ask');
select is((select r from dblink('a', 'select pg_temp.accept(1, 2)') x(r text)), 'ok', 'one is in, and one place is left');
select is(pg_temp.race('pg_temp.accept(1, 3)', 'pg_temp.accept(1, 4)'), 'waited | ok | CF181 full', 'two accepted at once for it: one is in');
select is(pg_temp.race('pg_temp.call(3, ''leave_hangout'', 1)', 'pg_temp.accept(1, 4)'), 'waited | ok | ok', 'a place given up at that moment can be taken');
select is(pg_temp.race('pg_temp.call(2, ''leave_hangout'', 1)', 'pg_temp.call(2, ''leave_hangout'', 1)'), 'waited | ok | ok', 'leaving twice is leaving once');
select is(pg_temp.race('pg_temp.call(5, ''withdraw_hangout_request'', 1)', 'pg_temp.accept(1, 5)'), 'waited | ok | P0002 not_found', 'withdrawn at the moment of the answer: not in');
select is((select string_agg(r, ' ') from dblink('a', 'select p.state from private.hangout_people p where p.hangout_id = pg_temp.h(1) order by p.user_id') x(r text)), 'left left accepted withdrawn', 'as it says');
select pg_temp.clear();
select dblink_disconnect(c) from unnest(array['a', 'b']) c;

select * from finish();
rollback;
