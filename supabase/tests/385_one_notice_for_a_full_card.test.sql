-- One scan is one notice, also when it fills a card or two: it says how many punches, where, and what is ready. The same for
-- punches from a friend. What is taken back takes its notice along. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir journeys_world.inc
select pg_temp.verify(n) from generate_series(1, 5) n;
select pg_temp.befriend(1, 2, 3);
update public.devices d set push_token = 'ExponentPushToken[' || left(d.id::text, 20) || ']' where d.user_id in (select pg_temp.uid(n) from generate_series(1, 5) n);
-- "kind > page": what is in the list since the last look, with what a tap opens; and what waits to be sent.
create function pg_temp.opens(n integer) returns text language sql as $$
  select coalesce(string_agg(x.kind || ' > ' || (x.target ->> 'screen') || case when x.target ? 'rewardId' then ' of that reward' else '' end, ', ' order by x.id), 'nothing')
    from public.notifications x where x.user_id = pg_temp.uid(n)
$$;
create function pg_temp.pushes(n integer) returns text language sql as $$
  select coalesce(string_agg(o.title || ': ' || o.body, ' + ' order by o.id), 'nothing') from private.push_outbox o where o.user_id = pg_temp.uid(n) and o.status = 'waiting'
$$;
create function pg_temp.gives_away(n integer, who integer, punches integer, k integer, loses uuid[] default '{}') returns text language sql as $$
  select case when r like '{%' then 'ok' else r end from (select pg_temp.act(n, format('select public.share_punches(%L, %L, %L, %L)', pg_temp.visit(n),
    jsonb_build_array(jsonb_build_object('person_id', pg_temp.uid(who), 'punches', punches)), loses, pg_temp.uid(8000 + k))) as r) x
$$;

-- A scan --------------------------------------------------------------------------------------------------------------
select is(pg_temp.starts(1, '2222'), 'ok', 'a barista starts their shift');
select is(pg_temp.add(1, 4) || ' | ' || pg_temp.told(1), 'recorded 4/6 | 4 punches at Copper Pot: 2 more for your reward.', 'punches on a card that is not full, as before');
select pg_temp.next_code();
select is(pg_temp.add(1, 2) || ' | ' || pg_temp.told(1), 'recorded 0/6 +1 | Your reward is ready at Copper Pot: 2 punches filled your card. One free drink. Get it at the counter.', 'the order that fills it is one notice');
select is(pg_temp.opens(1), 'punches > card, reward_ready > reward of that reward', 'which opens the free drink');
select is(pg_temp.pushes(1), '4 punches at Copper Pot: 2 more for your reward. + Your reward is ready at Copper Pot: 2 punches filled your card. One free drink. Get it at the counter.', 'and one push');
select pg_temp.next_code();
select is(pg_temp.add(1, 13) || ' | ' || pg_temp.told(1), 'recorded 1/6 +3 | Your 2 rewards are ready at Copper Pot: 13 punches filled your card twice. One free drink each. Get them at the counter.', 'an order that fills it twice is one notice too');
select is(pg_temp.opens(1), 'punches > card, reward_ready > reward of that reward, reward_ready > reward', 'which names none of the two');
select is(pg_temp.undo(1) || ' | ' || pg_temp.told(1), 'undone 0/6 +1 | A visit was undone at Copper Pot: 13 punches from that visit were taken off. Your rewards went with it.', 'the barista takes it back');
select is(pg_temp.opens(1), 'punches > card, reward_ready > reward of that reward, visit_undone > card', 'and its notice is gone, the one before stays');
select pg_temp.next_code();
select is(pg_temp.add(1, 18) || ' | ' || pg_temp.told(1), 'recorded 0/6 +4 | Your 3 rewards are ready at Copper Pot: 18 punches filled your card 3 times. One free drink each. Get them at the counter.', 'and three times');

select is((select pg_temp.gives(1, r.id) from public.rewards r where r.visit_id = pg_temp.visit(1) order by r.id desc limit 1), 'redeemed 0/6 +3', 'one of the three is given at once');
select ok(pg_temp.pushes(1) not like '%Your 3 rewards%', 'so three are not ready any more, and that push is not sent');

