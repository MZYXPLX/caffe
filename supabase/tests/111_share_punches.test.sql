-- Sharing an order's punches (20261231110000_punch_shares.sql, 20261231120000_share_punches.sql): what can be
-- shared, by whom, with whom and until when; which punches go first; the reward that goes away and the warning
-- before it; the friend's card; the same request twice; and what the person reads afterwards. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b1110000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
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
-- A visit as the counter records it, without the pass. Café 1 and 2 are one brand, café 3 another.
create sequence pg_temp.windows start 9000;
create function pg_temp.visit(p_n integer, p_cafe integer, p_drinks integer, p_event uuid default null) returns uuid language plpgsql as $$
declare
  c public.cafes;
  b public.brands;
  r jsonb;
begin
  select * into c from public.cafes where id = pg_temp.uid(200 + p_cafe);
  select * into b from public.brands where id = c.brand_id;
  -- With an event: a host scanned their ticket there before.
  insert into public.event_attendance (event_id, user_id, how) select p_event, pg_temp.uid(p_n), 'scan' where p_event is not null;
  r := private.record_visit_core(c, b, pg_temp.uid(300 + p_cafe), pg_temp.uid(p_n), 'pass', null,
                                 nextval('pg_temp.windows'), p_drinks);
  insert into private.visit_results (visit_id, result) values ((r ->> 'visit_id')::uuid, r);
  return (r ->> 'visit_id')::uuid;
end $$;
-- "2:1 3:2" is 1 punch for person 2 and 2 for person 3.
create function pg_temp.to_people(t text) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('person_id', pg_temp.uid(split_part(p, ':', 1)::integer), 'punches', split_part(p, ':', 2)::integer))
    from unnest(string_to_array(t, ' ')) p
$$;
create function pg_temp.preview(n integer, v uuid, t text) returns text language sql as $$
  select pg_temp.act(n, format('select public.share_preview(%L, %L)', v, pg_temp.to_people(t)))
$$;
-- Shares with the warning of the preview accepted.
create function pg_temp.share(n integer, v uuid, t text, req uuid default gen_random_uuid()) returns text language plpgsql as $$
declare
  p text := pg_temp.preview(n, v, t);
begin
  if p not like '{%' then
    return p;
  end if;
  return pg_temp.act(n, format('select public.share_punches(%L, %L, %L, %L)', v, pg_temp.to_people(t),
    array(select (x ->> 'id')::uuid from jsonb_array_elements(p::jsonb -> 'loses') x), req));
end $$;
-- "3/6 +1" is 3 punches on a card of 6 and one reward ready.
create function pg_temp.card(n integer, brand integer default 1) returns text language sql as $$
  select (c ->> 'punches') || '/' || (c ->> 'slots') || case when c ->> 'rewards_ready' <> '0' then ' +' || (c ->> 'rewards_ready') else '' end
    from private.card_state(pg_temp.uid(n), pg_temp.uid(100 + brand)) c
$$;
create function pg_temp.can_share(n integer, v uuid) returns integer language sql as $$
  select (pg_temp.act(n, format('select public.share_options(%L)', v))::jsonb ->> 'can_share')::integer
$$;
create function pg_temp.redeem(n integer) returns void language sql as $$
  update public.rewards set redeemed_at = now(), redeemed_cafe_id = cafe_id, redeemed_staff_id = pg_temp.uid(301)
   where id = (select r.id from public.rewards r join public.punch_ledger l on l.reward_id = r.id and l.reason = 'card_full'
              where r.user_id = pg_temp.uid(n) and r.redeemed_at is null and r.voided_at is null order by l.id limit 1)
$$;
create function pg_temp.befriend(a integer, b integer) returns void language sql as $$
  insert into private.friends (person_a, person_b) values (least(pg_temp.uid(a), pg_temp.uid(b)), greatest(pg_temp.uid(a), pg_temp.uid(b)))
