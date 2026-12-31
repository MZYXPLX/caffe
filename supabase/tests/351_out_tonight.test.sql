-- A whole evening out through the server's functions, as five phones see it after each step (e2e/flows/51-out-tonight.yaml
-- plays two of them): somebody starts a hangout where she is, one friend and one stranger are let in, one is not, one
-- cannot make it after all, and she leaves. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir hangouts_world.inc

-- 1 starts it. 2 is a friend of hers, 3 and 4 are strangers, 5 is a friend who is not verified.
select pg_temp.verify(n) from generate_series(1, 4) n;
select pg_temp.befriend(1, 2, 5);
-- Persons 2 to 5, a line each: how it stands with them on its page and whether that names the café, the line above the map,
-- the three lists of the tab, and where they see her.
create function pg_temp.everybody() returns text language sql as $$
  select string_agg(concat_ws(' | ', n::text, case when p is null then 'gone' else concat_ws(' ', p ->> 'status', p #>> '{mine,status}', p #>> '{button,kind}', coalesce('at ' || (p ->> 'where'), 'no place')) end,
                              pg_temp.titles(pg_temp.act(n, 'select public.hangouts_near()')::jsonb -> 'hangouts'),
                              (select concat_ws(' ', pg_temp.titles(t -> 'on_now'), pg_temp.titles(t -> 'yours'), pg_temp.titles(t -> 'open')) from (select pg_temp.act(n, 'select public.my_hangouts()')::jsonb as t) x),
                              pg_temp.friends(n)), E'\n' order by n)
    from generate_series(2, 5) n, lateral (select pg_temp.page(n, pg_temp.h(1)) as p) x
$$;

select is(pg_temp.go(1, 1, 1, true), 'ok', 'she checks in and lets friends see it');
select pg_temp.told(n) from generate_series(1, 5) n;
select is(pg_temp.short(pg_temp.start(1, 1, 1, 'Corner table', 3)), 'ok', 'and starts a hangout for up to 3');
select is(pg_temp.short(pg_temp.start(1, 1, 1, 'Corner table', 3)) || ' ' || (select count(*) from private.hangouts), 'ok 1', 'one, also when the phone sends it again');
select is(pg_temp.everybody(), concat_ws(E'\n',
  '2 | on none ask at Paper Lantern | Corner table | Corner table - - | Person1 at Paper Lantern for 120',
  '3 | on none ask no place | Corner table | Corner table - - | nobody',
  '4 | on none ask no place | Corner table | Corner table - - | nobody',
  '5 | on none verify at Paper Lantern | Corner table | Corner table - - | Person1 at Paper Lantern for 120'),
  'everybody finds it, in both places; only friends read where, and who is not verified has the check in front of it');
select is(concat_ws(', ', pg_temp.told(2), pg_temp.told(3)), 'Person1 started a hangout: Corner table, now at Paper Lantern, nothing', 'a friend is told');

select is(concat_ws(' ', pg_temp.do_(2, 'ask_hangout', pg_temp.h(1)), pg_temp.do_(3, 'ask_hangout', pg_temp.h(1)), pg_temp.do_(4, 'ask_hangout', pg_temp.h(1))), 'ok ok ok', 'three ask to join');
select is(pg_temp.do_(5, 'ask_hangout', pg_temp.h(1)), 'CF164 verify', 'the one who is not verified cannot, whatever the app shows');
select is(pg_temp.mine(1), 'at Paper Lantern yes for 120 Corner table 3', 'her map and Home say that 3 wait');
select is(concat_ws(' ', pg_temp.answer(1, pg_temp.h(1), 2), pg_temp.answer(1, pg_temp.h(1), 3), pg_temp.answer(1, pg_temp.h(1), 4, false)), 'ok ok ok', 'two are in, one is not');
select is(pg_temp.everybody(), concat_ws(E'\n',
  '2 | on going youAreGoing at Paper Lantern | - | Corner table - - | Person1 at Paper Lantern for 120',
  '3 | on going youAreGoing at Paper Lantern | - | Corner table - - | nobody',
  '4 | on declined no place | - | - - - | nobody',
  '5 | on none verify at Paper Lantern | Corner table | Corner table - - | Person1 at Paper Lantern for 120'),
  'the stranger who is in reads the café, and is no friend for that; for the one who is not it is in no list any more');
select is(pg_temp.chat(pg_temp.h(1)) || ', ' || pg_temp.mine(1), '1 2 3, at Paper Lantern yes for 120 Corner table 0', 'three in the chat, and nobody waits');
select pg_temp.told(n) from generate_series(1, 5) n;

select is(pg_temp.do_(3, 'leave_hangout', pg_temp.h(1)), 'ok', 'one of the two cannot make it');
select is((select page from regexp_split_to_table(pg_temp.everybody(), E'\n') page where page like '3%'), '3 | on none ask no place | Corner table | Corner table - - | nobody',
  'the café is hidden from them again, and they may ask once more');
select is(pg_temp.chat(pg_temp.h(1)) || ', ' || pg_temp.told(1) || ', ' || pg_temp.told(2), '1 2, Person3 left your hangout: Corner table, now. Their place is open again., nothing', 'they are out of the chat, and only she is told');

select pg_temp.act(1, 'select public.leave_cafe()');
select is(pg_temp.everybody(), concat_ws(E'\n',
  '2 | over going over no place | - | - - - | nobody',
  '3 | over none over no place | - | - - - | nobody',
  '4 | over declined over no place | - | - - - | nobody',
  '5 | gone | - | - - - | nobody'),
  'she leaves: it is over everywhere at once, in no list, and nobody sees her or the café');
select is(pg_temp.mine(1) || ', ' || pg_temp.tab(1), 'nowhere, ok | now: - | yours: - | open: -', 'and so for herself');
select is(pg_temp.chat(pg_temp.h(1)), '1 2', 'the chat stays, with who was there');
select is(split_part(pg_temp.told(2), '.', 1), 'The hangout has ended: Corner table', 'who was going is told');
select is(concat_ws(', ', pg_temp.told(1), pg_temp.told(3), pg_temp.told(4), pg_temp.told(5)), 'nothing, nothing, nothing, nothing', 'and nobody else');

select * from finish();
rollback;
