-- Starting, ending, asking, accepting and leaving the café at the same moment, from several phones. One session cannot test a
-- lock, so three more are opened with dblink, as in 129 and 217. What they write is really written, and is cleared away at the
-- start and at the end. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
create extension if not exists dblink with schema extensions;
select dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres password=postgres',
                                host(inet_server_addr()), inet_server_port(), current_database()))
  from unnest(array['a', 'b', 'c']) c;
select dblink_exec(c, $do$
  create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
    select ('b2440000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
  $$;
  create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
  declare
    r text;
    v_state text;
    v_detail text;
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
    begin
      execute q into r;
    exception when others then
      get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
      return btrim(v_state || ' ' || case when v_state ~ '^(CF|P0|22|42|55)' then coalesce(v_detail, '') else sqlerrm end);
    end;
    return 'ok';
  end $$;
  -- Person n is at café c, with the number i; leaves; starts with it; the last one they started.
  create function pg_temp.go(n integer, c integer, i integer) returns text language sql as $$
    select pg_temp.act(n, format('select public.check_in(%L, %L, true)', pg_temp.uid(200 + c), pg_temp.uid(3000 + i)))
  $$;
  create function pg_temp.leave(n integer) returns text language sql as $$ select pg_temp.act(n, 'select public.leave_cafe()') $$;
  create function pg_temp.start(n integer, i integer, k integer) returns text language sql as $$
    select pg_temp.act(n, format('select public.start_hangout_now(%L, %L, ''Race'', 2, false)', pg_temp.uid(4000 + k), pg_temp.uid(3000 + i)))
  $$;
  create function pg_temp.h(n integer) returns uuid language sql as $$
    select h.id from private.hangouts h where h.starter_id = pg_temp.uid(n) order by h.starts_at desc limit 1
  $$;
  create function pg_temp.call(n integer, what text, starter integer) returns text language sql as $$
    select pg_temp.act(n, format('select public.%I(%L)', what, pg_temp.h(starter)))
  $$;
  create function pg_temp.accept(starter integer, n integer) returns text language sql as $$
    select pg_temp.act(starter, format('select public.answer_hangout_request(%L, %L, true)', pg_temp.h(starter), pg_temp.uid(n)))
  $$;
  create function pg_temp.how(n integer) returns text language sql as $$
    select concat_ws(', ', case when private.hangout_is_now(h) then 'on' else 'over' end,
             (select string_agg(ltrim(right(p.user_id::text, 4), '0') || ' ' || p.state, ', ' order by p.user_id) from private.hangout_people p where p.hangout_id = h.id))
      from private.hangouts h where h.id = pg_temp.h(n)
  $$;
  create temporary table seen (what text, answer text);
$do$) from unnest(array['a', 'b', 'c']) c;
create function pg_temp.clear() returns text language sql as $$
  select dblink_exec('a', $do$
    begin;
    delete from private.chats c using private.hangouts h where h.id = c.hangout_id and h.starter_id::text like 'b2440000%';
    delete from private.hangouts where starter_id::text like 'b2440000%';
    delete from auth.users where id::text like 'b2440000%';
    delete from private.verification_deletions where path like 'b2440000%';
    delete from public.cafes where id::text like 'b2440000%';
    delete from public.brands where id::text like 'b2440000%';
    commit;
  $do$)
$$;
select pg_temp.clear();
-- 1 and 2 are friends. 20 is the team.
select dblink_exec('a', $do$
  begin;
  insert into auth.users (id, phone) select pg_temp.uid(n), '92301244' || lpad(n::text, 4, '0') from generate_series(1, 20) n;
  update public.users set display_name = 'Racer' || ltrim(right(id::text, 4), '0') where id::text like 'b2440000%';
  insert into private.meeting_terms_acceptances (user_id, version, adult) select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 20) n;
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
  select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', false, 5, now(), false, now() from generate_series(1, 20) n;
  insert into private.friends (person_a, person_b) values (pg_temp.uid(1), pg_temp.uid(2));
  insert into public.admins (user_id) values (pg_temp.uid(20));
  insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(101), 'Race Brand', 6, 'One free drink');
  insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
  select true, pg_temp.uid(200 + n), pg_temp.uid(101), 'Lock Room ' || n, extensions.st_point(21, 21 + n * 0.001, 4326)::extensions.geography, 'Race Area', 'Raceville', 'live' from generate_series(1, 2) n;
  commit;
