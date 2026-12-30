-- The world of the tests about a hangout that starts now (240 to 243), each in its own transaction. Names are invented.
--
-- Everything happens at one moment, now(): pg_temp.later moves what is written into the past instead.
--
-- The tests read whole lists, so nothing else is on: a local database and the one on GitHub have an event this week (seed.sql).
truncate private.hangouts, public.events cascade;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('24000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.n(p uuid) returns text language sql immutable as $$ select ltrim(right(p::text, 4), '0') $$;
-- As person n in the app, who signed in just now; 0 is signed out. What it answers, or "code word" of the refusal.
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated', 'amr',
      jsonb_build_array(jsonb_build_object('method', 'oauth', 'timestamp', extract(epoch from now())::bigint)))::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- "ok" when it answered, or the refusal.
create function pg_temp.short(r text) returns text language sql immutable as $$
  select case when r like '{%' then 'ok' else coalesce(r, 'null') end
$$;
create function pg_temp.verify(n integer, p_woman boolean default false) returns void language sql as $$
  update private.verification_tries set state = 'replaced' where user_id = pg_temp.uid(n) and state = 'approved';
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
  values (pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', p_woman, 5, now(), p_woman, now())
$$;
create function pg_temp.befriend(n integer, variadic friends integer[]) returns void language sql as $$
  insert into private.friends (person_a, person_b)
  select least(pg_temp.uid(n), pg_temp.uid(f)), greatest(pg_temp.uid(n), pg_temp.uid(f)) from unnest(friends) f
$$;

-- Old Town has three cafés, the first without a card. Lone Side has one. Grove I has two and Grove II one, so together they
-- are enough to be "Grove"; Grove III has three. Mill Phase 1 has one, and beside it only Mill Phase 2, which has three.
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(900), 'Corner Brand', 6, 'One free drink');
insert into public.cafes (id, has_card, brand_id, name, location, area, city, address, status)
select pg_temp.uid(200 + c.n), c.n <> 1, case when c.n <> 1 then pg_temp.uid(900) end, c.name, extensions.st_point(40, 40 + c.n * 0.001, 4326)::extensions.geography,
       c.area, 'Nowville', 'Shop ' || c.n || ', Secret Street', 'live'
  from (values (1, 'Paper Lantern', 'Old Town'), (2, 'Copper Pot', 'Old Town'), (3, 'Third Room', 'Old Town'), (4, 'Lonely Kettle', 'Lone Side'),
               (5, 'Grove One A', 'Grove I'), (6, 'Grove One B', 'Grove I'), (7, 'Grove Two A', 'Grove II'),
               (8, 'Grove Three A', 'Grove III'), (9, 'Grove Three B', 'Grove III'), (10, 'Grove Three C', 'Grove III'),
               (11, 'Mill One A', 'Mill Phase 1'), (12, 'Mill Two A', 'Mill Phase 2'), (13, 'Mill Two B', 'Mill Phase 2'), (14, 'Mill Two C', 'Mill Phase 2')) c(n, name, area);

insert into auth.users (id, phone) select pg_temp.uid(n), '92300240' || lpad(n::text, 4, '0') from generate_series(1, 40) n;
update public.users set display_name = 'Person' || pg_temp.n(id) || ' Example' where id::text like '24000000%';
insert into public.admins (user_id) values (pg_temp.uid(40));
insert into private.meeting_terms_acceptances (user_id, version, adult)
select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 40) n;

-- Person n checks in at café c. p_id is the number the phone gave it. share: what they answer, null for nothing yet.
create function pg_temp.go(n integer, c integer, p_id integer, share boolean default null, end_hangout boolean default false) returns text language plpgsql as $$
declare
  r text := pg_temp.act(n, format('select public.check_in(%L, %L, %L)', pg_temp.uid(200 + c), pg_temp.uid(3000 + p_id), end_hangout));
