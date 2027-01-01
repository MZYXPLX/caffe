-- What a shared punch says of other people (20270128150000_share_names.sql): one rule for the name in the notice, the push and
-- the history; nobody reads there that they were hidden, or whether the other removed them, blocked them or left; nobody
-- learns where a friend works; and a reward that went with a friend's undone order is not "ready" any more. Names are invented.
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
-- "3/6 +1" is 3 punches on a card of 6 and one reward ready.
create function pg_temp.card(n integer, brand integer default 1) returns text language sql as $$
  select (c ->> 'punches') || '/' || (c ->> 'slots') || case when c ->> 'rewards_ready' <> '0' then ' +' || (c ->> 'rewards_ready') else '' end
    from private.card_state(pg_temp.uid(n), pg_temp.uid(100 + brand)) c
$$;
create function pg_temp.can_share(n integer, v uuid) returns integer language sql as $$
  select (pg_temp.act(n, format('select public.share_options(%L)', v))::jsonb ->> 'can_share')::integer
$$;
create function pg_temp.befriend(a integer, b integer) returns void language sql as $$
  insert into private.friends (person_a, person_b) values (least(pg_temp.uid(a), pg_temp.uid(b)), greatest(pg_temp.uid(a), pg_temp.uid(b)))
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
select pg_temp.befriend(a, b) from generate_series(10, 39) a, generate_series(10, 39) b where a < b;
insert into public.devices (id, user_id, platform, push_token)
select pg_temp.uid(2000 + n), pg_temp.uid(n), 'android', 'ExponentPushToken[names' || n || ']' from generate_series(1, 40) n;

create function pg_temp.options(n integer, v uuid) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.share_options(%L)', v))::jsonb
$$;
create function pg_temp.friends(n integer, v uuid) returns text language sql as $$
  select string_agg((f ->> 'name') || ' ' || (f ->> 'can_receive'), ', ' order by o) from jsonb_array_elements(pg_temp.options(n, v) -> 'friends') with ordinality x(f, o)
$$;
-- The notices of a kind, and what the push of each says.
create function pg_temp.told(n integer, p_kind text) returns text language sql as $$
  select string_agg(concat_ws(' | ', m.title, m.body, case when o.title = m.title and o.body = m.body then 'the push too, ' || o.status else o.title || ' | ' || o.body end), ', ' order by m.id)
    from public.notifications m left join private.push_outbox o on o.notification_id = m.id
   where m.user_id = pg_temp.uid(n) and m.kind = p_kind
$$;
-- The three places where the other person of a share is named.
create function pg_temp.names(n integer) returns text language sql as $$
  select (select string_agg(split_part(m.title, ' sent you', 1), ' ' order by m.id) from public.notifications m where m.user_id = pg_temp.uid(n) and m.source_key like 'share:%')
    || ' | ' || (select string_agg(split_part(o.title, ' sent you', 1), ' ' order by o.id) from private.push_outbox o where o.user_id = pg_temp.uid(n) and o.kind = 'punches' and o.title like '% sent you %')
    || ' | ' || (select string_agg(coalesce(s -> 'person' ->> 'name', 'A friend'), ' ' order by o desc)
                   from jsonb_array_elements(pg_temp.act(n, 'select public.my_punch_shares()')::jsonb) with ordinality x(s, o))
