-- What a lost answer may do, for each thing a phone sends in an evening: the phone did not hear, so it sends the same once
-- more, now or after something else has happened. Nothing is there twice and nothing comes back that was over. The app's side,
-- with the connection gone in the middle, is e2e/flows/54-no-internet.yaml. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir journeys_world.inc
select pg_temp.verify(n) from generate_series(1, 3) n;
select pg_temp.befriend(1, 2);
create function pg_temp.with_(n integer, who integer) returns uuid language sql as $$
  select (pg_temp.act(n, format('select public.friend_chat(%L)', pg_temp.uid(who)))::jsonb ->> 'id')::uuid
$$;
create function pg_temp.write(n integer, chat uuid, k integer, words text) returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, format('select public.send_chat_message(%L, %L, %L)', chat, pg_temp.uid(7000 + k), words)))
$$;
create function pg_temp.words(n integer, chat uuid) returns text language sql as $$
  select string_agg(m ->> 'text', ', ' order by (m ->> 'seq')::integer) from jsonb_array_elements(pg_temp.act(n, format('select public.chat_page(%L)', chat))::jsonb -> 'messages') m
$$;
create function pg_temp.leaves(n integer, p_id integer) returns void language sql as $$ select pg_temp.act(n, format('select public.leave_cafe(%L)', pg_temp.uid(3000 + p_id))) $$;

-- Checking in -----------------------------------------------------------------------------------------------------------
select is(pg_temp.go(1, 2, 1, true) || ' ' || pg_temp.go(1, 2, 1), 'ok ok', 'the check-in is sent twice');
select is((select count(*) from private.check_ins k where k.user_id = pg_temp.uid(1)) || ', ' || pg_temp.friends(2), '1, Person1 at Copper Pot for 120', 'it is one, and what she said about friends stands');
select pg_temp.leaves(1, 1);
select pg_temp.leaves(1, 1);
select is(pg_temp.mine(1) || ', ' || pg_temp.friends(2), 'nowhere, nobody', 'she leaves, and that is sent twice too');
select is(pg_temp.go(1, 2, 1) || ', ' || pg_temp.mine(1) || ', ' || pg_temp.friends(2), 'ok, nowhere, nobody', 'the first tap arrives once more, late: she is not back');
select is(pg_temp.act(1, format('select public.share_check_in(%L, true, 2)', pg_temp.uid(3001))), '55000 over', 'nor can friends see her by a late yes');
select is(pg_temp.go(1, 2, 2, true), 'ok', 'a new tap is a new check-in');
select pg_temp.leaves(1, 1);
select is(pg_temp.mine(1), 'at Copper Pot yes for 120', 'and a late "I''ve left" of the one before does not end it');

-- A hangout -------------------------------------------------------------------------------------------------------------
select is(pg_temp.short(pg_temp.start(1, 2, 1, 'Corner table')) || ' ' || pg_temp.short(pg_temp.start(1, 2, 1, 'Corner table')), 'ok ok', 'a start sent twice');
select is(pg_temp.do_(2, 'ask_hangout', pg_temp.h(1)) || ' ' || pg_temp.do_(2, 'ask_hangout', pg_temp.h(1)), 'ok ok', 'a request sent twice');
select is(pg_temp.answer(1, pg_temp.h(1), 2) || ' ' || pg_temp.answer(1, pg_temp.h(1), 2), 'ok ok', 'a yes sent twice');
select is((select count(*) from private.hangouts) || ', ' || pg_temp.states(pg_temp.h(1)) || ', ' || pg_temp.chat(pg_temp.h(1)), '1, 2 accepted, 1 2', 'one hangout, one person in it, once in the chat');
select is(pg_temp.told(2), 'Person1 started a hangout: Corner table, now at Copper Pot + You are going to Corner table: It is on now. The place is in the app.', 'and told of each once');

-- A message -------------------------------------------------------------------------------------------------------------
select is(pg_temp.write(1, pg_temp.with_(1, 2), 1, 'Save me a chair') || ' ' || pg_temp.write(2, pg_temp.with_(1, 2), 2, 'Which one') || ' ' || pg_temp.write(1, pg_temp.with_(1, 2), 1, 'Save me a chair'), 'ok ok ok', 'a message is sent again, with an answer in between');
select is(pg_temp.words(2, pg_temp.with_(1, 2)), 'Save me a chair, Which one', 'it is there once, where it was');

-- The counter -----------------------------------------------------------------------------------------------------------
select is(pg_temp.starts(1, '2222'), 'ok', 'a barista starts their shift');
select is(pg_temp.add(1, 7) || ', ' || pg_temp.add(1, 7) || ', ' || pg_temp.wallet(1), 'recorded 1/6 +1, recorded 1/6 +1, 1/6, 1 waiting', 'an Add with no answer is tapped again: the punches are on the card once');
select is(pg_temp.scan(1), 'ok 1/6 +1 again', 'and the next scan of that code says that they are');
create temporary table waits as select pg_temp.drink(1) as id;
select is(pg_temp.gives(1, (select id from waits)) || ', ' || pg_temp.gives(1, (select id from waits)) || ', ' || pg_temp.wallet(1), 'redeemed 1/6, already_redeemed, 1/6, 0 waiting', 'the drink too is given once, whatever her phone has heard');
select is(pg_temp.act(1, format('select public.my_reward_digits(%L, %L)', (select id from waits), (select device from phones where n = 1)))::jsonb ->> 'status', 'none', 'a phone that comes back with the code still open gets no digits for it');

select * from finish();
rollback;
