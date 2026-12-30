-- Who sees what of a hangout: the table of docs/LAUNCH-FLOWS.md, flow 13, planned, on now and over, for everybody and
-- women-only. Then who sees its starter at the café, and the line above the map. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir hangouts_world.inc

-- 1 starts them, a verified woman. Her friends: 2 a verified woman, 3 a verified man, 9 not verified, 15 who hid her, 16 whom
-- she hid, 17 suspended, 18 who has a block with 12. No friends: 4 a verified man, 5 a verified woman, 8 not verified,
-- 6 whom she blocked, 7 who blocked her, 12 who is let in, 13 who asks, 14 who is declined.
select pg_temp.verify(n, n in (1, 2, 5)) from unnest(array[1, 2, 3, 4, 5, 6, 7, 12, 13, 14, 15, 16, 17, 18]) n;
select pg_temp.befriend(1, 2, 3, 9, 15, 16, 17, 18);
select pg_temp.act(1, format('select public.block_person(%L)', pg_temp.uid(6)));
select pg_temp.act(7, format('select public.block_person(%L)', pg_temp.uid(1)));
select pg_temp.act(15, format('select public.hide_person(%L)', pg_temp.uid(1)));
select pg_temp.act(1, format('select public.hide_person(%L)', pg_temp.uid(16)));
select pg_temp.act(18, format('select public.block_person(%L)', pg_temp.uid(12)));
insert into private.people_suspensions (user_id, reason) values (pg_temp.uid(17), 'Rude messages');
create temporary table people (o serial, n integer, who text);
insert into people (n, who) values (1, 'starter'), (12, 'going'), (13, 'asked'), (14, 'declined'), (2, 'friend, woman'), (3, 'friend'), (9, 'friend, not verified'), (5, 'woman'), (4, 'stranger'),
  (8, 'not verified'), (6, 'blocked by her'), (7, 'blocked her'), (15, 'friend who hid her'), (16, 'friend she hid'), (17, 'friend, suspended'), (18, 'friend with a block with 12');
create function pg_temp.everybody(hangout uuid) returns text language sql as $$
  select string_agg(p.who || ': ' || pg_temp.look(p.n, hangout), E'\n' order by p.o) from people p
$$;