$$;
-- Everything a person is told of shares, without whose number it is: the history, the notices with their times, and the pushes.
create function pg_temp.everything(n integer) returns text language sql as $$
  select concat_ws(E'\n',
    (select string_agg(((s - 'id' - 'visit_id') #- '{person,id}')::text, ' ' order by o) from jsonb_array_elements(pg_temp.act(n, 'select public.my_punch_shares()')::jsonb) with ordinality x(s, o)),
    (select string_agg(concat_ws(' ', m.kind, m.title, m.body, m.target, m.created_at, m.read_at), ' ' order by m.id) from public.notifications m where m.user_id = pg_temp.uid(n)),
    (select string_agg(concat_ws(' ', o.kind, o.title, o.body, o.status, o.error), ' ' order by o.id) from private.push_outbox o where o.user_id = pg_temp.uid(n)))
$$;
create function pg_temp.leave(n integer) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated', 'amr',
    jsonb_build_array(jsonb_build_object('method', 'oauth', 'timestamp', extract(epoch from now())::bigint)))::text, true);
  return public.delete_my_account()::text;
end $$;

-- A reward that went with a friend's undone order --------------------------------------------------------------------------
-- 11 has 5 of 6 and 12 none; 13 has a reward of their own, and 5 of 6.
select pg_temp.visit(11, 1, 5), pg_temp.visit(13, 1, 11);
select ok(pg_temp.order_for('a', 10, 10, '11:1 12:1 13:7') like '{%', '10 shares with three');
select is(pg_temp.card(11) || ', ' || pg_temp.card(12) || ', ' || pg_temp.card(13), '0/6 +1, 1/6, 0/6 +3', 'which fills a card of 11 and two of 13');
update public.rewards set expires_at = now() + interval '7 days' where user_id = pg_temp.uid(11);
select private.tell_rewards_ending();
select is(pg_temp.told(11, 'reward_ready') || ', ' || split_part(pg_temp.told(11, 'reward_ending'), ' ', 1), 'P10 sent you 1 punch at Share Café 1 | Your card is full. A free drink is ready. Get it at the counter. | the push too, waiting, Your', '11 is told that it is ready, and when it ends');
select is((select count(*)::int from public.notifications where user_id = pg_temp.uid(13) and kind = 'reward_ready'), 2, '13 is told twice: of the order, and of what a friend sent');
select is(pg_temp.undo(pg_temp.v('a')) ->> 'shared_back', '9', 'the order is undone');
select is(pg_temp.card(11) || ', ' || coalesce(pg_temp.card(12), '-') || ', ' || pg_temp.card(13), '5/6, 0/6, 5/6 +1', 'and the cards are as before');
select is((select string_agg(kind, ' ' order by id) from public.notifications where user_id = pg_temp.uid(11)), 'punches visit_undone', 'the list of 11 says of no reward that it is ready or ends');
select is((select string_agg(o.kind || ' ' || o.status, ', ' order by o.id) from private.push_outbox o where o.user_id = pg_temp.uid(11)),
  'punches waiting, reward_ready dropped, reward_ending dropped, visit_undone waiting', 'and neither does a push that waited');
select is(pg_temp.told(11, 'visit_undone'), 'A visit was undone at Share Café 1 | 1 punch from a friend went off your card, because the order was undone at the counter. Your reward went with it. | the push too, waiting', 'they are told that it went');
select is(pg_temp.told(12, 'visit_undone'), 'A visit was undone at Share Café 1 | 1 punch from a friend went off your card, because the order was undone at the counter. | the push too, waiting', 'no word of a reward to somebody who had none');
select is(pg_temp.told(13, 'visit_undone'), 'A visit was undone at Share Café 1 | 7 punches from a friend went off your card, because the order was undone at the counter. Your rewards went with it. | the push too, waiting', 'two went');
select is((select string_agg(r.id::text, ' ') from public.rewards r where r.user_id = pg_temp.uid(13) and r.voided_at is null),
  (select string_agg(split_part(source_key, ':', 2), ' ') from public.notifications where user_id = pg_temp.uid(13) and kind = 'reward_ready'), 'and the one that stays is still in the list');

-- The payer's own, the same: 14 has 5 of 6 and a reward from before, and an order of 8 fills two.
select pg_temp.visit(14, 1, 11);
insert into v values ('own', pg_temp.visit(14, 1, 8));
select is(pg_temp.card(14), '1/6 +3', '14 has three rewards');
select is(pg_temp.undo(pg_temp.v('own')) ->> 'status', 'undone', 'the last order is undone');
select is(pg_temp.card(14), '5/6 +1', 'and two of them went');
select is(pg_temp.told(14, 'visit_undone'), 'A visit was undone at Share Café 1 | 8 punches from that visit were taken off. Your rewards went with it. | the push too, waiting', '14 is told');
select is((select string_agg(split_part(source_key, ':', 2), ' ') from public.notifications where user_id = pg_temp.uid(14) and kind = 'reward_ready'),
  (select string_agg(r.id::text, ' ') from public.rewards r where r.user_id = pg_temp.uid(14) and r.voided_at is null), 'and only the one they have is in the list');
-- A reward that went when the payer shared it is not the undo's.
insert into v values ('s', pg_temp.visit(16, 1, 6));
select ok(pg_temp.share(16, pg_temp.v('s'), '17:2') like '{%', '16 shares two of a full card');
select is(pg_temp.undo(pg_temp.v('s')) ->> 'status', 'undone', 'and the order is undone');
select is(pg_temp.told(16, 'visit_undone'), 'A visit was undone at Share Café 1 | 6 punches from that visit were taken off. | the push too, waiting', 'the undo took no reward: it had gone before');

-- Where a friend works -----------------------------------------------------------------------------------------------------
-- 1 is a friend of 2, 3, 4 and of 9, who works at another café of the brand. 40 is no friend. 5 is a friend of 9 only, 6 of nobody.
select pg_temp.befriend(5, 9);
insert into v values ('w', pg_temp.visit(1, 1, 3)), ('w5', pg_temp.visit(5, 1, 1)), ('w6', pg_temp.visit(6, 1, 1)), ('other', pg_temp.visit(1, 3, 1));
select is(pg_temp.friends(1, pg_temp.v('w')), 'P02 true, P03 true, P04 true', 'who cannot get them is not in the list');
select is(pg_temp.friends(1, pg_temp.v('other')), 'P02 true, P03 true, P04 true, P09 true', 'and is in it at the cafés of another brand');
select is(pg_temp.options(5, pg_temp.v('w5')) - 'visit_id', pg_temp.options(6, pg_temp.v('w6')) - 'visit_id', 'nobody who can get them and no friends at all: the same answer');
-- With its words, which act() leaves out.
create function pg_temp.said(n integer, q text) returns text language plpgsql as $$
declare
  v_state text;
  v_detail text;
  v_message text;
  v_hint text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  execute q;
  return 'done';
exception when others then
  get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail, v_message = message_text, v_hint = pg_exception_hint;
  return concat_ws(' | ', v_state, v_detail, v_message, nullif(v_hint, ''));
end $$;
create function pg_temp.both(t text) returns text language sql as $$
  select string_agg(distinct pg_temp.said(1, format(q, pg_temp.v('w'), pg_temp.to_people(t))), ' / ')
    from unnest(array['select public.share_preview(%L, %L)', 'select public.share_punches(%L, %L, ''{}'', gen_random_uuid())']) q
$$;
select is(pg_temp.both('40:1'), 'CF113 | not_friends | punches go to friends', 'somebody who is no friend');
select is(pg_temp.both('9:1'), pg_temp.both('40:1'), 'a friend who works there: the same words');
select is(pg_temp.both('2:1 9:1'), pg_temp.both('2:1 40:1'), 'also beside another friend');
select is(pg_temp.both('9:20'), pg_temp.both('40:20'), 'and also when it asks for too many');
select is(pg_temp.both('2:20'), 'CF112 | not_enough | fewer punches are left to share', 'which a friend who can get them hears of');
select is((select count(*)::int from private.punch_shares where visit_id = pg_temp.v('w')), 0, 'nothing was written');
update public.cafe_staff set removed_at = now() where user_id = pg_temp.uid(9);
select is(pg_temp.friends(1, pg_temp.v('w')), 'P02 true, P03 true, P04 true, P09 true', 'once they stop working there, they are one of the friends');

-- Hidden ---------------------------------------------------------------------------------------------------------------------
-- 20 hid 21 before, 22 hid 20 before; 23 hid nobody. The one who hid reads "A friend", in all three places, and nobody else.
select pg_temp.act(20, format('select public.hide_person(%L)', pg_temp.uid(21))), pg_temp.act(22, format('select public.hide_person(%L)', pg_temp.uid(20)));
insert into v values ('h', pg_temp.visit(20, 1, 3));
create temp table answer as select pg_temp.share(20, pg_temp.v('h'), '21:1 22:1 23:1')::jsonb as r;
select is((select string_agg(coalesce(s -> 'person' ->> 'name', '-'), ' ' order by coalesce(s -> 'person' ->> 'name', '-')) from answer, jsonb_array_elements(r -> 'shares') s), '- P22 P23', 'the payer reads no name of the one they hid');
select is(pg_temp.names(21), 'P20 | P20 | P20', 'who was hidden by the payer cannot tell: the name is in the notice, the push and the history');
select is(pg_temp.names(23), 'P20 | P20 | P20', 'as for somebody who was not hidden');
select is(pg_temp.names(22), 'A friend | A friend | A friend', 'who hid the payer reads no name');
select is((select string_agg(coalesce(s -> 'person' ->> 'name', '-'), ' ' order by coalesce(s -> 'person' ->> 'name', '-')) from jsonb_array_elements(pg_temp.act(20, 'select public.my_punch_shares()')::jsonb) s), '- P22 P23', 'nor does the payer learn who hid them');
create temp table kept as select n, pg_temp.everything(n) as t from generate_series(20, 23) n;
select pg_temp.act(20, format('select public.hide_person(%L)', pg_temp.uid(23)));
select is(pg_temp.everything(23), (select t from kept where n = 23), 'hidden afterwards: nothing changes for them');
select pg_temp.act(23, format('select public.hide_person(%L)', pg_temp.uid(20)));
select is(pg_temp.names(23), 'A friend | A friend | A friend', 'who hides afterwards loses the name everywhere');
select pg_temp.act(23, format('select public.unhide_person(%L)', pg_temp.uid(20)));
select is(pg_temp.names(23), 'P20 | P20 | P20', 'and has it back when they stop');
update private.push_outbox set status = 'sent' where user_id = pg_temp.uid(23);
select pg_temp.act(23, format('select public.hide_person(%L)', pg_temp.uid(20)));
select is(pg_temp.names(23), 'A friend | P20 | A friend', 'a push that went out went out');

-- Removed, blocked, or gone ----------------------------------------------------------------------------------------------------
-- The same share three times: 24, 25 and 26 pay, for 27, 28 and 29. And 30 pays for 31, 32 and 33. One name for all.
update public.users set display_name = 'Sana Example' where id in (select pg_temp.uid(n) from generate_series(24, 33) n);
select ok(bool_and(pg_temp.order_for('r' || n, n, 2, (n + 3) || ':1') like '{%'), 'three pay for three') from generate_series(24, 26) n;
select ok(pg_temp.order_for('r30', 30, 3, '31:1 32:1 33:1') like '{%', 'and one for three');
select is((select count(distinct pg_temp.everything(n))::int from generate_series(27, 29) n), 1, 'the three read the same');
select is(pg_temp.names(27), 'Sana | Sana | Sana', 'with the name');
update public.notifications set read_at = now() where user_id = pg_temp.uid(28) or user_id = pg_temp.uid(27) or user_id = pg_temp.uid(29);
select pg_temp.act(24, format('select public.remove_friend(%L)', pg_temp.uid(27))), pg_temp.act(25, format('select public.block_person(%L)', pg_temp.uid(28))), pg_temp.leave(26);
select is(pg_temp.names(27), 'A friend | A friend | A friend', 'removed: the name is gone from all three');
select is(pg_temp.everything(28), pg_temp.everything(27), 'blocked: every word is the same');
select is(pg_temp.everything(29), pg_temp.everything(27), 'gone: too');
select pg_temp.act(31, format('select public.remove_friend(%L)', pg_temp.uid(30))), pg_temp.act(32, format('select public.block_person(%L)', pg_temp.uid(30))), pg_temp.leave(33);
select is((select count(distinct s - 'id')::int || ' ' || count(*) || ' ' || count(s ->> 'person') from jsonb_array_elements(pg_temp.act(30, 'select public.my_punch_shares()')::jsonb) s), '1 3 0', 'the payer reads three shares with nobody, all alike');
select is((select count(distinct s - 'id')::int || ' ' || count(*) || ' ' || count(s ->> 'person') from jsonb_array_elements(pg_temp.options(30, pg_temp.v('r30')) -> 'shares') s), '1 3 0', 'also at the order');
select is((select count(distinct s - 'id')::int || ' ' || count(*) || ' ' || count(s ->> 'person')
             from jsonb_array_elements(pg_temp.act(30, format('select public.share_punches(%L, %L, ''{}'', %L)', pg_temp.v('r30'), pg_temp.to_people('31:1'),
               (select request_id from private.punch_shares where visit_id = pg_temp.v('r30') limit 1)))::jsonb -> 'shares') s), '1 3 0', 'and when the phone sends the same request again');

-- Friends again.
select pg_temp.befriend(24, 27);
select is(pg_temp.names(27), 'Sana | Sana | Sana', 'friends again: the name is back');
select pg_temp.act(25, format('select public.unblock_person(%L)', pg_temp.uid(28)));
select is(pg_temp.names(28), 'A friend | A friend | A friend', 'a block that ends does not bring it back, as it does not bring back the friend');
select ok(private.restore_account(a.id) is not null, 'an account that comes back') from private.archived_accounts a where a.user_id = pg_temp.uid(26);
select is(pg_temp.names(29), 'Sana | Sana | Sana', 'brings its friends and its name');
-- 35 leaves with a notice that names 34, and 34 leaves before 35 is back.
update public.users set display_name = 'Omar Example' where id = pg_temp.uid(34);
select ok(pg_temp.order_for('z', 34, 1, '35:1') like '{%', '34 shares with 35');
select pg_temp.leave(35), pg_temp.leave(34);
select private.restore_account(a.id) from private.archived_accounts a where a.user_id = pg_temp.uid(35);
select is((select string_agg(title, ', ') from public.notifications where user_id = pg_temp.uid(35)), 'A friend sent you 1 punch at Share Café 1', 'a notice that is put back names nobody who has left meanwhile');

-- Nobody asks for a name directly ---------------------------------------------------------------------------------------------
select is(pg_temp.act(1, 'select private.share_name(gen_random_uuid(), gen_random_uuid())'), '42501', 'not with the function itself');

select * from finish();
rollback;
