-- What a change elsewhere does to a payment. A payment with a proof never leaves the host's list.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('14500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '1450000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
insert into auth.users (id, phone) select pg_temp.uid(n), '923001450' || lpad(n::text, 3, '0') from generate_series(1, 16) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '14500000-%';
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
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-145', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday'),
  (pg_temp.id('a', 2), 'Night Runners', 'night-runners-145', 'Run crew', 'Running', 'Gulberg III', 'Every Friday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Sana'), (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Co-host'),
  (pg_temp.id('a', 2), pg_temp.uid(10), 'organiser', 'Other');
-- 1 in five days with 4 places, 2 with approval, 3 in ten hours, 4 like 1 and in one run with 5, 6 with walk-ins.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval, walk_ins, series_id)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening ' || n, now() + later, now() + later + interval '2 hours', 4,
       'confirmed', 'open', n = 2, n = 6, case when n in (4, 5) then pg_temp.id('d', 1) end
  from (values (1, interval '5 days'), (2, interval '5 days'), (3, interval '10 hours'), (4, interval '5 days'), (5, interval '12 days'), (6, interval '5 days')) x(n, later);
select pg_temp.as_person(9, format('select public.team_allow_paid_events(%L, true, ''Met her'')', pg_temp.uid(4)));
select pg_temp.price(4, e) from unnest(array[1, 2, 4, 6]) e;
create function pg_temp.listed(n integer, e integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select string_agg(concat_ws('' '', x -> ''person'' ->> ''name'', x ->> ''state'', x ->> ''ended'', x -> ''refund'' ->> ''state''), '', '' order by x ->> ''state'', x -> ''person'' ->> ''name'') from jsonb_array_elements(public.event_payments(%L) -> ''payments'') x', pg_temp.id('e', e)))
$$;

-- The host is silent --------------------------------------------------------------------------------------------------
select pg_temp.go(n, 6) from unnest(array[2, 11]) n;
select pg_temp.send(2, 6);
update private.payments set proof_at = now() - interval '13 hours' where id = pg_temp.pay(2, 6);
select private.paid_events_job();
select private.paid_events_job();
select is(pg_temp.told(4, 'pay_wait') || ' ' || pg_temp.told(5, 'pay_wait'), '1 1', 'the host is asked again after 12 hours, once');
update public.events set starts_at = now() + interval '90 minutes', ends_at = now() + interval '3 hours' where id = pg_temp.id('e', 6);
select private.paid_events_job();
select is(pg_temp.told(4, 'pay_wait') || ' ' || pg_temp.is_now(2, 6), '2 sent held', 'and two hours before the start');
update public.events set starts_at = now() + interval '50 minutes' where id = pg_temp.id('e', 6);
update private.payments set until = now() + interval '9 minutes' where id = pg_temp.pay(11, 6);
select private.paid_events_job();
select is(pg_temp.is_now(2, 6) || ', ' || pg_temp.at(2, 6), 'sent going, going', 'an hour before, a proof nobody answered is a place');
select is(pg_temp.is_now(11, 6), 'holding held', 'a hold without one is not');
select is(pg_temp.send(11, 6) || ' ' || pg_temp.is_now(11, 6), 'true sent going', 'a proof in the last hour counts at once');
select is(pg_temp.answer(4, 11, 6, false), 'again held', 'the host can still say no, with another chance');
select pg_temp.send(11, 6);
select is(private.may_check_in(pg_temp.uid(n), e), false, 'not on yet') from unnest(array[2]) n, public.events e where e.id = pg_temp.id('e', 6);
update public.events set starts_at = now() - interval '5 minutes', walk_ins = false where id = pg_temp.id('e', 6);
select is(private.may_check_in(pg_temp.uid(n), e), true, 'and they are scanned in as anyone: ' || n) from unnest(array[2, 11]) n, public.events e where e.id = pg_temp.id('e', 6);
select is(pg_temp.answer(4, 2, 6, false) || ', ' || pg_temp.at(2, 6), 'not_received going, going', 'a no after the start takes no place from anybody');

-- It moves ----------------------------------------------------------------------------------------------------------------
select pg_temp.go(n, 1) from unnest(array[2, 12, 13, 14]) n;
select pg_temp.send(n, 1) from unnest(array[2, 12]) n;
select pg_temp.answer(4, 2, 1, true);
update public.events set starts_at = starts_at - interval '4 days 14 hours', ends_at = ends_at - interval '4 days 14 hours', cafe_id = pg_temp.id('c', 2) where id = pg_temp.id('e', 1);
select is((select bool_and(p.changed) and max(p.until) = max(e.starts_at) from private.payments p join public.events e on e.id = p.event_id where p.event_id = pg_temp.id('e', 1)), true, 'every payment knows it, and no hold is longer than the new start');
-- Of this event: person 2 also heard each time that 6 moved.
select is((select count(*) from public.notifications x where x.source_key like 'pay_changed:' || pg_temp.pay(n, 1) || ':%' and x.user_id = pg_temp.uid(n)), 1::bigint, 'and they are told once: ' || n) from unnest(array[2, 12]) n;
select is(pg_temp.leave(2, 1), 'cancelled owed event_changed', 'ten hours before, the rule gives nothing, but it moved');

-- It is cancelled ------------------------------------------------------------------------------------------------------------
select is(pg_temp.as_person(4, format('select jsonb_array_length(public.cancel_event(%L, ''Rain'') -> ''cancelled'')::text', pg_temp.id('e', 1))), '1', 'the organiser cancels');
select is(pg_temp.is_now(12, 1) || ', ' || pg_temp.is_now(13, 1), 'sent gone event_cancelled owed event_cancelled, released gone event_cancelled', 'who sent a proof is owed a refund');
select is(pg_temp.at(13, 1), 'cancelled', 'a held place is gone');
select is(pg_temp.listed(4, 1), 'Person02 received cancelled owed, Person12 sent event_cancelled owed', 'the host has the list of who to refund');
select is(pg_temp.told(12, 'pay_refund') || ' ' || pg_temp.told(13, 'pay_refund') || ' ' || pg_temp.told(5, 'pay_refunds'), '1 1 2', 'everybody hears their part');
select is(pg_temp.answer(4, 12, 1, false) || ', ' || pg_temp.is_now(12, 1), 'not_received gone, not_received gone event_cancelled', 'nothing is owed for what never arrived, by the host''s word');
select is(pg_temp.answer(4, 12, 1, true) || ', ' || pg_temp.is_now(12, 1), 'received gone, received gone event_cancelled owed event_cancelled', 'or did it');

-- The person is banned, or not verified any more -----------------------------------------------------------------------------------
select pg_temp.go(n, 4) from unnest(array[2, 12, 13, 14]) n;
select is(pg_temp.go(15, 4), 'waitlist', 'one waits');
select pg_temp.send(n, 4) from unnest(array[2, 12, 13]) n;
select pg_temp.answer(4, 2, 4, true);
select pg_temp.as_person(9, format('select public.team_ban_person(%L, ''Rude'')', pg_temp.uid(2)));
select is(pg_temp.is_now(2, 4), 'received gone removed owed rule', 'banned: the place goes, the refund is by the rule');
select is(pg_temp.at(15, 4), 'held', 'and the first who waits has it');
select pg_temp.as_person(9, format('select public.take_back_verification(%L, ''Not them'')', pg_temp.uid(12)));
select is(pg_temp.is_now(12, 4) || ', ' || pg_temp.at(12, 4), 'sent gone removed owed rule, cancelled', 'not verified any more');
select private.archive_account(pg_temp.uid(13));
select is((select count(*) || ' ' || count(p.user_id) from private.payments p where p.event_id = pg_temp.id('e', 4) and p.proof_at is not null), '3 2', 'an account that is deleted leaves its payment');
select is((select concat_ws(' ', p.state, p.ended, p.refund, p.proof is not null, p.left_at is not null) from private.payments p where p.event_id = pg_temp.id('e', 4) and p.user_id is null), 'sent removed owed t t', 'with the refund and the proof');
select is(pg_temp.as_person(4, format('select (x ->> ''person'' is null)::text from jsonb_array_elements(public.event_payments(%L) -> ''payments'') x where x -> ''refund'' ->> ''state'' = ''owed'' and x ->> ''person'' is null', pg_temp.id('e', 4))), 'true', 'on the host''s list, without a name');
select private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(13)));
select is(pg_temp.is_now(13, 4), 'sent gone removed owed rule', 'an account that comes back has its payment back, still ended');
delete from auth.users where id = pg_temp.uid(14);
select is((select count(*) from private.payments p where p.event_id = pg_temp.id('e', 4) and p.user_id is null and p.state = 'released' and p.ended = 'removed'), 1::bigint, 'an account deleted by hand gives its hold back too');

