-- To a friend somebody hid, "Allow friends to see you're here" is "Not now" (20270220100000): friends_at_cafes, which every
-- screen reads, and the hangout that is on now. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir hangouts_world.inc

select pg_temp.verify(n) from generate_series(1, 12) n;
select pg_temp.befriend(1, 2, 3, 4);

-- What friend n gets from everything that could say it, with the check-in shared and not shared, must be the same.
create function pg_temp.answers(n integer) returns text language sql as $$
  select string_agg(q || ' = ' || coalesce(pg_temp.act(n, q), 'null'), E'\n' order by q)
    from unnest(array['select public.friends_at_cafes()', 'select public.my_friends()', 'select public.my_home()', 'select public.my_hangouts()',
      'select public.hangouts_near()', 'select public.my_blocked_people()', format('select public.person_page(%L)', pg_temp.uid(1)),
      format('select public.cafe_reviews(%L)', pg_temp.uid(201)), 'select jsonb_agg(n) from public.notifications n']) q
$$;

select is(pg_temp.act(1, format('select public.hide_person(%L)', pg_temp.uid(2))), '', '1 hides friend 2');
select is(pg_temp.go(1, 1, 1), 'ok', '1 is at a café and has not answered yet');
create temporary table before_yes as select n, pg_temp.answers(n) as a from generate_series(2, 3) n;
select is(pg_temp.short(pg_temp.act(1, format('select public.share_check_in(%L, true, 1)', pg_temp.uid(3001)))), 'ok', 'and says yes');
select is(pg_temp.friends(3), 'Person1 at Paper Lantern for 120', 'a friend sees it');
select is(pg_temp.friends(4), 'Person1 at Paper Lantern for 120', 'and another');
select is(pg_temp.friends(2), 'nobody', 'the friend they hid does not');
select is(pg_temp.answers(2), (select a from before_yes where n = 2), 'and has no answer that is another one than before the yes');
select isnt(pg_temp.answers(3), (select a from before_yes where n = 3), 'the same question to the other friend tells the two apart');

-- For oneself only: it does not work the other way, and nothing is told.
select is(pg_temp.go(2, 2, 2, true), 'ok', 'the friend they hid is at a café too');
select is(pg_temp.friends(1), 'Person2 at Copper Pot for 120', 'the one who hid them sees it as before');
select is(pg_temp.told(2), 'nothing', 'nobody told the one who was hidden');

-- Shown and hidden again, at any moment.
delete from public.hidden_people where user_id = pg_temp.uid(1);
select is(pg_temp.friends(2), 'Person1 at Paper Lantern for 120', 'no longer hidden: there again');
select is(pg_temp.act(1, format('select public.hide_person(%L)', pg_temp.uid(2))), '', 'hidden while they are there');
select is(pg_temp.friends(2), 'nobody', 'and gone at once');

-- A hangout that is on now: not for whom they hid. Somebody who is in it goes on seeing where it is.
select is(pg_temp.short(pg_temp.start(1, 1, 1)), 'ok', '1 starts a hangout there');
select is(pg_temp.friends(3), 'Person1 at Paper Lantern for 120', 'a friend sees that they are there for the hangout');
select is(pg_temp.friends(2), 'nobody', 'the hidden friend does not');
select is(pg_temp.look(2, pg_temp.h(1)), 'nothing', 'nor the hangout');
select is(pg_temp.told(2), 'nothing', 'and is told nothing of it');
select is(pg_temp.let_in(1, pg_temp.h(1), 4), 'ok', '4 comes');
select is(pg_temp.act(1, format('select public.hide_person(%L)', pg_temp.uid(4))), '', 'and is hidden while they are in it');
select is(pg_temp.look(4, pg_temp.h(1)), 'on going youAreGoing at Paper Lantern in Old Town', 'the hangout they are both in stays');
select is(pg_temp.friends(4), pg_temp.friends(3), 'and says no less than to the others, as if the answer had been "Not now"');
select is(pg_temp.act(1, format('select public.share_check_in(%L, false, 2)', pg_temp.uid(3001))) like '{%', true, '"Not now"');
select is(pg_temp.friends(4), pg_temp.friends(3), 'which is the same again');

select * from finish();
rollback;