$$;
-- Every card is the sum of its ledger, and has room.
create function pg_temp.sound() returns boolean language sql as $$
  select not exists (
    select 1 from public.cards c left join public.punch_ledger l on l.user_id = c.user_id and l.brand_id = c.brand_id
     group by c.user_id, c.brand_id, c.punches, c.slots
    having c.punches <> coalesce(sum(l.delta), 0) or c.punches >= coalesce(c.slots, 99) or (c.punches = 0) <> (c.slots is null))
$$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92301110' || lpad(n::text, 4, '0') from generate_series(1, 40) n;
update public.users u set display_name = 'P' || lpad(n::text, 2, '0') || ' Example' from generate_series(1, 40) n where u.id = pg_temp.uid(n);
insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.uid(101), 'Share Brand', 6, '6 punches = 1 free drink'), (pg_temp.uid(102), 'Other Brand', 8, 'One free cake');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.uid(200 + n), pg_temp.uid(case n when 3 then 102 else 101 end), 'Share Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Share Area', 'Shareville', 'live' from generate_series(1, 3) n;
insert into public.cafe_staff (id, cafe_id, display_name, role)
select pg_temp.uid(300 + n), pg_temp.uid(200 + n), 'Barista', 'barista' from generate_series(1, 3) n;
insert into public.devices (id, user_id, platform, push_token)
select pg_temp.uid(2000 + n), pg_temp.uid(n), 'android', 'ExponentPushToken[share' || n || ']' from generate_series(1, 40) n;
-- 2, 3 and 4 are friends of 1. Person 9 works at café 2.
select pg_temp.befriend(1, n) from generate_series(2, 4) n;
select pg_temp.befriend(1, 9);
insert into public.cafe_staff (cafe_id, display_name, role, user_id) values (pg_temp.uid(202), 'Nine', 'barista', pg_temp.uid(9));

create temp table v (k text primary key, id uuid);
grant select on v to public;
create function pg_temp.v(p text) returns uuid language sql as $$ select id from v where k = p $$;

-- A plain share ----------------------------------------------------------------------------------------------
insert into v values ('a', pg_temp.visit(1, 1, 4));
select is(pg_temp.card(1), '4/6', '1 buys 4 drinks');
create temp table before as select (select sum(xp) from public.season_totals where user_id = pg_temp.uid(1)) as xp,
  (select count(*) from public.xp_ledger) as xp_rows, (select count(*) from public.visits) as visits;
select is(pg_temp.can_share(1, pg_temp.v('a')), 4, 'and can share all 4');
select is(pg_temp.preview(1, pg_temp.v('a'), '2:1 3:2')::jsonb,
  '{"punches": 3, "can_share_after": 0, "card": {"slots": 6, "punches": 1}, "loses": []}'::jsonb, 'the preview says what the card is then, and that no reward goes');
select is(pg_temp.card(1) || ' ' || pg_temp.card(2), '4/6 0/6', 'and writes nothing');
create temp table answer as select pg_temp.share(1, pg_temp.v('a'), '2:1 3:2', pg_temp.uid(900))::jsonb as a;
select is(a - 'shares' - 'card', '{"punches": 3, "repeat": false, "loses": []}'::jsonb, 'shared') from answer;
select is((select string_agg((s -> 'person' ->> 'name') || (s ->> 'punches'), ' ' order by s -> 'person' ->> 'name') from answer, jsonb_array_elements(a -> 'shares') s),
  'P021 P032', 'with whom');
select is(a -> 'card', private.card_state(pg_temp.uid(1), pg_temp.uid(101)), 'and the card after') from answer;
select is(pg_temp.card(1) || ' ' || pg_temp.card(2) || ' ' || pg_temp.card(3), '1/6 1/6 2/6', 'the punches moved');
select is((select sum(xp) from public.season_totals where user_id = pg_temp.uid(1)), (select xp from before), 'the XP stays with the payer');
select is((select count(*) from public.xp_ledger), (select xp_rows from before), 'nobody gets any');
select is((select count(*) from public.visits), (select visits from before), 'and there is no other visit');
select results_eq(format('select reason, delta, visit_id is not null, share_id is not null from public.punch_ledger where user_id in (%L, %L) order by id', pg_temp.uid(1), pg_temp.uid(2)),
  $$ values ('visit'::text, 4, true, false), ('share_out', -1, true, true), ('share_in', 1, false, true), ('share_out', -2, true, true) $$, 'the ledger says so');
