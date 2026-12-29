-- The host's account and the proof: who reads them, what is recorded, and how a proof gets in.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('14300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '1430000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
insert into auth.users (id, phone) select pg_temp.uid(n), '923001430' || lpad(n::text, 3, '0') from generate_series(1, 16) n;
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id::text like '14300000-%';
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
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-143', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday'),
  (pg_temp.id('a', 2), 'Night Runners', 'night-runners-143', 'Run crew', 'Running', 'Gulberg III', 'Every Friday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Sana'), (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Co-host'),
  (pg_temp.id('a', 2), pg_temp.uid(10), 'organiser', 'Other');
-- 1 in five days with 4 places, 2 with approval, 3 in ten hours, 4 like 1 and in one run with 5, 6 with walk-ins.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval, walk_ins, series_id)
select pg_temp.id('e', n), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Evening ' || n, now() + later, now() + later + interval '2 hours', 4,
       'confirmed', 'open', n = 2, n = 6, case when n in (4, 5) then pg_temp.id('d', 1) end
  from (values (1, interval '5 days'), (2, interval '5 days'), (3, interval '10 hours'), (4, interval '5 days'), (5, interval '12 days'), (6, interval '5 days')) x(n, later);
select pg_temp.as_person(9, format('select public.team_allow_paid_events(%L, true, ''Met her'')', pg_temp.uid(4)));
select pg_temp.price(4, 1);
select pg_temp.go(n, 1) from unnest(array[2, 11]) n;
create function pg_temp.details(n integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.my_payment(%L) -> ''details'' ->> ''number''', pg_temp.id('e', 1)))
$$;

-- The account --------------------------------------------------------------------------------------------------------
select is(left(pg_temp.details(0), 5), '42501', 'signed out: nothing');
select is(pg_temp.details(n), null, 'no account for ' || who) from (values (1, 'somebody not verified'), (3, 'a verified person with no place'),
  (6, 'the café''s barista'), (8, 'the café''s owner'), (10, 'another organiser')) x(n, who);
select is(pg_temp.details(2), '03001234567', 'for somebody holding a place');
select is(pg_temp.details(2), '03001234567', 'again');
select is((select count(*) || ' ' || count(distinct d.user_id) from private.payment_detail_reads d), '2 1', 'each reading is recorded, and only those');
select is(pg_temp.as_person(n, format('select public.event_payments(%L) -> ''terms'' ->> ''number''', pg_temp.id('e', 1))), got, 'the host''s list: ' || n) from (values
  (4, '03001234567'), (5, '03001234567'), (2, '42501 not_organiser'), (8, '42501 not_organiser'), (6, '42501 not_organiser'), (10, '42501 not_organiser'), (9, '42501 not_organiser')) x(n, got);
select is(left(pg_temp.as_person(0, format('select public.event_payments(%L)::text', pg_temp.id('e', 1))), 5), '42501', 'and signed out');
select is(pg_temp.as_person(2, format('select public.event_payments(%L)::text', pg_temp.id('e', 99))), 'P0002 not_found', 'an event that does not exist');
select is(left(pg_temp.as_person(n, 'select count(*)::text from private.' || t), 5), '42501', t || ' is closed to ' || n)
  from unnest(array['event_terms', 'payments', 'payment_answers', 'payment_detail_reads', 'paid_organiser_changes', 'paid_stop_lifts']) t, unnest(array[0, 2, 4]) n;

-- Sending ---------------------------------------------------------------------------------------------------------------
select is(pg_temp.as_person(n, format('select public.start_payment_proof(%L)::text', pg_temp.id('e', 1))), got, 'a proof from ' || n) from (values
  (0, '42501 permission denied for function start_payment_proof'), (1, 'CF195 no_hold'), (3, 'CF195 no_hold'), (4, 'CF195 no_hold')) x(n, got);
