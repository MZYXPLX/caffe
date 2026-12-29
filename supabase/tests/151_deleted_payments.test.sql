-- A deleted account is out of everyone's sight at once, and whole again when the team puts it back (D121): paid
-- events, for who paid and for who was paid. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('15100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '1510000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
insert into auth.users (id, phone) select pg_temp.uid(n), '923001510' || lpad(n::text, 3, '0') from generate_series(1, 16) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '15100000-%';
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
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-151', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday'),
  (pg_temp.id('a', 2), 'Night Runners', 'night-runners-151', 'Run crew', 'Running', 'Gulberg III', 'Every Friday');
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

-- A payment as the host reads it, by its own id: the person can be gone.
create function pg_temp.row_of(n integer, e integer, p uuid) returns jsonb language sql as $$
  select x.value from jsonb_array_elements(pg_temp.as_person(n, format('select public.event_payments(%L)::text', pg_temp.id('e', e)))::jsonb -> 'payments') x where x.value ->> 'id' = p::text
$$;
create function pg_temp.host_reads(n integer, e integer, p uuid) returns text language sql as $$
  select concat_ws(' ', coalesce(x #>> '{person,name}', 'nobody'), x ->> 'state', x ->> 'rs', x #>> '{refund,state}',
    case when x ->> 'proof' is null then 'no picture' else 'picture' end, x ->> 'proof_at' is not null) from (select pg_temp.row_of(n, e, p) as x) y
$$;
create function pg_temp.opens(n integer, p uuid) returns text language plpgsql as $$
declare
  r text;
begin
  grant usage on schema private to authenticated;
  r := pg_temp.as_person(n, format('select private.may_read_proof(%L)::text', (select x.proof from private.payments x where x.id = p)));
  revoke usage on schema private from authenticated;
  return r;
end $$;
-- What person n was told with this key, title and body.
create function pg_temp.note(n integer, k text) returns text language sql as $$
  select x.title || ' / ' || x.body from public.notifications x where x.user_id = pg_temp.uid(n) and x.source_key = k
$$;
create function pg_temp.back(n integer) returns jsonb language sql as $$
  select private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(n) and a.restored_at is null))
$$;
create function pg_temp.cancel(e integer) returns void language sql as $$
  select pg_temp.as_person(4, format('select public.cancel_event(%L, ''Rain'')::text', pg_temp.id('e', e)))
$$;

-- Who paid ----------------------------------------------------------------------------------------
select pg_temp.go(n, 1) from unnest(array[2, 11, 12]) n;
select pg_temp.send(n, 1) from unnest(array[2, 11]) n;
select is(pg_temp.answer(4, 2, 1, true), 'received going', 'the host says it arrived');
create table private.test_ids (k text primary key, id uuid);
create function pg_temp.x(k text) returns uuid language sql as $$ select i.id from private.test_ids i where i.k = $1 $$;
insert into private.test_ids values ('two', pg_temp.pay(2, 1));
select is(pg_temp.host_reads(4, 1, pg_temp.x('two')), 'Person02 received 1500 picture t', 'the list before');
select is(pg_temp.opens(4, pg_temp.x('two')) || ' ' || pg_temp.opens(5, pg_temp.x('two')) || ' ' || pg_temp.opens(9, pg_temp.x('two')), 'true true false', 'the hosts open the picture, the team does not');

