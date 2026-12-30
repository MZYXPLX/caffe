-- An order is shared once, and the options say what each number of punches costs (20270128100000_share_once.sql). Also what
-- the friend is told, on a locked screen too, and that the payer and the friend both hear of an undo. Two requests at the
-- same moment are in 114_share_locks.test.sql. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b2700000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
  r := private.record_visit_core(c, b, pg_temp.uid(300 + p_cafe), pg_temp.uid(p_n), 'pass', null,
                                 nextval('pg_temp.windows'), p_drinks, p_event);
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
-- A share as it was recorded before 20270128100000_share_once.sql, when an order could be shared more than once. Those
-- orders can still be undone.
create function pg_temp.share_before(n integer, v uuid, friend integer, p_punches integer) returns text language plpgsql as $$
declare
  s private.punch_shares;
begin
  insert into private.punch_shares (request_id, visit_id, brand_id, cafe_id, from_user, to_user, punches)
  select gen_random_uuid(), x.id, c.brand_id, c.id, pg_temp.uid(n), pg_temp.uid(friend), p_punches
    from public.visits x join public.cafes c on c.id = x.cafe_id where x.id = v
  returning * into s;
  perform private.take_from_card(s.from_user, s.brand_id, s.punches, 'card_open', s.id, null);
  insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, share_id)
  values (s.from_user, s.brand_id, s.cafe_id, -s.punches, 'share_out', s.visit_id, s.id);
  perform private.receive_share(s);
  return 'shared';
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

insert into auth.users (id, phone) select pg_temp.uid(n), '92302700' || lpad(n::text, 4, '0') from generate_series(1, 40) n;
update public.users u set display_name = 'P' || lpad(n::text, 2, '0') || ' Example' from generate_series(1, 40) n where u.id = pg_temp.uid(n);
insert into public.brands (id, name, card_slots, reward_text) values
  (pg_temp.uid(101), 'Share Brand', 6, '6 punches = 1 free drink'), (pg_temp.uid(102), 'Other Brand', 8, 'One free cake');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.uid(200 + n), pg_temp.uid(case n when 3 then 102 else 101 end), 'Share Café ' || n,
       extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Share Area', 'Shareville', 'live' from generate_series(1, 3) n;
insert into public.cafe_staff (id, cafe_id, display_name, role)
select pg_temp.uid(300 + n), pg_temp.uid(200 + n), 'Barista', 'barista' from generate_series(1, 3) n;
-- 2, 3 and 4 are friends of 1. Person 9 works at café 2.
select pg_temp.befriend(1, n) from generate_series(2, 4) n;
select pg_temp.befriend(1, 9);
insert into public.cafe_staff (cafe_id, display_name, role, user_id) values (pg_temp.uid(202), 'Nine', 'barista', pg_temp.uid(9));

create temp table v (k text primary key, id uuid);
grant select on v to public;
create function pg_temp.v(p text) returns uuid language sql as $$ select id from v where k = p $$;

insert into public.counter_devices (id, cafe_id) select pg_temp.uid(400 + n), pg_temp.uid(200 + n) from generate_series(1, 3) n;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tok-270-' || n), pg_temp.uid(400 + n), pg_temp.uid(200 + n), pg_temp.uid(300 + n), now(), now() + interval '12 hours'
  from generate_series(1, 3) n;
create function pg_temp.undo(v uuid, cafe integer default 1) returns jsonb language sql as $$
  select public.staff_undo_visit('tok-270-' || cafe, v)
$$;
-- A visit, and a share of it: "2:1 3:2".
create function pg_temp.order_for(k text, n integer, drinks integer, t text) returns text language plpgsql as $$
begin
  insert into v values (k, pg_temp.visit(n, 1, drinks));
  return pg_temp.share(n, pg_temp.v(k), t);
end $$;
select pg_temp.befriend(a, b) from generate_series(10, 30) a, generate_series(10, 30) b where a < b;

