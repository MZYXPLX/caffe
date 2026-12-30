-- Posting an event (20270126100000): a café with a card is asked, at one without the event is live at once.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir posting_world.inc

select ok(not has_function_privilege('anon', 'public.post_event(uuid,uuid,uuid,text,timestamptz,timestamptz,integer,text,text,boolean,boolean,text,text,jsonb)', 'execute')
  and has_function_privilege('authenticated', 'public.post_event(uuid,uuid,uuid,text,timestamptz,timestamptz,integer,text,text,boolean,boolean,text,text,jsonb)', 'execute'),
  'signed out nobody posts');

-- With a card ------------------------------------------------------------------------------------------
create temporary table said (n integer primary key, r text);
insert into said values (1, pg_temp.post(1, 1, 1, 'October read', 3, 18, $$'One chapter', p_note => 'By the window'$$));
select is(pg_temp.short((select r from said where n = 1)), 'asked, 48 hours', 'the café has 48 hours');
select is((select r::jsonb -> 'event_ids' from said where n = 1), jsonb_build_array(pg_temp.e(1)), 'the event has the id of the form');
select is(pg_temp.how(pg_temp.e(1)) || ', ' || pg_temp.requests(pg_temp.e(1)), 'requested, asked at 1 on 3 18:00, new 1 open', 'it waits');
select is(pg_temp.who('request') || ', ' || pg_temp.who('new_event') || ', ' || pg_temp.who('team_event'), '20, nobody, nobody', 'only the owner is told');
select is(pg_temp.act(20, format('select public.owner_event_request(%L) ->> ''note''', pg_temp.e(1))), 'By the window', 'and reads the note');
select is(pg_temp.listed(2, pg_temp.e(1), 'state', 'asked', 'note'), 'requested | true | By the window', 'the co-host sees that it waits');
select is(pg_temp.act(1, format('select (x ->> ''answer_by'')::timestamptz = now() + interval ''48 hours'' and x -> ''cafe'' ->> ''has_card'' = ''true'' from jsonb_array_elements(public.organiser_events(%L)) x', pg_temp.uid(401))),
  'true', 'until when, and that the café has a card');

-- Without one ------------------------------------------------------------------------------------------
select pg_temp.quiet();
insert into said values (2, pg_temp.post(1, 2, 2, 'Garden hour', 4, 19, $$'Bring a book', p_note => 'Nobody reads this'$$));
select is(pg_temp.short((select r from said where n = 2)), 'live', 'live in the same moment');
select is(pg_temp.how(pg_temp.e(2)) || ', ' || pg_temp.requests(pg_temp.e(2)), 'confirmed, posted at 2 on 4 19:00, none', 'nobody was asked');
select is(pg_temp.told('new_event'), format('2: Margin Example has a new event / Garden hour, %1$s, in Post Area. + 4: Margin Example has a new event / Garden hour, %1$s, in Post Area. + 5: Margin Example has a new event / Garden hour, %1$s, in Post Area.'
  || ' + 6: Margin Example has a new event / Garden hour, %1$s, in Post Area. + 7: Margin Example has a new event / Garden hour, %2$s, in Post Area. Verify to see where.',
  private.when_text(pg_temp.t(4, 19)), private.day_text(pg_temp.t(4, 19))), 'the other host, members and followers hear it, and the one who is not verified without the time');
select is(pg_temp.told('team_event'), format('30: An event at a café without a punch card / Margin Example: Garden hour, %s at Paper Lantern, Post Area.', private.when_text(pg_temp.t(4, 19))),
  'the team hears which one, where and when');
select is(pg_temp.pushed(30, 'team_event'), 'An event at a café without a punch card / Open the app to see which one.', 'a locked screen does not say where');
select is((select x.target from public.notifications x where x.source_key like 'team_event:%'), jsonb_build_object('screen', 'event', 'eventId', pg_temp.e(2)), 'it opens the event');
select is((select count(*) from public.notifications), 6::bigint, 'and that is all: not who posted it');
select is(pg_temp.listed(1, pg_temp.e(2), 'state', 'asked', 'answer_by', 'note', 'decline_reason', 'change'), 'confirmed | false | null |  | null | null', 'the hosts see it as posted');
select is(pg_temp.act(1, format('select x ->> ''cafe'' from jsonb_array_elements(public.organiser_events(%L)) x where x ->> ''id'' = %L', pg_temp.uid(401), pg_temp.e(2)))::jsonb,
  jsonb_build_object('id', pg_temp.uid(202), 'brand_id', null, 'name', 'Paper Lantern', 'short_name', 'Paper Lantern', 'area', 'Post Area', 'city', 'Postville',
    'building', (select c.building from public.cafes c where c.id = pg_temp.uid(202)), 'paint', (select c.paint from public.cafes c where c.id = pg_temp.uid(202)), 'has_card', false), 'with its café');
