-- The barista's undo and shared punches (20261231130000_undo_shared.sql): they come back from the friend, also
-- out of a card they filled; a reward the friend collected stays and is flagged; punches that came to the payer
-- in the meantime stay; and, whatever order things happen in, no punch is lost or made. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b1120000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

insert into auth.users (id, phone) select pg_temp.uid(n), '92301120' || lpad(n::text, 4, '0') from generate_series(1, 40) n;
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
select private.secret_digest('tok-112-' || n), pg_temp.uid(400 + n), pg_temp.uid(200 + n), pg_temp.uid(300 + n), now(), now() + interval '12 hours'
  from generate_series(1, 3) n;
create function pg_temp.undo(v uuid, cafe integer default 1) returns jsonb language sql as $$
  select public.staff_undo_visit('tok-112-' || cafe, v)
$$;
-- A visit, and a share of it: "2:1 3:2".
create function pg_temp.order_for(k text, n integer, drinks integer, t text) returns text language plpgsql as $$
begin
  insert into v values (k, pg_temp.visit(n, 1, drinks));
  return pg_temp.share(n, pg_temp.v(k), t);
end $$;
select pg_temp.befriend(a, b) from generate_series(10, 30) a, generate_series(10, 30) b where a < b;

-- A plain one ------------------------------------------------------------------------------------------------
select ok(pg_temp.order_for('a', 10, 4, '11:1 12:2') like '{%', '10 buys 4 and shares 3');
select is(pg_temp.undo(pg_temp.v('a')) - 'customer' - 'card' - 'visit_id' - 'xp_removed',
  '{"status": "undone", "punches_removed": 4, "rewards_voided": [], "shared_back": 3, "shared_kept": 0}'::jsonb, 'the undo says that 3 came back');
select is(pg_temp.card(10) || ' ' || pg_temp.card(11) || ' ' || pg_temp.card(12), '0/6 0/6 0/6', 'nobody has any');
select is((select count(*)::int from public.cards where user_id in (pg_temp.uid(11), pg_temp.uid(12))), 0, 'a card that only the share started is gone');
select is((select string_agg(punches || ' ' || taken_back, ', ' order by punches) from private.punch_shares where visit_id = pg_temp.v('a')), '1 1, 2 2', 'the record stays, with what came back');
select is((select title || ' | ' || body from public.notifications where user_id = pg_temp.uid(12) and kind = 'visit_undone'),
  'A visit was undone at Share Café 1 | 2 punches from a friend went off your card, because the order was undone at the counter.', 'the friend is told');
select is((select title || ' | ' || body from public.notifications where user_id = pg_temp.uid(10) and kind = 'visit_undone'),
  'A visit was undone at Share Café 1 | 4 punches from that visit were taken off.', 'and so is the payer');
select is((select count(*)::int from public.season_totals where user_id = pg_temp.uid(10)), 0, 'the XP went as always');
select is((pg_temp.undo(pg_temp.v('a')) ->> 'status'), 'already_undone', 'once only');
select is(pg_temp.share(10, pg_temp.v('a'), '11:1'), '55000 undone', 'an undone order is not shared');
select is(pg_temp.can_share(10, pg_temp.v('a')), 0, 'and says so');
insert into v values ('a2', pg_temp.visit(10, 1, 2));
select is(pg_temp.undo(pg_temp.v('a2')) ? 'shared_back', false, 'an order with no shares answers as before');

-- It filled the friend's card ---------------------------------------------------------------------------------
select pg_temp.visit(13, 1, 5);
select ok(pg_temp.order_for('b', 14, 3, '13:3') like '{%', '13 has 5 and gets 3');
select is(pg_temp.card(13), '2/6 +1', 'a reward and 2');
select is(pg_temp.undo(pg_temp.v('b')) ->> 'shared_back', '3', 'undone');
select is(pg_temp.card(13), '5/6', '13 is back at 5, without the reward');
select is((select string_agg(reason || delta, ' ' order by id) from public.punch_ledger where user_id = pg_temp.uid(13)),
  'visit5 share_in3 card_full-6 undo-3 undo6', 'the ledger reverses each row');