select is((select string_agg(concat_ws(' ', right(from_user::text, 1), right(to_user::text, 1), punches, visit_id = pg_temp.v('a'), created_at = now()), ', ' order by to_user)
             from private.punch_shares), '1 2 1 t t, 1 3 2 t t', 'and every share is recorded: who, to whom, which order, when');
select is((select title || ' | ' || body || ' | ' || (target ->> 'screen') from public.notifications where user_id = pg_temp.uid(3)),
  'P01 sent you 2 punches at Share Café 1 | 4 more for your reward. | card', 'the list says who shared them');
select is((select string_agg(title || ' | ' || body, ', ') from private.push_outbox where user_id = pg_temp.uid(3)),
  'P01 sent you 2 punches at Share Café 1 | 4 more for your reward.', 'and so does the push');

-- The same request again shares nothing again ----------------------------------------------------------------
select is((pg_temp.act(1, format('select public.share_punches(%L, %L, %L, %L)', pg_temp.v('a'), pg_temp.to_people('2:1 3:2'), '{}', pg_temp.uid(900)))::jsonb) - 'repeat',
  a - 'repeat', 'the same request answers the same') from answer;
select is(pg_temp.card(1) || ' ' || pg_temp.card(2) || ' ' || pg_temp.card(3), '1/6 1/6 2/6', 'and moves nothing');

-- Once only --------------------------------------------------------------------------------------------------
select is(pg_temp.can_share(1, pg_temp.v('a')), 0, 'the order is shared, also the punch that is left in it');
select is(pg_temp.share(1, pg_temp.v('a'), '4:1'), 'CF240 already_shared', 'which stays with the payer');
select is(pg_temp.act(3, 'select public.my_shareable_orders()'), '[]', 'the friend has nothing to share');
select is(pg_temp.act(3, format('select public.share_options(%L)', pg_temp.v('a'))), 'P0002 not_found', 'and does not see the order');
insert into v values ('c', pg_temp.visit(3, 1, 1));
select pg_temp.befriend(3, 5);
select is(pg_temp.can_share(3, pg_temp.v('c')), 1, 'with a drink of their own they can share that one');
select is(pg_temp.share(3, pg_temp.v('c'), '5:2'), 'CF112 not_enough', 'and never the punches they got');
insert into v values ('a2', pg_temp.visit(1, 2, 1));
select is((pg_temp.share(1, pg_temp.v('a2'), '4:2')), 'CF112 not_enough', 'of an order of 1 drink not 2');
select is((pg_temp.share(1, pg_temp.v('a2'), '4:1')::jsonb) ->> 'punches', '1', 'another order can be shared');
select is(pg_temp.card(1), '1/6', 'and leaves the payer the one of the first');

-- What is refused --------------------------------------------------------------------------------------------
insert into v values ('d', pg_temp.visit(1, 1, 3));
select is(pg_temp.share(1, pg_temp.v('d'), '5:1'), 'CF113 not_friends', 'not with a stranger');
select is(pg_temp.share(1, pg_temp.v('d'), '2:1 9:1'), 'CF113 not_friends', 'staff of any café of the brand are refused as somebody who is no friend');
select is(pg_temp.card(1) || ' ' || pg_temp.card(2), '4/6 1/6', 'and then nobody gets any');
select is(pg_temp.share(1, pg_temp.v('d'), '1:1'), '22023 yourself', 'not with yourself');
select is(pg_temp.share(1, pg_temp.v('d'), '2:1 2:1'), '22023 shares', 'nobody twice');
select is(pg_temp.act(1, format('select public.share_preview(%L, %L)', pg_temp.v('d'), s)), '22023 shares', 'not ' || s)
  from unnest(array['[]', '{}', '[1]', '[{"person_id": "x", "punches": 1}]', format('[{"person_id": "%s", "punches": 0}]', pg_temp.uid(2)),
                    format('[{"person_id": "%s", "punches": -1}]', pg_temp.uid(2)), format('[{"person_id": "%s", "punches": 21}]', pg_temp.uid(2)),
                    format('[{"person_id": "%s", "punches": 1.5}]', pg_temp.uid(2)), format('[{"person_id": "%s"}]', pg_temp.uid(2))]) s;