-- The switches ----------------------------------------------------------------------------------------------------------
-- It stands for a push about punches and for one about a reward: either switch lets it through.
create function pg_temp.switches(n integer, punches boolean, rewards boolean) returns text language sql as $$
  select concat(pg_temp.act(n, format('select public.set_notice_switch(''punches'', %L)', punches)), pg_temp.act(n, format('select public.set_notice_switch(''rewards'', %L)', rewards)))
$$;
create function pg_temp.fills(n integer) returns text language sql as $$
  select case when pg_temp.add(n, 6) like 'recorded 0/6%' then pg_temp.told(n) end
$$;
select pg_temp.switches(4, true, false);
select is(pg_temp.fills(4), 'Your reward is ready at Copper Pot: 6 punches filled your card. One free drink. Get it at the counter.', 'only punches are on: it is in the list');
select is(pg_temp.pushes(4), 'Your reward is ready at Copper Pot: 6 punches filled your card. One free drink. Get it at the counter.', 'and the push comes');
select pg_temp.next_code();
select pg_temp.switches(4, false, true);
select pg_temp.fills(4);
select is((select count(*) from private.push_outbox o where o.user_id = pg_temp.uid(4)), 2::bigint, 'only rewards are on: it comes too');
select pg_temp.next_code();
select pg_temp.switches(4, false, false);
select is(pg_temp.fills(4), 'Your reward is ready at Copper Pot: 6 punches filled your card. One free drink. Get it at the counter.', 'both are off: it is in the list');
select is((select count(*) from private.push_outbox o where o.user_id = pg_temp.uid(4)), 2::bigint, 'and no push comes');
select is((select string_agg(distinct private.push_refusal(o.user_id, o.kind, o.about_id), ', ') from private.push_outbox o where o.user_id = pg_temp.uid(4)), 'switched off', 'nor one that was waiting');
select pg_temp.next_code();
select pg_temp.switches(4, true, false);
select is(private.push_refusal(pg_temp.uid(4), 'reward_ending', null) || ', ' || private.push_refusal(pg_temp.uid(4), 'reward_used', null), 'switched off, switched off', 'the other pushes about rewards keep to their own switch');

-- From a friend -------------------------------------------------------------------------------------------------------
select pg_temp.next_code();
select is(pg_temp.add(2, 5) || ', ' || pg_temp.told(2), 'recorded 5/6, 5 punches at Copper Pot: 1 more for your reward.', 'a friend has five');
select pg_temp.next_code();
select is(pg_temp.add(3, 5) || ', ' || pg_temp.told(3), 'recorded 5/6, 5 punches at Copper Pot: 1 more for your reward.', 'so has another');
select pg_temp.next_code();
select pg_temp.befriend(2, 3);
select is(pg_temp.add(5, 1) || ', ' || pg_temp.told(5), 'recorded 1/6, 1 punch at Copper Pot: 5 more for your reward.', 'one punch is one punch');
select is(pg_temp.gives_away(3, 2, 1, 1) || ' | ' || pg_temp.told(2), 'ok | Person3 sent you 1 punch at Copper Pot: Your card is full. Your reward is ready. Get it at the counter.', 'a punch from a friend that fills the card is one notice, with the friend in it');
select is(pg_temp.opens(2), 'punches > card, reward_ready > reward of that reward', 'and opens the free drink');
select is(pg_temp.pushes(2), '5 punches at Copper Pot: 1 more for your reward. + Person3 sent you 1 punch at Copper Pot: Your card is full. Your reward is ready. Get it at the counter.', 'one push');
select pg_temp.act(2, format('select public.remove_friend(%L)', pg_temp.uid(3)));
select is((select title from public.notifications where user_id = pg_temp.uid(2) and source_key like 'share:%'), 'A friend sent you 1 punch at Copper Pot', 'who is "A friend" once they are none');
select is(pg_temp.gives(2, pg_temp.drink(2)) || ' | ' || pg_temp.pushes(2), 'redeemed 0/6 | 5 punches at Copper Pot: 1 more for your reward. + You used your reward at Copper Pot: One free drink. Your card is at 0 of 6.', 'the drink is given while its push waits: that push is not sent');

select * from finish();
rollback;