-- The friend has collected it ---------------------------------------------------------------------------------
select pg_temp.visit(15, 1, 5);
select ok(pg_temp.order_for('c', 16, 4, '15:3') like '{%', '15 has 5 and gets 3');
select pg_temp.redeem(15);
select is(pg_temp.undo(pg_temp.v('c')) - 'customer' - 'card' - 'visit_id' - 'xp_removed',
  '{"status": "undone", "punches_removed": 4, "rewards_voided": [], "shared_back": 2, "shared_kept": 1}'::jsonb, 'the undo works: 2 come back and 1 is in the drink');
select is(pg_temp.card(16) || ' ' || pg_temp.card(15), '0/6 0/6', 'the payer has none, and the friend none on the new card');
select ok((select redeemed_at is not null and voided_at is null from public.rewards where user_id = pg_temp.uid(15)), 'the collected reward is left alone');
select is((select concat_ws(' ', status, user_id = pg_temp.uid(15), visit_id = pg_temp.v('c'), cafe_id = pg_temp.uid(201), staff_id = pg_temp.uid(301), detail) from public.flags where kind = 'share_kept'),
  'open t t t t {"punches": 1}', 'and the team gets a flag');
select is((select count(*)::int from public.flags where user_id = pg_temp.uid(13)), 0, 'which the others did not');

-- What the friend bought since stays theirs --------------------------------------------------------------------
select pg_temp.visit(17, 1, 5);
select ok(pg_temp.order_for('d', 18, 1, '17:1') like '{%', '17 has 5 and gets 1');
insert into v values ('d2', pg_temp.visit(17, 1, 2));
select is(pg_temp.card(17), '2/6 +1', 'then buys 2');
select pg_temp.undo(pg_temp.v('d'));
select is(pg_temp.card(17), '1/6 +1', '7 of their own: a full card and 1');
select is(pg_temp.undo(pg_temp.v('d2')) ->> 'status', 'undone', 'their own order can be undone too');
select is(pg_temp.card(17), '5/6', 'and leaves the 5');

-- The payer's own reward opened for it --------------------------------------------------------------------------
select pg_temp.visit(19, 1, 3);
select ok(pg_temp.order_for('e', 19, 4, '20:2') like '{%', '19 has 3, buys 4 and shares 2');
select is(pg_temp.card(19) || ' ' || pg_temp.card(20), '5/6 2/6', 'the reward went');
select is(pg_temp.undo(pg_temp.v('e')) -> 'rewards_voided', '[]'::jsonb, 'before the undo, so the undo takes none');
select is(pg_temp.card(19) || ' ' || pg_temp.card(20), '3/6 0/6', 'both are as before');
-- With the reward still there the undo takes it.
select ok(pg_temp.order_for('f', 19, 5, '20:2') like '{%', '3 and 5, of which 2 go');
select is(pg_temp.card(19), '0/6 +1', 'a full card');
select is(jsonb_array_length(pg_temp.undo(pg_temp.v('f')) -> 'rewards_voided'), 1, 'which the undo opens');
select is(pg_temp.card(19) || ' ' || pg_temp.card(20), '3/6 0/6', 'both are as before');

-- Punches that came to the payer since ----------------------------------------------------------------------------
select pg_temp.visit(21, 1, 1);
insert into v values ('g', pg_temp.visit(21, 1, 2));
select ok(pg_temp.order_for('h', 22, 3, '21:3') like '{%', '21 has 1, buys 2 and gets 3');
select is(pg_temp.card(21), '0/6 +1', 'full, by the friend''s punches');
select is(pg_temp.undo(pg_temp.v('g')) ->> 'status', 'undone', 'their own order is undone');
select is(pg_temp.card(21), '4/6', 'the card opens and the friend''s 3 stay');
insert into v values ('g2', pg_temp.visit(21, 1, 1));
select ok(pg_temp.order_for('h2', 23, 1, '21:1') like '{%', 'full again');
select pg_temp.redeem(21);
select is(pg_temp.undo(pg_temp.v('g2')), '{"status": "reward_used"}'::jsonb, 'once that reward is collected their order stands');
select is(pg_temp.undo(pg_temp.v('h2')) ->> 'shared_kept', '1', 'and the friend''s can still be undone');

