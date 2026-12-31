-- Reporting a payment, what the team reads, what is deleted, and the person's own copy.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('14600000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '1460000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
insert into auth.users (id, phone) select pg_temp.uid(n), '923001460' || lpad(n::text, 3, '0') from generate_series(1, 16) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '14600000-%';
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
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-146', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday'),
  (pg_temp.id('a', 2), 'Night Runners', 'night-runners-146', 'Run crew', 'Running', 'Gulberg III', 'Every Friday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Sana'), (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Co-host'),
  (pg_temp.id('a', 2), pg_temp.uid(10), 'organiser', 'Other');
-- 1 in five days with 4 places, 2 with approval, 3 in ten hours, 4 like 1 and in one run with 5, 6 with walk-ins.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval, walk_ins, series_id)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening ' || n, now() + later, now() + later + interval '2 hours', 4,
       'confirmed', 'open', n = 2, n = 6, case when n in (4, 5) then pg_temp.id('d', 1) end
  from (values (1, interval '5 days'), (2, interval '5 days'), (3, interval '10 hours'), (4, interval '5 days'), (5, interval '12 days'), (6, interval '5 days')) x(n, later);
select pg_temp.as_person(9, format('select public.team_allow_paid_events(%L, true, ''Met her'')', pg_temp.uid(4)));
select pg_temp.price(4, e) from unnest(array[1, 4]) e;
select pg_temp.go(n, 1) from unnest(array[2, 11, 12]) n;
select pg_temp.send(n, 1) from unnest(array[2, 11]) n;
select pg_temp.answer(4, 2, 1, false, 'nothing_arrived', 'Looked twice');
create function pg_temp.report(n integer, who integer, problem text, note text default 'Please look') returns text language sql as $$
  select pg_temp.as_person(n, format('select public.report_payment(%L, %L, %L) ->> ''status''', pg_temp.pay(who, 1), problem, note))
