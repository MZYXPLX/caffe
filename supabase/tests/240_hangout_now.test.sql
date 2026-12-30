-- "Start a hangout": one that is on at once, at the café where its starter is checked in. What it takes, what it writes, and
-- what a neighbourhood may be called (docs/contracts/hangouts.md). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir hangouts_world.inc

-- 1 and 2 verified women, 3 to 8 verified men. 9 is not verified, 10 has not accepted the terms, 11 is suspended.
select pg_temp.verify(n, n in (1, 2)) from unnest(array[1, 2, 3, 4, 5, 6, 7, 8, 10, 11]) n;
delete from private.meeting_terms_acceptances where user_id = pg_temp.uid(10);

-- Who can, and from where ----------------------------------------------------------------------------
select is((select string_agg(pg_temp.go(n, 1, n), ' ') from unnest(array[1, 2, 3, 4, 9, 10, 11]) n), 'ok ok ok ok ok ok ok', 'everybody is at a café without a card');
insert into private.people_suspensions (user_id, reason) values (pg_temp.uid(11), 'Rude messages');
select is(pg_temp.start(0, 1, 1), '42501', 'not signed in');
select is(pg_temp.start(9, 9, 1), 'CF164 verify', 'not verified');
select is(pg_temp.mine(9), 'at Paper Lantern not asked for 120', 'whose check-in stays as it was');
select is(pg_temp.start(10, 10, 1), 'CF070 terms', 'the terms for meeting people come first');
select is(pg_temp.start(11, 11, 1), 'CF071 suspended', 'nobody whom the team suspended');
select is(pg_temp.start(5, 5, 1), 'CF188 not_here', 'nobody who is not checked in');
select is(pg_temp.start(5, 1, 1), 'CF188 not_here', 'also not with somebody else''s check-in');
select is(pg_temp.act(5, format('select public.start_hangout_now(null, %L, ''A chat'', 3, false)', pg_temp.uid(3001))), '22023 id', 'it needs an id');

-- What it takes --------------------------------------------------------------------------------------
select is(pg_temp.start(1, 1, 1, title => ' '), '22023 title', 'a title is needed');
select is(pg_temp.start(1, 1, 1, title => repeat('a', 61)), '22023 title', 'of 60 characters at most');
select is(pg_temp.start(1, 1, 1, title => 'A blockedwordexample chat'), 'CF073 words', 'the word filter covers it');
select is(pg_temp.start(1, 1, 1, title => 'Call 0300 1234567'), 'CF074 contact', 'and no phone number is in it');
select is(pg_temp.start(1, 1, 1, title => 'Coffee at the paper lantern'), 'CF186 place_in_title', 'nor the café, also one without a brand');
select is(pg_temp.start(1, 1, 1, title => 'Secret Street chat'), 'CF186 place_in_title', 'nor its street');
select is(pg_temp.start(1, 1, 1, people => 1), '22023 people', 'for 2 people at least');
select is(pg_temp.start(1, 1, 1, people => 9), '22023 people', 'and 8 at most');
select is(pg_temp.start(3, 3, 1, women => true), 'CF184 women', 'a man cannot make one women-only');
select is((select count(*)::integer from private.hangouts), 0, 'nothing was written');
select is(pg_temp.mine(1), 'at Paper Lantern not asked for 120', 'and the check-in is as it was');

-- Starting ------------------------------------------------------------------------------------------
select pg_temp.later(interval '50 minutes');
create temporary table ledgers as select (select count(*) from public.xp_ledger) as xp, (select count(*) from public.punch_ledger) as punches;
create temporary table first as select pg_temp.start(1, 1, 1) as r;
select is((select string_agg(k, ' ' order by k) from first, jsonb_object_keys(first.r::jsonb) k),
  'area button chat_id city coming day going guests id mine now people place places_left starter starts_at status title until verify waiting where women_only', 'it answers as hangout_page');
select is((select r::jsonb from first), pg_temp.page(1, pg_temp.h(1)), 'the very same');
select is((select r::jsonb - array['id', 'day', 'starter', 'starts_at', 'until', 'place', 'chat_id'] from first),
  '{"title": "Coffee and a chat", "area": "Old Town", "city": "Nowville", "status": "on", "verify": false, "now": true, "where": "Paper Lantern", "coming": [], "waiting": 0, "guests": [],
    "women_only": false, "people": 3, "going": 0, "places_left": 3, "mine": {"status": "starter"}, "button": null}', 'on at once, at the café, for everybody');