-- Shared twice with one friend, before an order was shared once, who collected the newer of two rewards --------------
select pg_temp.befriend(35, 36);
select ok(pg_temp.order_for('l', 35, 4, '36:1') like '{%' and pg_temp.share_before(35, pg_temp.v('l'), 36, 3) = 'shared', '36 gets 1 and then 3 of one order');
select pg_temp.visit(36, 1, 8);
select is(pg_temp.card(36), '0/6 +2', 'and buys 8: two rewards');
update public.rewards set redeemed_at = now(), redeemed_cafe_id = cafe_id, redeemed_staff_id = pg_temp.uid(301)
 where id = (select l.reward_id from public.punch_ledger l where l.user_id = pg_temp.uid(36) and l.reason = 'card_full' order by l.id desc limit 1);
select is(pg_temp.undo(pg_temp.v('l')) - 'customer' - 'card' - 'visit_id' - 'xp_removed',
  '{"status": "undone", "punches_removed": 4, "rewards_voided": [], "shared_back": 4, "shared_kept": 0}'::jsonb, 'all 4 come back: they were in the older one');
select is(pg_temp.card(36), '2/6', '8 of their own: the drink they had, and 2');
select is((select count(*)::int from public.flags where user_id = pg_temp.uid(36)), 0, 'and there is nothing to flag');

-- The friend left ----------------------------------------------------------------------------------------------------
select ok(pg_temp.order_for('i', 24, 2, '25:2') like '{%', '25 gets 2');
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(25), 'role', 'authenticated', 'amr',
  jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, true);
select lives_ok('select public.delete_my_account()', 'and deletes the account');
select is((select to_user from private.punch_shares where visit_id = pg_temp.v('i')), null, 'the record keeps the share without the name');
select is(pg_temp.undo(pg_temp.v('i')) ->> 'status', 'undone', 'the undo works');
select is(pg_temp.card(24), '0/6', 'for the payer');
select is((select count(*)::int from public.flags where visit_id = pg_temp.v('i')), 0, 'and there is nothing to flag');
-- One who also bought something: their punches stand on an empty account.
select pg_temp.visit(26, 1, 1);
select ok(pg_temp.order_for('j', 24, 2, '26:2') like '{%', '26 gets 2');
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(26), 'role', 'authenticated', 'amr',
  jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, true);
select lives_ok('select public.delete_my_account()', 'and deletes the account');
select is(private.restore_account(a.id), '[]'::jsonb, 'the account comes back whole') from private.archived_accounts a where a.user_id = pg_temp.uid(26);
select is(pg_temp.card(26) || ' ' || (select to_user = pg_temp.uid(26) from private.punch_shares where visit_id = pg_temp.v('j')), '3/6 true', 'with the punches and the record');
select set_config('request.jwt.claims', '', true);

-- The café's numbers -------------------------------------------------------------------------------------------------
create temp table week as select null::text as at, null::jsonb as w where false;
select pg_temp.visit(27, 2, 3);
insert into v values ('k', pg_temp.visit(28, 2, 5));
update public.visits set created_at = now() - interval '23 hours 30 minutes' where cafe_id = pg_temp.uid(202);
insert into week values ('before', private.owner_week(pg_temp.uid(202)));
select ok(pg_temp.share(28, pg_temp.v('k'), '29:4') like '{%', '28 shares 4 of yesterday''s 5');
insert into week values ('after', private.owner_week(pg_temp.uid(202)));
select is((select w from week where at = 'after'), (select w from week where at = 'before'), 'a share changes no number of the café');

-- Whatever order things happen in --------------------------------------------------------------------------------------
-- Four friends buy, share, collect and have orders undone, in an order the seed decides: each seed has four people of
-- its own, so a seed that fails does the same steps again, alone or with the others. After each step:
--   every card is the sum of its ledger, and has room
--   everybody holds what they bought and still have, what they were given, and what an undo had to leave with them
--   an undo leaves with a friend exactly the punches that were in a reward they had collected
create temp table happened (kind text primary key, n integer not null);
create function pg_temp.many(p_seed integer, p_steps integer) returns text language plpgsql as $$
declare
  c_first constant integer := 1000 + p_seed * 10;
  c_people constant uuid[] := array(select pg_temp.uid(c_first + n) from generate_series(1, 4) n);
  v_step integer := 0;
  v_kind text := 'setting up';
  a integer;
  r text;
  v_visit uuid;
  v_wrong text;
  v_collected jsonb;
  v_last boolean;