-- The host leaves ------------------------------------------------------------------------------------------------------------------
select pg_temp.go(n, 2) from unnest(array[11, 15, 16]) n;
select pg_temp.as_person(4, format('select public.answer_join_request(%L, %L, ''approve'')', pg_temp.id('e', 2), pg_temp.uid(n))) from unnest(array[11, 15]) n;
select pg_temp.send(11, 2);
delete from public.community_roles where community_id = pg_temp.id('a', 1) and user_id = pg_temp.uid(4);
select is(private.paid_taking(pg_temp.id('e', 2)), false, 'nobody takes payments');
select is(pg_temp.listed(4, 2), 'Person11 sent', 'who left still reads what was paid to them, and no more');
select is(pg_temp.as_person(4, format('select concat(x ->> ''terms'', x ->> ''walk_ins'') from public.event_payments(%L) x', pg_temp.id('e', 2))), '[]', 'nothing else of the event');
select is(pg_temp.listed(5, 2), 'Person15 holding, Person11 sent', 'who stays reads everything');
select is(pg_temp.answer(4, 11, 2, true), 'received going', 'and who left can say that it arrived');
select pg_temp.as_person(9, format('select public.team_allow_paid_events(%L, true, ''Took over'')', pg_temp.uid(5)));
select is(pg_temp.as_person(5, format($$select public.set_event_price(%L, 3000, 'none', '', 'easypaisa', 'Other Host', '03007654321')::text$$, pg_temp.id('e', 2))), '{"held": 0, "events": 1}', 'another organiser takes over');
select is(pg_temp.as_person(15, format('select concat_ws('' '', x ->> ''rs'', x ->> ''refund_rule'', x -> ''details'' ->> ''number'') from public.my_payment(%L) x', pg_temp.id('e', 2))), '1500 until_24h 03007654321', 'who holds a place pays the new host, at the price they were shown');

-- The team hides the community ----------------------------------------------------------------------------------------------------------
select pg_temp.as_person(9, format('select public.team_hide_community(%L)', pg_temp.id('a', 1)));
select is(pg_temp.is_now(11, 2), 'received gone event_cancelled owed event_cancelled', 'its events are cancelled and refunds are owed');
select is(pg_temp.listed(5, 2), 'Person11 received event_cancelled owed', 'and the organisers still have the list');

select * from finish();
rollback;