select is((select (r::jsonb ->> 'starts_at')::timestamptz = now() and (r::jsonb ->> 'until')::timestamptz = now() + interval '2 hours' from first), true, 'for two hours');
select is(pg_temp.mine(1), 'at Paper Lantern not asked for 120 Coffee and a chat 0', 'and the check-in lasts as long, though 50 minutes were gone');
select isnt((select r::jsonb ->> 'id' from first), pg_temp.uid(4001)::text, 'its id is its own: a call with the id of somebody else''s says nothing about it');
select is((select concat_ws(' | ', c.title, c.closes_at = now() + interval '24 hours') from private.chats c where c.hangout_id = pg_temp.h(1)), 'Coffee and a chat | t', 'its chat closes 24 hours after the start');
select is(pg_temp.chat(pg_temp.h(1)), '1', 'with the starter in it');
select is((select concat_ws(' ', count(*), (select count(*) from public.punch_ledger)) from public.xp_ledger), (select concat_ws(' ', l.xp, l.punches) from ledgers l), 'no XP and no punches');

-- The same call again
select is(pg_temp.start(1, 1, 1, title => 'Something else', people => 8)::jsonb, (select r::jsonb from first), 'the same number again: the same hangout, whatever else is in the call');
select is(pg_temp.start(1, 1, 2), 'CF187 hangout_on', 'another number: one at a time');
create function pg_temp.hint(q text) returns text language plpgsql as $$
declare
  r text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(1), 'role', 'authenticated')::text, true);
  execute q;
  return 'no refusal';
exception when others then
  get stacked diagnostics r = pg_exception_hint;
  return r;
end $$;
select is(pg_temp.hint(format('select public.start_hangout_now(%L, %L, ''Another'', 3, false)', pg_temp.uid(4002), pg_temp.uid(3001))), pg_temp.h(1)::text, 'and which one is on');
select is(pg_temp.short(pg_temp.start(2, 2, 1)), 'ok', 'somebody else''s phone may have made the same number');
select isnt(pg_temp.h(2), pg_temp.h(1), 'that is another hangout');

