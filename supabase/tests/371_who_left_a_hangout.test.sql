-- For the person who started a planned hangout that has begun, somebody with a block between them reads as somebody who left
-- (20270220110000). Two hangouts that are the same but for the names: from the first one goes with a block, from the second
-- one leaves. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir hangouts_world.inc

select pg_temp.verify(n) from generate_series(1, 20) n;
select is(pg_temp.plan(1, 1) || pg_temp.plan(2, 1), 'okok', 'two hangouts');
select is(pg_temp.let_in(1, pg_temp.p(1), 3, 5, 7) || pg_temp.let_in(2, pg_temp.p(2), 4, 6, 8), 'okok', 'three people come to each');
create temporary table two as select 1 as starter, pg_temp.p(1) as h union all select 2, pg_temp.p(2);

-- What the starter reads, with the names and ids of the first hangout as those of the second.
create function pg_temp.reads(p_starter integer) returns text language plpgsql as $$
declare
  v_hangout uuid := (select t.h from two t where t.starter = p_starter);
  r text;
  n integer;
begin
  r := concat_ws(E'\n', pg_temp.act(p_starter, format('select public.hangout_page(%L)', v_hangout)),
    pg_temp.act(p_starter, format('select public.hangout_requests(%L)', v_hangout)), pg_temp.act(p_starter, 'select public.my_hangouts()'));
  foreach n in array array[1, 3, 5, 7] loop
    r := replace(replace(r, pg_temp.uid(n)::text, pg_temp.uid(n + 1)::text), 'Person' || n, 'Person' || (n + 1));
  end loop;
  r := regexp_replace(regexp_replace(r, '"initials": "[^"]*"', '"initials"', 'g'), '"picture": "[^"]*"', '"picture"', 'g');
  return replace(replace(r, (select t.h::text from two t where t.starter = 1), 'the hangout'), (select t.h::text from two t where t.starter = 2), 'the hangout');
end $$;
-- The chat is another one for each.
create function pg_temp.same(p_what text) returns text language sql as $$
  select is(regexp_replace(pg_temp.reads(1), '"chat_id": "[^"]*"', '', 'g'), regexp_replace(pg_temp.reads(2), '"chat_id": "[^"]*"', '', 'g'), p_what)
$$;
create function pg_temp.coming(n integer, p_hangout uuid) returns text language sql as $$
  select concat_ws(' ', (select string_agg(g ->> 'name', ', ' order by g ->> 'name') from jsonb_array_elements(p -> 'guests') g), 'of', p ->> 'going')
    from pg_temp.page(n, p_hangout) p
$$;
select pg_temp.later(interval '25 hours');
select is(pg_temp.page(1, pg_temp.p(1)) ->> 'status', 'on', 'both have begun');
select pg_temp.same('and are the same to their starters');
select is(pg_temp.coming(1, pg_temp.p(1)), 'Person3, Person5, Person7 of 3', 'three are going');

-- A guest blocks the starter; a guest leaves.
select is(pg_temp.act(3, format('select public.block_person(%L)', pg_temp.uid(1))), '', '3 blocks the starter');
select is(pg_temp.do_(4, 'leave_hangout', pg_temp.p(2)), 'ok', '4 leaves');
select is(pg_temp.coming(1, pg_temp.p(1)), 'Person5, Person7 of 2', 'the starter does not find 3 any more, and not in the count');
select pg_temp.same('which is what the other starter reads');
select is(pg_temp.coming(5, pg_temp.p(1)), 'Person3, Person7 of 3', 'for another guest nothing changed');
select is(pg_temp.states(pg_temp.p(1)), '3 accepted, 5 accepted, 7 accepted', 'and 3 is still in it');

-- The starter blocks a guest; a guest leaves.
select is(pg_temp.act(1, format('select public.block_person(%L)', pg_temp.uid(5))), '', 'the starter blocks 5');
select is(pg_temp.do_(6, 'leave_hangout', pg_temp.p(2)), 'ok', '6 leaves');
select is(pg_temp.coming(1, pg_temp.p(1)), 'Person7 of 1', 'one is left for the starter');
select pg_temp.same('as for the other starter');
select is(pg_temp.coming(7, pg_temp.p(1)), 'Person3, Person5 of 3', 'and three for the last guest');

-- Taking them out answers as for somebody who left.
create function pg_temp.remove(p_starter integer, n integer) returns text language sql as $$
  select pg_temp.short(pg_temp.act(p_starter, format('select public.remove_from_hangout(%L, %L)', pg_temp.p(p_starter), pg_temp.uid(n))))
$$;
select is(pg_temp.remove(1, 3) || pg_temp.remove(1, 5), pg_temp.remove(2, 4) || pg_temp.remove(2, 6), 'to remove them is the same');
select is(pg_temp.states(pg_temp.p(1)), '3 accepted, 5 accepted, 7 accepted', 'and does nothing');

-- A day later both are over.
select pg_temp.later(interval '25 hours');
select is(pg_temp.page(1, pg_temp.p(1)) ->> 'status', 'over', 'both are over');
select pg_temp.same('and still the same');
select is(pg_temp.remove(1, 3), pg_temp.remove(2, 4), 'also to remove them');
select is(pg_temp.remove(1, 7), pg_temp.remove(2, 8), 'who did not block cannot be removed any more, there and here');

-- Whom somebody hid stays: hiding takes nobody out.
select is(pg_temp.act(7, format('select public.hide_person(%L)', pg_temp.uid(1))), '', '7 hides the starter');
select is(pg_temp.coming(1, pg_temp.p(1)), 'Person7 of 1', 'and is still there');

-- A cancelled one keeps its names too.
select is(pg_temp.plan(11, 1) || pg_temp.let_in(11, pg_temp.p(11), 12, 13), 'okok', 'a third hangout');
select is(pg_temp.do_(11, 'cancel_hangout', pg_temp.p(11)), 'ok', 'is cancelled');
select is(pg_temp.coming(11, pg_temp.p(11)), 'Person12, Person13 of 2', 'with who was coming');
select is(pg_temp.act(12, format('select public.block_person(%L)', pg_temp.uid(11))), '', '12 blocks its starter');
select is(pg_temp.coming(11, pg_temp.p(11)), 'Person13 of 1', 'and is gone from it');

select * from finish();
rollback;