select private.archive_account(pg_temp.uid(2));
select is(pg_temp.host_reads(n, 1, pg_temp.x('two')), 'nobody received 1500 owed no picture t', 'the list says that it was paid and how much: ' || n) from unnest(array[4, 5]) n;
select is(pg_temp.opens(n, pg_temp.x('two')), 'false', 'the picture opens for nobody: ' || n) from unnest(array[4, 5, 9]) n;
select is((select x ->> 'received' || ' ' || (x ->> 'refunds_owed') from (select pg_temp.as_person(4, format('select (public.event_payments(%L) -> ''counts'')::text', pg_temp.id('e', 1)))::jsonb as x) y), '1 1', 'the numbers stay right');
select ok(pg_temp.as_person(4, format('select public.event_payments(%L)::text', pg_temp.id('e', 1))) !~ ('Person02|' || pg_temp.uid(2)), 'no name and no id anywhere');
select is(pg_temp.note(n, 'pay_refunds:' || pg_temp.x('two')), 'Somebody is owed a refund for Evening 1 / They deleted their account. Tell us from the payment on your list, and the Commotion team helps.', 'and the host is told: ' || n) from unnest(array[4, 5]) n;
select is(pg_temp.as_person(4, format('select public.report_payment(%L, ''other'', ''Whom do I refund'') ->> ''status''', pg_temp.x('two'))), 'open', 'the host asks the team');
select is((select concat_ws(' ', x #>> '{payment,person}' is null, x #>> '{payment,proof}' is not null) from (select pg_temp.as_person(9, format('select public.team_payment(%L)::text', pg_temp.x('two')))::jsonb as x) y), 't t', 'which reads the payment whole');
select is(pg_temp.opens(9, pg_temp.x('two')) || ' ' || pg_temp.opens(4, pg_temp.x('two')), 'true false', 'and opens the picture, the host still does not');
delete from private.people_reports where thing = pg_temp.x('two')::text;

select is(pg_temp.back(2), '[]'::jsonb, 'the account is put back');
select is(pg_temp.host_reads(4, 1, pg_temp.x('two')) || ' ' || pg_temp.opens(4, pg_temp.x('two')), 'Person02 received 1500 owed picture t true', 'with the name and the picture');
select is(pg_temp.note(4, 'pay_refunds:' || pg_temp.x('two')), 'Somebody is owed a refund for Evening 1 / They gave up their place. Refund them outside the app, then mark it on your list.', 'and the notice says what it said');

-- The event is cancelled ----------------------------------------------------------------------------
select private.archive_account(pg_temp.uid(2));
select pg_temp.cancel(1);
select is(pg_temp.note(4, 'pay_refunds:' || pg_temp.id('e', 1)), '2 people are owed a refund for Evening 1 / Refund them outside the app, then mark each one on your list. 1 of them has deleted their account: tell us from the payment on your list, and the Commotion team helps.', 'one with an account, one without');

-- Outside the rule nothing was owed. The event does not take place, so now it is.
select pg_temp.price(4, 3);
select is(pg_temp.go(13, 3) || ' ' || pg_temp.send(13, 3), 'held true', 'ten hours before');
insert into private.test_ids values ('thirteen', pg_temp.pay(13, 3));
select private.archive_account(pg_temp.uid(13));
select is(pg_temp.host_reads(4, 3, pg_temp.x('thirteen')), 'nobody sent 1500 not_owed no picture t', 'by the rule they get nothing back');
select is(pg_temp.note(4, 'pay_refunds:' || pg_temp.x('thirteen')), null, 'and the host hears nothing');
select pg_temp.cancel(3);
select is(pg_temp.host_reads(4, 3, pg_temp.x('thirteen')), 'nobody sent 1500 owed no picture t', 'cancelled: a refund is due');
select is(pg_temp.note(5, 'pay_refunds:' || pg_temp.id('e', 3)), '1 person is owed a refund for Evening 3 / They deleted their account. Tell us from the payment on your list, and the Commotion team helps.', 'and the host is told that the team helps');
select is(pg_temp.as_person(4, format('select public.mark_refunded(%L) -> ''refund'' ->> ''state''', pg_temp.x('thirteen'))), 'marked', 'the host can mark it');

-- Cancelled first, deleted after.
select pg_temp.go(14, 4);
select pg_temp.send(14, 4);
insert into private.test_ids values ('fourteen', pg_temp.pay(14, 4));
select pg_temp.cancel(4);
select is(pg_temp.note(4, 'pay_refunds:' || pg_temp.x('fourteen')), null, 'the host knows it from the notice of the event');
select private.archive_account(pg_temp.uid(14));
select is(pg_temp.note(4, 'pay_refunds:' || pg_temp.x('fourteen')), 'Somebody is owed a refund for Evening 4 / They deleted their account. Tell us from the payment on your list, and the Commotion team helps.', 'and hears it when the person goes');
select is(pg_temp.back(14), '[]'::jsonb, 'back');
select is(pg_temp.note(4, 'pay_refunds:' || pg_temp.x('fourteen')), 'Somebody is owed a refund for Evening 4 / Refund them outside the app, then mark it on your list.', 'then there is somebody to refund');

-- Somebody who was there, and somebody who walked in --------------------------------------------------------
select pg_temp.go(15, 6);
select pg_temp.send(15, 6);
select pg_temp.answer(4, 15, 6, true);
insert into private.test_ids values ('fifteen', pg_temp.pay(15, 6));
update public.events set starts_at = now() - interval '5 minutes' where id = pg_temp.id('e', 6);
insert into public.visits (id, user_id, cafe_id, staff_id, code_window, drinks, event_id, created_at) values (pg_temp.id('9', 15), pg_temp.uid(15), pg_temp.id('c', 1), pg_temp.id('f', 2), 151015, 1, pg_temp.id('e', 6), now());
insert into public.event_attendance (event_id, user_id, visit_id) values (pg_temp.id('e', 6), pg_temp.uid(15), pg_temp.id('9', 15));
select private.tell_walk_in(e, pg_temp.uid(16)) from public.events e where e.id = pg_temp.id('e', 6);
create function pg_temp.walks() returns text language sql as $$
  select x.title || ' ' || (x.target ? 'picture') from public.notifications x where x.user_id = pg_temp.uid(4) and x.kind = 'walk_in'
$$;
select is(pg_temp.walks(), 'Person16 is walking in true', 'the organiser hears who walks in');
select private.archive_account(pg_temp.uid(n)) from unnest(array[15, 16]) n;
select is(pg_temp.host_reads(4, 6, pg_temp.x('fifteen')), 'nobody received 1500 no picture t', 'a place that was used is paid');
select is(pg_temp.as_person(4, format('select jsonb_array_length(public.event_payments(%L) -> ''walk_ins'')::text', pg_temp.id('e', 6))), '0', 'and is not a second one, to be paid at the door');
select is(pg_temp.walks(), 'Someone is walking in false', 'the notice names nobody');
select is(pg_temp.back(15) || pg_temp.back(16), '[]'::jsonb, 'both come back');
select is(pg_temp.walks(), 'Person16 is walking in true', 'and it does');

-- Who was paid ----------------------------------------------------------------------------------------
select pg_temp.price(4, 5);
select is(pg_temp.go(11, 5) || ' ' || pg_temp.send(11, 5), 'held true', '11 pays for an event of 4');
create function pg_temp.details() returns text language sql as $$
  select coalesce(pg_temp.as_person(11, format('select public.my_payment(%L) #>> ''{details,number}''', pg_temp.id('e', 5))), 'none') || ', '
    || (select coalesce(x ->> 'number', 'none') || ' ' || coalesce(x ->> 'name', 'none') || ' ' || (x ->> 'rs') from (select pg_temp.as_person(5, format('select (public.event_payments(%L) -> ''terms'')::text', pg_temp.id('e', 5)))::jsonb as x) y)
$$;
create function pg_temp.changed() returns text language sql as $$
  select string_agg(distinct x.body, ' + ') from public.notifications x where x.user_id = pg_temp.uid(5) and x.source_key like 'pay_details:' || pg_temp.id('e', 5) || ':%'
$$;
select is(pg_temp.details(), '03001234567, 03001234567 Sana Example 1500', 'both read the account');
select is(pg_temp.changed(), 'Person04 changed where people pay. If that is not right, tell us at once.', 'and the co-host who gave it');
select private.archive_account(pg_temp.uid(4));
select is(pg_temp.details(), 'none, none none 1500', 'nobody reads the account of a host who is gone');
select is(pg_temp.changed(), 'Somebody changed where people pay. If that is not right, tell us at once.', 'or the name');
select is(pg_temp.back(4), '[]'::jsonb, 'the host comes back');
select is(pg_temp.details() || ', ' || pg_temp.changed(), '03001234567, 03001234567 Sana Example 1500, Person04 changed where people pay. If that is not right, tell us at once.', 'with both');

-- Erased ------------------------------------------------------------------------------------------------
update private.archived_accounts set erase_after = now() where restored_at is null;
select is((select count(*) from private.archived_accounts a where a.restored_at is null and private.erase_archive(a.id)), 2::bigint, '2 and 13 are erased');
select is((select count(*) from private.hidden_notices), 0::bigint, 'with the old words');
select is(pg_temp.host_reads(4, 1, pg_temp.x('two')), 'nobody received 1500 owed no picture t', 'the list says the same as in the 30 days');

select * from finish();
rollback;
