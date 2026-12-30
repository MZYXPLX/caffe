-- Moving an event (20270126110000): a café with a card is asked and what was agreed stands; without one it is done at once.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir posting_world.inc
create function pg_temp.answer(n integer, p uuid, yes boolean) returns text language sql as $$
  select pg_temp.act(n, format('select public.owner_answer_event(%L, %L, ''Private party'') ->> ''state''', p, yes))
$$;

-- 1: accepted at café 1, which has a card. 2: posted at café 2, which has none. Three go to each, one of them not verified.
select is(pg_temp.short(pg_temp.post(1, 1, 1, 'Asked read', 3, 18, $$p_note => 'By the window'$$)) || ', ' || pg_temp.answer(20, pg_temp.e(1), true) || ', ' || pg_temp.short(pg_temp.post(1, 2, 2, 'Posted read', 3, 18)),
  'asked, 48 hours, confirmed, live', 'one accepted and one posted');
select is(pg_temp.go(pg_temp.e(1), 8, 9) || ' ' || pg_temp.go(pg_temp.e(2), 8, 9), 'going going going going', 'people go');
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.e(f), pg_temp.uid(7), 'going' from generate_series(1, 2) f;
select pg_temp.quiet();

-- With a card to a new time: asked ----------------------------------------------------------------------------
select is(pg_temp.changed(pg_temp.change(1, 1, pg_temp.at_time(4, 18))), 'asked', 'a new time at a café with a card');
select is(pg_temp.how(pg_temp.e(1)) || ', ' || pg_temp.requests(pg_temp.e(1)), 'confirmed, asked at 1 on 3 18:00, new 1 accepted, change 1 open', 'the old one stands until the answer');
select is(pg_temp.who('moved') || ', ' || pg_temp.who('request') || ', ' || pg_temp.who('team_event'), 'nobody, 20, nobody', 'only the café hears it');
select is(pg_temp.answer(20, pg_temp.e(1), true) || ', ' || pg_temp.how(pg_temp.e(1)) || ', ' || pg_temp.who('moved'), 'confirmed, confirmed, asked at 1 on 4 18:00, 7 8 9', 'its yes moves it, and people are told');

-- With a card to another one: asked -----------------------------------------------------------------------------
select pg_temp.quiet();
select is(pg_temp.changed(pg_temp.change(2, 1, pg_temp.at_cafe(5))), 'asked', 'to another café with a card');
select is(pg_temp.how(pg_temp.e(1)) || ', ' || pg_temp.who('request'), 'confirmed, asked at 1 on 4 18:00, 22', 'the other one is asked');
select is(pg_temp.answer(22, pg_temp.e(1), false) || ', ' || pg_temp.listed(1, pg_temp.e(1), 'state', 'asked', 'decline_reason', 'note', 'change'), 'confirmed, confirmed | true | Private party | By the window | null', 'its no changes nothing, and the hosts read why');

-- With a card to none: at once ------------------------------------------------------------------------------------
select is(pg_temp.changed(pg_temp.change(1, 1, pg_temp.at_cafe(5))), 'asked', 'asked once more');
select pg_temp.quiet();
select is(pg_temp.changed(pg_temp.change(1, 1, pg_temp.at_cafe(2) || ', ' || pg_temp.at_time(5, 19))), 'done', 'to a café without a card');
select is(pg_temp.how(pg_temp.e(1)) || ', ' || pg_temp.requests(pg_temp.e(1)), 'confirmed, posted at 2 on 5 19:00, new 1 accepted, change 1 accepted, change 5 declined, change 5 withdrawn', 'it is there now, and the open request is taken back');
select is(pg_temp.told('moved'), format('2: Asked read has moved / It is now %2$s at Paper Lantern. + 7: Asked read has moved / It is now %1$s, in Post Area. Verify to see where. You keep your place. + 8: Asked read has moved / It is now %2$s at Paper Lantern. You keep your place.'
  || ' + 9: Asked read has moved / It is now %2$s at Paper Lantern. You keep your place.', private.day_text(pg_temp.t(5, 19)), private.when_text(pg_temp.t(5, 19))), 'the other host and the people going are told, each by what they may know');
select is(pg_temp.who('team_event') || ', ' || pg_temp.who('new_event'), '30, nobody', 'the team hears of an event at a café without a card; to members it is not new');
select is(pg_temp.answer(22, pg_temp.e(1), true), 'CF011 not_open', 'a yes to the request that was taken back comes too late');
select is(pg_temp.listed(1, pg_temp.e(1), 'state', 'asked', 'answer_by', 'decline_reason', 'note', 'change'), 'confirmed | false | null | null |  | null', 'the hosts see it as posted, with nothing left of what cafés said');