select is(pg_temp.go(pg_temp.e(2), 8), 'going', 'and people go');
select is(pg_temp.act(8, format('select public.event_page(%L) ->> ''status''', pg_temp.e(2))), 'confirmed', 'its page is there');

-- Which cafés, and when ----------------------------------------------------------------------------------
select is(pg_temp.short(pg_temp.post(1, 3, 3, 'At five', 3, 5)), 'live', 'hours saved as seven empty days are not confirmed and stop nothing');
select is(pg_temp.short(pg_temp.post(1, 4, 4, 'Too late', 3, 18)), '22023 cafe_closed', 'confirmed ones do, without a card');
select is(pg_temp.short(pg_temp.post(1, 4, 5, 'Too late', 3, 22)), '22023 cafe_closed', 'and with one');
select is(pg_temp.short(pg_temp.post(1, 4, 4, 'In time', 3, 15)), 'live', 'inside them it is live');
select is(pg_temp.short(pg_temp.post(1, 5, 6, 'No', 3, 18)) || ', ' || pg_temp.short(pg_temp.post(1, 5, 9, 'No', 3, 18)), '22023 not_partner, 22023 not_partner', 'not at a café that is not on the map, or not there');

-- The same form twice --------------------------------------------------------------------------------------
select pg_temp.quiet();
select is(pg_temp.post(1, 2, 2, 'Garden hour', 4, 19, $$'Bring a book'$$), (select r from said where n = 2), 'the same id again gives the first answer');
select is(pg_temp.post(1, 1, 1, 'October read', 3, 18), (select r from said where n = 1), 'at a café with a card too');
select is(pg_temp.post(2, 1, 3, 'Something else', 9, 12), (select r from said where n = 1), 'whatever else it says');
select is(pg_temp.act(20, format('select public.owner_answer_event(%L, true) ->> ''state''', pg_temp.e(1))), 'confirmed', 'the café says yes');
select is(pg_temp.post(1, 1, 1, 'October read', 3, 18), (select r from said where n = 1), 'the first answer is still the answer');
select is(pg_temp.listed(1, pg_temp.e(1), 'state', 'asked'), 'confirmed | true', 'which the hosts see as accepted');
select is((select count(*) from public.events where community_id = pg_temp.uid(401)), 4::bigint, 'nothing was made twice');
select is(pg_temp.who('new_event') || ', ' || pg_temp.who('team_event'), '4 5 6 7, nobody', 'and only the café''s yes was news');
select is(pg_temp.post(3, 1, 2, 'Mine', 3, 18, com => 2), 'P0002 not_found', 'an id that is somebody else''s event says no more than that');
select is(pg_temp.post(3, 2, 2, 'Mine', 3, 18, com => 1), '42501 not_organiser', 'nor does it help to name their community');
select is(pg_temp.post(9, 77, 2, 'Mine', 3, 18), '42501 not_organiser', 'a customer does not post');
select is(pg_temp.post(0, 77, 2, 'Mine', 3, 18), '42501', 'nor anybody signed out');
select is(pg_temp.act(1, format('select public.post_event(null, %L, %L, ''No'', %L, %L, 10)', pg_temp.uid(401), pg_temp.uid(202), pg_temp.t(3, 18), pg_temp.t(3, 20))), '22023 id', 'a form has an id');

-- A build from before, which has no id --------------------------------------------------------------------------
create function pg_temp.propose(c integer, title text, d integer) returns text language sql as $$
  select pg_temp.act(1, format('select public.propose_event(%L, %L, %L, %L, %L, 10)', pg_temp.uid(401), pg_temp.uid(200 + c), title, pg_temp.t(d, 18), pg_temp.t(d, 20)))
$$;
insert into said values (3, pg_temp.propose(2, 'From before', 5));
select is(pg_temp.short((select r from said where n = 3)), 'live', 'it does the same without a card');
select is(pg_temp.propose(2, 'From before', 5), (select r from said where n = 3), 'and knows a second tap by the title, the café and the time');
select is(pg_temp.short(pg_temp.propose(1, 'From before', 5)), 'asked, 48 hours', 'at another café it is another event, which is asked');
select is(pg_temp.short(pg_temp.post(1, 6, 2, 'From before', 5, 18)), 'live', 'a new form is a new event, also with the same title and time');