select is(pg_temp.act(1, format('select public.share_preview(%L, null)', pg_temp.v('d'))), '22023 shares', 'not nothing');
select is(pg_temp.act(1, format('select public.share_punches(%L, %L, %L, null)', pg_temp.v('d'), pg_temp.to_people('2:1'), '{}')), '22023 request', 'a request has an id');
select is(pg_temp.share(2, pg_temp.v('d'), '1:1'), 'P0002 not_found', 'not somebody else''s order');
select is(pg_temp.share(1, gen_random_uuid(), '2:1'), 'P0002 not_found', 'nor one that is none');
select is((select string_agg((f ->> 'name') || case (f ->> 'can_receive')::boolean when true then '' else '!' end, ' ' order by o)
             from jsonb_array_elements(pg_temp.act(1, format('select public.share_options(%L)', pg_temp.v('d')))::jsonb -> 'friends') with ordinality x(f, o)),
  'P02 P03 P04', 'the options leave out who cannot get any, and do not say so');
insert into v values ('e', pg_temp.visit(1, 3, 1));
select is((pg_temp.share(1, pg_temp.v('e'), '9:1')::jsonb) ->> 'punches', '1', 'somebody who works elsewhere can');

-- 24 hours ---------------------------------------------------------------------------------------------------
update public.visits set created_at = now() - interval '23 hours 59 minutes' where id = pg_temp.v('d');
select is(pg_temp.can_share(1, pg_temp.v('d')), 3, 'just within 24 hours');
update public.visits set created_at = now() - interval '24 hours' where id = pg_temp.v('d');
select is(pg_temp.can_share(1, pg_temp.v('d')), 0, 'after 24 hours nothing');
select is(pg_temp.share(1, pg_temp.v('d'), '2:1'), 'CF111 too_late', 'too late');

-- A full card: the new card's punches first, then the reward goes ---------------------------------------------
select pg_temp.befriend(10, n) from generate_series(11, 13) n;
insert into v values ('f1', pg_temp.visit(10, 1, 3)), ('f2', pg_temp.visit(10, 2, 5));
select is(pg_temp.card(10), '2/6 +1', '3 and then 5 drinks: a reward and 2 on the new card');
select is(pg_temp.preview(10, pg_temp.v('f2'), '11:2')::jsonb -> 'loses', '[]'::jsonb, 'sharing 2 costs no reward');
select is(pg_temp.preview(10, pg_temp.v('f2'), '11:3')::jsonb - 'loses', '{"punches": 3, "can_share_after": 0, "card": {"slots": 6, "punches": 5}}'::jsonb, 'sharing 3 opens the full card');
select is((select string_agg((x ->> 'id') || (x ->> 'reward_text'), ' ') from jsonb_array_elements(pg_temp.preview(10, pg_temp.v('f2'), '11:3')::jsonb -> 'loses') x),
  (select id || reward_text from public.rewards where user_id = pg_temp.uid(10)), 'and the preview says which reward goes away');