-- The options say what sharing does, for each number --------------------------------------------------------------
create function pg_temp.options(n integer, v uuid) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.share_options(%L)', v))::jsonb
$$;
-- For 1, 2, ... punches: what share_preview says of them, asked one by one with a friend. Null when the options say the same.
create function pg_temp.disagree(n integer, v uuid, friend integer) returns text language sql as $$
  select string_agg(a.v::text || ' is not ' || p.v::text, '; ')
    from jsonb_array_elements(pg_temp.options(n, v) -> 'after') with ordinality a(v, i)
    cross join lateral (select pg_temp.preview(n, $2, friend || ':' || a.i)::jsonb - 'can_share_after') p(v)
   where a.v is distinct from p.v or (a.v ->> 'punches')::bigint <> a.i
$$;
insert into v values ('a', pg_temp.visit(1, 1, 3));
select is(pg_temp.options(1, pg_temp.v('a')) -> 'after',
  '[{"punches": 1, "card": {"slots": 6, "punches": 2}, "loses": []}, {"punches": 2, "card": {"slots": 6, "punches": 1}, "loses": []},
    {"punches": 3, "card": {"slots": 6, "punches": 0}, "loses": []}]'::jsonb, '3 drinks: the card after 1, 2 and 3');
select pg_temp.visit(10, 1, 4);
insert into v values ('b', pg_temp.visit(10, 2, 9));
select is(pg_temp.card(10), '1/6 +2', '4 and then 9: two rewards and 1');
select is((select string_agg((x ->> 'punches') || ': ' || (x -> 'card' ->> 'punches') || ' -' || jsonb_array_length(x -> 'loses'), ', ' order by (x ->> 'punches')::integer)
             from jsonb_array_elements(pg_temp.options(10, pg_temp.v('b')) -> 'after') x),
  '1: 0 -0, 2: 5 -1, 3: 4 -1, 4: 3 -1, 5: 2 -1, 6: 1 -1, 7: 0 -1, 8: 5 -2, 9: 4 -2', 'one more punch than the card has opens a full one, and then the next');