select is(pg_temp.as_person(2, format('select public.start_payment_proof(%L)::text', pg_temp.id('e', 99))), 'CF195 no_hold', 'nor for an event that does not exist');
create temp table begun as select pg_temp.as_person(2, format('select public.start_payment_proof(%L)::text', pg_temp.id('e', 1)))::jsonb as x;
grant select on begun to anon, authenticated, service_role;
select is((select split_part(x ->> 'path', '/', 1) || ' ' || (x ->> 'id') from begun), pg_temp.uid(2) || ' ' || pg_temp.pay(2, 1), 'in the folder of the person');
select is(left(pg_temp.as_person(n, 'select public.finish_payment_proof((x ->> ''id'')::uuid, x ->> ''path'')::text from begun'), 5), '42501', 'nobody but the server says that it is there: ' || n) from unnest(array[0, 2, 4]) n;
select is(pg_temp.as_person(-1, 'select public.finish_payment_proof((x ->> ''id'')::uuid, ''other.jpg'')::text from begun'), 'CF195 no_hold', 'not at another path');
select is(pg_temp.as_person(-1, 'select public.finish_payment_proof((x ->> ''id'')::uuid, x ->> ''path'')::text from begun'), 'true', 'the server does');
select is(pg_temp.is_now(2, 1) || (select ' ' || (p.until is null) from private.payments p where p.id = pg_temp.pay(2, 1)), 'sent held true', 'the place stays held with no time');
select is(pg_temp.told(4, 'pay_proof') || ' ' || pg_temp.told(5, 'pay_proof') || ' ' || pg_temp.told(8, 'pay_proof'), '1 1 0', 'the organisers are told, not the café');
select is(pg_temp.send(2, 1), 'CF195 no_hold', 'one picture');
select is(pg_temp.as_person(2, format('select public.event_button(%L) -> ''button'' ->> ''kind''', pg_temp.id('e', 1))), 'paymentSent', 'the button says it is sent');

-- What began in time gets two minutes more, once.
update private.payments set until = now() + interval '5 seconds' where id = pg_temp.pay(11, 1);
select pg_temp.as_person(11, format('select public.start_payment_proof(%L)', pg_temp.id('e', 1)));
select is((select p.until > now() + interval '100 seconds' from private.payments p where p.id = pg_temp.pay(11, 1)), true, 'a slow connection');
update private.payments set until = clock_timestamp() + interval '20 seconds' where id = pg_temp.pay(11, 1);
select pg_temp.as_person(11, format('select public.start_payment_proof(%L)', pg_temp.id('e', 1)));
select is((select p.until < now() + interval '100 seconds' from private.payments p where p.id = pg_temp.pay(11, 1)), true, 'does not hold a place for ever');

-- The files ----------------------------------------------------------------------------------------------------------------
create function pg_temp.files() returns setof text language plpgsql as $$
declare
  n integer;
  v_path text := (select p.proof from private.payments p where p.id = pg_temp.pay(2, 1));
begin
  if to_regclass('storage.objects') is null then
    return next extensions.skip('no storage in this database', 1);
    return;
  end if;
  return next extensions.is((select concat_ws(' ', b.public, b.file_size_limit, b.allowed_mime_types) from storage.buckets b where b.id = 'payment-proofs'), 'f 5242880 {image/jpeg}', 'a closed bucket for JPEGs up to 5 MB');
  insert into storage.objects (bucket_id, name) values ('payment-proofs', v_path);
  foreach n in array array[0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11] loop
    return next extensions.is(pg_temp.as_person(n, format('select count(*)::text from storage.objects o where o.name = %L', v_path)),
      case when n in (2, 4, 5) then '1' else '0' end, 'the proof, opened by ' || n);
  end loop;
  perform set_config('storage.operation', 'storage.object.list', true);
  return next extensions.is(pg_temp.as_person(4, 'select count(*)::text from storage.objects o where o.bucket_id = ''payment-proofs'''), '0', 'nobody lists them');
  perform set_config('storage.operation', '', true);
  return next extensions.is(left(pg_temp.as_person(2, format('insert into storage.objects (bucket_id, name) values (''payment-proofs'', %L)', pg_temp.uid(2) || '/mine.jpg')), 5), '42501', 'nobody adds one by hand, so none has its hidden details');
end $$;
select * from pg_temp.files();
select is(pg_temp.as_person(n, format('select jsonb_array_length(public.event_payments(%L) -> ''payments'')::text', pg_temp.id('e', 1))), '2', 'an organiser sees both payments: ' || n) from unnest(array[4, 5]) n;
select is(pg_temp.as_person(2, $$select (x ->> 'proof' is not null) || ' ' || (x ? 'details') from jsonb_array_elements(public.my_payments()) x$$), 'true false', 'my payments, without the account');
select is(pg_temp.as_person(3, 'select public.my_payments()::text'), '[]', 'and nobody else''s');

select * from finish();
rollback;