-- A run ------------------------------------------------------------------------------------------------------------
select pg_temp.quiet();
insert into said values (4, pg_temp.post(1, 7, 2, 'Every week', 6, 18, $$p_repeat => 'weekly'$$));
select is(pg_temp.short((select r from said where n = 4)) || ' ' || jsonb_array_length((select r::jsonb -> 'event_ids' from said where n = 4)), 'live 4', 'four events, all live');
select is((select r::jsonb -> 'event_ids' ->> 0 from said where n = 4), pg_temp.e(7)::text, 'the first has the id of the form');
select is((select string_agg(pg_temp.how(x::uuid), '; ' order by o) from said, jsonb_array_elements_text(r::jsonb -> 'event_ids') with ordinality y(x, o) where n = 4),
  'confirmed, posted at 2 on 6 18:00; confirmed, posted at 2 on 13 18:00; confirmed, posted at 2 on 20 18:00; confirmed, posted at 2 on 27 18:00', 'a week apart');
select is(pg_temp.who('new_event') || ', ' || pg_temp.who('team_event'), '2 4 5 6 7, 30', 'everybody hears of it once');
select ok(pg_temp.told('team_event') ~ 'It repeats every week\.$', 'the team, that it repeats');
select is(pg_temp.post(1, 7, 2, 'Every week', 6, 18, $$p_repeat => 'weekly'$$), (select r from said where n = 4), 'sent twice it is the same run');

-- What is not taken ------------------------------------------------------------------------------------------------
select is(pg_temp.short(pg_temp.post(1, 8, 2, x.title, x.d, 18, x.more)), x.got, x.got || ' ' || x.more)
  from (values ('  ', 3, '', '22023 no_title'), (repeat('a', 61), 3, '', '22023 title'), ('No', 3, format('%L', repeat('a', 401)), '22023 description'),
               ('No', 3, format('p_note => %L', repeat('a', 301)), '22023 note'), ('No', 3, $$p_audience => 'men'$$, '22023 audience'), ('No', 3, $$p_audience => 'adults'$$, '22023 audience'),
               ('No', 3, $$p_repeat => 'daily'$$, '22023 repeat'), ('No', -1, '', '22023 in_the_past')) x(title, d, more, got);
select is(pg_temp.act(1, format('select public.post_event(%L, %L, %L, ''No'', %L, %L, %s)', pg_temp.e(8), pg_temp.uid(401), pg_temp.uid(202), pg_temp.t(3, 18), pg_temp.t(3, x.h), x.p)), x.got, x.got)
  from (values (20, 3, '22023 capacity'), (20, 61, '22023 capacity'), (18, 10, '22023 ends_before_start')) x(h, p, got);
select is((select count(*) from public.events where id = pg_temp.e(8)), 0::bigint, 'and nothing was posted');
select is(pg_temp.act(1, format('select public.post_event(%L, %L, %L, ''At the Paper Lantern'', %L, %L, 10) -> ''warnings''', pg_temp.e(8), pg_temp.uid(401), pg_temp.uid(202), pg_temp.t(3, 18), pg_temp.t(3, 20))),
  '["cafe"]', 'a title that names the café is posted, and said');

-- Ten a day ----------------------------------------------------------------------------------------------------------
-- 9 of today are there by now: the run is one of them. Its own hour is the oldest.
update public.events set created_at = now() - interval '23 hours' where title = 'Every week';
select is((select count(distinct coalesce(e.series_id, e.id)) from public.events e where e.community_id = pg_temp.uid(401)), 9::bigint, 'nine postings');
select is(pg_temp.short(pg_temp.post(1, 20, 2, 'The tenth', 3, 18)), 'live', 'the tenth');
select is(pg_temp.short(pg_temp.post(2, 21, 2, 'One more', 3, 18)), 'CF122 day', 'no eleventh, for the co-host neither');
select is(pg_temp.short(pg_temp.propose(2, 'One more', 3)), 'CF122 day', 'nor from a build from before');
create function pg_temp.hint() returns text language plpgsql as $$
declare v text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(1), 'role', 'authenticated')::text, true);
  perform public.post_event(pg_temp.e(21), pg_temp.uid(401), pg_temp.uid(202), 'One more', pg_temp.t(3, 18), pg_temp.t(3, 20), 10);
  return 'posted';
exception when others then
  get stacked diagnostics v = pg_exception_hint;
  return v;
end $$;
select is(pg_temp.hint()::timestamptz, date_trunc('second', now() + interval '1 hour'), 'it says from when it works again');
select is(pg_temp.post(1, 20, 2, 'The tenth', 3, 18) like '{%', true, 'the tenth again still has its answer');
select is(pg_temp.short(pg_temp.post(3, 22, 2, 'A run', 3, 18, com => 2)), 'live', 'another community posts');
update public.events set created_at = now() - interval '24 hours' where title = 'Every week';
select is(pg_temp.short(pg_temp.post(2, 21, 2, 'One more', 3, 18)), 'live', 'and an hour later so do they');

select * from finish();
rollback;