$do$);
create function pg_temp.ask(q text) returns text language sql as $$ select r from dblink('a', 'select ' || q) x(r text) $$;
-- "waited" when the second could not go on before the first was done, then what each of them got.
create function pg_temp.race(first text, second text) returns text language plpgsql as $$
declare
  v_first text;
  v_second text;
  v_waits boolean := false;
begin
  perform dblink_exec('a', 'begin');
  select r into v_first from dblink('a', 'select ' || first) x(r text);
  perform dblink_send_query('b', 'select ' || second);
  for i in 1..50 loop
    perform pg_sleep(0.1);
    v_waits := exists (select 1 from pg_locks l where l.locktype in ('transactionid', 'tuple') and not l.granted);
    exit when v_waits or dblink_is_busy('b') = 0;
  end loop;
  perform dblink_exec('a', 'commit');
  select r into v_second from dblink_get_result('b') x(r text);
  perform * from dblink_get_result('b') x(r text);
  return concat_ws(' | ', case when v_waits then 'waited' else 'did not wait' end, v_first, v_second);
end $$;

-- Starting ------------------------------------------------------------------------------------------
select is(pg_temp.ask('pg_temp.go(1, 1, 1) || '' '' || pg_temp.go(2, 1, 1)'), 'ok ok', 'two friends are at a café');
select is(pg_temp.race('pg_temp.start(1, 1, 1)', 'pg_temp.start(2, 1, 1)'), 'did not wait | ok | ok', 'both start one at once: each tells the other, and neither waits');
select is(pg_temp.ask('(select string_agg(n.title, '', '' order by n.title) from public.notifications n where n.kind = ''friend_hangout'' and n.user_id in (pg_temp.uid(1), pg_temp.uid(2)))'), 'Racer1 started a hangout, Racer2 started a hangout', 'both were told');
select is(pg_temp.ask('pg_temp.go(3, 1, 2)'), 'ok', '3 is there too');
select is(pg_temp.race('pg_temp.start(3, 2, 2)', 'pg_temp.start(3, 2, 2)'), 'waited | ok | ok', 'the same call twice at once');
select is(pg_temp.ask('(select count(*)::text from private.hangouts h where h.starter_id = pg_temp.uid(3))'), '1', 'is one hangout');
select is(pg_temp.ask('pg_temp.go(4, 1, 3)'), 'ok', '4 has two phones');
select is(pg_temp.race('pg_temp.start(4, 3, 3)', 'pg_temp.start(4, 3, 4)'), 'waited | ok | CF187 hangout_on', 'which start one each: one is on');
select is(pg_temp.ask('pg_temp.go(5, 1, 5)'), 'ok', '5 too');
select is(pg_temp.race('pg_temp.leave(5)', 'pg_temp.start(5, 5, 5)'), 'waited | ok | CF188 not_here', 'one leaves the café and the other starts: too late');
select is(pg_temp.ask('pg_temp.go(5, 1, 6)'), 'ok', '5 is back');
select is(pg_temp.race('pg_temp.start(5, 6, 6)', 'pg_temp.leave(5)') || ', ' || pg_temp.ask('pg_temp.how(5)'), 'waited | ok | ok, over', 'the other way round: it starts and is over');