begin
  insert into auth.users (id, phone) select pg_temp.uid(c_first + n), '92301120' || (c_first + n) from generate_series(1, 4) n;
  perform pg_temp.befriend(c_first + x, c_first + y) from generate_series(1, 4) x, generate_series(1, 4) y where x < y;
  perform setseed(p_seed / 1000.0);
  perform setval('pg_temp.windows', 100000, false);

  for v_step in 1..p_steps loop
    a := c_first + 1 + floor(random() * 4)::integer;
    r := null;
    v_collected := null;
    case floor(random() * 10)::integer
      when 0, 1, 2 then
        v_kind := 'visit';
        perform pg_temp.visit(a, 1, 1 + floor(random() * 14)::integer);
      when 3, 4, 5, 6 then
        -- Often the last order again, which is refused when it was shared.
        v_kind := 'share';
        v_last := random() < 0.6;
        select x.id into v_visit from public.visits x where x.user_id = pg_temp.uid(a) and x.undone_at is null
         order by case when v_last then -x.code_window end, md5(p_seed || ':' || v_step || ':' || x.code_window) limit 1;
        select string_agg(n || ':' || 1 + floor(random() * 4)::integer, ' ') into r
          from generate_series(c_first + 1, c_first + 4) n where n <> a and random() < 0.6;
        if v_visit is null or r is null then continue; end if;
        r := pg_temp.share(a, v_visit, r);
        if r not like '{%' and r not in ('CF112 not_enough', 'CF240 already_shared') then v_wrong := 'gave ' || r; end if;
        if r not like '{%' then v_kind := 'refused share'; end if;
      when 7 then
        -- Any that is ready: two that one order filled run out at the same moment, so either can come first.
        v_kind := 'collect';
        update public.rewards set redeemed_at = now(), redeemed_cafe_id = cafe_id, redeemed_staff_id = pg_temp.uid(301)
         where id = (select w.id from (select k.id, row_number() over (order by l.id) as n
                                         from public.rewards k join public.punch_ledger l on l.reward_id = k.id and l.reason = 'card_full'
                                        where k.user_id = pg_temp.uid(a) and k.redeemed_at is null and k.voided_at is null) w
                      order by md5(p_seed || ':' || v_step || ':' || w.n) limit 1);
        if not found then continue; end if;
      else
        v_kind := 'undo';
        select s.visit_id into v_visit from private.visit_results s join public.visits x on x.id = s.visit_id
         where x.user_id = pg_temp.uid(a) and x.undone_at is null order by s.seq desc limit 1;
        if v_visit is null then continue; end if;
        select jsonb_object_agg(s.id, coalesce((select o.collected from private.punch_sources(s.to_user, s.brand_id) o where o.share_id = s.id), 0))
          into v_collected from private.punch_shares s where s.visit_id = v_visit;
        r := pg_temp.undo(v_visit) ->> 'status';
        if r not in ('undone', 'reward_used') then v_wrong := 'gave ' || r; end if;
        v_kind := r;
        if r = 'undone' then
          select format('a friend kept %s of %s shared punches, and %s of them were in a reward they collected',
                        s.punches - s.taken_back, s.punches, v_collected ->> s.id::text) into v_wrong
            from private.punch_shares s
           where s.visit_id = v_visit and s.punches - s.taken_back <> (v_collected ->> s.id::text)::integer limit 1;
        end if;
    end case;
    insert into happened as h values (v_kind, 1) on conflict (kind) do update set n = h.n + 1;

    if v_wrong is null and not pg_temp.sound() then v_wrong := 'a card is not the sum of its ledger'; end if;
    if v_wrong is null then
      select format('person %s should hold %s punches and holds %s', right(e.id::text, 1), e.should, e.has) into v_wrong
        from (select p.id,
                (select coalesce(sum(x.drinks), 0) from public.visits x where x.user_id = p.id and x.undone_at is null)
                - (select coalesce(sum(s.punches), 0) from private.punch_shares s where s.from_user = p.id and s.taken_back is null)
                + (select coalesce(sum(s.punches - coalesce(s.taken_back, 0)), 0) from private.punch_shares s where s.to_user = p.id) as should,
                (select coalesce(sum(c.punches), 0) from public.cards c where c.user_id = p.id)
                + (select count(*) * 6 from public.rewards w where w.user_id = p.id and w.voided_at is null) as has
                from unnest(c_people) p(id)) e
       where e.should <> e.has limit 1;
    end if;
    if v_wrong is null and exists (select 1 from private.punch_shares s join public.visits x on x.id = s.visit_id
                where x.user_id = any (c_people) and x.undone_at is null group by x.id, x.drinks having sum(s.punches) > x.drinks or count(distinct s.request_id) > 1) then
      v_wrong := 'an order was shared twice';
    end if;
    if v_wrong is not null then
      return 'seed ' || p_seed || ', step ' || v_step || ', ' || v_kind || ': ' || v_wrong;
    end if;
  end loop;
  return 'sound';