-- Without a card to a new time, and to another without one: at once --------------------------------------------------
select pg_temp.quiet();
select is(pg_temp.changed(pg_temp.change(2, 2, pg_temp.at_time(4, 20))), 'done', 'a new time at a café without a card');
select is(pg_temp.how(pg_temp.e(2)) || ', ' || pg_temp.who('moved') || ', ' || pg_temp.who('team_event'), 'confirmed, posted at 2 on 4 20:00, 1 7 8 9, nobody', 'the other host and the people going hear it, the team knows of it already');
select is(pg_temp.changed(pg_temp.change(2, 2, pg_temp.at_time(4, 20))), 'done', 'the same again');
select is(pg_temp.who('moved'), '1 7 8 9', 'tells nobody again');
select pg_temp.quiet();
select is(pg_temp.changed(pg_temp.change(1, 2, pg_temp.at_cafe(3))) || ', ' || pg_temp.how(pg_temp.e(2)) || ', ' || pg_temp.who('moved') || ', ' || pg_temp.who('team_event'),
  'done, confirmed, posted at 3 on 4 20:00, 2 7 8 9, 30', 'at another café without one the team hears of it');
select is(pg_temp.changed(pg_temp.change(1, 2, pg_temp.at_cafe(4))) || ', ' || pg_temp.changed(pg_temp.change(1, 2, pg_temp.at_cafe(6))) || ', ' || pg_temp.how(pg_temp.e(2)),
  '22023 cafe_closed, 22023 not_partner, confirmed, posted at 3 on 4 20:00', 'not while it is closed there, and not at one that is not on the map');

-- Without a card to one with it: asked --------------------------------------------------------------------------------
select pg_temp.quiet();
select is(pg_temp.changed(pg_temp.change(1, 2, pg_temp.at_cafe(1))), 'asked', 'to a café with a card');
select is(pg_temp.how(pg_temp.e(2)) || ', ' || pg_temp.requests(pg_temp.e(2)) || ', ' || pg_temp.who('moved') || ', ' || pg_temp.who('request'), 'confirmed, posted at 3 on 4 20:00, change 1 open, nobody, 20', 'it stands where it is until the answer');
select is(pg_temp.act(1, format('select (x -> ''change'' ->> ''answer_by'')::timestamptz = (x ->> ''answer_by'')::timestamptz and x ->> ''asked'' = ''false'' from jsonb_array_elements(public.organiser_events(%L)) x where x ->> ''id'' = %L',
  pg_temp.uid(401), pg_temp.e(2))), 'true', 'posted, with a change that waits');
select is(pg_temp.changed(pg_temp.change(1, 2, pg_temp.at_time(5, 20))) || ', ' || pg_temp.how(pg_temp.e(2)) || ', ' || pg_temp.requests(pg_temp.e(2)), 'done, confirmed, posted at 3 on 5 20:00, change 1 withdrawn', 'a new time where it is takes the request back');
select is(pg_temp.changed(pg_temp.change(1, 2, pg_temp.at_cafe(1))) || ', ' || pg_temp.answer(20, pg_temp.e(2), true) || ', ' || pg_temp.how(pg_temp.e(2)) || ', ' || pg_temp.listed(1, pg_temp.e(2), 'state', 'asked'),
  'asked, confirmed, confirmed, asked at 1 on 5 20:00, confirmed | true', 'after its yes it is accepted, not posted');

-- A request that nobody has answered ---------------------------------------------------------------------------------------
select is(pg_temp.short(pg_temp.post(1, 3, 1, 'Waiting read', 6, 18)), 'asked, 48 hours', 'one waits');
select pg_temp.quiet();
select is(pg_temp.changed(pg_temp.change(1, 3, pg_temp.at_cafe(5))) || ', ' || pg_temp.how(pg_temp.e(3)) || ', ' || pg_temp.requests(pg_temp.e(3)), 'asked, requested, asked at 5 on 6 18:00, new 1 withdrawn, new 5 open', 'at another café with a card it waits for that one');
select is(pg_temp.changed(pg_temp.change(1, 3, pg_temp.at_cafe(5) || ', ' || pg_temp.at_time(6, 18))), 'asked', 'sent again it still waits');
select is(pg_temp.changed(pg_temp.change(1, 3, pg_temp.at_cafe(2))) || ', ' || pg_temp.how(pg_temp.e(3)) || ', ' || pg_temp.requests(pg_temp.e(3)), 'done, confirmed, posted at 2 on 6 18:00, new 1 withdrawn, new 5 withdrawn', 'at one without a card it goes live');
select is(pg_temp.who('new_event') || ', ' || pg_temp.who('moved') || ', ' || pg_temp.who('team_event'), '2 4 5 6 7, nobody, 30', 'as if it was posted there');
select is(pg_temp.listed(1, pg_temp.e(3), 'state', 'asked', 'answer_by'), 'confirmed | false | null', 'and so it is listed');

