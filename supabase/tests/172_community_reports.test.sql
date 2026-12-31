-- Reports of a community and an event (20270114110000_community_reports.sql, 12.11): who may send one, that the
-- answer gives no event away, one open report each, the limit a day, that nothing is hidden and nobody told, and
-- the team's list and answers. All communities, cafés and people are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b1720000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
create function pg_temp.report(n integer, what text, thing integer, why text default 'Selling or spam', note text default '')
returns text language sql as $$
  select pg_temp.act(n, format('select public.report_%s(%L, %L, %L)', what, pg_temp.uid(thing), why, note))
$$;
-- One entry of the team's list of open reports.
create function pg_temp.open(thing integer) returns jsonb language sql as $$
  select x from jsonb_array_elements(pg_temp.act(9, 'select public.team_people_reports()')::jsonb -> 'open') x
   where x ->> 'thing' = pg_temp.uid(thing)::text
$$;
create function pg_temp.answer(n integer, ids uuid[], answer text, note text default '') returns text language sql as $$
  select pg_temp.act(n, format('select public.team_answer_community_reports(%L, %L, %L)', ids, answer, note))
$$;
create function pg_temp.reports(n integer) returns uuid[] language sql as $$
  select array_agg(r.id) from private.people_reports r where r.thing = pg_temp.uid(n)::text and r.status = 'open'
$$;

-- 1 is a verified woman, 2 a verified man, 3 to 5 are not verified, 6 organises the circle, 7 and 8 are more
-- people, 9 is on the team.
insert into auth.users (id, phone)
select pg_temp.uid(n), '92301172' || lpad(n::text, 4, '0') from generate_series(1, 9) n;
update public.users u set display_name = 'Reporter' || n || ' Example' from generate_series(1, 9) n where u.id = pg_temp.uid(n);
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', n = 1, 8, now(), now(), n = 1 from unnest(array[1, 2, 6]) n;
insert into public.admins (user_id) values (pg_temp.uid(9));
select set_config('commotion.tell_nobody', 'on', true);
insert into public.communities (id, name, slug, kind, tag, area, often, about, hidden_at) values
  (pg_temp.uid(100), 'Quiet Circle', 'quiet-circle-172', 'Book circle', 'Books', 'Safe Area', 'Every Thursday', 'We read.', null),
  (pg_temp.uid(101), 'Hidden Circle', 'hidden-circle-172', 'Book circle', 'Books', 'Safe Area', 'Every Thursday', '', now());
insert into public.community_roles (community_id, user_id, role, display_name)
values (pg_temp.uid(100), pg_temp.uid(6), 'organiser', 'Reporter6 Example');
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(200), 'Safe Brand', 6, 'One free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
values (true, pg_temp.uid(201), pg_temp.uid(200), 'Safe Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Safe Area', 'Safeville', 'live');
insert into public.events (id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, audience)
select pg_temp.uid(id), pg_temp.uid(circle), pg_temp.uid(201), title, 'Bring a book.', now() + interval '2 days', now() + interval '2 days 2 hours', 10,
       state::public.event_status, audience
  from (values (300, 100, 'Open evening', 'confirmed', 'open'), (301, 100, 'Women evening', 'confirmed', 'women'),
               (302, 100, 'Asked evening', 'requested', 'open'), (303, 101, 'Hidden evening', 'confirmed', 'open'),
               (304, 100, 'Called off', 'cancelled', 'open')) x(id, circle, title, state, audience);
select set_config('commotion.tell_nobody', '', true);

-- Who may report what ----------------------------------------------------------------------------------------------
select is(pg_temp.report(3, 'community', 100)::jsonb - 'id',
  jsonb_build_object('status', 'open', 'answer_by', now() + interval '3 days'), 'anybody signed in reports a community, and it is answered within 3 days');
select is(pg_temp.report(3, 'community', 101), 'P0002 not_found', 'not one the team has hidden');
select is(pg_temp.report(3, 'community', 999), 'P0002 not_found', 'which is the answer for one that never was');
select is(pg_temp.report(3, 'event', 300)::jsonb ->> 'status', 'open', 'an event, also by who does not see where it is');
select is(pg_temp.report(1, 'event', 304)::jsonb ->> 'status', 'open', 'also one that was cancelled');
select is(pg_temp.report(1, 'event', 301)::jsonb ->> 'status', 'open', 'one for women, by a woman');
select is(pg_temp.report(n, 'event', 301), pg_temp.report(n, 'event', 999), 'for ' || who || ' it is as if there were none')
  from (values (2, 'a man'), (3, 'who is not verified')) x(n, who);