select is(pg_temp.act(10, format('select public.share_punches(%L, %L, %L, gen_random_uuid())', pg_temp.v('f2'), pg_temp.to_people('11:3'), '{}')), '55000 changed', 'it cannot be shared without having said so');
select is(pg_temp.act(10, format('select public.share_punches(%L, %L, null, gen_random_uuid())', pg_temp.v('f2'), pg_temp.to_people('11:3'))), '55000 changed', 'nor with nothing');
select is(pg_temp.card(10), '2/6 +1', 'then nothing changed');
select is(jsonb_array_length((pg_temp.share(10, pg_temp.v('f2'), '11:1 12:2')::jsonb) -> 'loses'), 1, 'shared, and the answer says what went');
select is(pg_temp.card(10), '5/6', 'the card has the rest');
select is((select voided_at from public.rewards where user_id = pg_temp.uid(10)), now(), 'the reward is gone');
select is((select string_agg(reason || delta, ' ' order by id) from public.punch_ledger where user_id = pg_temp.uid(10)),
  'visit3 visit5 card_full-6 share_out-1 card_open6 share_out-2', 'the ledger opens the card with a row of its own');
insert into v values ('f3', pg_temp.visit(10, 1, 1));
select is(pg_temp.card(10), '0/6 +1', 'one more drink fills it again');
select is(pg_temp.can_share(10, pg_temp.v('f1')) || ' ' || pg_temp.can_share(10, pg_temp.v('f2')) || ' ' || pg_temp.can_share(10, pg_temp.v('f3')), '3 0 1', 'those in it of orders that were not shared can still be');
select pg_temp.redeem(10);
select is(pg_temp.can_share(10, pg_temp.v('f1')) || ' ' || pg_temp.can_share(10, pg_temp.v('f2')) || ' ' || pg_temp.can_share(10, pg_temp.v('f3')), '0 0 0', 'until the reward is collected');
select is(pg_temp.share(10, pg_temp.v('f3'), '11:1'), 'CF112 not_enough', 'then it is over');

-- Punches they got stay out of it, also on the same card ------------------------------------------------------
select pg_temp.befriend(14, 15);
insert into v values ('g', pg_temp.visit(14, 1, 6)), ('h', pg_temp.visit(15, 1, 4));
select pg_temp.redeem(14);
select is((pg_temp.share(15, pg_temp.v('h'), '14:4')::jsonb) ->> 'punches', '4', '14 collected a reward and got 4 punches');
select is(pg_temp.card(14), '4/6', 'they are on the card');
select is(pg_temp.can_share(14, pg_temp.v('g')), 0, 'and cannot be shared as if they were the old ones');

-- The friend's card fills as usual ----------------------------------------------------------------------------
select pg_temp.befriend(16, 17);
insert into v values ('i', pg_temp.visit(17, 1, 5)), ('j', pg_temp.visit(16, 2, 10));
select is(pg_temp.card(17), '5/6', 'the friend has 5');
select is((pg_temp.share(16, pg_temp.v('j'), '17:8')::jsonb) -> 'card' ->> 'punches', '2', 'and gets 8 of 10');
select is(pg_temp.card(17), '1/6 +2', 'two rewards and 1 punch');
select is((select string_agg(concat_ws(' ', visit_id is null, reward_text, expires_at = now() + interval '90 days', cafe_id = pg_temp.uid(202)), ', ') from public.rewards where user_id = pg_temp.uid(17)),
  't 6 punches = 1 free drink t t, t 6 punches = 1 free drink t t', 'like any reward, with no visit of theirs');
select is((select title || ' | ' || body || ' | ' || (target ->> 'screen') from public.notifications where user_id = pg_temp.uid(17) and source_key like 'share:%'),
  'P16 sent you 8 punches at Share Café 2 | That fills your card twice. 1 free drink each. Get them at the counter. | reward', 'and they are told');