$$;
create function pg_temp.team(n integer, who integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.team_payment(%L)::text', pg_temp.pay(who, 1)))
$$;

select is(pg_temp.team(9, 2), 'P0002 not_found', 'the team opens no payment that nobody reported');
select is(left(pg_temp.report(0, 2, 'other'), 5), '42501', 'signed out: nothing');
select is(pg_temp.report(n, 2, 'other'), 'P0002 not_found', 'not somebody else''s: ' || n) from unnest(array[3, 6, 8, 10, 11]) n;
select is(pg_temp.report(2, 2, 'false_proof') || ', ' || pg_temp.report(4, 2, 'no_refund') || ', ' || pg_temp.report(2, 2, 'rude'), '22023 problem, 22023 problem, 22023 problem', 'each side has its own problems');
select is(pg_temp.report(2, 2, 'paid_not_received') || ' ' || pg_temp.report(2, 2, 'paid_not_received'), 'open open', 'the person reports it');
select is((select concat_ws(' ', count(*), max(r.kind), max(r.snapshot ->> 'problem'), bool_and(r.person_id = pg_temp.uid(4)), max(r.snapshot::text) ~ '0300') from private.people_reports r), '1 payment paid_not_received t f', 'once, about the host who answered, without the account');
select is(pg_temp.report(4, 11, 'false_proof'), 'open', 'an organiser reports a proof');
select is(pg_temp.as_person(9, $$select string_agg(x ->> 'kind', ' ') from jsonb_array_elements(public.team_people_reports() -> 'open') x$$), 'payment payment', 'both are in the team''s queue');

select is(left(pg_temp.team(n, 2), 5), '42501', 'only the team reads it: ' || n) from unnest(array[0, 2, 4, 8]) n;
select is((select concat_ws(' ', x -> 'terms' ->> 'number', x -> 'payment' -> 'answers' -> 0 ->> 'note', x -> 'payment' -> 'person' ->> 'name', x -> 'reports' -> 0 ->> 'problem', jsonb_array_length(x -> 'history'))
  from (select pg_temp.team(9, 2)::jsonb as x) t), '03001234567 Looked twice Person02 Example paid_not_received 1', 'the payment, both sides, and that event');
select is(pg_temp.team(9, 12), 'P0002 not_found', 'and no other');
create function pg_temp.opens(n integer, who integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select private.may_read_proof(%L)::text', (select p.proof from private.payments p where p.id = pg_temp.pay(who, 1))))
$$;
grant usage on schema private to authenticated;
select is(pg_temp.opens(9, 2) || ' ' || pg_temp.opens(3, 2) || ' ' || pg_temp.opens(8, 2) || ' ' || pg_temp.opens(4, 2), 'true false false true', 'the team opens the proof of a reported payment');
delete from private.people_reports where thing = pg_temp.pay(11, 1)::text;
select is(pg_temp.opens(9, 11), 'false', 'and of no other');
revoke usage on schema private from authenticated;

-- A refund that did not come.
select pg_temp.answer(4, 11, 1, true);
select pg_temp.leave(11, 1);
select is(pg_temp.report(11, 11, 'no_refund') || ' ' || pg_temp.is_now(11, 1), 'open received gone cancelled reported rule', 'a refund that is not there');
select is(pg_temp.as_person(4, format('select public.mark_refunded(%L) -> ''refund'' ->> ''state''', pg_temp.pay(11, 1))), 'marked', 'the host can mark it after that');

-- The person's own copy -------------------------------------------------------------------------------------------------
select is((select concat_ws(' ', jsonb_array_length(x -> 'payments'), x -> 'payments' -> 0 ->> 'rs', x ->> 'detail_reads', x::text ~ '03001234567|Sana|Person04') from (select private.my_payments_data(pg_temp.uid(2)) as x) d), '1 1500 0 f', 'their payments, and nothing of the host''s account or name');
select is(pg_temp.as_person(2, $$select concat_ws(' ', x #>> '{payments,payments,0,rs}', x #>> '{payments,payments,0,event}' is not null, x #>> '{payments,own_accounts}', x ? 'hangouts', x ? 'chat', x ? 'verification') from public.my_data() x$$), '1500 t [] t t t', 'they are in the export, beside all that was in it');
select is(pg_temp.as_person(4, $$select x #>> '{payments,own_accounts,0,number}' from public.my_data() x$$), '03001234567', 'a host has the account they gave themselves');
select is(left(pg_temp.as_person(2, format('select private.my_payments_data(%L)::text', pg_temp.uid(11))), 5), '42501', 'nobody asks for somebody else''s');

-- What is deleted ---------------------------------------------------------------------------------------------------------
select private.forget_payments();
select is((select count(p.proof) || ' ' || count(t.account_number) from private.payments p join private.event_terms t on t.id = p.terms_id where p.event_id = pg_temp.id('e', 1)), '2 3', 'nothing before its time');
select pg_temp.as_person(9, (select format('select public.team_dismiss_people_reports(%L)', array_agg(r.id)) from private.people_reports r where r.thing = pg_temp.pay(11, 1)::text));
create temp table was as select p.user_id, p.proof from private.payments p where p.proof is not null;
update public.events set starts_at = now() - interval '92 days', ends_at = now() - interval '91 days' where id = pg_temp.id('e', 1);
select private.forget_payments();
select is((select p.proof from private.payments p where p.id = pg_temp.pay(11, 1)), null, 'after 90 days the picture is forgotten');
select is((select count(*) from private.files_to_erase f join was w on w.proof = f.path where f.bucket_id = 'payment-proofs' and w.user_id = pg_temp.uid(11)), 1::bigint, 'and asked away from storage');
select is((select p.proof is not null from private.payments p where p.id = pg_temp.pay(2, 1)), true, 'not while a report on it is open');
select is((select count(t.account_number) from private.event_terms t where t.event_id = pg_temp.id('e', 1)), 1::bigint, 'nor the account it is about');
update private.people_reports set status = 'dismissed', answered_at = now() where status = 'open';
select private.forget_payments();
select is((select count(p.proof) || ' ' || count(*) || ' ' || bool_and(t.account_number is null and t.account_name is null) || ' ' || count(distinct p.rs)
  from private.payments p join private.event_terms t on t.id = p.terms_id where p.event_id = pg_temp.id('e', 1)), '0 3 true 1', 'then everything goes but the amounts and the answers');
select is((select a.note from private.payment_answers a where a.payment_id = pg_temp.pay(2, 1)), '', 'the notes too');

-- Accounts that went 30 days ago, for an event that is not 90 days old.
select pg_temp.go(12, 4);
select pg_temp.send(12, 4);
create temp table gone as select pg_temp.pay(12, 4) as id;
select private.archive_account(pg_temp.uid(12));
select private.forget_payments();
select is((select p.proof is not null from private.payments p join gone g on g.id = p.id), true, 'in the 30 days the proof stays');
update private.payments p set left_at = now() - interval '31 days' from gone g where g.id = p.id;
select private.forget_payments();
select is((select concat_ws(' ', p.proof is null, p.rs, p.refund) from private.payments p join gone g on g.id = p.id), 't 1500 owed', 'after them the row stays without it');
delete from public.community_roles where user_id = pg_temp.uid(4);
delete from auth.users where id = pg_temp.uid(4);
update private.event_terms set left_at = now() - interval '31 days' where event_id = pg_temp.id('e', 4) and left_at is not null;
select private.forget_payments();
select is((select concat_ws(' ', count(*), count(t.account_number), count(t.set_by)) from private.event_terms t where t.event_id = pg_temp.id('e', 4)), '1 0 0', 'and so does a host''s account number');
select is((select string_agg(j.jobname || ' ' || j.schedule, ', ' order by j.jobname) from cron.job j where j.jobname like 'paid-events%'), 'paid-events * * * * *, paid-events-forget 37 19 * * *', 'the two jobs');

select * from finish();
rollback;
