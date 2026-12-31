-- Posting and moving at the same moment, from two phones, and beside the café, the team and the job. One session cannot test a
-- lock, so two more are opened with dblink, as in 176 and 244. What they write is really written, and is cleared away at the
-- start and at the end. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
create extension if not exists dblink with schema extensions;
select dblink_connect(c, format('host=%s port=%s dbname=%s user=postgres password=postgres',
                                host(inet_server_addr()), inet_server_port(), current_database()))
  from unnest(array['a', 'b']) c;
select dblink_exec(c, $do$
  create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
    select ('b2540000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
    return coalesce(r, 'null');
  end $$;
  -- Host n of community c posts from form f at café k: how many events, and whether they are live.
  create function pg_temp.post(n integer, c integer, f integer, k integer, p_repeat text default 'none') returns text language sql as $$
    select pg_temp.act(n, format('select concat_ws('' '', case when (r ->> ''live'')::boolean then ''live'' else ''asked'' end, jsonb_array_length(r -> ''event_ids''))
      from public.post_event(%L, %L, %L, ''Race'', now() + interval ''5 days'', now() + interval ''5 days 2 hours'', 10, p_repeat => %L) r',
      pg_temp.uid(5000 + f), pg_temp.uid(400 + c), pg_temp.uid(200 + k), p_repeat))
  $$;
  create function pg_temp.move(n integer, f integer, k integer) returns text language sql as $$
    select pg_temp.act(n, format('select case when (r ->> ''requested'')::boolean then ''asked'' else ''done'' end from public.change_event(%L, p_cafe_id => %L) r', pg_temp.uid(5000 + f), pg_temp.uid(200 + k)))
  $$;
  create function pg_temp.answer(f integer, yes boolean) returns text language sql as $$
    select pg_temp.act(20, format('select public.owner_answer_event(%L, %L) ->> ''state''', pg_temp.uid(5000 + f), yes))
  $$;
  create function pg_temp.card(k integer) returns text language sql as $$
    select pg_temp.act(30, format('select public.team_give_card(array[%L::uuid], %L) ->> ''cafes''', pg_temp.uid(200 + k), pg_temp.uid(101)))
  $$;
  create function pg_temp.how(f integer) returns text language sql as $$
    select format('%s, %s at %s, requests: %s', private.event_state(e), case when e.asked then 'asked' else 'posted' end, right(e.cafe_id::text, 1),
                  coalesce((select string_agg(q.kind || ' ' || q.status, ', ' order by q.id) from public.event_requests q where q.event_id = e.id), 'none'))
      from public.events e where e.id = pg_temp.uid(5000 + f)
  $$;
$do$) from unnest(array['a', 'b']) c;
create function pg_temp.clear() returns text language sql as $$
  select dblink_exec('a', $do$
    begin;
    delete from public.events where community_id::text like 'b2540000%';
    delete from public.communities where id::text like 'b2540000%';
    delete from auth.users where id::text like 'b2540000%';
    delete from public.cafes where id::text like 'b2540000%';
    delete from public.brands where id::text like 'b2540000%';
    commit;
  $do$)
$$;
select pg_temp.clear();
-- 1 and 2 run community 1, 3 runs community 2, 20 owns café 1, 30 is the team. Café 1 has a card, 2 to 5 have none.
select dblink_exec('a', $do$
  begin;
  insert into auth.users (id, phone) select pg_temp.uid(n), '92301254' || lpad(n::text, 4, '0') from generate_series(1, 30) n;
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
  select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', false, 5, now(), false, now() from generate_series(1, 30) n;
  insert into public.admins (user_id) values (pg_temp.uid(30));
  insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(101), 'Race Brand', 6, 'One free drink');
  insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
  select n = 1, pg_temp.uid(200 + n), case n when 1 then pg_temp.uid(101) end, 'Race Room ' || n, extensions.st_point(22, 22 + n * 0.001, 4326)::extensions.geography, 'Race Area', 'Raceville', 'live' from generate_series(1, 5) n;
  insert into public.cafe_staff (cafe_id, display_name, role, user_id) values (pg_temp.uid(201), 'Race Owner', 'owner', pg_temp.uid(20));
  insert into public.communities (id, name, slug, kind, tag, area, often)
  select pg_temp.uid(400 + n), 'Race Crew ' || n, 'race-crew-254-' || n, 'Book circle', 'Books', 'Race Area', 'Weekly' from generate_series(1, 2) n;
  insert into public.community_roles (community_id, user_id, role, display_name) values
    (pg_temp.uid(401), pg_temp.uid(1), 'organiser', 'One'), (pg_temp.uid(401), pg_temp.uid(2), 'co-host', 'Two'), (pg_temp.uid(402), pg_temp.uid(3), 'organiser', 'Three');
  insert into public.community_members (community_id, user_id) values (pg_temp.uid(401), pg_temp.uid(10));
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
create function pg_temp.told(who integer, k text) returns text language sql as $$
  select pg_temp.ask(format('(select count(*)::text from public.notifications n where n.user_id = pg_temp.uid(%s) and split_part(n.source_key, '':'', 1) = %L)', who, k))
$$;

-- The same form twice -------------------------------------------------------------------------------------------
select is(pg_temp.race('pg_temp.post(1, 1, 1, 2)', 'pg_temp.post(1, 1, 1, 2)'), 'waited | live 1 | live 1', 'one form, sent twice at once: the second gets the answer of the first');
select is(pg_temp.race('pg_temp.post(1, 1, 2, 2, ''weekly'')', 'pg_temp.post(2, 1, 2, 2, ''weekly'')'), 'waited | live 4 | live 4', 'a run too, also from the co-host''s phone');
select is(pg_temp.race('pg_temp.post(1, 1, 3, 1)', 'pg_temp.post(1, 1, 3, 1)'), 'waited | asked 1 | asked 1', 'and at a café with a card');
select is(pg_temp.ask('(select count(*)::text from public.events e where e.community_id = pg_temp.uid(401))'), '6', 'which makes one, four and one');
select is(pg_temp.told(10, 'new_event') || ' ' || pg_temp.told(30, 'team_event') || ' ' || pg_temp.told(20, 'request'), '2 2 1', 'and everybody hears of each once');
select is(pg_temp.race('pg_temp.post(1, 1, 4, 2)', 'pg_temp.post(3, 2, 4, 2)'), 'waited | live 1 | P0002 not_found', 'two communities with the same id: the second is told no more than that');

-- A card, at the same moment --------------------------------------------------------------------------------------
select is(pg_temp.race('pg_temp.card(3)', 'pg_temp.post(3, 2, 10, 3)') || ', ' || pg_temp.ask('pg_temp.how(10)'), 'waited | 1 | asked 1, requested, asked at 3, requests: new open', 'the café gets its card first: it is asked');
select is(pg_temp.race('pg_temp.post(3, 2, 11, 4)', 'pg_temp.card(4)') || ', ' || pg_temp.ask('pg_temp.how(11)'), 'waited | live 1 | 1, confirmed, posted at 4, requests: none', 'the event comes first: it stays as it is');
select is(pg_temp.race('pg_temp.card(5)', 'pg_temp.move(3, 11, 5)') || ', ' || pg_temp.ask('pg_temp.how(11)'), 'waited | 1 | asked, confirmed, posted at 4, requests: change open', 'and moved there at that moment it asks');

-- The café answers while the host moves it -----------------------------------------------------------------------------
select is(pg_temp.race('pg_temp.answer(3, true)', 'pg_temp.move(1, 3, 2)') || ', ' || pg_temp.ask('pg_temp.how(3)'), 'waited | confirmed | done, confirmed, posted at 2, requests: new accepted', 'its yes first: accepted, and then moved');
select is(pg_temp.ask('pg_temp.post(1, 1, 5, 1)'), 'asked 1', 'another one waits');
select is(pg_temp.race('pg_temp.move(1, 5, 2)', 'pg_temp.answer(5, true)') || ', ' || pg_temp.ask('pg_temp.how(5)'), 'waited | done | CF011 not_open, confirmed, posted at 2, requests: new withdrawn', 'moved first: the yes is too late');

-- The job that writes down what ran out -----------------------------------------------------------------------------------
select is(pg_temp.ask('pg_temp.move(1, 5, 1)'), 'asked', 'it asks for another café');
select dblink_exec('a', $do$ update public.event_requests set answer_by = now() where event_id = pg_temp.uid(5005) and status = 'open' $do$);
select is(pg_temp.race('(select ''job '' || public.lapse_event_requests())', 'pg_temp.move(1, 5, 4)') like 'waited | job % | asked', true, 'the job first: the change lapsed, and the host asks the next café');
select dblink_exec('a', $do$ update public.event_requests set answer_by = now() where event_id = pg_temp.uid(5005) and status = 'open' $do$);
select is(split_part(pg_temp.race('pg_temp.act(1, format(''select ''''done'''' from public.change_event(%L, p_starts_at => now() + interval ''''6 days'''', p_ends_at => now() + interval ''''6 days 1 hour'''')'', pg_temp.uid(5005)))', '(select ''job '' || public.lapse_event_requests())'), ' | job', 1), 'waited | done', 'the host first');
select is(pg_temp.ask('pg_temp.how(5)'), 'confirmed, posted at 2, requests: new withdrawn, change lapsed, change withdrawn', 'and the event stands where it was put');

-- The last posting of the day, and a community that is hidden ------------------------------------------------------------------
select is(pg_temp.ask('(select string_agg(pg_temp.post(1, 1, 20 + n, 2), '' '' order by n) from generate_series(1, 4) n)'), 'live 1 live 1 live 1 live 1', 'nine postings by now');
select is(pg_temp.race('pg_temp.post(1, 1, 30, 2)', 'pg_temp.post(2, 1, 31, 2)'), 'waited | live 1 | CF122 day', 'two hosts at once: one is the tenth, the other too many');
select is(pg_temp.race('pg_temp.act(30, format(''select public.team_hide_community(%L)'', pg_temp.uid(402)))', 'pg_temp.post(3, 2, 40, 2)') like 'waited | % | 42501 not_organiser', true, 'hidden at that moment: nothing is posted');

select pg_temp.clear();
select dblink_disconnect(c) from unnest(array['a', 'b']) c;
select * from finish();
rollback;