select is((select count(*)::int from public.notifications where user_id = pg_temp.uid(17) and kind = 'reward_ready'), 1, 'of both at once');
-- A card started when the brand had 6 slots keeps them; the next one has 8.
update public.brands set card_slots = 8 where id = pg_temp.uid(101);
insert into v values ('j2', pg_temp.visit(16, 1, 2));
select is((pg_temp.share(16, pg_temp.v('j2'), '17:2')::jsonb) ->> 'punches', '2', 'after the café changed its cards');
select is(pg_temp.card(17), '3/6 +2', 'a started card keeps its slots');
insert into v values ('k', pg_temp.visit(16, 1, 7));
select pg_temp.share(16, pg_temp.v('k'), '17:7');
select is(pg_temp.card(17), '4/8 +3', 'and the next has the new number');
update public.brands set card_slots = 6 where id = pg_temp.uid(101);

-- An event's double punch stays with who came -----------------------------------------------------------------
insert into public.communities (id, name, slug, kind, tag, area, often) values (pg_temp.uid(500), 'Share Circle', 'share-circle', 'Book circle', 'Books', 'Share Area', 'Every Thursday');
-- Events ask for verified people, and this one takes walk-ins (tests 104 to 109 have everybody else).
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, walk_ins)
values (pg_temp.uid(501), pg_temp.uid(500), pg_temp.uid(201), 'Evening', now() - interval '10 minutes', now() + interval '2 hours', 10, 'confirmed', true);
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from unnest(array[18, 19]) n;
insert into private.event_perks (event_id, cafe_id, perk) values (pg_temp.uid(501), pg_temp.uid(201), 'double_punch');
select pg_temp.befriend(18, 19);
insert into v values ('l', pg_temp.visit(18, 1, 2, pg_temp.uid(501)));
select is(pg_temp.card(18), '4/6', '2 drinks at the event are 4 punches');
select is(pg_temp.can_share(18, pg_temp.v('l')), 2, 'of which 2 can be shared');
select is(pg_temp.share(18, pg_temp.v('l'), '19:3'), 'CF112 not_enough', 'and not 3');
select is((pg_temp.share(18, pg_temp.v('l'), '19:2')::jsonb) ->> 'punches', '2', 'shared');
select is(pg_temp.card(18) || ' ' || pg_temp.card(19), '2/6 2/6', 'the extra ones stay');
select is((select count(*)::int from public.event_attendance where event_id = pg_temp.uid(501)), 1, 'and only the payer came');

-- What each of them reads -------------------------------------------------------------------------------------
select is((select string_agg(concat_ws(' ', s ->> 'way', s -> 'person' ->> 'name', s ->> 'punches', s ->> 'taken_back', s ? 'visit_id'), ', ' order by s ->> 'punches', s -> 'person' ->> 'name')
             from jsonb_array_elements(pg_temp.act(1, format('select public.my_punch_shares(%L)', pg_temp.uid(101)))::jsonb) s),
  'given P02 1 0 t, given P04 1 0 t, given P03 2 0 t', 'what 1 gave at the brand');
select is((select s - 'id' - 'at' - 'person' from jsonb_array_elements(pg_temp.act(4, 'select public.my_punch_shares()')::jsonb) s),
  jsonb_build_object('way', 'received', 'punches', 1, 'taken_back', 0, 'brand_id', pg_temp.uid(101), 'cafe', jsonb_build_object('id', pg_temp.uid(202), 'name', 'Share Café 2')),
  'what 4 got, without the order it came from');
select is((select string_agg(concat_ws(' ', o -> 'cafe' ->> 'name', o ->> 'drinks', o ->> 'shared', o ->> 'can_share'), ', ' order by o -> 'cafe' ->> 'name')
             from jsonb_array_elements(pg_temp.act(1, 'select public.my_shareable_orders()')::jsonb) o),
  'Share Café 1 4 3 0, Share Café 2 1 1 0, Share Café 3 1 1 0', 'the orders of the last 24 hours');
select is(pg_temp.act(5, 'select public.my_punch_shares()'), '[]', 'a stranger reads nothing');
select is(pg_temp.act(2, 'select count(*) from public.punch_ledger where share_id is not null'), '1', 'and everybody only their own ledger');

