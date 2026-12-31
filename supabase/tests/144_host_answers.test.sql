-- What the host answers, being stopped, and refunds.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('14400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '1440000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
insert into auth.users (id, phone) select pg_temp.uid(n), '923001440' || lpad(n::text, 3, '0') from generate_series(1, 16) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '14400000-%';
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
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-144', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday'),
  (pg_temp.id('a', 2), 'Night Runners', 'night-runners-144', 'Run crew', 'Running', 'Gulberg III', 'Every Friday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Sana'), (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Co-host'),
  (pg_temp.id('a', 2), pg_temp.uid(10), 'organiser', 'Other');
-- 1 in five days with 4 places, 2 with approval, 3 in ten hours, 4 like 1 and in one run with 5, 6 with walk-ins.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval, walk_ins, series_id)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening ' || n, now() + later, now() + later + interval '2 hours', 4,
       'confirmed', 'open', n = 2, n = 6, case when n in (4, 5) then pg_temp.id('d', 1) end
  from (values (1, interval '5 days'), (2, interval '5 days'), (3, interval '10 hours'), (4, interval '5 days'), (5, interval '12 days'), (6, interval '5 days')) x(n, later);
select pg_temp.as_person(9, format('select public.team_allow_paid_events(%L, true, ''Met her'')', pg_temp.uid(4)));
select pg_temp.price(4, e) from unnest(array[1, 2, 4]) e;
select pg_temp.go(n, 1) from unnest(array[2, 11, 12]) n;
select is(pg_temp.answer(4, 2, 1, true), 'CF196 no_proof', 'nothing to answer yet');
select pg_temp.send(n, 1) from unnest(array[2, 11, 12]) n;
select is(pg_temp.answer(n, 2, 1, true), got, 'an answer from ' || n) from (values (0, '42501 permission denied for function answer_payment'), (2, 'P0002 not_found'), (8, 'P0002 not_found'),
  (6, 'P0002 not_found'), (9, 'P0002 not_found'), (10, 'P0002 not_found')) x(n, got);
select is(pg_temp.answer(4, 2, 1, false, null), '22023 reason', 'a no has a reason');
select is(pg_temp.answer(4, 2, 1, false, 'other'), '22023 note', 'and another reason has words');
select is(pg_temp.answer(5, 2, 1, true), 'received going', 'a co-host says Received');
select is(pg_temp.at(2, 1) || ' ' || pg_temp.told(2, 'pay_answer'), 'going 1', 'they are going and hear it');
select is((select x.body from public.notifications x where x.user_id = pg_temp.uid(2) and x.source_key like 'pay_answer%'), 'The host says your payment arrived.', 'in the host''s name, not ours');
select is(pg_temp.answer(4, 2, 1, true) || ', ' || pg_temp.answer(4, 2, 1, false), 'CF196 same, CF196 received', 'Received stays');

-- Not received ---------------------------------------------------------------------------------------------------------
select is(pg_temp.answer(4, 11, 1, false, 'cannot_read', 'Too dark'), 'again held', 'the first time they get another chance');
select is((select p.until between now() + interval '11 hours' and now() + interval '13 hours' from private.payments p where p.id = pg_temp.pay(11, 1)), true, 'for 12 hours');
select is(pg_temp.as_person(11, format('select concat_ws('' '', x -> ''answers'' -> 0 ->> ''reason'', x -> ''answers'' -> 0 ->> ''note'', x -> ''details'' ->> ''method'') from public.my_payment(%L) x', pg_temp.id('e', 1))), 'cannot_read Too dark jazzcash', 'with the reason');
select is(pg_temp.answer(4, 11, 1, false), 'CF196 same', 'the host waits for it');
select is(pg_temp.send(11, 1), 'true', 'another picture');
select is((select p.old_proof is not null and p.old_proof <> p.proof from private.payments p where p.id = pg_temp.pay(11, 1)), true, 'the first is kept');
select is(pg_temp.answer(4, 11, 1, false), 'not_received gone', 'the second time the place goes');
select is(pg_temp.at(11, 1), 'cancelled', 'and is free');
select is(pg_temp.go(11, 1) || ', ' || pg_temp.go(11, 2) || ', ' || pg_temp.go(11, 6), 'CF193 stopped, CF193 stopped, going', 'two answers stop them at paid events, not at free ones');
select is(pg_temp.as_person(9, $$select concat_ws(' ', x ->> 'person_id' = pg_temp.uid(11)::text, jsonb_array_length(x -> 'answers'), x -> 'answers' -> 0 ->> 'by', x -> 'answers' -> 0 ->> 'host_not_received', x -> 'answers' -> 0 ->> 'host_answered') from jsonb_array_elements(public.team_paid_stops()) x$$),
  't 2 Person04 Example 2 2', 'the team sees who said it, and how often they do');