select is(pg_temp.report(2, 'event', 301), 'P0002 not_found', 'and says no more than that');
select is(pg_temp.report(2, 'event', 301, 'Boring'), 'P0002 not_found', 'also with a reason that is not one');
select is(pg_temp.report(1, 'event', 302), 'P0002 not_found', 'nor one the café has not accepted');
select is(pg_temp.report(1, 'event', 303), 'P0002 not_found', 'nor one of a hidden community');
select is(pg_temp.act(0, format('select public.report_%s(%L, ''Selling or spam'')', what, pg_temp.uid(100))), '42501', 'signed out: ' || what)
  from unnest(array['community', 'event']) what;

-- What is in it ------------------------------------------------------------------------------------------------------
select is(pg_temp.report(4, 'community', 100, why), '22023 reason', 'not a reason: ' || coalesce(why, 'none'))
  from unnest(array['Rude or hateful', 'Makes me feel unsafe', null]) why;
select is(pg_temp.act(4, format('select public.report_community(%L, %L)', pg_temp.uid(100), why))::jsonb ->> 'status', 'open', 'a reason: ' || why)
  from unnest(private.community_report_reasons()) why;
select is(pg_temp.report(5, 'community', 100, 'Something else', repeat('n', 301)), '22023 note', 'a note of up to 300');
select is(pg_temp.report(5, 'community', 100, 'Someone made me feel unsafe', ' At the last one. ')::jsonb ->> 'status', 'open', 'a note is optional');

-- One open report each -----------------------------------------------------------------------------------------------
select is(pg_temp.report(3, 'community', 100, 'Something else')::jsonb ->> 'id', (select r.id::text from private.people_reports r
  where r.kind = 'community' and r.reporter_id = pg_temp.uid(3)), 'again gives the one there is');
select is((select count(*)::int from private.people_reports r where r.thing = pg_temp.uid(100)::text), 3, 'one for each person');
select is((select r.reason from private.people_reports r where r.kind = 'community' and r.reporter_id = pg_temp.uid(3)), 'Selling or spam', 'as it was sent');

-- Fifty a day, with the reports of people -------------------------------------------------------------------------------
insert into private.chat_counts (user_id, what, n) values (pg_temp.uid(7), 'reports_day', 49);
select is(pg_temp.report(7, 'community', 100)::jsonb ->> 'status', 'open', 'the 50th of the day');
select is(pg_temp.report(7, 'event', 300), 'CF122 day', 'the 51st waits');

-- Nothing follows by itself --------------------------------------------------------------------------------------------
select is((select c.hidden_at from public.communities c where c.id = pg_temp.uid(100)), null, 'the community still shows');
select isnt(pg_temp.act(3, format('select public.event_page(%L)', pg_temp.uid(300))), null, 'and so does the event');
select is((select count(*)::int from public.notifications n where n.user_id::text like 'b1720000-%'), 0, 'nobody is told, the organisers neither');
select is(pg_temp.act(6, q), '42501', 'nor can they find out: ' || q)
  from unnest(array['select count(*) from private.people_reports', 'select public.team_people_reports()']) q;

-- The team's list ------------------------------------------------------------------------------------------------------
select is(pg_temp.open(100) - 'reports' - 'answer_by', jsonb_build_object('kind', 'community', 'thing', pg_temp.uid(100), 'name', 'Quiet Circle',
  'person', null, 'overdue', false, 'unsafe', true, 'held', false, 'page', null), 'one entry for a community, marked when somebody felt unsafe');