-- Removing the friend, or a block, takes the name out and leaves what was shared --------------------------------------------
select pg_temp.act(1, format('select public.remove_friend(%L)', pg_temp.uid(3)));
select is(pg_temp.card(3), '3/6', 'the punches stay');
insert into v values ('m', pg_temp.visit(1, 1, 1));
select is(pg_temp.share(1, pg_temp.v('m'), '3:1'), 'CF113 not_friends', 'and there are no more');

select pg_temp.act(4, format('select public.block_person(%L)', pg_temp.uid(1)));
select is((select string_agg(coalesce(s -> 'person' ->> 'name', '-'), ' ' order by s ->> 'punches', s -> 'person' ->> 'name') from jsonb_array_elements(pg_temp.act(1, format('select public.my_punch_shares(%L)', pg_temp.uid(101)))::jsonb) s),
  'P02 - -', 'after a removal and after a block the share stays in the list without the name');
create function pg_temp.titles(n integer) returns text language sql as $$
  select string_agg(title, ', ' order by id) from public.notifications where user_id = pg_temp.uid(n) and source_key like 'share:%'
$$;
select is(pg_temp.titles(4), 'A friend sent you 1 punch at Share Café 2', 'and so does the notice');
select is(pg_temp.titles(3), 'A friend sent you 2 punches at Share Café 1', 'and so does the notice of the friend who was removed');

-- The payer hid by the friend, without a name, and gone --------------------------------------------------------
select pg_temp.befriend(20, n) from generate_series(21, 22) n;
insert into v values ('n', pg_temp.visit(20, 1, 5));
select pg_temp.act(21, format('select public.hide_person(%L)', pg_temp.uid(20)));
select pg_temp.share(20, pg_temp.v('n'), '21:1 22:1');
select is(pg_temp.titles(21) || ' | ' || pg_temp.titles(22), 'A friend sent you 1 punch at Share Café 1 | P20 sent you 1 punch at Share Café 1', 'somebody the friend hid is not named');
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(20), 'role', 'authenticated', 'amr',
  jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, true);
select lives_ok('select public.delete_my_account()', 'the payer leaves');
select is(pg_temp.titles(22), 'A friend sent you 1 punch at Share Café 1', 'and their name goes from the notice');
select is(private.restore_account(a.id), '[]'::jsonb, 'the account comes back') from private.archived_accounts a where a.user_id = pg_temp.uid(20);
select is(pg_temp.titles(22), 'P20 sent you 1 punch at Share Café 1', 'and with it the name');
update public.users set display_name = null where id = pg_temp.uid(20);
insert into v values ('n2', pg_temp.visit(20, 2, 1));
select pg_temp.share(20, pg_temp.v('n2'), '22:1');
select is(pg_temp.titles(22), 'P20 sent you 1 punch at Share Café 1, A friend sent you 1 punch at Share Café 2', 'somebody without a name is a friend');

-- Who can call and read what ----------------------------------------------------------------------------------
select is(pg_temp.act(0, q), '42501', 'signed out: ' || q)
  from unnest(array['select public.my_shareable_orders()', 'select public.share_options(null)', 'select public.my_punch_shares()',
                    $$select public.share_preview(null, '[]')$$, $$select public.share_punches(null, '[]', '{}', null)$$]) q;
select is(pg_temp.act(1, q), '42501', 'not for the app: ' || q)
  from unnest(array['select count(*) from private.punch_shares', 'select private.lock_punches(null)', 'select private.lock_shares(null)',
                    'select count(*) from private.punch_sources(null, null)', 'select private.take_from_card(null, null, 1, null, null, null)',
                    'select private.receive_share(null)', 'select private.plan_share(null, null, null)',
                    'insert into public.punch_ledger (user_id) values (null)', 'update public.cards set punches = 5']) q;
select ok((select relrowsecurity from pg_class where oid = 'private.punch_shares'::regclass), 'row level security is on');
select ok(pg_temp.sound(), 'every card is the sum of its ledger');

select * from finish();
rollback;