-- The last place ------------------------------------------------------------------------------------
select is(pg_temp.ask('(select string_agg(pg_temp.call(n, ''ask_hangout'', 1), '' '') from generate_series(6, 11) n)'), 'ok ok ok ok ok ok', 'six ask 1, who has two places');
select is(pg_temp.ask('pg_temp.accept(1, 6)'), 'ok', 'one is in');
select is(pg_temp.race('pg_temp.accept(1, 7)', 'pg_temp.accept(1, 8)'), 'waited | ok | CF181 full', 'two accepted at once for the last place: one is in');
select is(pg_temp.race('pg_temp.call(6, ''leave_hangout'', 1)', 'pg_temp.accept(1, 8)'), 'waited | ok | ok', 'a place given up at that moment can be taken');
select is(pg_temp.race('pg_temp.call(9, ''withdraw_hangout_request'', 1)', 'pg_temp.accept(1, 9)'), 'waited | ok | P0002 not_found', 'withdrawn at the moment of the answer: not in');

-- The end ---------------------------------------------------------------------------------------------
select is(pg_temp.ask('pg_temp.call(8, ''leave_hangout'', 1)'), 'ok', 'a place is free');
select is(pg_temp.race('pg_temp.accept(1, 10)', 'pg_temp.leave(1)'), 'waited | ok | ok', 'accepted while the starter leaves the café');
select is(pg_temp.ask('pg_temp.how(1)'), 'over, 6 left, 7 accepted, 8 left, 9 withdrawn, 10 accepted, 11 lapsed', 'in, and then it is over');
select is(pg_temp.ask('(select string_agg(n.title, '', '' order by n.id) from public.notifications n where n.user_id = pg_temp.uid(10) and n.kind = ''hangout'')'), 'You are going to Race, The hangout has ended', 'and both are told');
select is(pg_temp.ask('pg_temp.go(1, 1, 11) || '' '' || pg_temp.start(1, 11, 11) || '' '' || pg_temp.call(6, ''ask_hangout'', 1)'), 'ok ok ok', 'another one');
select is(pg_temp.race('pg_temp.leave(1)', 'pg_temp.accept(1, 6)'), 'waited | ok | CF183 over', 'the other way round: not in');
select is(pg_temp.ask('pg_temp.go(1, 1, 12) || '' '' || pg_temp.start(1, 12, 12)'), 'ok ok', 'another one');
select is(pg_temp.race('pg_temp.go(1, 2, 13)', 'pg_temp.call(6, ''ask_hangout'', 1)'), 'waited | ok | P0002 not_found', 'asked while the starter goes to another café: too late');
select is(pg_temp.ask('pg_temp.start(1, 13, 13)'), 'ok', 'another one, there');
select is(pg_temp.race('pg_temp.call(6, ''ask_hangout'', 1)', 'pg_temp.go(1, 1, 14)') || ', ' || pg_temp.ask('pg_temp.how(1)'), 'waited | ok | ok, over, 6 lapsed', 'asked just before: told that it is over');
select is(pg_temp.ask('(select n.title from public.notifications n where n.user_id = pg_temp.uid(6) and n.kind = ''hangout'' order by n.id desc limit 1)'), 'The hangout has ended', 'as everybody who waits');
select is(pg_temp.race('pg_temp.leave(2)', 'pg_temp.act(20, format(''select public.team_end_hangout(%L, ''''Example'''')'', pg_temp.h(2)))'), 'waited | ok | 55000 over', 'the team ends one that its starter is ending');
select is(pg_temp.race('pg_temp.act(20, format(''select public.team_end_hangout(%L, ''''Example'''')'', pg_temp.h(3)))', 'pg_temp.leave(3)') || ', ' || pg_temp.ask('pg_temp.how(3)'), 'waited | ok | ok, over', 'and the other way round');
select is(pg_temp.ask('pg_temp.call(12, ''ask_hangout'', 4) || '' '' || pg_temp.call(13, ''ask_hangout'', 4)'), 'ok ok', 'two ask 4');
select is(pg_temp.race('pg_temp.act(12, format(''select public.block_person(%L)'', pg_temp.uid(4)))', 'pg_temp.accept(4, 12)'), 'waited | ok | P0002 not_found', 'who blocks at the moment of the answer is not in');
select is(pg_temp.race('pg_temp.accept(4, 13)', 'pg_temp.act(13, format(''select public.block_person(%L)'', pg_temp.uid(4)))') || ', ' || pg_temp.ask('pg_temp.how(4)'), 'waited | ok | ok, on, 12 lapsed, 13 left', 'nor who blocks just after it');