-- For everybody, planned at a café ------------------------------------------------------------------
select is(pg_temp.plan(1, 1), 'ok', 'a planned one');
select is(pg_temp.let_in(1, pg_temp.p(1), 12) || ' ' || pg_temp.do_(13, 'ask_hangout', pg_temp.p(1)) || ' ' || pg_temp.do_(14, 'ask_hangout', pg_temp.p(1)) || ' ' || pg_temp.answer(1, pg_temp.p(1), 14, false), 'ok ok ok ok', 'one is in, one waits, one is declined');
select is(pg_temp.everybody(pg_temp.p(1)),
'starter: coming starter - at Paper Lantern in Old Town
going: coming going youAreGoing at Paper Lantern in Old Town
asked: coming asked requestSent no place in Old Town
declined: coming declined - no place in Old Town
friend, woman: coming none ask no place in Old Town
friend: coming none ask no place in Old Town
friend, not verified: coming none verify no place in Old Town
woman: coming none ask no place in Old Town
stranger: coming none ask no place in Old Town
not verified: coming none verify no place in Old Town
blocked by her: nothing
blocked her: nothing
friend who hid her: nothing
friend she hid: nothing
friend, suspended: nothing
friend with a block with 12: nothing', 'planned: a friend is a stranger');
select is(pg_temp.page(9, pg_temp.p(1)), pg_temp.page(8, pg_temp.p(1)), 'also one who is not verified: the very same answer');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(pg_temp.page(8, pg_temp.p(1))) k), 'area button city coming day id mine now status title until verify where', 'title, day and area');
select is((select concat_ws(' ', p ->> 'where', p ->> 'coming', p ->> 'until', p ->> 'now') from pg_temp.page(8, pg_temp.p(1)) p), 'false', 'with nothing in the rest');
select is((select concat_ws(' ', p ->> 'where', p ->> 'place', p ->> 'coming', p ->> 'chat_id', p #>> '{starter,name}', p #>> '{guests,0,name}') from pg_temp.page(3, pg_temp.p(1)) p), 'Person1 Person12', 'a verified friend: who, and not where');
select is(pg_temp.friends(3) || ', ' || pg_temp.friends(9), 'nobody, nobody', 'nobody sees her at a café for it');

-- For everybody, on now -----------------------------------------------------------------------------
select is(pg_temp.go(1, 1, 1, false), 'ok', 'she checks in, and says "Not now"');
select is(pg_temp.friends(2) || ', ' || pg_temp.friends(3) || ', ' || pg_temp.friends(9), 'nobody, nobody, nobody', 'so no friend sees her');
select is(pg_temp.short(pg_temp.start(1, 1, 1)), 'ok', 'and starts one');
select is(pg_temp.let_in(1, pg_temp.h(1), 12) || ' ' || pg_temp.do_(13, 'ask_hangout', pg_temp.h(1)) || ' ' || pg_temp.do_(14, 'ask_hangout', pg_temp.h(1)) || ' ' || pg_temp.answer(1, pg_temp.h(1), 14, false), 'ok ok ok ok', 'one is in, one waits, one is declined');
select is(pg_temp.everybody(pg_temp.h(1)),
'starter: on starter - at Paper Lantern in Old Town
going: on going youAreGoing at Paper Lantern in Old Town
asked: on asked requestSent no place in Old Town
declined: on declined - no place in Old Town
friend, woman: on none ask at Paper Lantern in Old Town
friend: on none ask at Paper Lantern in Old Town
friend, not verified: on none verify at Paper Lantern in Old Town
woman: on none ask no place in Old Town
stranger: on none ask no place in Old Town
not verified: on none verify no place in Old Town
blocked by her: nothing
blocked her: nothing
friend who hid her: nothing
friend she hid: nothing
friend, suspended: nothing
friend with a block with 12: nothing', 'on now: a friend sees the café');
select is((select p - array['id', 'day'] from pg_temp.page(8, pg_temp.h(1)) p),
  '{"title": "Coffee and a chat", "status": "on", "now": true, "area": "Old Town", "city": "Nowville", "verify": true, "until": null, "where": null, "coming": null, "mine": {"status": "none"}, "button": {"kind": "verify"}}', 'not verified: the title, "now" and the area');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(pg_temp.page(9, pg_temp.h(1))) k), (select string_agg(k, ' ' order by k) from jsonb_object_keys(pg_temp.page(4, pg_temp.h(1))) k), 'a friend who is not verified: what a stranger who is verified reads');
select is((select concat_ws(' | ', p ->> 'verify', p ->> 'chat_id', p ->> 'coming', p #>> '{place,cafe,name}', p #>> '{starter,name}', p ->> 'places_left', p ->> 'area', (p ->> 'until')::timestamptz - now()) from pg_temp.page(9, pg_temp.h(1)) p),
  'false | Paper Lantern | Person1 | 2 | Old Town | 02:00:00', 'and the café');
select is((select concat_ws(' | ', p ->> 'place', p ->> 'chat_id', p ->> 'coming', p #>> '{starter,name}', p #>> '{guests,0,name}', (p ->> 'until')::timestamptz - now()) from pg_temp.page(4, pg_temp.h(1)) p), 'Person1 | Person12 | 02:00:00', 'who has everything but that');
select is(pg_temp.page(1, pg_temp.h(1)) ->> 'coming', '["Person12"]', 'the starter reads who is coming');
select is(pg_temp.page(12, pg_temp.h(1)) ->> 'coming', null, 'nobody else gets it as a list of its own');
-- Whose page opens
select is((select string_agg(pg_temp.act(n, format('select public.person_page(%L) ->> ''state''', pg_temp.uid(1))), ' ' order by n) from unnest(array[4, 5, 8, 9, 12, 13]) n), 'open open unavailable open open open', 'whoever may see it and is verified opens her page, and her friends');
select is(pg_temp.act(1, format('select public.person_page(%L) ->> ''state''', pg_temp.uid(13))), 'open', 'and she that of who asks');
select is(pg_temp.act(9, format('select public.person_page(%L) ->> ''state''', pg_temp.uid(12))), 'unavailable', 'a friend who is not verified does not open the page of who is going');
select is((select concat_ws(' ', p ->> 'guests', p ->> 'people', p ->> 'going', p ->> 'coming', p ->> 'waiting') from pg_temp.page(9, pg_temp.h(1)) p), '[]', 'nor reads who or how many are going, or how many places there were');
select is((select string_agg(concat_ws(' ', x.value ->> 'title', x.value ->> 'where', x.value ->> 'places_left', x.value ->> 'people', x.value ->> 'going', x.value ->> 'coming'), ', ') from (
    select value from jsonb_array_elements(pg_temp.act(9, 'select public.my_hangouts()')::jsonb -> 'on_now') union all select value from jsonb_array_elements(pg_temp.act(9, 'select public.hangouts_near()')::jsonb -> 'hangouts') where (value ->> 'now')::boolean) x),
  'Coffee and a chat Paper Lantern 2, Coffee and a chat Paper Lantern 2', 'nor in a list');
select unalike(pg_temp.act(9, 'select public.my_hangouts()') || pg_temp.act(9, 'select public.hangouts_near()') || pg_temp.page(9, pg_temp.h(1)) || pg_temp.act(9, 'select public.friends_at_cafes()'), '%Person12%', 'the name of who is going is in none of it');
select is((select concat_ws(' ', p ->> 'people', p ->> 'going', p #>> '{guests,0,name}') from pg_temp.page(3, pg_temp.h(1)) p), '3 1 Person12', 'a verified friend reads all of that');

-- Her friends at the café: "Not now" holds but for the hangout.
select is((select string_agg(p.n || ' ' || pg_temp.friends(p.n), ', ' order by p.o) from people p where p.n not in (12, 13, 14)),
  '1 nobody, 2 Person1 at Paper Lantern for 120, 3 Person1 at Paper Lantern for 120, 9 Person1 at Paper Lantern for 120, 5 nobody, 4 nobody, 8 nobody, 6 nobody, 7 nobody, 15 nobody, 16 nobody, 17 nobody, 18 nobody',
  'who sees the café sees her there, and nobody else');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(pg_temp.act(3, 'select public.friends_at_cafes()')::jsonb #> '{friends,0}') k), 'cafe person until', 'nothing there says why');
select is(pg_temp.mine(1), 'at Paper Lantern no for 120 Coffee and a chat 1', 'her own check-in still says no, and that one waits');
select is(pg_temp.act(3, 'select public.my_check_in()'), null, 'which nobody else reads');

-- Friends no more: she stays in the eyes of who is let in, and of nobody else.
select pg_temp.befriend(1, 12);
select pg_temp.act(3, format('select public.remove_friend(%L)', pg_temp.uid(1)));
select pg_temp.act(12, format('select public.remove_friend(%L)', pg_temp.uid(1)));
select is(pg_temp.look(3, pg_temp.h(1)) || ', ' || pg_temp.friends(3), 'on none ask no place in Old Town, nobody', 'a friend she loses reads the area again');
select is(pg_temp.look(12, pg_temp.h(1)) || ', ' || pg_temp.friends(12), 'on going youAreGoing at Paper Lantern in Old Town, nobody', 'who was let in stays in');
select pg_temp.befriend(1, 3);
select pg_temp.verify(9);
select is(pg_temp.look(9, pg_temp.h(1)), 'on none ask at Paper Lantern in Old Town', 'verified since: now they can ask');
delete from private.verification_tries where user_id = pg_temp.uid(9);

-- Over
select pg_temp.later(interval '2 hours');
select is(pg_temp.everybody(pg_temp.h(1)),
'starter: over starter - at Paper Lantern in Old Town
going: over going over no place in Old Town
asked: over none over no place in Old Town
declined: over declined over no place in Old Town
friend, woman: over none over no place in Old Town
friend: over none over no place in Old Town
friend, not verified: over none over no place in Old Town
woman: over none over no place in Old Town
stranger: over none over no place in Old Town
not verified: over none over no place in Old Town
blocked by her: nothing
blocked her: nothing
friend who hid her: nothing
friend she hid: nothing
friend, suspended: nothing
friend with a block with 12: nothing', 'over: the place is gone but for the starter');
select is(pg_temp.page(9, pg_temp.h(1)), pg_temp.page(8, pg_temp.h(1)), 'a friend who is not verified is a stranger again');
select is((select concat_ws(' ', p ->> 'starter', p ->> 'guests', p ->> 'until') from pg_temp.page(4, pg_temp.h(1)) p), '[]', 'who it was, and when it ended, is not for others');
select isnt(pg_temp.page(12, pg_temp.h(1)) ->> 'until', null, 'but for who was in it');
select is(pg_temp.friends(2) || ', ' || pg_temp.friends(3) || ', ' || pg_temp.friends(9), 'nobody, nobody, nobody', 'and no friend sees her, not one second longer');
select is(pg_temp.act(4, format('select public.person_page(%L) ->> ''state''', pg_temp.uid(1))), 'open', 'her page stays open for the planned one');
select pg_temp.do_(1, 'cancel_hangout', pg_temp.p(1));
select is(pg_temp.act(4, format('select public.person_page(%L) ->> ''state''', pg_temp.uid(1))), 'unavailable', 'and closes with it');

-- Women-only ----------------------------------------------------------------------------------------
select is(pg_temp.plan(1, 1, title => 'Book talk', women => true), 'ok', 'a planned one for women');
create temporary table women_planned as select pg_temp.p(1) as id;
select is((select string_agg(p.n::text, ' ' order by p.o) from people p where pg_temp.look(p.n, (select id from women_planned)) <> 'nothing'), '1 2 5', 'she and the two verified women');
select is(pg_temp.go(1, 2, 2, true), 'ok', 'she checks in, and lets friends see her');
select pg_temp.later(interval '30 minutes');
select is((select string_agg(pg_temp.friends(n), ', ') from unnest(array[2, 3, 9, 16]) n), 'Person1 at Copper Pot for 90, Person1 at Copper Pot for 90, Person1 at Copper Pot for 90, Person1 at Copper Pot for 90', 'they do, all of them');
select is(pg_temp.short(pg_temp.start(1, 2, 2, women => true)), 'ok', 'and starts one for women, half an hour later');
select is((select string_agg(p.n || ' ' || pg_temp.look(p.n, pg_temp.h(1)), ', ' order by p.o) from people p where pg_temp.look(p.n, pg_temp.h(1)) <> 'nothing'),
  '1 on starter - at Copper Pot in Old Town, 2 on none ask at Copper Pot in Old Town, 5 on none ask no place in Old Town', 'the same three: her friend with the café');
select is(pg_temp.friends(2), 'Person1 at Copper Pot for 120', 'her friend sees her for as long as it is on');
select is(pg_temp.friends(3) || ', ' || pg_temp.friends(9), 'Person1 at Copper Pot for 90, Person1 at Copper Pot for 90', 'for the others nothing changed: not the minute at which her two hours are over either');
select pg_temp.later(interval '91 minutes');
select is((select string_agg(pg_temp.friends(n), ', ') from unnest(array[2, 3, 9, 16]) n), 'Person1 at Copper Pot for 29, nobody, nobody, nobody', 'then they do not see her any more, though she is there');
select pg_temp.act(1, 'select public.leave_cafe()');
select is(pg_temp.go(1, 2, 3, false) || ' ' || pg_temp.short(pg_temp.start(1, 3, 3, women => true)), 'ok ok', 'another one, after "Not now"');
select is((select string_agg(pg_temp.friends(n), ', ') from unnest(array[2, 3, 9, 16]) n), 'Person1 at Copper Pot for 120, nobody, nobody, nobody', 'only her friend who is a verified woman sees her');
select is(pg_temp.do_(3, 'ask_hangout', pg_temp.h(1)) || ' | ' || pg_temp.do_(3, 'ask_hangout', pg_temp.uid(999)), 'P0002 not_found | P0002 not_found', 'asking gives a man the same as for one that is not there');
select is(pg_temp.act(3, format('select public.report_hangout(%L, ''Something else'')', pg_temp.h(1))), 'P0002 not_found', 'reporting too');
select is(pg_temp.act(4, format('select public.person_page(%L) ->> ''state''', pg_temp.uid(1))), 'unavailable', 'and her page does not open for a man');
select is(pg_temp.act(5, format('select public.person_page(%L) ->> ''state''', pg_temp.uid(1))), 'open', 'but for a woman');
select pg_temp.act(1, 'select public.leave_cafe()');
select pg_temp.do_(1, 'cancel_hangout', (select id from women_planned));

-- The line above the map and its list -----------------------------------------------------------------
-- 20 to 25 start; 26 looks and is verified, 27 is a verified woman, 28 is not verified, 29 a friend of 20 who is not.
truncate private.hangouts cascade;
delete from private.chat_counts;
select pg_temp.verify(n, n in (24, 27)) from unnest(array[20, 21, 22, 23, 24, 25, 26, 27]) n;
select pg_temp.befriend(20, 29);
select is((select pg_temp.near(n) from unnest(array[26]) n), 'ok | - | -', 'nothing on: nothing');
select is((pg_temp.act(26, 'select public.hangouts_near()')::jsonb -> 'groups') @> '[{"group": "Grove", "areas": ["Grove I", "Grove II", "Grove III"]}, {"group": "Old Town", "areas": ["Old Town"]}]', true, 'every neighbourhood with its group, whatever is on');
select is(pg_temp.act(0, 'select public.hangouts_near()'), '42501', 'signed out: no list');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(pg_temp.act(26, 'select public.hangouts_near()')::jsonb) k), 'access events groups hangouts', 'and it takes nothing: nobody says where they are');
select is(pg_temp.go(20, 1, 20) || pg_temp.go(21, 5, 21) || pg_temp.go(24, 1, 24), 'okokok', 'three are at a café');
select is(pg_temp.plan(22, 2, private.lahore_midnight(6) + interval '23 hours 59 minutes', 'On the last day', 2) || pg_temp.plan(23, 4, private.lahore_midnight(7), 'A day too late') || pg_temp.plan(25, 11, private.lahore_midnight(2), 'In two days', 2)
  || pg_temp.short(pg_temp.start(20, 20, 20, title => 'Now in Old Town')) || pg_temp.short(pg_temp.start(21, 21, 21, title => 'Now in Grove', people => 2)) || pg_temp.short(pg_temp.start(24, 24, 24, title => 'Now for women', women => true)),
  'okokokokokok', 'three planned and three on now');
create function pg_temp.ids(n integer) returns text language sql as $$
  select string_agg(x.value ->> 'title', ', ' order by x.value ->> 'title') from jsonb_array_elements(pg_temp.act(n, 'select public.hangouts_near()')::jsonb -> 'hangouts') x
$$;
select is(pg_temp.ids(26), 'In two days, Now in Grove, Now in Old Town, On the last day', 'a man: the next seven days, today among them, and no word of the women-only one');
select is(pg_temp.ids(27), 'In two days, Now for women, Now in Grove, Now in Old Town, On the last day', 'a woman: that one too');
select is(pg_temp.ids(28), pg_temp.ids(26), 'not verified: what a man reads');
select matches(pg_temp.near(26), '^ok \| Now in .*, Now in .*, In two days, On the last day \| -$', 'on now first, then the soonest');
select is(pg_temp.ids(20), 'In two days, Now in Grove, On the last day', 'not their own');
create function pg_temp.rows(n integer) returns text language sql as $$
  select string_agg(concat_ws(' ', x.value ->> 'title', '|', coalesce(x.value ->> 'area', '-'), '|', coalesce(x.value ->> 'group', '-'), '|', x.value ->> 'where', '|', x.value #>> '{button,kind}'), E'\n' order by x.value ->> 'title')
    from jsonb_array_elements(pg_temp.act(n, 'select public.hangouts_near()')::jsonb -> 'hangouts') x
$$;
select is(pg_temp.rows(26), 'In two days | - | - | | ask
Now in Grove | Grove | Grove | | ask
Now in Old Town | Old Town | Old Town | | ask
On the last day | Old Town | Old Town | | ask', 'no café, and no group where the city stands alone');
select is(pg_temp.rows(29), 'In two days | - | - | | verify
Now in Grove | Grove | Grove | | verify
Now in Old Town | Old Town | Old Town | Paper Lantern | verify
On the last day | Old Town | Old Town | | verify', 'but for a friend''s that is on now');
select is((select string_agg(distinct k, ' ' order by k) from jsonb_array_elements(pg_temp.act(28, 'select public.hangouts_near()')::jsonb -> 'hangouts') x, jsonb_object_keys(x.value) k), 'area button city coming day group id mine now status title until verify where', 'a locked row has nothing more than the page');
-- What is not counted
select is(pg_temp.do_(26, 'ask_hangout', pg_temp.h(20)) || pg_temp.do_(26, 'ask_hangout', pg_temp.p(22)) || pg_temp.do_(26, 'ask_hangout', pg_temp.p(25)), 'okokok', '26 asks for three');
select is(pg_temp.ids(26), 'Now in Grove', 'and does not find them here any more');
select is(pg_temp.tab(26), 'ok | now: Now in Old Town, Now in Grove | yours: In two days, On the last day | open: A day too late', 'but in the tab, where they asked for first');
select is(pg_temp.answer(20, pg_temp.h(20), 26) || pg_temp.answer(22, pg_temp.p(22), 26, false), 'okok', 'in at one, declined at another');
select is(pg_temp.do_(26, 'withdraw_hangout_request', pg_temp.p(25)), 'ok', 'the third taken back');
select is(pg_temp.ids(26), 'In two days, Now in Grove', 'which can be joined again');
select is(pg_temp.let_in(21, pg_temp.h(21), 1, 2), 'ok', 'one fills up');
select is(pg_temp.ids(26) || ' / ' || pg_temp.ids(28), 'In two days / In two days, Now in Old Town, On the last day', 'a full one is in no list');
insert into private.people_suspensions (user_id, reason) values (pg_temp.uid(26), 'Rude messages');
select is(pg_temp.act(26, 'select public.hangouts_near()')::jsonb, '{"access": "suspended", "groups": [], "hangouts": [], "events": []}', 'a suspended person: empty');
select is(pg_temp.act(26, 'select public.my_hangouts()')::jsonb, '{"access": "suspended", "own": null, "own_now": null, "on_now": [], "yours": [], "open": []}', 'the tab too');

-- By day for who is not verified: the first in the list is not the earlier one of two on a day.
truncate private.hangouts cascade;
delete from private.chat_counts;
insert into private.hangouts (id, starter_id, title, starts_at, people, area, city)
select pg_temp.uid(500 + n), pg_temp.uid(20 + n), 'Number ' || n, private.lahore_midnight(3) + (10 - n) * interval '1 hour', 4, 'Old Town', 'Nowville' from generate_series(1, 3) n;
select is(pg_temp.near(27), 'ok | Number 3, Number 2, Number 1 | -', 'verified: by the hour');
select is(pg_temp.near(28) || ' / ' || pg_temp.tab(28), 'verify | Number 1, Number 2, Number 3 | - / verify | now: - | yours: - | open: Number 1, Number 2, Number 3', 'not verified: in no order that says the hour');

-- The events of the week, for people who are not verified.
insert into public.communities (id, name, slug, kind, tag, area, often) values (pg_temp.uid(950), 'Example Readers', 'example-readers-241', 'Book circle', 'Books', 'Old Town', 'Every week'), (pg_temp.uid(951), 'Hidden Readers', 'hidden-readers-241', 'Book circle', 'Books', 'Old Town', 'Every week');
update public.communities set hidden_at = now() where id = pg_temp.uid(951);
insert into public.events (id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, audience)
select pg_temp.uid(600 + e.n), pg_temp.uid(950 + e.c), pg_temp.uid(200 + e.cafe), e.title, 'We meet and talk.', private.lahore_midnight(e.day) + interval '20 hours', private.lahore_midnight(e.day) + interval '22 hours', 10, e.status::public.event_status, e.audience
  from (values (1, 0, 2, 1, 'Short stories', 'confirmed', 'open'), (2, 0, 2, 2, 'For women', 'confirmed', 'women'), (3, 0, 4, 3, 'Alone in Lone Side', 'confirmed', 'open'), (4, 0, 2, 7, 'Next week', 'confirmed', 'open'),
               (5, 0, 2, 4, 'Not answered yet', 'requested', 'open'), (6, 1, 2, 4, 'Of a hidden one', 'confirmed', 'open'), (7, 0, 2, 5, 'Stories at the Copper Pot', 'confirmed', 'open')) e(n, c, cafe, day, title, status, audience);
select is(pg_temp.act(28, 'select public.hangouts_near()')::jsonb -> 'events' -> 0,
  jsonb_build_object('id', pg_temp.uid(601), 'title', 'Short stories', 'day', private.lahore_date(now()) + 1, 'area', 'Old Town', 'group', 'Old Town', 'community', jsonb_build_object('id', pg_temp.uid(950), 'name', 'Example Readers', 'mark', (select m.mark from public.communities m where m.id = pg_temp.uid(950)))), 'title, day, area and community, and no hour');
select is((select string_agg(concat_ws(' | ', x.value ->> 'title', x.value ->> 'area', coalesce(x.value ->> 'group', '-')), ', ' order by x.o) from jsonb_array_elements(pg_temp.act(28, 'select public.hangouts_near()')::jsonb -> 'events') with ordinality x(value, o)),
  'Short stories | Old Town | Old Town, Example Readers | Nowville | -, Example Readers | Old Town | Old Town', 'none for women, of a hidden community, not confirmed or later; and a title or area that says where is not told');
select is(pg_temp.act(27, 'select public.hangouts_near()')::jsonb -> 'events', '[]', 'a verified person has them on the map');

select * from finish();
rollback;
