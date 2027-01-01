-- The hosts' two reminders (docs/contracts/pushes.md): once each, to every verified host, without a name.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir door_world.inc
delete from public.events where id = pg_temp.id('e', 2);
delete from public.notifications;
insert into public.devices (id, user_id, platform, push_token) select pg_temp.id('d', n), pg_temp.uid(n), 'android', 'ExponentPushToken[door-' || n || ']' from unnest(array[4, 5]) n;
create function pg_temp.heard() returns text language sql as $$
  select string_agg(right(n.user_id::text, 1) || ': ' || n.title || ' | ' || n.body, E'\n' order by n.source_key desc, n.user_id) from public.notifications n where n.kind = 'organiser'
$$;

select pg_temp.at_door('1 second', '2 hours');
select private.door_minute();
select is(pg_temp.heard(), null, 'before the start nothing');
select pg_temp.at_door('0', '2 hours');
select private.door_minute();
select is(pg_temp.heard(), E'4: You can scan tickets now | October read.\n5: You can scan tickets now | October read.', 'at the start both hosts hear that they can scan');
select is((select string_agg(distinct n.target::text, '; ') from public.notifications n where n.kind = 'organiser'), jsonb_build_object('screen', 'scanTickets', 'communityId', pg_temp.id('a', 1), 'eventId', pg_temp.id('e', 1))::text, 'it opens the scanner');
select is((select string_agg(distinct o.title || ' | ' || o.body || ' | ' || o.kind || ' ' || o.status, '; ') || ' ' || count(*) from private.push_outbox o), 'You can scan tickets now | October read. | organiser waiting 2', 'and goes to their phones');
select private.door_minute();
select is((select count(*) from public.notifications n where n.kind = 'organiser'), 2::bigint, 'once');
delete from public.notifications;
select pg_temp.at_door('-15 minutes', '2 hours');
select private.door_minute();
select is(pg_temp.heard(), null, 'a quarter of an hour late is too late');

-- At the end.
select pg_temp.scan(4, pg_temp.code(n), n) from unnest(array[7, 13, 14, 15, 16]) n;
select pg_temp.at_door('-2 hours', '1 second');
select private.door_minute();
select is(pg_temp.heard(), null, 'while it is on nothing is said of who is missing');
select pg_temp.at_door('-2 hours', '0');
select private.door_minute();
select is(pg_temp.heard(), (select string_agg(format('%s: 2 guests weren''t scanned | October read. You can mark who came until %s.', h, private.when_text(now() + interval '24 hours')), E'\n' order by h) from unnest(array[4, 5]) h),
  'at the end both hear how many, and until when');
select is((select string_agg(distinct n.target::text, '; ') from public.notifications n where n.kind = 'organiser'), jsonb_build_object('screen', 'markGuests', 'communityId', pg_temp.id('a', 1), 'eventId', pg_temp.id('e', 1))::text, 'it opens the list');
select is((select count(*) from public.notifications n where n.title || n.body ~ 'Person'), 0::bigint, 'without a name');
select private.door_minute();
select is((select count(*) from public.notifications n where n.kind = 'organiser'), 2::bigint, 'once');

-- A push that waits, looked at again.
create function pg_temp.stands(what text) returns boolean language sql as $$ select private.event_notice_stands(pg_temp.uid(4), what || ':' || pg_temp.id('e', 1)) $$;
select is(pg_temp.stands('not_scanned') || ' ' || pg_temp.stands('scan_now'), 'true false', 'over: scanning is over with it');
select pg_temp.mark(4, pg_temp.key(4, 'Person17 Example'), true);
select is(pg_temp.stands('not_scanned'), true, 'one is missing still');
delete from public.notifications;
select private.door_minute();
select is((select string_agg(distinct title, '; ') from public.notifications), '1 guest wasn''t scanned', 'one guest is one guest');
select pg_temp.mark(4, pg_temp.key(4, 'Person18 Example'), true);
select is(pg_temp.stands('not_scanned'), false, 'nobody is missing: it does not go out');
delete from public.notifications;
select private.door_minute();
select is(pg_temp.heard(), null, 'and nothing is said when everybody was recorded');

-- Who does not hear it.
delete from public.event_attendance;
delete from private.verification_tries where user_id = pg_temp.uid(5);
select private.door_minute();
select is((select string_agg(right(user_id::text, 1), ',') from public.notifications), '4', 'a host who is not verified cannot open the list');
delete from public.notifications;
update public.events set status = 'cancelled' where id = pg_temp.id('e', 1);
select private.door_minute();
select is(pg_temp.heard() || pg_temp.stands('not_scanned'), null, 'nobody for an event that is cancelled');
select is(pg_temp.stands('not_scanned'), false, 'nor does one that waits');
update public.events set status = 'confirmed' where id = pg_temp.id('e', 1);
delete from public.community_roles where user_id = pg_temp.uid(4);
select is(pg_temp.stands('not_scanned'), false, 'nor to somebody who is no host any more');

select * from finish();
rollback;