exception when others then
  return 'seed ' || p_seed || ', after ' || v_kind || ': ' || sqlstate || ' ' || sqlerrm;
end $$;
select is(pg_temp.many(seed, case seed when 1 then 400 else 120 end), 'sound',
  'seed ' || seed || ': no punch is lost, made or on the wrong card') from generate_series(1, 30) seed;
-- What is not above: one order shared with one friend two to four times, before an order was shared once, who buys in between and collects any
-- one or two of their rewards. Then the undo leaves with them what was in a collected reward, and no more.
create function pg_temp.again(p_seed integer) returns text language plpgsql as $$
declare
  c_from constant integer := 2000 + p_seed * 2;
  c_to constant integer := c_from + 1;
  v_order uuid;
  v_should integer;
  r jsonb;
begin
  insert into auth.users (id, phone) select pg_temp.uid(n), '92301120' || n from unnest(array[c_from, c_to]) n;
  perform pg_temp.befriend(c_from, c_to);
  perform setseed(p_seed / 1000.0);
  if random() < 0.5 then perform pg_temp.visit(c_to, 1, 1 + floor(random() * 5)::integer); end if;
  v_order := pg_temp.visit(c_from, 1, 12);
  for i in 1..2 + floor(random() * 3)::integer loop
    perform pg_temp.share_before(c_from, v_order, c_to, 1 + floor(random() * 3)::integer);
    if random() < 0.7 then perform pg_temp.visit(c_to, 1, 1 + floor(random() * 8)::integer); end if;
  end loop;
  for i in 1..1 + floor(random() * 2)::integer loop
    update public.rewards set redeemed_at = now(), redeemed_cafe_id = cafe_id, redeemed_staff_id = pg_temp.uid(301)
     where id = (select w.id from (select k.id, row_number() over (order by l.id) as n
                                     from public.rewards k join public.punch_ledger l on l.reward_id = k.id and l.reason = 'card_full'
                                    where k.user_id = pg_temp.uid(c_to) and k.redeemed_at is null and k.voided_at is null) w
                  order by md5(p_seed || ':' || i || ':' || w.n) limit 1);
  end loop;
  select coalesce(sum(o.collected), 0) into v_should
    from private.punch_sources(pg_temp.uid(c_to), pg_temp.uid(101)) o where o.share_id is not null;
  r := pg_temp.undo(v_order);
  if r ->> 'status' <> 'undone' then return 'seed ' || p_seed || ': the undo gave ' || (r ->> 'status'); end if;
  if (r ->> 'shared_kept')::integer <> v_should then
    return format('seed %s: the friend kept %s, and %s were in a reward they collected', p_seed, r ->> 'shared_kept', v_should);
  end if;
  if not pg_temp.sound() then return 'seed ' || p_seed || ': a card is not the sum of its ledger'; end if;
  return null;
end $$;
select is((select string_agg(x.said, '; ' order by x.seed) from (select seed, pg_temp.again(seed) as said from generate_series(1, 100) seed) x), null,
  'an order shared more than once with a friend comes back whole, for 100 seeds');
-- Each kind of step has to have happened, or the seeds say little.
select is((select string_agg(k, ', ') from unnest(array['visit', 'share', 'refused share', 'collect', 'undone', 'reward_used']) k
            where coalesce((select h.n from happened h where h.kind = k), 0) < 30), null, 'every kind of step happened often');
select ok((select count(*) >= 5 from public.flags f where f.kind = 'share_kept' and f.user_id::text >= pg_temp.uid(1000)::text), 'and some undos met a collected reward');

select * from finish();
rollback;