begin
  if r like '{%' and share is not null then
    r := pg_temp.act(n, format('select public.share_check_in(%L, %L, 1)', pg_temp.uid(3000 + p_id), share));
  end if;
  return pg_temp.short(r);
end $$;
-- Person n starts one now, from check-in p_in, with the number p_key of their sheet.
create function pg_temp.start(n integer, p_in integer, p_key integer, title text default 'Coffee and a chat', people integer default 3, women boolean default false) returns text language sql as $$
  select pg_temp.act(n, format('select public.start_hangout_now(%L, %L, %L, %L, %L)', pg_temp.uid(4000 + p_key), pg_temp.uid(3000 + p_in), title, people, women))
$$;
-- Person n plans one at café c.
create function pg_temp.plan(n integer, c integer, at timestamptz default now() + interval '1 day', title text default 'Board games', people integer default 4, women boolean default false) returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, format('select public.start_hangout(%L, %L, %L, %L, %L)', title, at, people, women, pg_temp.uid(200 + c))))
$$;
-- The last hangout that person n started now, and the last one they planned.
create function pg_temp.h(n integer) returns uuid language sql as $$
  select h.id from private.hangouts h where h.starter_id = pg_temp.uid(n) and h.ends_at is not null order by h.starts_at desc, h.ends_at desc limit 1
$$;
create function pg_temp.p(n integer) returns uuid language sql as $$
  select h.id from private.hangouts h where h.starter_id = pg_temp.uid(n) and h.ends_at is null order by h.created_at desc limit 1
$$;
create function pg_temp.do_(n integer, what text, hangout uuid) returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, format('select public.%I(%L)', what, hangout)))
$$;
create function pg_temp.answer(n integer, hangout uuid, person integer, yes boolean default true) returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, format('select public.answer_hangout_request(%L, %L, %L)', hangout, pg_temp.uid(person), yes)))
$$;
create function pg_temp.let_in(starter integer, hangout uuid, variadic people integer[]) returns text language plpgsql as $$
declare
  n integer;
begin
  foreach n in array people loop
    if pg_temp.do_(n, 'ask_hangout', hangout) <> 'ok' then return n || ' could not ask'; end if;
    if pg_temp.answer(starter, hangout, n) <> 'ok' then return n || ' was not let in'; end if;
  end loop;
  return 'ok';
end $$;
create function pg_temp.page(n integer, hangout uuid) returns jsonb language plpgsql as $$
declare
  r text := pg_temp.act(n, format('select public.hangout_page(%L)', hangout));
begin
  return case when r like '{%' then r::jsonb end;
end $$;
-- What a hangout is for person n: status, their own state, the button, where, and the neighbourhood.
create function pg_temp.look(n integer, hangout uuid) returns text language sql as $$
  select coalesce((select concat_ws(' ', p ->> 'status', p #>> '{mine,status}', coalesce(p #>> '{button,kind}', '-'),
                     coalesce('at ' || (p ->> 'where'), 'no place'), 'in ' || coalesce(p ->> 'area', p ->> 'city'))
                     from pg_temp.page(n, hangout) p where jsonb_typeof(p) = 'object'), 'nothing')
$$;
-- Whom person n sees at a café, and for how many minutes from now.
create function pg_temp.friends(n integer) returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', f.value #>> '{person,name}', 'at', f.value #>> '{cafe,name}', 'for',
                    round(extract(epoch from (f.value ->> 'until')::timestamptz - now()) / 60)), ', ' order by f.o), 'nobody')
    from jsonb_array_elements(pg_temp.act(n, 'select public.friends_at_cafes()')::jsonb -> 'friends') with ordinality f(value, o)
