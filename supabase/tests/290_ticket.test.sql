-- The guest's ticket (docs/contracts/door.md): who gets one, what is in it, what is kept of it, and how it ends.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir door_world.inc

-- ---------------------------------------------------------------------------
-- What it is
-- ---------------------------------------------------------------------------
create temporary table t as select pg_temp.open(13) as j;
select is((select string_agg(k, ',' order by k) from t, jsonb_object_keys(t.j) k), 'code,event,fresh_for,name,now,opens_at,state', 'a ticket has these and nothing else');
select is((select j ->> 'state' || ' ' || (j ->> 'fresh_for') || ' ' || (j ->> 'name') from t), 'ready 120 Person13 Example', 'it is ready, fresh for two minutes, with the full name');
select ok((select j ->> 'code' ~ '^CT1\.[0-9A-F]{32}$' from t), 'the code is random, and drawn from capital letters and digits');
select is((select (j ->> 'opens_at')::timestamptz from t), now() - interval '90 minutes', 'it is scanned from 30 minutes before the start');
select is((select j -> 'event' from t), pg_temp.as_person(13, format('select public.event_page(%L)', pg_temp.id('e', 1)))::jsonb
            - array['button', 'description', 'cancelled', 'organisers', 'organiser', 'shown', 'show_name', 'there', 'attended', 'staff', 'next']
            || jsonb_build_object('cafe', (select j -> 'event' -> 'cafe' from t)), 'the event is the usual full one');
select is((select count(*) from t, jsonb_path_query(t.j - 'event', '$.*') v where v #>> '{}' like '%' || right(pg_temp.uid(13)::text, 12) || '%'), 0::bigint, 'no id of the person is in it');

-- What the server keeps.
select is((select string_agg(k.attname || ' ' || format_type(k.atttypid, null), ', ' order by k.attnum) from pg_attribute k
            where k.attrelid = 'private.event_tickets'::regclass and k.attnum > 0 and not k.attisdropped),
  'code_hash bytea, event_id uuid, user_id uuid, created_at timestamp with time zone, expires_at timestamp with time zone', 'only a hash of the code is kept');
select is((select count(*) from private.event_tickets x, t where x.code_hash = extensions.digest(t.j ->> 'code', 'sha256') and x.user_id = pg_temp.uid(13)), 1::bigint, 'and it is the hash of this one');
select ok((select x.expires_at - clock_timestamp() between interval '130 seconds' and interval '140 seconds' from private.event_tickets x where x.user_id = pg_temp.uid(13)),
  'it works for two minutes, and twenty seconds more while the phone fetches the next one');
select is((select count(*) from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['select', 'insert', 'update', 'delete']) w
            where has_table_privilege(r, 'private.event_tickets', w)), 0::bigint, 'nobody reads or writes them');
select is((select count(*) from vault.secrets s where s.name = 'event_door_key' and s.secret <> ''), 1::bigint, 'the secret of the keys in a host''s list is in the vault');

-- Two phones of one person.
select isnt(pg_temp.code(13), (select j ->> 'code' from t), 'every call has a new code');
select is((select count(*) from private.event_tickets x where x.user_id = pg_temp.uid(13)), 2::bigint, 'and the one on the other phone goes on');

-- ---------------------------------------------------------------------------
-- Who has none
-- ---------------------------------------------------------------------------
create function pg_temp.refused(n integer, e integer default 1) returns text language sql as $$
  select left(pg_temp.as_person(n, format('select public.open_ticket(%L) ->> ''state''', pg_temp.id('e', e))), 40)
$$;
select is(pg_temp.refused(0), '42501 permission denied for function ope', 'signed out');
select is(pg_temp.refused(2), 'CF250 no_ticket', 'not going');
select is(pg_temp.refused(4), 'CF250 no_ticket', 'the host');
select is(pg_temp.refused(5), 'CF250 no_ticket', 'the co-host');
select is(pg_temp.refused(1), 'CF164 verify', 'not verified, not going');
select is(pg_temp.refused(6), 'CF164 verify', 'who works at the café');
select is(pg_temp.refused(13, 99), 'P0002 not_found', 'no such event');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 1), pg_temp.uid(1), 'going');
select is(pg_temp.refused(1), 'CF164 verify', 'not verified, with a place from before');
delete from public.event_rsvps where user_id = pg_temp.uid(1);
insert into public.event_rsvps (event_id, user_id, status, queued_at) values
  (pg_temp.id('e', 1), pg_temp.uid(2), 'cancelled', null), (pg_temp.id('e', 1), pg_temp.uid(8), 'pending', null), (pg_temp.id('e', 1), pg_temp.uid(19), 'waitlist', now()), (pg_temp.id('e', 1), pg_temp.uid(20), 'declined', null);