select is(pg_temp.disagree(1, pg_temp.v('a'), 2) , null, 'the preview says the same of the first');
select is(pg_temp.disagree(10, pg_temp.v('b'), 11), null, 'and of the second');
select is((select string_agg(x ->> 'reward_text', ', ') from jsonb_array_elements(pg_temp.options(10, pg_temp.v('b')) #> '{after,1,loses}') x), '6 punches = 1 free drink', 'with the words of the reward that goes');
-- The café changed its card meanwhile: the one that opens has the slots it had.
update public.brands set card_slots = 8 where id = pg_temp.uid(101);
select is((pg_temp.options(10, pg_temp.v('b')) #> '{after,0,card}') || (pg_temp.options(10, pg_temp.v('b')) #> '{after,1,card}'), '{"slots": 6, "punches": 5}'::jsonb, 'a full card opens with the slots it had');
select is(pg_temp.options(10, pg_temp.v('b')) #> '{after,0,card,slots}', '8'::jsonb, 'an empty one is a new card');
select is(pg_temp.disagree(10, pg_temp.v('b'), 11), null, 'and the preview says so too');
update public.brands set card_slots = 6 where id = pg_temp.uid(101);
-- What the options said is what happens, with the rewards they named as the yes.
create temp table told as select pg_temp.options(10, pg_temp.v('b')) #> '{after,1}' as t;
select is((select pg_temp.act(10, format('select public.share_punches(%L, %L, %L, %L)', pg_temp.v('b'), pg_temp.to_people('11:2'),
             array(select (x ->> 'id')::uuid from jsonb_array_elements(t -> 'loses') x), pg_temp.uid(901)))::jsonb -> 'card' -> 'punches' from told),
  (select t #> '{card,punches}' from told), 'sharing with the rewards of the options does what they said');
select is(pg_temp.card(10), '5/6 +1', 'one full card opened');

-- Once ---------------------------------------------------------------------------------------------------------
select is(pg_temp.options(10, pg_temp.v('b')) - 'friends' - 'shares' - 'cafe' - 'brand_id' - 'at' - 'until' - 'visit_id',
  '{"drinks": 9, "shared": 2, "can_share": 0, "after": []}'::jsonb, '2 of 9 were shared, and that is that');
select is(pg_temp.share(10, pg_temp.v('b'), '12:1'), 'CF240 already_shared', 'not again with somebody else');
select is(pg_temp.share(10, pg_temp.v('b'), '11:1'), 'CF240 already_shared', 'nor with the same friend');
select is(pg_temp.act(10, format('select public.share_punches(%L, %L, %L, %L)', pg_temp.v('b'), pg_temp.to_people('12:1'), '{}', pg_temp.uid(902))), 'CF240 already_shared', 'also when nothing was asked before');
select is(pg_temp.share(10, pg_temp.v('b'), '40:1'), 'CF240 already_shared', 'and that comes before who it is for');
select is((select o ->> 'can_share' from jsonb_array_elements(pg_temp.act(10, 'select public.my_shareable_orders()')::jsonb) o where o ->> 'visit_id' = pg_temp.v('b')::text), '0', 'the orders say so');
select is((select (a - 'card' - 'loses' - 'shares')::text || jsonb_array_length(a -> 'shares') || jsonb_array_length(a -> 'loses')
             from (select pg_temp.act(10, format('select public.share_punches(%L, %L, %L, %L)', pg_temp.v('b'), pg_temp.to_people('11:2'), '{}', pg_temp.uid(901)))::jsonb as a) x),
  '{"repeat": true, "punches": 2}11', 'the same request answers as the first time');
select is(pg_temp.card(10) || ' ' || pg_temp.card(11), '5/6 +1 2/6', 'and nothing moved');
update public.visits set created_at = now() - interval '25 hours' where id = pg_temp.v('b');
select is(pg_temp.share(10, pg_temp.v('b'), '12:1'), 'CF240 already_shared', 'a day later it still says why');
-- Shared in part before today.
insert into v values ('c', pg_temp.visit(12, 1, 4));
select is(pg_temp.share_before(12, pg_temp.v('c'), 13, 1), 'shared', 'an order of 4, of which 1 was shared before');
select is(pg_temp.can_share(12, pg_temp.v('c')) || ' ' || pg_temp.share(12, pg_temp.v('c'), '14:1'), '0 CF240 already_shared', 'counts as shared');
-- Nothing to share: nothing is said of it.
insert into v values ('d', pg_temp.visit(15, 1, 6)), ('e', pg_temp.visit(16, 1, 2));
select pg_temp.redeem(15);
select is(pg_temp.options(15, pg_temp.v('d')) -> 'after', '[]'::jsonb, 'an order that went into a collected reward');
update public.visits set created_at = now() - interval '24 hours' where id = pg_temp.v('e');
select is(pg_temp.options(16, pg_temp.v('e')) -> 'after', '[]'::jsonb, 'and one of yesterday');

-- What the friend is told -----------------------------------------------------------------------------------------
create function pg_temp.told(n integer, p_kind text) returns text language sql as $$
  select string_agg(concat_ws(' | ', m.title, m.body, case when (o.title, o.body) = (m.title, m.body) then 'the push too' else o.title || ' | ' || o.body end), ', ' order by m.id)
    from public.notifications m left join private.push_outbox o on o.notification_id = m.id
   where m.user_id = pg_temp.uid(n) and m.kind = p_kind
$$;
insert into public.devices (id, user_id, platform, push_token)
select pg_temp.uid(2000 + n), pg_temp.uid(n), 'android', 'ExponentPushToken[once' || n || ']' from generate_series(1, 40) n;
select ok(pg_temp.order_for('f', 20, 5, '21:2 22:1 23:1') like '{%', '20 shares with three');
select is(pg_temp.told(21, 'punches'), 'P20 sent you 2 punches at Share Café 1 | 4 more for your reward. | the push too', 'who sent what, and where: in the list and on a locked screen');
select is(pg_temp.told(22, 'punches'), 'P20 sent you 1 punch at Share Café 1 | 5 more for your reward. | the push too', 'one is one punch');
-- 22 blocks 20 before the push went out: neither says the name any more.
select pg_temp.act(22, format('select public.block_person(%L)', pg_temp.uid(20)));
select is(pg_temp.told(22, 'punches'), 'A friend sent you 1 punch at Share Café 1 | 5 more for your reward. | the push too', 'after a block a push that waits names nobody either');
select is(pg_temp.told(23, 'punches'), 'P20 sent you 1 punch at Share Café 1 | 5 more for your reward. | the push too', 'and the others read what they read');
update private.push_outbox set status = 'sent' where user_id = pg_temp.uid(23);
select pg_temp.act(23, format('select public.block_person(%L)', pg_temp.uid(20)));
select is(pg_temp.told(23, 'punches'), 'A friend sent you 1 punch at Share Café 1 | 5 more for your reward. | P20 sent you 1 punch at Share Café 1 | 5 more for your reward.', 'one that went out went out');
-- Hidden before: still told, and only the one who hid the other reads no name.
select pg_temp.act(24, format('select public.hide_person(%L)', pg_temp.uid(25)));
select ok(pg_temp.order_for('g', 25, 2, '24:1 26:1') like '{%' and pg_temp.order_for('h', 24, 1, '25:1') like '{%', 'the two who are kept apart share with each other');
select is(pg_temp.told(24, 'punches') like '%A friend sent you 1 punch at Share Café 1 | % | the push too%' and pg_temp.told(25, 'punches') like '%P24 sent you 1 punch at Share Café 1 | % | the push too%', true, 'who hid the other reads no name, and the other cannot tell');
select is(pg_temp.told(26, 'punches'), 'P25 sent you 1 punch at Share Café 1 | 5 more for your reward. | the push too', 'the others do');

-- The barista takes the order back ---------------------------------------------------------------------------------
select is(pg_temp.undo(pg_temp.v('f')) ->> 'shared_back', '4', 'the order of 20 is undone');
select is(pg_temp.told(20, 'visit_undone'), 'A visit was undone at Share Café 1 | 5 punches from that visit were taken off. | the push too', 'the payer is told');
select is(pg_temp.told(21, 'visit_undone'), 'A visit was undone at Share Café 1 | 2 punches from a friend went off your card, because the order was undone at the counter. | the push too', 'and the friend');
select is(pg_temp.share(20, pg_temp.v('f'), '21:1'), '55000 undone', 'an undone order stays closed');
select is(pg_temp.options(20, pg_temp.v('f')) -> 'after', '[]'::jsonb, 'and offers nothing');
select is((select count(*)::int from public.notifications where user_id in (pg_temp.uid(20), pg_temp.uid(21)) and kind = 'visit_undone'), 2, 'each once');
-- It had filled the friend's card, and the drink was given: that stays, and only what went back is said.
select pg_temp.visit(27, 1, 5);
select ok(pg_temp.order_for('i', 28, 4, '27:3 29:1') like '{%', '27 has 5 and gets 3');
select pg_temp.redeem(27);
select is((pg_temp.undo(pg_temp.v('i')) - 'customer' - 'card' - 'visit_id' - 'xp_removed'), '{"status": "undone", "punches_removed": 4, "rewards_voided": [], "shared_back": 3, "shared_kept": 1}'::jsonb, 'the drink keeps the punch that was in it');
select is(pg_temp.told(27, 'visit_undone'), 'A visit was undone at Share Café 1 | 2 punches from a friend went off your card, because the order was undone at the counter. | the push too', 'the friend is told of the 2 that went');
select pg_temp.visit(30, 1, 5);
select ok(pg_temp.order_for('j', 28, 1, '30:1') like '{%', '30 has 5 and gets the last one');
select pg_temp.redeem(30);
select is(pg_temp.undo(pg_temp.v('j')) ->> 'shared_kept', '1', 'the one punch is in the drink');
select is(pg_temp.told(30, 'visit_undone'), null, 'nothing went off the friend''s card, so there is nothing to tell');
select is(pg_temp.told(28, 'visit_undone') like '%, A visit was undone at Share Café 1 | 1 punch from that visit was taken off. | the push too', true, 'the payer is told all the same');

select ok(pg_temp.sound(), 'every card is the sum of its ledger');
select ok(not exists (select 1 from unnest(array['anon', 'authenticated']) r where has_function_privilege(r, 'private.plan_share(uuid, uuid, jsonb, integer)', 'execute')), 'the plan is not for the app');
select * from finish();
rollback;