select is(left(pg_temp.as_person(n, 'select public.team_paid_stops()::text'), 5) || left(pg_temp.as_person(n, format('select public.team_lift_paid_stop(%L, ''x'')', pg_temp.uid(11))), 5), '4250142501', 'only the team: ' || n) from unnest(array[4, 11]) n;
select pg_temp.as_person(9, format('select public.team_lift_paid_stop(%L, ''The host was wrong'')', pg_temp.uid(11)));
select is(private.paid_stopped(pg_temp.uid(11)), false, 'the team lifts it');
select is(pg_temp.as_person(9, format('select public.team_lift_paid_stop(%L, ''Again'')', pg_temp.uid(11))), '55000 no_change', 'once');

-- One at each of two events also stops, and a changed answer does not count -----------------------------------------------------
select is(pg_temp.answer(4, 12, 1, false) || ', ' || pg_temp.go(12, 4) || ', ' || pg_temp.send(12, 4) || ', ' || pg_temp.answer(4, 12, 4, false), 'again held, held, true, again held', 'a no at two events');
select is(private.paid_stopped(pg_temp.uid(12)), true, 'stops too');
select is(pg_temp.answer(4, 12, 4, true), 'received going', 'the transfer came late');
select is(private.paid_stopped(pg_temp.uid(12)), false, 'and the answer before it does not count');
select pg_temp.late(12, 1);
select is(pg_temp.is_now(12, 1) || ', ' || pg_temp.at(12, 1), 'not_received gone not_received, cancelled', 'no other proof in time: the place goes');
select is(pg_temp.answer(4, 12, 1, true), 'received going', 'and comes back while there is room');
select is(pg_temp.at(12, 1), 'going', 'for them');
select pg_temp.go(n, 4) from unnest(array[2, 13, 14]) n;
select pg_temp.send(n, 4) from unnest(array[13]) n;
select pg_temp.answer(4, 13, 4, false);
select pg_temp.late(13, 4);
select is(pg_temp.go(15, 4), 'held', 'somebody else has the place');
select is(pg_temp.answer(4, 13, 4, true) || ', ' || pg_temp.is_now(13, 4), 'received gone, received gone not_received owed no_place', 'late, and full: a refund is owed');

-- The rule somebody accepted ------------------------------------------------------------------------------------------------------
select is(pg_temp.leave(2, 1), 'cancelled owed rule', 'more than a day before: owed');
select is(pg_temp.leave(2, 1), 'cancelled owed rule', 'and the same on a second tap');
select is(pg_temp.told(4, 'pay_refunds') > 0, true, 'the host hears it');
update private.payments set refund_rule = 'none' where id = pg_temp.pay(12, 1);
select is(pg_temp.leave(12, 1), 'cancelled not_owed rule', 'no refund by the rule');
select is(private.refund_by_rule(q.p, e, e.starts_at - late), got, 'the rule ' || rule || ', ' || late || ' before')
  from public.events e, (values ('none', interval '9 days', 'not_owed'), ('until_48h', interval '49 hours', 'owed'), ('until_48h', interval '47 hours', 'not_owed'), ('until_24h', interval '25 hours', 'owed'),
    ('until_24h', interval '23 hours', 'not_owed'), ('until_start', interval '1 minute', 'owed'), ('until_start', interval '0', 'not_owed')) x(rule, late, got)
  cross join lateral (select jsonb_populate_record(null::private.payments, jsonb_build_object('refund_rule', x.rule, 'changed', false)) as p) q where e.id = pg_temp.id('e', 1);

create function pg_temp.mark(n integer, who integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.mark_refunded(%L) -> ''refund'' ->> ''state''', pg_temp.pay(who, e)))
$$;
create function pg_temp.confirm(n integer, who integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.confirm_refund(%L) -> ''refund'' ->> ''state''', pg_temp.pay(who, e)))
$$;
select is(pg_temp.mark(n, 2, 1), 'P0002 not_found', 'not for ' || n || ' to mark') from unnest(array[2, 8, 10]) n;
select is(pg_temp.mark(4, 2, 1) || ' ' || pg_temp.told(2, 'pay_refund'), 'marked 1', 'the host says they refunded');
select is(pg_temp.mark(4, 2, 1), 'CF197 no_refund', 'once');
select is(pg_temp.confirm(4, 2, 1), 'P0002 not_found', 'the host does not say that it arrived');
select is(pg_temp.confirm(2, 2, 1), 'confirmed', 'the person does');
select is(pg_temp.confirm(2, 2, 1), 'CF197 no_refund', 'once too');
select is(pg_temp.mark(4, 12, 1), 'marked', 'a host can refund somebody the rule gives nothing');
select is(pg_temp.as_person(4, format('select x -> ''counts'' ->> ''refunds_owed'' from public.event_payments(%L) x', pg_temp.id('e', 1))), '0', 'nothing is owed any more');
select is(pg_temp.as_person(4, $$select string_agg(concat_ws(' ', x ->> 'title', x ->> 'waiting', x ->> 'refunds_owed'), ', ') from jsonb_array_elements(public.payments_to_answer()) x$$), 'Evening 4 0 1', 'the list of events that wait for the host');
select is(pg_temp.as_person(n, 'select public.payments_to_answer()::text'), '[]', 'empty for ' || n) from unnest(array[2, 8, 10]) n;

select * from finish();
rollback;
