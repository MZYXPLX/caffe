-- Claiming, reporting and checking pushes: once each, with a limit on trying. Every name is invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('00910000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.tell(n integer, k text, kind text default 'event') returns void language sql as $$
  select private.tell(pg_temp.uid(n), kind, 'T ' || k, 'B', '{"screen": "event", "eventId": "e1"}', k)
$$;
create temp table runs (n integer primary key, r jsonb);
create function pg_temp.claim(n integer, many integer default 100) returns text language sql as $$
  insert into runs values (n, public.claim_pushes(many));
  select coalesce(string_agg(p.value ->> 'title', ', '), 'nothing')
    from runs x left join lateral jsonb_array_elements(x.r -> 'pushes') p on true where x.n = claim.n
$$;
-- Reports one result for the push called `k` in run n.
create function pg_temp.report(n integer, k text, result text, ticket text default null, error text default null)
returns integer language sql as $$
  select public.report_pushes((x.r ->> 'run')::uuid, jsonb_build_array(jsonb_build_object(
           'id', (select o.id from private.push_outbox o where o.title = 'T ' || k), 'result', result, 'ticket', ticket, 'error', error)))
    from runs x where x.n = report.n
$$;
create function pg_temp.state(k text) returns text language sql as $$
  select concat_ws(' ', o.status, o.error) from private.push_outbox o where o.title = 'T ' || k
$$;
create function pg_temp.token(n integer) returns text language sql as $$
  select coalesce(d.push_token, 'none') from public.devices d where d.user_id = pg_temp.uid(n)
$$;

insert into auth.users (id, phone) select pg_temp.uid(n), '9230091000' || lpad(n::text, 2, '0') from generate_series(1, 6) n;
insert into public.devices (id, user_id, platform, push_token)
select pg_temp.uid(100 + n), pg_temp.uid(n), 'android', 'ExponentPushToken[t' || n || ']' from generate_series(1, 6) n;
delete from private.push_outbox;

-- Claiming ----------------------------------------------------------------------------------
select pg_temp.tell(1, 'slow', 'community');
select pg_temp.tell(1, 'first');
select pg_temp.tell(2, 'second');
select is(pg_temp.claim(1, 2), 'T first, T second', 'the urgent ones go first');
select is((select r ->> 'more' from runs where n = 1), 'true', 'there may be more');
select is((select (r -> 'pushes' -> 0) - 'id' - 'data' - 'ttl' - 'collapse' from runs where n = 1),
  '{"to": "ExponentPushToken[t1]", "title": "T first", "body": "B", "channel": "events", "urgent": true, "badge": 2}'::jsonb, 'what the sender gets');
select is((select r -> 'pushes' -> 0 -> 'data' from runs where n = 1),
  (select jsonb_build_object('id', n.id::text, 'kind', 'event', 'target', '{"screen": "event", "eventId": "e1"}'::jsonb)
     from public.notifications n where n.title = 'T first'), 'and what the app gets');
select is((select (r -> 'pushes' -> 0 ->> 'ttl')::integer from runs where n = 1), 10800, 'a phone that is off gets it for 3 hours');
select is(pg_temp.claim(2), 'T slow', 'another run gets only what is left');
select is(pg_temp.claim(3), 'nothing', 'and then there is nothing');

-- Reporting ---------------------------------------------------------------------------------
select is(pg_temp.report(2, 'first', 'sent', 'ticket-x'), 0, 'a run cannot report another run''s');
select is(pg_temp.report(1, 'first', 'sent', 'ticket-1'), 1, 'its own it can');
select is(pg_temp.report(1, 'first', 'retry'), 0, 'once');
select is(pg_temp.state('first'), 'sent', 'sent');
select pg_temp.report(1, 'second', 'gone', null, 'DeviceNotRegistered');
select is(pg_temp.state('second') || ' ' || pg_temp.token(2), 'failed DeviceNotRegistered none', 'a phone that is gone loses its token');
select pg_temp.tell(2, 'later');
select is(pg_temp.state('later'), null, 'and gets nothing more');
select pg_temp.report(2, 'slow', 'failed', null, 'MessageTooBig');
select is(pg_temp.state('slow') || ' ' || pg_temp.token(1), 'failed MessageTooBig ExponentPushToken[t1]', 'one that cannot work is not tried again');

-- Trying again ------------------------------------------------------------------------------
select pg_temp.tell(3, 'again', 'owner');
select pg_temp.claim(10);
select pg_temp.report(10, 'again', 'retry', null, 'HTTP 503');
select is(pg_temp.state('again'), 'waiting HTTP 503', 'it waits');
select is(pg_temp.claim(11), 'nothing', 'and not for nothing');
do $$
begin
  for i in 12..15 loop
    update private.push_outbox set next_at = now() where title = 'T again';
    perform pg_temp.claim(i);
    perform pg_temp.report(i, 'again', 'retry', null, 'HTTP 503');
  end loop;
end $$;
select is((select o.attempts || ' ' || o.status from private.push_outbox o where o.title = 'T again'), '5 failed', 'five times and no more');

select pg_temp.tell(3, 'late');
select pg_temp.claim(20);
update private.push_outbox set ends_at = now() + interval '5 seconds' where title = 'T late';
select pg_temp.report(20, 'late', 'retry', null, 'HTTP 503');
select is(pg_temp.state('late'), 'failed HTTP 503', 'nor once it would be too late');

select private.push_only(pg_temp.uid(3), 'event', 'T old', 'B', null, 'same');
select pg_temp.claim(21);
select private.push_only(pg_temp.uid(3), 'event', 'T new', 'B', null, 'same');
select pg_temp.report(21, 'old', 'retry', null, 'HTTP 503');
select is(pg_temp.state('old') || ', ' || pg_temp.state('new'), 'dropped replaced, waiting', 'an older one does not come after the newer');
select pg_temp.claim(22);

-- What changed since it was queued ----------------------------------------------------------
update public.devices set push_token = 'ExponentPushToken[t2b]' where user_id = pg_temp.uid(2);
select pg_temp.tell(4, 'read');
select pg_temp.tell(4, 'gone');
select pg_temp.tell(4, 'over');
select pg_temp.tell(5, 'off');
select pg_temp.tell(6, 'out');
select pg_temp.tell(2, 'barred');
update public.notifications set read_at = now() where title = 'T read';
delete from public.notifications where title = 'T gone';
update private.push_outbox set ends_at = now() where title = 'T over';
insert into private.person_settings (user_id, events) values (pg_temp.uid(5), false);
insert into private.account_bans (user_id, reason) values (pg_temp.uid(2), 'A test.');
update public.devices set revoked_at = now(), push_token = null where user_id = pg_temp.uid(6);
select is(pg_temp.claim(30), 'nothing', 'none of these go any more');
select is(pg_temp.state('read') || ', ' || pg_temp.state('gone') || ', ' || pg_temp.state('over'),
  'dropped read already, dropped taken back, dropped too late', 'read in the app, taken back, too late');
select is(pg_temp.state('off') || ', ' || pg_temp.state('out'), 'dropped switched off, dropped no phone', 'switched off, signed out');
select is(pg_temp.state('barred'), 'dropped banned', 'banned since');

select set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(4), 'role', 'authenticated')::text, true);
select is(public.my_badge_count(), 1, 'the number on the icon: not read, and still there');

