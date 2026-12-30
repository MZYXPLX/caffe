-- Who may put a price on an event, and what a price does (docs/contracts/paid-events.md).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('14100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '1410000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- One value as person n, or "code word" of the refusal; 0 is signed out, -1 the server.
create function pg_temp.as_person(n integer, q text) returns text language plpgsql as $$
declare v text; v_role text := case n when 0 then 'anon' when -1 then 'service_role' else 'authenticated' end;
begin
  perform set_config('request.jwt.claims', (jsonb_build_object('role', v_role)
    || case when n > 0 then jsonb_build_object('sub', pg_temp.uid(n)) else '{}' end)::text, true);
  perform set_config('role', v_role, true);
  begin
    execute q into v;
  exception when others then
    get stacked diagnostics v = pg_exception_detail;
    v := sqlstate || ' ' || coalesce(nullif(v, ''), sqlerrm);
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return v;
end $$;
create function pg_temp.verify(n integer, woman boolean) returns void language sql as $$
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
  values (pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', woman, 8, now(), now(), woman)
$$;
create function pg_temp.price(n integer, e integer, more text default '') returns text language sql as $$
  select pg_temp.as_person(n, format('select public.set_event_price(%L, 1500, ''until_24h'', ''Half back later.'', ''jazzcash'', ''Sana Example'', ''0300 1234567''%s)::text',
    pg_temp.id('e', e), more))
$$;
create function pg_temp.go(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.rsvp_going(%L) ->> ''status''', pg_temp.id('e', e)))
$$;
create function pg_temp.leave(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select concat_ws('' '', x ->> ''status'', x -> ''refund'' ->> ''state'', x -> ''refund'' ->> ''why'') from public.rsvp_cancel(%L) x', pg_temp.id('e', e)))
$$;
create function pg_temp.at(n integer, e integer) returns text language sql as $$
  select r.status::text from public.event_rsvps r where r.event_id = pg_temp.id('e', e) and r.user_id = pg_temp.uid(n)
$$;
create function pg_temp.pay(n integer, e integer) returns uuid language sql as $$
  select p.id from private.payments p where p.event_id = pg_temp.id('e', e) and p.user_id = pg_temp.uid(n) order by p.held_at desc limit 1
$$;
-- State, place, why it ended and the refund of the newest payment.
create function pg_temp.is_now(n integer, e integer) returns text language sql as $$
  select concat_ws(' ', p.state, p.place, p.ended, p.refund, p.refund_why) from private.payments p where p.id = pg_temp.pay(n, e)
$$;
create function pg_temp.send(n integer, e integer) returns text language plpgsql as $$
declare v text := pg_temp.as_person(n, format('select public.start_payment_proof(%L)::text', pg_temp.id('e', e)));
begin
  if v !~ '^\{' then return v; end if;
  return pg_temp.as_person(-1, format('select public.finish_payment_proof(%L, %L)::text', v::jsonb ->> 'id', v::jsonb ->> 'path'));
end $$;
create function pg_temp.answer(n integer, who integer, e integer, yes boolean, reason text default 'nothing_arrived', note text default '') returns text language sql as $$
  select pg_temp.as_person(n, format('select concat_ws('' '', x ->> ''state'', x ->> ''place'') from public.answer_payment(%L, %L, %L, %L) x',
    pg_temp.pay(who, e), yes, case when not yes then reason end, note))
$$;
-- As if the time of the hold had run out, and then the job of every minute.
create function pg_temp.late(n integer, e integer) returns void language sql as $$
  update private.payments p set until = now() - interval '1 second' where p.id = pg_temp.pay(n, e);
  select private.paid_events_job();
$$;
create function pg_temp.told(n integer, k text) returns bigint language sql as $$
  select count(*) from public.notifications x where x.user_id = pg_temp.uid(n) and split_part(x.source_key, ':', 1) = k
$$;
grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

-- People: 1 not verified, 2 and 11 to 16 verified men, 3 a verified woman, 4 the organiser and 5 a co-host, 6 a
-- barista of the host café, not verified, 8 its owner, verified, 9 an admin, 10 another community's organiser.
insert into auth.users (id, phone) select pg_temp.uid(n), '923001410' || lpad(n::text, 3, '0') from generate_series(1, 16) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '14100000-%';
select pg_temp.verify(n, n = 3) from unnest(array[2, 3, 4, 5, 8, 10, 11, 12, 13, 14, 15, 16]) n;
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b', 1), 'Lantern Roasters', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, address, status)
select true, pg_temp.id('c', n), pg_temp.id('b', 1), name, null, extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', n || ' Copperfield Road, Gulberg III', 'live'
  from (values (1, 'Lantern Coffee House'), (2, 'Bramble Rooms')) x(n, name);
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values
  (pg_temp.id('f', 2), pg_temp.id('c', 1), 'Hina', 'barista', pg_temp.uid(6)),
  (pg_temp.id('f', 3), pg_temp.id('c', 1), 'Omar', 'owner', pg_temp.uid(8));
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-141', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday'),
  (pg_temp.id('a', 2), 'Night Runners', 'night-runners-141', 'Run crew', 'Running', 'Gulberg III', 'Every Friday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Sana'), (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Co-host'),
  (pg_temp.id('a', 2), pg_temp.uid(10), 'organiser', 'Other');
-- 1 in five days with 4 places, 2 with approval, 3 in ten hours, 4 like 1 and in one run with 5, 6 with walk-ins.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval, walk_ins, series_id)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening ' || n, now() + later, now() + later + interval '2 hours', 4,
       'confirmed', 'open', n = 2, n = 6, case when n in (4, 5) then pg_temp.id('d', 1) end
  from (values (1, interval '5 days'), (2, interval '5 days'), (3, interval '10 hours'), (4, interval '5 days'), (5, interval '12 days'), (6, interval '5 days')) x(n, later);

-- The team's switch ---------------------------------------------------------------------------------------
create function pg_temp.allow(n integer, who integer, yes boolean, note text default 'Met her') returns text language sql as $$
  select coalesce(pg_temp.as_person(n, format('select public.team_allow_paid_events(%L, %L, %L)::text', pg_temp.uid(who), yes, note)), 'null')
$$;
select is(pg_temp.price(4, 1), 'CF190 not_approved', 'an organiser is not allowed from the start');
select is(left(pg_temp.allow(n, 4, true), 5), '42501', 'only the team has the switch: ' || n) from unnest(array[0, 2, 4, 8]) n;
select is(pg_temp.allow(9, 4, true, ' '), '22023 note', 'with a note');
select is(pg_temp.allow(9, 4, false), '55000 no_change', 'off is where it starts');
select is(left(pg_temp.allow(9, 4, true), 5) !~ '^[0-9]{5}$', true, 'the team allows the organiser');
select is((select concat_ws(' ', c.allowed, c.note, c.changed_by = pg_temp.uid(9)) from private.paid_organiser_changes c where c.user_id = pg_temp.uid(4)), 't Met her t', 'who and why is kept');
select is(pg_temp.as_person(n, 'select public.may_set_prices()::text'), got, 'may set prices: ' || n) from (values (4, 'true'), (5, 'false'), (2, 'false')) x(n, got);
select is(left(pg_temp.as_person(0, 'select public.may_set_prices()::text'), 5), '42501', 'signed out: nothing');
select is(pg_temp.as_person(9, $$select concat_ws(' ', x ->> 'allowed', x -> 'communities' ->> 0, x ->> 'by', x ->> 'answered') from jsonb_array_elements(public.team_paid_organisers('page turners')) x where x ->> 'person_id' = pg_temp.uid(4)::text$$),
  'true Page Turners Person09 Example 0', 'the team''s list');
select is(left(pg_temp.as_person(n, 'select public.team_paid_organisers()::text'), 5), '42501', 'which nobody else reads: ' || n) from unnest(array[0, 4, 8]) n;

-- Setting a price --------------------------------------------------------------------------------------------
select is(pg_temp.price(n, 1), got, 'a price from ' || who) from (values
  (0, '42501 permission denied for function set_event_price', 'nobody'), (1, '42501 not_organiser', 'somebody not verified'), (2, '42501 not_organiser', 'a verified person'),
  (5, 'CF190 not_approved', 'a co-host the team did not allow'), (8, '42501 not_organiser', 'the café''s owner'),
  (10, '42501 not_organiser', 'another organiser')) x(n, got, who);
select is(pg_temp.as_person(4, format('select public.set_event_price(%L, %s)', pg_temp.id('e', 1), args)), '22023 ' || got, 'not right: ' || got) from (values
  ($$99, 'none', '', 'jazzcash', 'Sana', '03001234567'$$, 'price'), ($$25001, 'none', '', 'jazzcash', 'Sana', '03001234567'$$, 'price'),
  ($$500, 'maybe', '', 'jazzcash', 'Sana', '03001234567'$$, 'refund_rule'), ($$500, 'none', repeat('a', 201), 'jazzcash', 'Sana', '03001234567'$$, 'refund_text'),
  ($$500, 'none', '', 'card', 'Sana', '03001234567'$$, 'method'), ($$500, 'none', '', 'jazzcash', 'S', '03001234567'$$, 'account_name'),
  ($$500, 'none', '', 'easypaisa', 'Sana', '+923001234567'$$, 'account_number'), ($$500, 'none', '', 'bank', 'Sana', '03001234567'$$, 'bank'),
  ($$500, 'none', '', 'bank', 'Sana', '1234567', 'Example Bank'$$, 'account_number')) x(args, got);
select is(pg_temp.go(n, 1), got, 'going while it is free: ' || n) from (values (2, 'going'), (4, 'CF225 host')) x(n, got);
select is(pg_temp.price(4, 1), '{"held": 1, "events": 1}', 'an allowed organiser sets one, and who was going has to pay');
select is(pg_temp.at(2, 1) || ' ' || coalesce(pg_temp.at(4, 1), 'none'), 'held none', 'their place is held, and an organiser has none to pay for');
select is((select concat_ws(' ', p.hold, p.rs, p.until between now() + interval '23 hours' and now() + interval '25 hours') from private.payments p where p.id = pg_temp.pay(2, 1)), 'early 1500 t', 'for 24 hours, at this price');
select is(pg_temp.told(2, 'pay_hold'), 1::bigint, 'and they are told');
select is(pg_temp.told(4, 'pay_details') || ' ' || pg_temp.told(5, 'pay_details') || ' ' || pg_temp.told(10, 'pay_details'), '1 1 0', 'every organiser of it hears of the details');
select is((select count(*) from public.notifications x where x.body ~ '0300|1500|Sana Example' or x.title ~ '0300|1500'), 0::bigint, 'no notice has the number, the name or the price');
select is((select count(*) from private.push_words w where w.key_start like 'pay\_%' and concat(w.push_title, w.push_body) !~* 'pay|refund|rupee|account'), 9::bigint, 'and no push says that it is about a payment');
select is(pg_temp.price(4, 1), '{"held": 0, "events": 0}', 'the same again changes nothing');
select is(pg_temp.told(5, 'pay_details'), 1::bigint, 'and tells nobody');
select pg_temp.go(2, 3);
select is(pg_temp.price(4, 3), 'CF191 too_late', 'no first price within a day when somebody is going');
select pg_temp.leave(2, 3);
select is(pg_temp.price(4, 3), '{"held": 0, "events": 1}', 'but with nobody going there can be one');
select is(pg_temp.price(4, 4, ', p_whole_run => true'), '{"held": 0, "events": 2}', 'a whole run');
update public.events set starts_at = now() - interval '1 minute' where id = pg_temp.id('e', 3);
select is(pg_temp.price(4, 3), 'CF012 started', 'not once it started');

-- A new price is for new places --------------------------------------------------------------------------------
select is(pg_temp.as_person(4, format($$select public.set_event_price(%L, 2000, 'none', '', 'bank', 'Sana Example', 'pk36 scbl 0000 0011 2345 6702', 'Example Bank')::text$$, pg_temp.id('e', 1))),
  '{"held": 0, "events": 1}', 'another price and another account');
create function pg_temp.shown(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select concat_ws('' '', x ->> ''rs'', x ->> ''refund_rule'', x -> ''details'' ->> ''number'') from public.my_payment(%L) x', pg_temp.id('e', e)))
$$;
select is(pg_temp.shown(2, 1), '1500 until_24h 03001234567', 'whoever holds a place keeps what they were shown');
select is(pg_temp.go(11, 1), 'held', 'somebody new');
select is(pg_temp.shown(11, 1), '2000 none PK36SCBL0000001123456702', 'gets the new one');
select is(pg_temp.told(5, 'pay_details'), 4::bigint, 'the organisers hear of the new account');

-- Who sees the price, and never the account -----------------------------------------------------------------------
create function pg_temp.page(n integer, e integer) returns jsonb language sql as $$
  select pg_temp.as_person(n, format('select public.event_page(%L)::text', pg_temp.id('e', e)))::jsonb
$$;
select is(pg_temp.page(n, 1) -> 'price' ->> 'rs', got, 'the price: ' || who) from (values
  (0, null, 'signed out'), (1, null, 'not verified'), (6, null, 'the café''s barista, not verified'), (2, '2000', 'verified'), (4, '2000', 'the organiser')) x(n, got, who);
select is(pg_temp.page(n, 1) ? 'price', false, 'the locked event does not even say that there is one: ' || n) from unnest(array[0, 1]) n;
select is((select count(*) from unnest(array[0, 1, 2, 4, 6, 8, 10, 11]) n where concat(pg_temp.page(n, 1), pg_temp.as_person(n, 'select public.community_events()::text'),
    pg_temp.as_person(n, 'select public.my_events()::text'), pg_temp.as_person(n, 'select string_agg(x::text, '''') from public.explore_cafes() x')) ~ '03001234567|PK36|Sana Example'), 0::bigint,
  'the account is in no event, no list and not on the map');

-- Free again ---------------------------------------------------------------------------------------------------------
select is(pg_temp.as_person(n, format('select public.clear_event_price(%L)::text', pg_temp.id('e', 1))), got, 'free again, from ' || n) from (values (2, '42501 not_organiser'), (8, '42501 not_organiser')) x(n, got);
select pg_temp.send(11, 1);
select is(pg_temp.as_person(5, format('select public.clear_event_price(%L)::text', pg_temp.id('e', 1))), '{"events": 1}', 'any organiser can take the price off');
select is(pg_temp.at(2, 1) || ' ' || pg_temp.at(11, 1), 'going going', 'who held a place is going');
select is(pg_temp.as_person(2, format('select public.my_payment(%L)::text', pg_temp.id('e', 1))), null, 'with nothing to pay');
select is(pg_temp.is_now(11, 1), 'sent going', 'and a proof stays on the list as it is');
select is(pg_temp.price(4, 1), '{"held": 1, "events": 1}', 'a price again: only who did not pay has to');
select is(pg_temp.at(2, 1) || ' ' || pg_temp.at(11, 1), 'held going', 'not the one who sent a proof');

select * from finish();
rollback;