select is((select string_agg(pg_temp.refused(n), ', ') from unnest(array[2, 8, 19, 20]) n), 'CF250 no_ticket, CF250 no_ticket, CF250 no_ticket, CF250 no_ticket',
  'gave it up, asks to come, waits or was declined');
select pg_temp.event(3, 1, 1, 'Women read', now() - interval '1 hour', now() + interval '1 hour', 'women');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 3), pg_temp.uid(3), 'going'), (pg_temp.id('e', 3), pg_temp.uid(14), 'going');
select is(pg_temp.refused(3, 3), 'ready', 'a woman at an event for women');
select is(pg_temp.refused(14, 3), 'P0002 not_found', 'a man who still has a place there reads what anybody else reads');

-- ---------------------------------------------------------------------------
-- When
-- ---------------------------------------------------------------------------
select pg_temp.at_door('5 days', '5 days 2 hours');
select is(pg_temp.refused(14), 'ready', 'it opens as soon as somebody is going');
select pg_temp.at_door('-3 hours', '-1 second');
select is(pg_temp.refused(14), 'CF251 over', 'not once the event is over');
select is(pg_temp.refused(1), 'CF164 verify', 'which somebody who is not verified is not told');
select pg_temp.at_door('-1 hour', '1 hour');
update public.events set status = 'cancelled' where id = pg_temp.id('e', 1);
select is(pg_temp.refused(14), 'CF251 cancelled', 'and not when it is cancelled');
update public.events set status = 'confirmed' where id = pg_temp.id('e', 1);

-- ---------------------------------------------------------------------------
-- How often, and what goes
-- ---------------------------------------------------------------------------
delete from private.event_tickets;
select is((select string_agg(distinct pg_temp.refused(15), ', ') from generate_series(1, 12)), 'ready', 'twelve live codes are fine');
select is(pg_temp.refused(15), 'CF255 too_often', 'the thirteenth waits');
select is(pg_temp.refused(16), 'ready', 'which stops nobody else');
update private.event_tickets set expires_at = clock_timestamp() - interval '1 second' where user_id in (pg_temp.uid(15), pg_temp.uid(16));
select is(pg_temp.refused(15), 'ready', 'once they ran out it goes on');
select is((select count(*) from private.event_tickets where user_id = pg_temp.uid(15)), 1::bigint, 'and the old ones are gone');
select private.door_minute();
select is((select count(*) from private.event_tickets), 1::bigint, 'every minute the ones of everybody else go too');
select is((select schedule || ' ' || command from cron.job where jobname = 'event-door'), '* * * * * select private.door_minute()', 'a job of its own does it');

-- ---------------------------------------------------------------------------
-- In
-- ---------------------------------------------------------------------------
select is(pg_temp.as_person(13, format('select public.ticket_state(%L)', pg_temp.id('e', 1)))::jsonb, '{"in": false, "at": null}', 'not in yet');
select is(pg_temp.status(pg_temp.scan(4, pg_temp.code(13), 1)), 'in Person13 Example 1 of 7', 'the host scans it');
select is(pg_temp.as_person(13, format('select public.ticket_state(%L)', pg_temp.id('e', 1)))::jsonb,
  (select jsonb_build_object('in', true, 'at', a.created_at) from public.event_attendance a where a.user_id = pg_temp.uid(13)), 'the phone can ask, and reads when');
select is(pg_temp.as_person(14, format('select public.ticket_state(%L)', pg_temp.id('e', 1)))::jsonb, '{"in": false, "at": null}', 'about nobody but the person who asks');
select is(pg_temp.as_person(14, format('select public.ticket_state(%L)', pg_temp.id('e', 99)))::jsonb, '{"in": false, "at": null}', 'an event that does not exist is no different');
select is(left(pg_temp.as_person(0, format('select public.ticket_state(%L)', pg_temp.id('e', 1))), 5), '42501', 'signed out there is nothing to ask');
select is((select string_agg(k, ',' order by k) || ' ' || (o ->> 'state') from pg_temp.open(13) o, jsonb_object_keys(o) k group by o), 'at,event,now,state in', 'the ticket says so, and has no code any more');
select pg_temp.at_door('-3 hours', '-1 hour');
select is(pg_temp.open(13) ->> 'state', 'in', 'also when the event is over');

select * from finish();
rollback;