-- Beside a planned one
select is(pg_temp.plan(1, 2), 'ok', 'one that is planned does not mind it');
select is(pg_temp.plan(1, 2), 'CF180 one_open', 'and is still one at a time');
select is(pg_temp.plan(4, 2), 'ok', 'the other way round');
select is(pg_temp.short(pg_temp.start(4, 4, 1)), 'ok', 'one now beside a planned one');
select is((select concat_ws(' ', l ->> 'own' = pg_temp.p(1)::text, l ->> 'own_now' = pg_temp.h(1)::text) from (select pg_temp.act(1, 'select public.my_hangouts()')::jsonb as l) t), 't t', 'the tab has the id of each');
select is(pg_temp.tab(1), 'ok | now: Coffee and a chat, Coffee and a chat, Coffee and a chat | yours: Board games | open: Board games', 'on now with their own first, and the planned ones apart');
select is(pg_temp.act(1, 'select public.my_hangouts()')::jsonb #>> '{on_now,0,mine,status}', 'starter', 'which is this');

-- What cannot be done with one that is on
select is(pg_temp.act(1, format('select public.change_hangout(%L, ''Other words'')', pg_temp.h(1))), 'CF183 started', 'it is not changed');
select is(pg_temp.do_(1, 'cancel_hangout', pg_temp.h(1)), 'CF183 started', 'nor cancelled: it ends with leaving');

-- It ends by itself ----------------------------------------------------------------------------------
select pg_temp.later(interval '1 hour 59 minutes');
select is(pg_temp.look(1, pg_temp.h(1)), 'on starter - at Paper Lantern in Old Town', 'a minute before the end');
select pg_temp.told(1);
select pg_temp.later(interval '1 minute');
select is(pg_temp.look(1, pg_temp.h(1)), 'over starter - at Paper Lantern in Old Town', 'after two hours it is over');
select is(pg_temp.mine(1), 'nowhere', 'and so is the check-in');
select is(pg_temp.told(1), 'nothing', 'nobody is told');
select is(pg_temp.start(1, 1, 1)::jsonb ->> 'status', 'over', 'the first call once more: that one, which is over');
select is(pg_temp.start(1, 1, 3), 'CF188 not_here', 'and a new one needs a new check-in');
select is(pg_temp.go(1, 1, 101), 'ok', 'which they can have');
select is(pg_temp.short(pg_temp.start(1, 101, 3)), 'ok', 'and start another');

-- The limit is one for both kinds: 1 started three.
select pg_temp.act(1, 'select public.leave_cafe()');
select is(pg_temp.do_(1, 'cancel_hangout', pg_temp.p(1)), 'ok', 'the planned one is cancelled');
select is(pg_temp.plan(1, 3), 'ok', 'the fourth, planned');
select is(pg_temp.go(1, 2, 102) || ' ' || pg_temp.short(pg_temp.start(1, 102, 4)), 'ok ok', 'the fifth, now');
select pg_temp.act(1, 'select public.leave_cafe()');
select is(pg_temp.go(1, 3, 103) || ' ' || pg_temp.start(1, 103, 5), 'ok CF122 day', 'and no sixth in 24 hours');

-- A check-in that runs out just before the call.
select is(pg_temp.go(5, 1, 5), 'ok', '5 is at the café');
select pg_temp.later(interval '2 hours');
select is(pg_temp.start(5, 5, 1), 'CF188 not_here', 'and is not any more');
select is(pg_temp.go(5, 1, 105), 'ok', 'is again');
update public.cafes set status = 'draft' where id = pg_temp.uid(201);
select is(pg_temp.start(5, 105, 1), 'CF188 not_here', 'a café that people cannot see is no place to start one');
update public.cafes set status = 'live' where id = pg_temp.uid(201);

-- What a neighbourhood is called for people who may not see the café -----------------------------------
select is((select string_agg(concat_ws(': ', a, coalesce(private.hangout_shown_area(a, 'Nowville'), 'the city')), ', ' order by a) from unnest(array['Old Town', 'Lone Side', 'Grove I', 'Grove II', 'Grove III', 'Mill Phase 1', 'Mill Phase 2', 'Nowhere']) a),
  'Grove I: Grove, Grove II: Grove, Grove III: Grove III, Lone Side: the city, Mill Phase 1: the city, Mill Phase 2: Mill Phase 2, Nowhere: the city, Old Town: Old Town',
  'three cafés it can mean, or the next name up: "Mill" would mean Mill Phase 1, because Mill Phase 2 has its own');
select is(private.hangout_shown_area(null, 'Nowville'), null, 'none stays none');
select is(pg_temp.go(6, 4, 6) || ' ' || pg_temp.start(6, 6, 1, title => 'Lone Side chat'), 'ok CF186 place_in_title', 'nor may the title say what the area leaves out');
select is(pg_temp.short(pg_temp.start(6, 6, 1)), 'ok', 'in a neighbourhood with one café');
select is(pg_temp.go(7, 5, 7) || ' ' || pg_temp.start(7, 7, 1, title => 'Grove I chat'), 'ok CF186 place_in_title', 'or where only the group is told');
select is(pg_temp.short(pg_temp.start(7, 7, 1, title => 'Grove chat')), 'ok', 'the group may be in it then');
select is(pg_temp.look(3, pg_temp.h(6)) || ', ' || pg_temp.look(3, pg_temp.h(7)), 'on none ask no place in Nowville, on none ask no place in Grove', 'a stranger reads the city, and the group');
select is(pg_temp.look(6, pg_temp.h(6)), 'on starter - at Lonely Kettle in Lone Side', 'the starter the neighbourhood');
select is(pg_temp.plan(8, 4), 'ok', 'a planned one at the only café');
select is(pg_temp.look(3, pg_temp.p(8)), 'coming none ask no place in Nowville', 'follows the same rule');
insert into public.cafes (id, has_card, name, location, area, city, status)
select pg_temp.uid(220 + n), false, 'More ' || n, extensions.st_point(41, 41, 4326)::extensions.geography, 'Lone Side', 'Nowville', 'live' from generate_series(1, 2) n;
select is(pg_temp.look(3, pg_temp.p(8)), 'coming none ask no place in Lone Side', 'counted at the moment of asking');

select * from finish();
rollback;
