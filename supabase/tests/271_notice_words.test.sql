-- The notices about cards, rewards and reviews (20270128110000_notice_words.sql): their words in the list and on a locked
-- screen, what a tap opens, the switch that stops the push, the end of a reward once and not for a used one, and when the
-- app may ask for notifications. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b2710000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

insert into auth.users (id, phone) select pg_temp.uid(n), '92302710' || lpad(n::text, 4, '0') from generate_series(1, 40) n;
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
select private.secret_digest('tok-271-' || n), pg_temp.uid(400 + n), pg_temp.uid(200 + n), pg_temp.uid(300 + n), now(), now() + interval '12 hours'
  from generate_series(1, 3) n;
create function pg_temp.undo(v uuid, cafe integer default 1) returns jsonb language sql as $$
  select public.staff_undo_visit('tok-271-' || cafe, v)
$$;
-- A visit, and a share of it: "2:1 3:2".
create function pg_temp.order_for(k text, n integer, drinks integer, t text) returns text language plpgsql as $$
begin
  insert into v values (k, pg_temp.visit(n, 1, drinks));
  return pg_temp.share(n, pg_temp.v(k), t);
end $$;
select pg_temp.befriend(a, b) from generate_series(10, 30) a, generate_series(10, 30) b where a < b;

insert into public.devices (id, user_id, platform, push_token)
select pg_temp.uid(2000 + n), pg_temp.uid(n), 'android', 'ExponentPushToken[words' || n || ']' from generate_series(1, 40) n;
-- Everything somebody was told since the last look: kind | title | line | what it opens | the push, when it says something else.
create function pg_temp.news(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  select string_agg(concat_ws(' | ', m.kind, m.title, m.body, m.target ->> 'screen',
                              case when o.id is null then 'no push' when (o.title, o.body) <> (m.title, m.body) then 'push: ' || o.title || ' | ' || o.body end),
                    E'\n' order by m.id) into r
    from public.notifications m left join private.push_outbox o on o.notification_id = m.id
   where m.user_id = pg_temp.uid(n);
  delete from public.notifications where user_id = pg_temp.uid(n);
  return r;
end $$;

-- The words, and what each opens ----------------------------------------------------------------------------------------
select pg_temp.visit(1, 1, 2);
select is(pg_temp.news(1), 'punches | 2 punches at Share Café 1 | 4 more for your reward. | card', 'two drinks');
select pg_temp.visit(1, 2, 1);
select is(pg_temp.news(1), 'punches | 1 punch at Share Café 2 | 3 more for your reward. | card', 'one');
select pg_temp.visit(1, 1, 4);
select is(pg_temp.news(1), 'punches | 4 punches at Share Café 1 | Your card is full. A free drink is ready. | card'
  || E'\nreward_ready | Your reward is ready at Share Café 1 | 1 free drink. Get it at the counter. | reward', 'a full card: the punches open the card, the reward opens the reward');
select pg_temp.redeem(1);
select is(pg_temp.news(1), 'reward_used | You used your reward at Share Café 1 | 1 free drink. Your card is at 1 of 6. | card', 'the reward is given');
select pg_temp.visit(2, 1, 5);
select pg_temp.news(2);
select ok(pg_temp.order_for('a', 3, 2, '2:1') like '{%' is not true, 'strangers do not share');
select pg_temp.befriend(3, 2);
select ok(pg_temp.share(3, pg_temp.v('a'), '2:1') like '{%', 'friends do');
select is(pg_temp.news(2), 'punches | P03 sent you 1 punch at Share Café 1 | Your card is full. A free drink is ready. | card'
  || E'\nreward_ready | Your reward is ready at Share Café 1 | 1 free drink. Get it at the counter. | reward', 'a friend filled the card: the same two');

-- The switches of 7.3 ---------------------------------------------------------------------------------------------------------
select is((select string_agg(k.kind || ' ' || coalesce(k.switch, '-'), ', ' order by k.kind) from private.notice_kinds k
            where k.kind in ('punches', 'visit_undone', 'reward_ready', 'reward_ending', 'reward_used', 'card_here', 'review_reply', 'owner', 'team', 'message')),
  'card_here -, message -, owner -, punches punches, review_reply -, reward_ending rewards, reward_ready rewards, reward_used rewards, team -, visit_undone punches',
  'punches and rewards have a switch each, the others here have none');
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(103), 'New Brand', 6, '6 punches = 1 slice of cake');
insert into public.cafes (id, name, location, area, city, status, has_card)
values (pg_temp.uid(210), 'New Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Share Area', 'Shareville', 'live', false);
select pg_temp.act(n, format('select public.ask_for_card(%L)', pg_temp.uid(210))) from generate_series(4, 5) n;
select pg_temp.act(4, $$select public.set_notice_switch('rewards', false)$$);
update public.cafes set brand_id = pg_temp.uid(103), has_card = true where id = pg_temp.uid(210);
select is(pg_temp.news(4), 'card_here | New Café now has a punch card | 6 punches = 1 slice of cake | cafe', 'it reaches somebody who wants no pushes about rewards');
select is(pg_temp.news(6), null, 'and nobody who did not ask');
update public.cafes set has_card = false where id = pg_temp.uid(210);
update public.cafes set has_card = true where id = pg_temp.uid(210);
select is(pg_temp.news(4), null, 'once');
select pg_temp.visit(4, 1, 6);
select is(pg_temp.news(4), 'punches | 6 punches at Share Café 1 | Your card is full. A free drink is ready. | card'
  || E'\nreward_ready | Your reward is ready at Share Café 1 | 1 free drink. Get it at the counter. | reward | no push', 'a reward is then in the list only');

