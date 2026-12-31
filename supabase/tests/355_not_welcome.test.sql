-- People who are kept out of something, through the server's functions, in the middle of an evening: a friend blocks somebody
-- they sit in a hangout with, somebody is not verified, somebody is signed out, and somebody deletes their account while they
-- are in the café. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir journeys_world.inc
-- 1 has a hangout on. 2 and 4 are friends who are in it, 5 is a friend who is not verified, 3 is a stranger.
select pg_temp.verify(n) from generate_series(1, 4) n;
select pg_temp.befriend(1, 2, 4, 5);
create function pg_temp.names(n integer) returns text language sql as $$
  select coalesce(string_agg(f ->> 'name', ' ' order by f ->> 'name'), 'none') from jsonb_array_elements(pg_temp.act(n, 'select public.my_friends()')::jsonb -> 'friends') f
$$;
create function pg_temp.with_(n integer, who integer) returns text language sql as $$
  select case when r like '{%' then r::jsonb ->> 'id' else r end from (select pg_temp.act(n, format('select public.friend_chat(%L)', pg_temp.uid(who))) as r) x
$$;
create function pg_temp.chats(n integer) returns text language sql as $$
  select coalesce(string_agg(coalesce(c #>> '{person,name}', c ->> 'title'), ', ' order by c ->> 'kind', c #>> '{person,name}'), 'none') from jsonb_array_elements(pg_temp.act(n, 'select public.my_chats()')::jsonb -> 'chats') c
$$;
create function pg_temp.lists(n integer) returns text language sql as $$ select pg_temp.near(n) || ' / ' || pg_temp.tab(n) $$;
-- Printed, an "ok" would count as a test.
create temporary table evening as select concat_ws(' ', pg_temp.go(1, 1, 1, true), pg_temp.go(2, 1, 2, true), pg_temp.go(4, 1, 4, true), pg_temp.start(1, 1, 1, 'Corner table', 4), pg_temp.let_in(1, pg_temp.h(1), 2, 4)) as went;
create temporary table talk as select pg_temp.with_(1, 2)::uuid as with_2, pg_temp.with_(1, 4)::uuid as with_4;
select pg_temp.act(1, format('select public.send_chat_message(%L, %L, ''Hello'')', with_2, pg_temp.uid(7001))), pg_temp.act(1, format('select public.send_chat_message(%L, %L, ''Hello'')', with_4, pg_temp.uid(7002))),
  pg_temp.act(1, format('select public.send_chat_message(%L, %L, ''At the back'')', private.hangout_chat(pg_temp.h(1)), pg_temp.uid(7003))) from talk;
select is(pg_temp.friends(1) || ' | ' || pg_temp.chat(pg_temp.h(1)), 'Person2 at Paper Lantern for 120, Person4 at Paper Lantern for 120 | 1 2 4', 'three friends at one table');
select pg_temp.told(n) from generate_series(1, 5) n;

-- Blocked --------------------------------------------------------------------------------------------------------------
select pg_temp.act(2, format('select public.block_person(%L)', pg_temp.uid(1)));
select is(pg_temp.friends(1) || ' | ' || pg_temp.friends(2), 'Person4 at Paper Lantern for 120 | nobody', 'the two do not see each other at the café any more');
select is(pg_temp.names(1) || ' | ' || pg_temp.names(2), 'Person4 Person5 | none', 'they are no friends');
select is(pg_temp.look(2, pg_temp.h(1)) || ' | ' || pg_temp.lists(2), 'nothing | ok | - | - / ok | now: - | yours: - | open: -', 'the hangout is not there for the one who blocked');
select is(pg_temp.chat(pg_temp.h(1)) || ' | ' || pg_temp.chats(2) || ' | ' || pg_temp.chats(1), '1 4 | none | Person4, Corner table', 'who is out of its chat, and their own chat is gone for both');
select is(pg_temp.short(pg_temp.act(1, format('select public.send_chat_message(%L, %L, ''Why'')', (select with_2 from talk), pg_temp.uid(7004)))), 'P0002 not_found', 'nothing can be written in it');
select is(pg_temp.told(1) || ' | ' || pg_temp.told(2) || ' | ' || pg_temp.told(4), 'Person2 left your hangout: Corner table, now. Their place is open again. | nothing | nothing', 'nobody is told of a block: only that a place is free');
select is(pg_temp.act(1, format('select public.add_friend(%L)', pg_temp.act(2, 'select public.my_friend_code()')::jsonb ->> 'code'))::jsonb ->> 'status', 'wrong_code', 'and a code scanned afterwards does not say why it does not work');
select pg_temp.act(2, format('select public.unblock_person(%L)', pg_temp.uid(1)));
select is(pg_temp.names(2) || ' | ' || pg_temp.friends(1) || ' | ' || pg_temp.look(2, pg_temp.h(1)), 'none | Person4 at Paper Lantern for 120 | on none ask no place in Old Town', 'unblocked they are strangers, who may ask like any other');
select is(pg_temp.chats(1) || ' | ' || pg_temp.short(pg_temp.act(1, format('select public.send_chat_message(%L, %L, ''Hello again'')', (select with_2 from talk), pg_temp.uid(7006)))), 'Person2, Person4, Corner table | CF121 closed', 'and their old chat can be read again, and not written in');

-- Not verified ---------------------------------------------------------------------------------------------------------
select is(pg_temp.go(5, 1, 5, true) || ' | ' || pg_temp.friends(4) || ' | ' || pg_temp.friends(1), 'ok | Person1 at Paper Lantern for 120 | Person4 at Paper Lantern for 120, Person5 at Paper Lantern for 120', 'checking in and being seen by friends needs no check');
select is(pg_temp.do_(5, 'ask_hangout', pg_temp.h(1)) || ', ' || pg_temp.start(5, 5, 5), 'CF164 verify, CF164 verify', 'joining and starting a hangout do');
select is(pg_temp.mine(5), 'at Paper Lantern yes for 120', 'and the refusal leaves the check-in as it is');
select is(pg_temp.short(pg_temp.act(5, format('select public.send_chat_message(%L, %L, ''I am at the door'')', pg_temp.with_(5, 1), pg_temp.uid(7005)))), 'ok', 'a friend can be written to');

-- Signed out -----------------------------------------------------------------------------------------------------------
select is((select string_agg(distinct pg_temp.act(0, q), ', ') from unnest(array['select public.my_friends()', 'select public.friends_at_cafes()', 'select public.my_check_in()', 'select public.my_chats()', 'select public.my_hangouts()',
  'select public.my_home()', format('select public.hangout_page(%L)', pg_temp.h(1)), format('select public.check_in(%L, %L)', pg_temp.uid(201), pg_temp.uid(3009)), format('select public.ask_hangout(%L)', pg_temp.h(1))]) q), '42501', 'signed out, every one of these is refused');

-- Deleted --------------------------------------------------------------------------------------------------------------
select pg_temp.told(n) from generate_series(1, 5) n;
select is(pg_temp.short(pg_temp.act(4, 'select public.delete_my_account()')), '', 'somebody at the table deletes their account');
select is(pg_temp.names(1) || ' | ' || pg_temp.friends(1), 'Person5 | Person5 at Paper Lantern for 120', 'they are gone from the friends and from the café at once');
select is(pg_temp.states(pg_temp.h(1)) || ' | ' || pg_temp.chat(pg_temp.h(1)) || ' | ' || (pg_temp.page(1, pg_temp.h(1)) ->> 'places_left'), '2 left | 1 | 4', 'and from the hangout and its chat, whose place is free');
select is(pg_temp.told(1), 'Someone left your hangout: Corner table, now. Their place is open again.', 'she is told without a name');
select is(pg_temp.chats(1), 'Person2, Person5, Corner table', 'their chat is out of her list');
select is(pg_temp.act(4, format('select public.check_in(%L, %L)', pg_temp.uid(202), pg_temp.uid(3044))), '42501', 'and the phone they still hold can do nothing with it');

select * from finish();
rollback;