$$;
-- The check-in of person n that is on: where, what they answered, for how many minutes, and their hangout with who waits.
create function pg_temp.mine(n integer) returns text language sql as $$
  select coalesce((select concat_ws(' ', 'at', c #>> '{cafe,name}', case c ->> 'share' when 'true' then 'yes' when 'false' then 'no' else 'not asked' end, 'for',
                     round(extract(epoch from (c ->> 'until')::timestamptz - now()) / 60), c #>> '{hangout,title}', c #>> '{hangout,waiting}')
                     from (select pg_temp.act(n, 'select public.my_check_in()')::jsonb as c) x where jsonb_typeof(c) = 'object'), 'nowhere')
$$;
create function pg_temp.states(hangout uuid) returns text language sql as $$
  select coalesce(string_agg(pg_temp.n(p.user_id) || ' ' || p.state, ', ' order by p.user_id), 'nobody')
    from private.hangout_people p where p.hangout_id = hangout and p.user_id is not null
$$;
create function pg_temp.chat(hangout uuid) returns text language sql as $$
  select coalesce(string_agg(pg_temp.n(m.user_id), ' ' order by m.user_id), 'nobody')
    from private.chats c join private.chat_members m on m.chat_id = c.id where c.hangout_id = hangout and m.left_at is null and m.user_id is not null
$$;
-- What person n reads in their list since the last time: only what the app gives them.
create temporary table told_before (id bigint);
create function pg_temp.told(n integer, p_kind text default null) returns text language plpgsql as $$
declare
  r text;
begin
  select coalesce(string_agg(x.v ->> 'title' || ': ' || (x.v ->> 'body'), ' + ' order by x.v ->> 'title', (x.v ->> 'id')::bigint), 'nothing') into r
    from jsonb_array_elements(coalesce(pg_temp.act(n, 'select jsonb_agg(jsonb_build_object(''id'', n.id, ''kind'', n.kind, ''title'', n.title, ''body'', n.body)) from public.notifications n')::jsonb, '[]')) x(v)
   where (p_kind is null or x.v ->> 'kind' = p_kind) and (x.v ->> 'id')::bigint not in (select b.id from told_before b);
  insert into told_before select x.id from public.notifications x where x.user_id = pg_temp.uid(n);
  return r;
end $$;
-- What person n finds in the list of the tab, or of the line above the map: titles, in order.
create function pg_temp.titles(l jsonb) returns text language sql as $$
  select coalesce(string_agg(x.value ->> 'title', ', ' order by x.o), '-') from jsonb_array_elements(l) with ordinality x(value, o)
$$;
create function pg_temp.tab(n integer) returns text language sql as $$
  select concat_ws(' | ', l ->> 'access', 'now: ' || pg_temp.titles(l -> 'on_now'), 'yours: ' || pg_temp.titles(l -> 'yours'), 'open: ' || pg_temp.titles(l -> 'open'))
    from (select pg_temp.act(n, 'select public.my_hangouts()')::jsonb as l) t
$$;
create function pg_temp.near(n integer) returns text language sql as $$
  select concat_ws(' | ', l ->> 'access', pg_temp.titles(l -> 'hangouts'), pg_temp.titles(l -> 'events'))
    from (select pg_temp.act(n, 'select public.hangouts_near()')::jsonb as l) t
$$;
-- Time passes: everything that was written is that much older.
create function pg_temp.later(p interval) returns void language plpgsql as $$
begin
  update private.hangouts h set starts_at = h.starts_at - p, ends_at = h.ends_at - p, created_at = h.created_at - p, cancelled_at = h.cancelled_at - p;
  update private.hangouts h set time_set_at = h.created_at;
  update private.hangout_people q set asked_at = q.asked_at - p, accepted_at = q.accepted_at - p, ended_at = q.ended_at - p;
  update private.check_ins k set created_at = k.created_at - p, ends_at = k.ends_at - p, left_at = k.left_at - p;
  update private.chats c set closes_at = c.closes_at - p where c.kind = 'group';
  -- A start does not change its day in truth.
  update public.notifications n set source_key = 'hangout_soon:' || h.id || ':' || private.lahore_date(h.starts_at)
    from private.hangouts h where n.source_key = 'hangout_soon:' || h.id || ':' || private.lahore_date(h.starts_at + p);
end $$;