-- A run at a café with a card, moved event by event
select is(pg_temp.short(pg_temp.post(1, 4, 1, 'Weekly read', 7, 18, $$p_repeat => 'weekly'$$)), 'asked, 48 hours', 'a run waits');
select pg_temp.quiet();
create temporary table run as select e.id, row_number() over (order by e.starts_at) n from public.events e where e.title = 'Weekly read';
select is((select string_agg(pg_temp.changed(pg_temp.act(1, format('select public.change_event(%L, %s)', r.id, pg_temp.at_cafe(2)))), ' ' order by n) from run r where n <= 3), 'done done done', 'three of it move to a café without a card');
select is((select string_agg(pg_temp.how(r.id), '; ' order by n) from run r), 'confirmed, posted at 2 on 7 18:00; confirmed, posted at 2 on 14 18:00; confirmed, posted at 2 on 21 18:00; requested, asked at 1 on 28 18:00', 'the last still waits');
select is(pg_temp.who('new_event') || ', ' || pg_temp.who('team_event'), '2 4 5 6 7, 30', 'everybody hears of the run once');
select is(pg_temp.answer(20, (select id from run where n = 4), true) || ', ' || pg_temp.who('new_event'), 'confirmed, 2 4 5 6 7', 'also after the café''s yes to the rest');

-- The last 3 hours -------------------------------------------------------------------------------------------------------------
create function pg_temp.starts(f integer, i interval) returns void language sql as $$
  update public.events set starts_at = now() + i, ends_at = now() + i + interval '2 hours' where id = pg_temp.e(f)
$$;
select pg_temp.starts(1, interval '2 hours 59 minutes'), pg_temp.starts(2, interval '2 hours 59 minutes');
select pg_temp.quiet();
select is(pg_temp.changed(pg_temp.change(1, f, w)), 'CF016 locked', 'locked: ' || f || ' ' || w)
  from (values (1, pg_temp.at_cafe(3)), (1, pg_temp.at_cafe(5)), (1, pg_temp.at_time(3, 18)), (2, pg_temp.at_cafe(2)), (2, pg_temp.at_time(3, 18))) x(f, w);
select is(pg_temp.changed(pg_temp.change(1, 1, 'p_capacity => 12, p_walk_ins => true')) || ', ' || pg_temp.who('moved'), 'done, nobody', 'places and walk-ins are not');
select pg_temp.starts(1, interval '3 hours 1 minute');
select pg_temp.quiet();
select is(pg_temp.changed(pg_temp.change(1, 1, pg_temp.at_time(3, 18))) || ', ' || pg_temp.who('moved'), 'done, 2 7 8 9', 'just before it moves');

-- The message about a change does not count as the day's announcement, also when nobody was asked ---------------------------------
create function pg_temp.announce(t text, f integer) returns text language sql as $$
  select left(pg_temp.act(1, format('select public.post_announcement(%L, %L, %L)', pg_temp.uid(401), t, pg_temp.e(f))), 15)
$$;
select is((select private.message_due(e, clock_timestamp()) from public.events e where e.id = pg_temp.e(1)) || ', '
  || coalesce((select private.message_due(e, clock_timestamp()) from public.events e where e.id = pg_temp.e(3)), 'none'), 'changed, none', 'due for one that moved, not for one that went live');
insert into public.announcements (community_id, author_id, text) values (pg_temp.uid(401), pg_temp.uid(1), 'The one of today');
select ok(pg_temp.announce('We moved to Saturday.', 1) like '{%', 'the hosts can say so');
select is(pg_temp.announce('And one more thing.', 1), 'CF040 one_a_day', 'once');

-- Who may ----------------------------------------------------------------------------------------------------------------------------
select is(pg_temp.changed(pg_temp.change(3, 1, pg_temp.at_cafe(3))) || ', ' || pg_temp.changed(pg_temp.change(8, 1, pg_temp.at_cafe(3))), '42501 not_organiser, 42501 not_organiser', 'only its hosts');
delete from private.verification_tries where user_id = pg_temp.uid(2);
select is(pg_temp.changed(pg_temp.change(2, 1, pg_temp.at_cafe(3))) || ', ' || pg_temp.short(pg_temp.post(2, 9, 2, 'No', 3, 18)), 'CF164 verify, CF164 verify', 'who are verified');
select is(pg_temp.listed(2, pg_temp.e(1), 'cafe', 'cafe_id'), 'null | null', 'one who is not is not told where it is');

select * from finish();
rollback;
