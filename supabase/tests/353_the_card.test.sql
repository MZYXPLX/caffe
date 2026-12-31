-- A punch card from its first punch to the drink through the server's functions, and what of it can go to a friend
-- (e2e/flows/53-the-card.yaml taps it). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir journeys_world.inc
select pg_temp.befriend(3, 2);
create function pg_temp.can_share() returns text language sql as $$
  select concat_ws(' ', o ->> 'can_share', (select string_agg((a ->> 'punches') || case when a -> 'loses' = '[]' then '' else ' with the drink' end, ', ') from jsonb_array_elements(o -> 'after') a))
    from (select pg_temp.act(3, format('select public.share_options(%L)', pg_temp.visit(3)))::jsonb as o) x
$$;
create function pg_temp.shares(punches integer, k integer) returns text language sql as $$
  select case when r like '{%' then 'ok' || case when (r::jsonb ->> 'repeat')::boolean then ' again' else '' end else r end
    from (select pg_temp.act(3, format('select public.share_punches(%L, %L, ''{}'', %L)', pg_temp.visit(3),
            jsonb_build_array(jsonb_build_object('person_id', pg_temp.uid(2), 'punches', punches)), pg_temp.uid(8000 + k))) as r) x
$$;

select is(pg_temp.starts(1, '2222'), 'ok', 'a barista starts their shift');
select is(pg_temp.wallet(3), 'no card, 0 waiting', 'she has no card here');
select is(pg_temp.add(3, 2) || ', ' || pg_temp.wallet(3), 'recorded 2/6, 2/6, 0 waiting', 'the first order starts one');
select pg_temp.next_code();
select is(pg_temp.add(3, 2) || ', ' || pg_temp.wallet(3), 'recorded 4/6, 4/6, 0 waiting', 'the second goes on it');
select pg_temp.next_code();
select is(pg_temp.add(3, 3) || ', ' || pg_temp.wallet(3), 'recorded 1/6 +1, 1/6, 1 waiting', 'the third fills it, with one punch on a new card');
select is(pg_temp.can_share(), '3 1, 2 with the drink, 3 with the drink', 'she keeps the drink for later: the order can be shared, and past the first punch it takes the drink along');
select is(pg_temp.shares(2, 1), '55000 changed', 'which the app has to say to her first');
select is(pg_temp.gives(3, pg_temp.drink(3)) || ', ' || pg_temp.wallet(3), 'redeemed 1/6, 1/6, 0 waiting', 'she gets the drink');
select is(pg_temp.can_share(), '1 1', 'the punches that paid for it are spent: one is left to share');
select is(pg_temp.shares(1, 2) || ', ' || pg_temp.shares(1, 2), 'ok, ok again', 'it goes to a friend, once, also when the phone sends it again');
select is(pg_temp.wallet(3) || ' | ' || pg_temp.wallet(2), '0, 0 waiting | 1/6, 0 waiting', 'hers is empty and the friend''s has begun');
select is(pg_temp.told(2), 'Person3 sent you 1 punch at Copper Pot: 5 more for your reward.', 'and the friend is told');
select is(pg_temp.undo(3) || ', ' || pg_temp.wallet(3) || ' | ' || pg_temp.wallet(2), 'reward_used, 0, 0 waiting | 1/6, 0 waiting', 'the counter cannot undo an order whose drink is gone, so nobody loses anything');

select * from finish();
rollback;