-- Everything at once -----------------------------------------------------------------------------------
-- Two friends who start and leave again and again, one of them with two phones, while others ask, are accepted, leave and
-- block. Each call is its own transaction, in no set order: two that waited for each other would end with 40P01.
select dblink_send_query(s.c, format($do$
  do $loop$
  declare
    v_step text;
    v_answer text;
  begin
    for i in 1..30 loop
      delete from private.chat_counts k where k.user_id in (select pg_temp.uid(n) from unnest(%1$L::integer[]) n);
      commit;
      delete from private.check_ins k where k.user_id in (select pg_temp.uid(n) from unnest(%1$L::integer[]) n) and k.left_at is not null;
      commit;
      foreach v_step in array %2$L::text[] loop
        execute 'select ' || replace(v_step, '#', (%3$s + i)::text) into v_answer;
        commit;
        insert into seen values (v_step, v_answer);
        commit;
      end loop;
    end loop;
  end $loop$
$do$, s.people, s.steps, s.from_number))
  from (values
    ('a', '{1}', array['pg_temp.go(1, 1, #)', 'pg_temp.start(1, #, #)', 'pg_temp.accept(1, 14)', 'pg_temp.accept(1, 2)', 'pg_temp.accept(1, 15)', 'pg_temp.leave(1)'], 1000),
    ('b', '{2,14}', array['pg_temp.go(2, 1, #)', 'pg_temp.start(2, #, #)', 'pg_temp.call(2, ''ask_hangout'', 1)', 'pg_temp.call(14, ''ask_hangout'', 1)', 'pg_temp.accept(2, 15)', 'pg_temp.call(14, ''leave_hangout'', 1)', 'pg_temp.leave(2)'], 2000),
    ('c', '{15}', array['pg_temp.call(15, ''ask_hangout'', 1)', 'pg_temp.call(15, ''ask_hangout'', 2)', 'pg_temp.act(15, format(''select public.block_person(%L)'', pg_temp.uid(1)))', 'pg_temp.go(1, 2, #)',
      'pg_temp.act(15, format(''select public.unblock_person(%L)'', pg_temp.uid(1)))', 'pg_temp.call(15, ''leave_hangout'', 2)'], 3000)
  ) s(c, people, steps, from_number);
create function pg_temp.done() returns text language plpgsql as $$
begin
  for i in 1..900 loop
    if (select bool_and(dblink_is_busy(c) = 0) from unnest(array['a', 'b', 'c']) c) then
      return 'done';
    end if;
    perform pg_sleep(0.1);
  end loop;
  return 'still running';
end $$;
select is(pg_temp.done(), 'done', 'all three come to an end');
select lives_ok(format('select * from dblink_get_result(%L) x(r text)', c), 'without an error in ' || c) from unnest(array['a', 'b', 'c']) c;
select count(*) from unnest(array['a', 'b', 'c']) c, dblink_get_result(c) x(r text);
create temporary table seen as select c, x.what, x.answer from unnest(array['a', 'b', 'c']) c, dblink(c, 'select what, answer from seen') x(what text, answer text);
select is((select string_agg(distinct s.what || ': ' || s.answer, E'\n') from seen s where s.answer !~ '^(ok|CF18[1-8] .*|CF220 .*|P0002 not_found)$'), null, 'no two of them waited for each other, and every refusal is one that people can read');
select cmp_ok((select count(*) from seen s where s.answer = 'ok'), '>', 200::bigint, 'and most of it was done');
select diag((select string_agg(concat_ws(' ', x.answer, x.n), ', ' order by x.n desc) from (select s.answer, count(*) as n from seen s group by 1) x));

select pg_temp.clear();
select dblink_disconnect(c) from unnest(array['a', 'b', 'c']) c;
select * from finish();
rollback;
