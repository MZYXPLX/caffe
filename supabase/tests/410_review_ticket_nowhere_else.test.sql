-- The reviewers' project has a ticket that keeps its code (supabase/review/load.sql, c_ticket; its picture is in the
-- repository, so everybody can read it). It works there alone: this is every other database, as the migrations leave
-- it, and there the code is one that nobody was given. Test 330 shows that it works on the reviewers' project, and
-- that the job which keeps it refuses a database that is not marked or holds the sample world. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir door_world.inc
create function pg_temp.lasting() returns text language sql immutable as $$ select 'CT1.7E5771C37E5771C37E5771C37E5771C3' $$;

-- What would have to be here for it to work --------------------------------------------------------------------------
select is(to_regprocedure('private.review_keep_fresh()')::text, null, 'the job that keeps it is in no migration');
select is((select string_agg(p.oid::regprocedure::text, ', ') from pg_proc p where p.prosrc ilike '%7E5771C3%' and p.pronamespace <> pg_my_temp_schema()), null, 'no function knows the code');
select is((select string_agg(p.proname, ', ') from pg_proc p where p.prosrc ~* '(insert\s+into|update|merge\s+into)\s+private\.event_tickets'), 'open_ticket',
  'and one function alone writes tickets');
select is((select string_agg(r || ' ' || w, ', ') from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['select', 'insert', 'update']) w
            where has_table_privilege(r, 'private.event_tickets', w)), null, 'nobody writes one past it');

-- The door, with a host and an event that is on ------------------------------------------------------------------------
select is(pg_temp.scan(4, pg_temp.lasting(), 1)::jsonb, '{"status": "out_of_date"}', 'the host reads that it is out of date');
select is(pg_temp.scan(4, pg_temp.lasting(), 2), pg_temp.scan(4, 'CT1.' || repeat('0', 32), 3), 'word for word as for a code somebody made up');
select is(pg_temp.scan(4, pg_temp.lasting(), 4, 1, true)::jsonb, '{"status": "out_of_date"}', 'also with "Let them in"');
select is((select count(*) from public.event_attendance), 0::bigint, 'and nobody was recorded');

-- A real one still runs out ------------------------------------------------------------------------------------------
select is(pg_temp.code(13) like 'CT1.%', true, 'a guest opens a ticket');
select is((select count(*) from private.event_tickets t where t.expires_at > clock_timestamp() + interval '140 seconds'), 0::bigint, 'which lasts for 140 seconds at most');
select is(pg_temp.status(pg_temp.scan(4, pg_temp.code(13), 5)), 'in Person13 Example 1 of ' || (pg_temp.door(4) ->> 'guests'), 'and the door is as open as ever for it');

select * from finish();
rollback;
