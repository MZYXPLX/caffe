-- A host and a guest who blocked each other, in the payments of an event (docs/contracts/door.md, "Payments of a blocked
-- guest"): the host reads the same whether the guest is in or not, and no name that would say whose ticket it was.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir door_world.inc
-- 7 was blocked by 4, and 13 blocks 4. 5 is the other host and has nothing with either. 14 is anybody else.
insert into private.person_blocks (user_id, blocked_user_id) values (pg_temp.uid(13), pg_temp.uid(4));
delete from public.event_rsvps;
select is(pg_temp.price(), 'set', 'the event has a price');
select pg_temp.at_door('3 hours', '5 hours');
create function pg_temp.go(n integer) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.rsvp_going(%L) ->> ''status''', pg_temp.id('e', 1)))
$$;
create function pg_temp.payments(host integer) returns jsonb language sql as $$
  select pg_temp.as_person(host, format('select public.event_payments(%L)', pg_temp.id('e', 1)))::jsonb
$$;
create function pg_temp.tells(answer text, n integer) returns boolean language sql as $$
  select answer ~* (split_part(pg_temp.name(n), ' ', 1) || '|' || pg_temp.uid(n) || '|' || (select id from private.verification_tries where user_id = pg_temp.uid(n)))
$$;
select is((select string_agg(pg_temp.go(n) || ' ' || pg_temp.send(n), ' ') from unnest(array[7, 13, 14]) n), 'held sent held sent held sent', 'three hold a place and send a proof');

-- ---------------------------------------------------------------------------
-- Whose payment it is
-- ---------------------------------------------------------------------------
select is((select string_agg(p ->> 'person', ', ' order by p ->> 'person') from jsonb_array_elements(pg_temp.payments(4) -> 'payments') p where p #>> '{person,id}' is null),
  '{"id": null, "name": "Guest with a ticket", "picture": null}, {"id": null, "name": "Guest with a ticket", "picture": null}', 'both ways: the words of the door, no picture and no id');
select is((select string_agg(p #>> '{person,name}', ', ') from jsonb_array_elements(pg_temp.payments(4) -> 'payments') p where p #>> '{person,id}' is not null), 'Person14', 'anybody else has a name');
create function pg_temp.bare(host integer) returns text language sql as $$
  select string_agg((p - 'proof' - 'old_proof')::text, ' ') from jsonb_array_elements(pg_temp.payments(host) -> 'payments') p
$$;
select ok(not pg_temp.tells(pg_temp.bare(4), 7) and not pg_temp.tells(pg_temp.bare(4), 13), 'nothing else in the list is theirs');
select ok(pg_temp.tells(pg_temp.bare(5), 7) and pg_temp.tells(pg_temp.bare(5), 13), 'the other host reads who they are');
select is((select count(*) from jsonb_array_elements(pg_temp.payments(4) -> 'payments') p where p ->> 'proof' is not null), 3::bigint, 'the proof is there: a host cannot look for the money without it');
select ok(not pg_temp.tells((select string_agg(n.title || n.body || n.target::text, ' ') from public.notifications n where n.user_id = pg_temp.uid(4)), 13), 'no notice names them');
select is(private.host_payment_item(p, null) #>> '{person,name}', 'Person13', 'the team reads the name') from private.payments p where p.id = pg_temp.pay(13);
select ok(not pg_temp.tells((pg_temp.as_person(4, format('select public.answer_payment(%L, true)', pg_temp.pay(13)))::jsonb - 'proof')::text, 13), 'an answer names nobody either');
select ok(not pg_temp.tells((pg_temp.as_person(4, format('select public.mark_refunded(%L)', pg_temp.pay(13)))::jsonb - 'proof')::text, 13), 'nor does a refund');

-- ---------------------------------------------------------------------------
-- In or not in: what a host reads
-- ---------------------------------------------------------------------------
-- Everything a host reads about payments after some steps, with the guest scanned before them or not. All of it is taken back
-- at the end, so that both start from the same. Times are left out: a step takes a moment.
create function pg_temp.host_reads(host integer, guest integer, is_in boolean, starts interval, steps text[]) returns text language plpgsql as $$
declare
  v text := '';
  s text;
begin
  begin
    perform pg_temp.at_door(starts, starts + interval '2 hours');
    s := pg_temp.code(guest);
    if is_in then
      v := pg_temp.scan(5, s, 900 + guest)::jsonb ->> 'status';
      if v is distinct from 'in' then
        raise exception 'the guest is not in: %', v;
      end if;
      v := '';
    end if;
    foreach s in array steps loop
      v := v || E'\n' || s || ': ' || case s
        when 'no' then pg_temp.as_person(host, format('select public.answer_payment(%L, false, ''nothing_arrived'')', pg_temp.pay(guest)))
        when 'yes' then pg_temp.as_person(host, format('select public.answer_payment(%L, true)', pg_temp.pay(guest)))
        when 'refunded' then pg_temp.as_person(host, format('select public.mark_refunded(%L)', pg_temp.pay(guest)))
        when 'cancel' then pg_temp.as_person(5, format('select public.cancel_event(%L, ''The host is ill.'')', pg_temp.id('e', 1)))
        when 'later' then (select private.settle_paid_event(pg_temp.id('e', 1)))::text end;
      v := v || coalesce(pg_temp.payments(host)::text, 'none')
        || coalesce(pg_temp.as_person(host, 'select public.payments_to_answer()'), 'none')
        || (pg_temp.as_person(host, format('select public.event_door_count(%L)', pg_temp.id('e', 1)))::jsonb ->> 'guests')
        || (select coalesce(string_agg(concat_ws(' ', n.kind, n.title, n.body, n.target), '; ' order by n.title, n.body, n.target::text), 'no notice')
              from public.notifications n where n.user_id = pg_temp.uid(host));
    end loop;
    raise exception 'back' using errcode = 'TB001';
  exception when sqlstate 'TB001' then
    null;
  end;
  return regexp_replace(v, '\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d[.\d]*(\+\d\d(:\d\d)?)?', 'then', 'g');
end $$;
create temporary table ways as
  select w.steps, s.starts, g.guest from (values ('{no}'::text[]), ('{no,no}'), ('{no,yes}'), ('{no,later}'), ('{yes}'), ('{yes,refunded}'), ('{no,cancel}'), ('{cancel}'), ('{yes,cancel}')) w(steps),
    unnest(array[interval '29 minutes', interval '1 minute', interval '-10 minutes']) s(starts), unnest(array[7]) g(guest);
select is(pg_temp.host_reads(4, w.guest, true, w.starts, w.steps), pg_temp.host_reads(4, w.guest, false, w.starts, w.steps),
    format('%s, %s before the start: the same whether the guest is in or not', w.steps, w.starts)) from ways w;
select matches(pg_temp.host_reads(4, 7, true, '20 minutes', '{no}'), '"state": "not_received"', 'and it is an answer, not an error');
select is(replace(pg_temp.host_reads(5, 7, true, w.starts, w.steps), '"checked_in": true', '"checked_in": false'), pg_temp.host_reads(5, 7, false, w.starts, w.steps),
  format('%s, %s before the start: "checked_in" is all that is different for the other host', w.steps, w.starts)) from ways w where w.starts = '29 minutes';
select matches(pg_temp.host_reads(5, 7, true, '20 minutes', '{no}'), '"checked_in": true', 'who may read it');

-- A proof sent again after a first "Not received", hours before.
select is(pg_temp.answer(4, 7, false) || ', ' || pg_temp.send(7), 'again held, sent', 'three hours before the start the place is held, and another proof can come');
select is(pg_temp.host_reads(4, 7, true, '20 minutes', '{no}'), pg_temp.host_reads(4, 7, false, '20 minutes', '{no}'), 'a second "Not received" at the door is the same, in or not');
select matches(pg_temp.host_reads(4, 7, false, '20 minutes', '{no}'), '"place": "going"', 'and takes no place');

-- ---------------------------------------------------------------------------
-- When "Not received" takes a place
-- ---------------------------------------------------------------------------
-- Some minutes more: the clock runs on while a test does its work.
select pg_temp.at_door('35 minutes', '3 hours');
select private.settle_paid_event(pg_temp.id('e', 1));
select is((select r.status::text from public.event_rsvps r where r.user_id = pg_temp.uid(14)), 'going', 'the host was silent, and the guest has a ticket');
create temporary table early as select pg_temp.code(14) as code;
grant select on early to authenticated;
select is(pg_temp.answer(4, 14, false), 'again held', 'until 30 minutes before the start it does');
select is(pg_temp.answer(4, 7, false), 'not_received gone', 'for good the second time');
select pg_temp.at_door('30 minutes', '3 hours');
select is(pg_temp.scan(4, (select code from early), 940), '{"status": "out_of_date"}', 'the ticket they still show is out of date');
select is(pg_temp.send(14), 'sent', 'another proof');
select is(pg_temp.answer(4, 14, false), 'not_received going', 'from then on it is only written down, for anybody');
select is((select n.title || '. ' || split_part(n.body, '. ', 1) from public.notifications n where n.user_id = pg_temp.uid(14) and n.body like '%did not arrive%' order by n.created_at desc limit 1),
  'The host answered about ' || (select private.payment_title(e) from public.events e where e.id = pg_temp.id('e', 1)) || '. The host says your payment did not arrive', 'which the guest is told');
select is(pg_temp.scan(4, pg_temp.code(14), 950)::jsonb #>> '{payment,id}', pg_temp.pay(14)::text, 'their ticket works, and the scan says that the payment is open');

-- ---------------------------------------------------------------------------
-- Who asks to join
-- ---------------------------------------------------------------------------
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, approval)
select pg_temp.id('e', x.n), e.community_id, e.cafe_id, x.title, now() + x.starts, now() + x.starts + interval '2 hours', 10, 'confirmed', x.n = 81
  from public.events e, (values (80, 'Last week', interval '-7 days'), (81, 'Next week', interval '7 days')) x(n, title, starts) where e.id = pg_temp.id('e', 1);
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 81), pg_temp.uid(13), 'pending');
insert into public.event_attendance (event_id, user_id, created_at) values (pg_temp.id('e', 80), pg_temp.uid(13), now() - interval '7 days');
create function pg_temp.came(host integer) returns text language sql as $$
  select pg_temp.as_person(host, format('select string_agg(r ->> ''came_to'', '','') from jsonb_array_elements(public.event_join_requests(%L)) r', pg_temp.id('e', 81)))
$$;
select is(pg_temp.came(4) || ' ' || pg_temp.came(5), '1 1', 'how often somebody came before the block');
insert into public.event_attendance (event_id, user_id) values (pg_temp.id('e', 1), pg_temp.uid(13));
select is(pg_temp.came(4) || ' ' || pg_temp.came(5), '1 2', 'being in now is not added for the host with the block');

select * from finish();
rollback;