-- Receipts ----------------------------------------------------------------------------------
select is(public.pushes_to_check(), '[]'::jsonb, 'not before 15 minutes');
update private.push_outbox set sent_at = now() - interval '16 minutes' where ticket = 'ticket-1';
select is(public.pushes_to_check(), '["ticket-1"]'::jsonb, 'then its receipt is due');
select is(public.pushes_to_check(), '[]'::jsonb, 'and not asked for twice at once');
update public.devices set push_token = 'ExponentPushToken[new]' where user_id = pg_temp.uid(1);
select is(public.check_pushes('[{"ticket": "ticket-1", "result": "gone", "error": "DeviceNotRegistered"}, {"ticket": "none", "result": "accepted"}]'),
  1, 'the receipt says the phone is gone');
select is(pg_temp.state('first') || ' ' || pg_temp.token(1), 'failed DeviceNotRegistered ExponentPushToken[new]', 'a token it got since then stays');
select pg_temp.tell(1, 'fine');
select pg_temp.claim(40);
select pg_temp.report(40, 'fine', 'sent', 'ticket-2');
select public.check_pushes('[{"ticket": "ticket-2", "result": "accepted"}]');
select is((select o.status || coalesce(o.token, '') from private.push_outbox o where o.title = 'T fine'), 'accepted', 'taken, and the token is not kept');

-- The job of every minute -------------------------------------------------------------------
select pg_temp.tell(1, 'stuck', 'owner');
select pg_temp.tell(1, 'waited');
select pg_temp.claim(50, 1);
select pg_temp.claim(51, 1);
update private.push_outbox set run_at = now() - interval '6 minutes' where title = 'T stuck';
select pg_temp.tell(1, 'missed');
update private.push_outbox set ends_at = now() where title = 'T missed';
update private.push_outbox set created_at = now() - interval '4 days' where title = 'T slow';
select vault.create_secret('http://127.0.0.1:9/', 'project_url');
select vault.create_secret('a key of this test', 'service_role_key');
delete from net.http_request_queue;
select private.push_job();
select is(pg_temp.state('stuck') || ', ' || pg_temp.state('waited'), 'waiting the run did not come back, sending', 'what a run left behind waits again, a run at work keeps its own');
select is(pg_temp.state('missed'), 'dropped too late', 'too late');
select is(pg_temp.state('slow'), null, 'gone after 3 days');
select is((select count(*) from net.http_request_queue), 0::bigint, 'nothing is due: nobody is called');
update private.push_outbox set next_at = now() where title = 'T stuck';
select private.push_job();
select is((select count(*) from net.http_request_queue), 1::bigint, 'something is due: the sender is called');

select * from finish();
rollback;