-- A reward ends ------------------------------------------------------------------------------------------------------------------
select pg_temp.visit(n, 1, 6) from generate_series(7, 10) n;
update public.rewards set expires_at = now() + interval '7 days' where user_id in (pg_temp.uid(7), pg_temp.uid(8), pg_temp.uid(9));
update public.rewards set expires_at = now() + interval '9 days' where user_id = pg_temp.uid(10);
select pg_temp.redeem(8);
insert into v select 'b', id from public.visits where user_id = pg_temp.uid(9);
select is(pg_temp.undo(pg_temp.v('b')) ->> 'status', 'undone', 'the order of 9 is undone');
select pg_temp.news(n) from generate_series(7, 10) n;
select private.tell_rewards_ending();
select is(pg_temp.news(7), 'reward_ending | Your reward at Share Café 1 ends in 7 days | 1 free drink. Get it at the counter. | reward', '7 days before');
select is(coalesce(pg_temp.news(8), '-') || coalesce(pg_temp.news(9), '-') || coalesce(pg_temp.news(10), '-'), '---', 'not for one that was used, undone, or ends later');
update public.rewards set expires_at = now() + interval '7 days' where user_id = pg_temp.uid(10);
select private.tell_rewards_ending();
select private.tell_rewards_ending();
select is((select count(*)::int from public.notifications where user_id = pg_temp.uid(10) and kind = 'reward_ending'), 1, 'once for each reward');
-- The push waits a moment, and the drink is given meanwhile.
create function pg_temp.pushes(n integer) returns text language sql as $$
  select string_agg(o.kind || ' ' || o.status || coalesce(' ' || o.error, ''), ', ' order by o.id) from private.push_outbox o where o.user_id = pg_temp.uid(n)
$$;
select pg_temp.visit(13, 1, 6);
update public.rewards set expires_at = now() + interval '7 days' where user_id = pg_temp.uid(13);
select private.tell_rewards_ending();
select is(pg_temp.pushes(13), 'punches waiting, reward_ready waiting, reward_ending waiting', 'three pushes on their way');
select pg_temp.redeem(13);
select is(pg_temp.pushes(13), 'punches waiting, reward_ready dropped taken back, reward_ending dropped taken back, reward_used waiting', 'one that is used is not ready and does not end');
select pg_temp.visit(11, 1, 6);
insert into v select 'c', id from public.visits where user_id = pg_temp.uid(11);
select pg_temp.undo(pg_temp.v('c'));
select is(pg_temp.pushes(11), 'punches waiting, reward_ready dropped taken back, visit_undone waiting', 'nor one that was undone');
select is((select count(*)::int from public.notifications where user_id = pg_temp.uid(11) and kind = 'reward_ready'), 0, 'and the list does not say that it is ready, because the undo took it back');
select is((select body from public.notifications where user_id = pg_temp.uid(11) and kind = 'visit_undone'), '6 punches from that visit were taken off. Your reward went with it.', 'the notice of the undo says that it went');
select is((select schedule from cron.job where jobname = 'commotion-daily-rewards-ending'), '0 7 * * *', 'told at noon in Lahore');