select is(pg_temp.act(9, 'select public.team_people_reports()')::jsonb #>> '{open,0,thing}', pg_temp.uid(100)::text, 'which goes first');
select is(jsonb_array_length(pg_temp.open(100) -> 'reports'), 4, 'with every report');
select is((select x ->> 'note' from jsonb_array_elements(pg_temp.open(100) -> 'reports') x where x ->> 'note' <> ''), 'At the last one.', 'and its note');
select is(pg_temp.open(100) #> '{reports,0,snapshot}', jsonb_build_object('name', 'Quiet Circle', 'community_id', pg_temp.uid(100), 'about', 'We read.', 'whatsapp', null), 'as the community was');
select is((pg_temp.open(301) #> '{reports,0,snapshot}') - 'starts_at', jsonb_build_object('name', 'Women evening', 'community_id', pg_temp.uid(100),
  'community', 'Quiet Circle', 'cafe', 'Safe Café', 'about', 'Bring a book.', 'women_only', true), 'and the event');
select is((select count(*)::int from generate_series(1, 7) n
            where pg_temp.act(9, 'select public.team_people_reports()') like '%' || case n when 6 then 'nobody' else pg_temp.uid(n)::text end || '%'
               or pg_temp.act(9, 'select public.team_people_reports()') like '%Reporter' || n || '%'), 0, 'and never who sent it');

-- The team's answers ---------------------------------------------------------------------------------------------------
create temp table asked as select pg_temp.reports(100) as circle, pg_temp.reports(300) as evening;
grant select on asked to public;
select is(pg_temp.answer(6, circle, 'dismissed'), '42501', 'only the team answers') from asked;
select is(pg_temp.answer(9, circle, 'open'), '22023 answer', 'dismissed or dealt with') from asked;
select is(pg_temp.answer(9, circle, null), '22023 answer', 'and nothing else') from asked;
select is(pg_temp.answer(9, circle, 'actioned', repeat('n', 301)), '22023 note', 'a note of up to 300') from asked;
select is(pg_temp.answer(9, array[pg_temp.uid(999)], 'dismissed'), 'P0002 not_found', 'no such report');
insert into private.people_reports (kind, thing, person_id, reporter_id, reason, snapshot)
values ('person', pg_temp.uid(8)::text, pg_temp.uid(8), pg_temp.uid(1), 'Rude or hateful', '{"name": "Reporter8 Example"}');
select is(pg_temp.answer(9, pg_temp.reports(8), 'dismissed'), 'P0002 not_found', 'nor one about a person, which has its own answers');
select is(pg_temp.report(8, 'community', 100)::jsonb ->> 'status', 'open', 'one that comes in while the team reads');
select is(pg_temp.answer(9, circle, 'actioned', ' Spoke to the organiser. '), '4', 'dealt with, with a note') from asked;
select is(jsonb_array_length(pg_temp.open(100) -> 'reports'), 1, 'leaves the one that came in meanwhile');
select is(pg_temp.answer(9, circle, 'dismissed'), '55000 report_answered', 'answered once') from asked;
select is(pg_temp.answer(9, evening, 'dismissed'), '1', 'dismissed, without a note') from asked;
select is(pg_temp.open(300), null, 'and gone from the list');
select is((select string_agg(distinct concat_ws(' ', x ->> 'kind', x ->> 'status', x ->> 'name', x ->> 'note', x ->> 'answered_by'), ' | ')
             from jsonb_array_elements(pg_temp.act(9, 'select public.team_people_reports()')::jsonb -> 'answered') x),
  'community actioned Quiet Circle Spoke to the organiser. Reporter9 Example | event dismissed Open evening  Reporter9 Example', 'both are in the list of answers');
select is((select count(*)::int from public.notifications n where n.user_id::text like 'b1720000-%'), 0, 'and nobody is told');
select is(pg_temp.report(4, 'community', 100)::jsonb ->> 'status', 'open', 'the same person can report it again after that');

-- A deleted account ------------------------------------------------------------------------------------------------------
select ok(pg_temp.act(1, 'select public.my_data()')::jsonb -> 'people_reports' @> '[{"kind": "event", "reason": "Selling or spam"}]'::jsonb, 'they are in the person''s own data');
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(1), 'role', 'authenticated', 'amr',
  jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, true);
select lives_ok('select public.delete_my_account()', '1 leaves');
select is((select r.reporter_id from private.people_reports r where r.thing = pg_temp.uid(301)::text), null, 'the report stays, without who sent it');
select is(private.restore_account(a.id), '[]'::jsonb, 'an account that is put back')
  from private.archived_accounts a where a.user_id = pg_temp.uid(1);
select is((select r.reporter_id from private.people_reports r where r.thing = pg_temp.uid(301)::text), pg_temp.uid(1), 'has its report again');

-- Who can call what --------------------------------------------------------------------------------------------------------
select is(pg_temp.act(1, 'select private.community_report_reasons()'), '42501', 'not for the app');
select is(pg_temp.act(0, 'select public.team_answer_community_reports(null, null)'), '42501', 'nor this, signed out');

select * from finish();
rollback;