-- The team took something off a page -----------------------------------------------------------------------------------------------
select private.tell(pg_temp.uid(12), 'community', 'The Commotion team removed a photo from your page', 'It shows somebody else.', null, 'page_photo:271');
select private.tell(pg_temp.uid(12), 'community', 'The Commotion team removed an answer from your page', 'It has a phone number.', null, 'page_prompt:271');
select is(pg_temp.news(12), 'community | The Commotion team removed a photo from your page | It shows somebody else. | push: A message from the Commotion team | Open the app to read it.'
  || E'\ncommunity | The Commotion team removed an answer from your page | It has a phone number. | push: A message from the Commotion team | Open the app to read it.', 'a locked screen does not say what');

-- When the app may ask (18.3) ------------------------------------------------------------------------------------------------------
create function pg_temp.due(n integer) returns text language sql as $$ select pg_temp.act(n, 'select public.notice_ask_due()') $$;
insert into public.communities (id, name, slug, kind, tag, area, often) values (pg_temp.uid(500), 'Words Circle', 'words-circle-271', 'Book circle', 'Books', 'Share Area', 'Every Thursday');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.uid(500 + n), pg_temp.uid(500), pg_temp.uid(201), 'Evening ' || n, now() + n * interval '3 days', now() + n * interval '3 days' + interval '2 hours', 10, 'confirmed' from generate_series(1, 2) n;
create function pg_temp.says(n integer, e integer, s text) returns void language sql as $$
  insert into public.event_rsvps (event_id, user_id, status, queued_at)
  values (pg_temp.uid(500 + e), pg_temp.uid(n), s::public.rsvp_status, case s when 'waitlist' then now() end)
  on conflict (event_id, user_id) do update set status = excluded.status, queued_at = excluded.queued_at
$$;
select is(pg_temp.due(20), 'false', 'nothing happened yet');
select pg_temp.says(20, 1, 'waitlist');
select is(pg_temp.due(20), 'false', 'waiting for a place is not going');
select pg_temp.says(20, 1, 'going');
select is(pg_temp.due(20), 'true', 'the first Going');
-- The app asked "Show your name?" then, and so did not ask this.
select pg_temp.says(20, 2, 'going');
select is(pg_temp.due(20), 'false', 'a second Going does not ask');
select pg_temp.says(20, 1, 'cancelled');
select is(pg_temp.due(20), 'false', 'also when the first was given up');
select pg_temp.visit(20, 1, 1);
select is(pg_temp.due(20), 'true', 'the next punch does');
-- Without the payment it stands on: here only the place matters.
alter table public.event_rsvps disable trigger event_rsvps_held_needs_payment;
select pg_temp.says(21, 1, 'held');
select is(pg_temp.due(21), 'true', 'a first place that was paid for counts');
select pg_temp.act(20, 'select public.mark_notice_asked()');
select is(pg_temp.due(20), 'false', 'asked');
update private.person_settings set asked_at = now() - interval '1 hour' where user_id = pg_temp.uid(20);
select pg_temp.visit(20, 1, 1);
select is(pg_temp.due(20), 'false', 'another punch does not ask again');
select pg_temp.visit(20, 1, 4);
select is(pg_temp.due(20), 'true', 'the first full card does');
select pg_temp.act(20, 'select public.mark_notice_asked()');
select pg_temp.visit(20, 1, 6);
select is(pg_temp.due(20), 'false', 'and after that nothing');

select ok(not exists (select 1 from unnest(array['anon', 'authenticated']) r where has_function_privilege(r, 'private.drop_reward_pushes()', 'execute')), 'the trigger is not for the app');
select * from finish();
rollback;
