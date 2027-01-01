-- Is a finished server set up safely? (docs/PRODUCTION.md)
--
-- One query that changes nothing. Paste the whole file into the SQL editor of a hosted project and
-- run it. Every row is one check: `name`, `ok` and `found`. `ok` is true, false, or empty when the
-- check does not apply (`found` says why: "not here", or a test database). Vault secrets are read by
-- name only, never by value.
--
-- Which kind of project is this? A database with its row in private.test_database is a test database
-- (D105). Every other one is treated as production, and the checks marked "production:" apply.
--
-- It cannot see what is set in the dashboard: sign-in providers, hooks, redirect addresses, Realtime
-- public access, function secrets, deployed functions, plan and backups. docs/PRODUCTION.md lists them.
--
-- Kept true by supabase/tests/177_hosted_checks.test.sql, which runs this very file. A new cron job,
-- bucket, Vault secret or function open to signed-out people changes a list below.
-- Keep it one statement, with no psql commands.

with
expected as (
  select
    -- What a signed-out person may read. They write nothing.
    array['brands', 'cafe_scores', 'cafes', 'seasons'] as anon_reads,
    -- Every function in public that a signed-out person may call: the public pages, and the counter
    -- phone, which checks its own token in each. A name is here once for each form it has.
    array[
      'app_start', 'cafe_page', 'check_request', 'community_by_invite', 'community_events', 'counter_answer_event',
      'counter_event_request', 'counter_event_requests', 'counter_lock', 'counter_shift',
      'counter_staff', 'counter_turn_off', 'counter_unlock', 'event_page', 'explore_cafes', 'explore_map',
      'is_admin', 'is_owner_at', 'is_staff_at', 'is_test_database', 'ranked_cafes', 'search_cafes', 'sign_in_options',
      'staff_cafe_ids', 'staff_record_visit', 'staff_redeem_reward',
      'staff_scan', 'staff_scan_digits', 'staff_undo_visit', 'use_counter_code'
    ] as anon_calls,
    array[
      'commotion-chat-clean', 'commotion-community-pictures', 'commotion-daily-cafe-scores', 'commotion-daily-close-seasons',
      'commotion-daily-erase-accounts', 'commotion-daily-erase-files', 'commotion-daily-find-check-in-flags',
      'commotion-daily-find-flags', 'commotion-daily-former-staff',
      'commotion-daily-old-check-ins', 'commotion-daily-old-notifications', 'commotion-daily-old-reports',
      'commotion-daily-open-month', 'commotion-daily-removed-page-parts',
      'commotion-daily-rewards-ending', 'commotion-daily-season-ending', 'commotion-pushes',
      'commotion-quarter-hour', 'commotion-reward-digits', 'commotion-share-flags', 'event-door', 'hangouts-cleanup', 'paid-events',
      'paid-events-forget', 'verification-cleanup'
    ] as cron_jobs,
    array['chat-photos', 'community-pictures', 'payment-proofs', 'person-photos', 'verification-pictures',
      'verification-videos'] as buckets,
    -- The first two are made by migrations; the other two by hand.
    array['banned_identity_key', 'event_door_key', 'project_url', 'service_role_key'] as secrets,
    array['auth.identities refuse_banned_identity', 'auth.users keep_sign_in',
      'auth.users on_auth_user_created', 'auth.users on_auth_user_phone_changed'] as auth_triggers
),
here as (
  select
    to_regclass('cron.job') is not null and to_regclass('cron.job_run_details') is not null as cron,
    to_regclass('storage.buckets') is not null and to_regclass('storage.objects') is not null as storage,
    to_regclass('vault.secrets') is not null as vault,
    to_regclass('realtime.messages') is not null as realtime,
    to_regclass('supabase_migrations.schema_migrations') is not null as migrations
),
-- A table that may not be there cannot be named in the query itself, so it is read through
-- query_to_xml, which runs its text only when asked. Each answer is one value.
kind as (
  select coalesce((xpath('/row/v/text()', query_to_xml(
    'select exists (select 1 from private.test_database) as v', false, true, '')))[1]::text = 'true',
    false) as test
),
rels as (
  select c.oid, c.relname::text as name, c.relkind, c.relrowsecurity
    from pg_catalog.pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
     and not exists (select 1 from pg_catalog.pg_depend d
                      where d.classid = 'pg_catalog.pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')
),
funcs as (
  select p.oid, n.nspname::text as schema, p.proname::text as name, p.prosecdef, p.proconfig
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private')
     -- Trigger functions cannot be called by hand.
     and p.prorettype not in ('pg_catalog.trigger'::regtype, 'pg_catalog.event_trigger'::regtype)
     and not exists (select 1 from pg_catalog.pg_depend d
                      where d.classid = 'pg_catalog.pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
),
anon_reads as (
  select coalesce(array_agg(name order by name collate "C"), '{}') as names
    from rels
   where has_table_privilege('anon', oid, 'select') or has_any_column_privilege('anon', oid, 'select')
),
anon_calls as (
  select coalesce(array_agg(name order by name collate "C"), '{}') as names
    from funcs where schema = 'public' and has_function_privilege('anon', oid, 'execute')
),
auth_triggers as (
  select coalesce(array_agg(c.oid::regclass::text || ' ' || t.tgname), '{}') as names
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
   where c.relnamespace = to_regnamespace('auth') and not t.tgisinternal and t.tgenabled in ('O', 'A')
),
data as (
  select
    case when h.cron then string_to_array((xpath('/row/v/text()', query_to_xml(
      'select string_agg(jobname, '','') as v from cron.job where active', false, true, '')))[1]::text, ',') end as jobs,
    case when h.cron then (xpath('/row/v/text()', query_to_xml(
      'select string_agg(jobname, '', '' order by jobname) as v from ('
      || 'select distinct on (j.jobid) j.jobname, d.status from cron.job j '
      || 'join cron.job_run_details d on d.jobid = j.jobid and d.status in (''succeeded'', ''failed'') '
      || 'order by j.jobid, d.start_time desc) last where status = ''failed''', false, true, '')))[1]::text end as failed,
    case when h.storage then string_to_array((xpath('/row/v/text()', query_to_xml(
      'select string_agg(id, '','') as v from storage.buckets', false, true, '')))[1]::text, ',') end as buckets,
    case when h.storage then (xpath('/row/v/text()', query_to_xml(
      'select string_agg(id, '', '') as v from storage.buckets where public', false, true, '')))[1]::text end as public_buckets,
    case when h.vault then string_to_array((xpath('/row/v/text()', query_to_xml(
      'select string_agg(name, '','') as v from vault.secrets', false, true, '')))[1]::text, ',') end as secrets,
    case when h.migrations then (xpath('/row/v/text()', query_to_xml(
      'select max(version) as v from supabase_migrations.schema_migrations', false, true, '')))[1]::text end as migration,
    (xpath('/row/v/text()', query_to_xml(
      'select count(*) filter (where word <> ''blockedwordexample'') > 0 and count(*) filter (where word = ''blockedwordexample'') = 0 as v from private.blocked_words',
      false, true, '')))[1]::text = 'true' as words,
    (xpath('/row/v/text()', query_to_xml(
      'select count(*) as v from private.sample_rows', false, true, '')))[1]::text::bigint as sample_rows,
    (xpath('/row/v/text()', query_to_xml(
      'select count(*) as v from private.event_tickets where expires_at > created_at + interval ''5 minutes''',
      false, true, '')))[1]::text::bigint as lasting_tickets,
    (xpath('/row/v/text()', query_to_xml(
      'select not phone_codes as v from private.sign_in_settings', false, true, '')))[1]::text = 'true' as phone_off,
    (xpath('/row/v/text()', query_to_xml(
      'select test_logins as v from private.sign_in_settings', false, true, '')))[1]::text as test_logins,
    (xpath('/row/v/text()', query_to_xml(
      'select count(*) as v from auth.users where raw_app_meta_data ->> ''provider'' in (''email'', ''phone'')',
      false, true, '')))[1]::text::bigint as other_accounts,
    (xpath('/row/v/text()', query_to_xml(
      'select count(*) as v from public.admins', false, true, '')))[1]::text::bigint as team
  from here h
),
checks (n, name, ok, found) as (
  select 1, 'kind of project', true,
    case when k.test then 'test database (marked)' else 'production (not marked as a test database)' end
    from kind k

  union all select 2, 'migrations: the one applied last', null,
    case when d.migration is null then 'not here: no migration history'
         else 'applied up to ' || d.migration || '; compare with docs/PRODUCTION.md step 3' end
    from data d

  union all select 3, 'tables: row level security on every one in public', count(*) = 0,
    coalesce('off on ' || string_agg(name, ', '), 'on everywhere')
    from rels where relkind in ('r', 'p') and not relrowsecurity

  union all select 4, 'signed out: reads only the public café tables', a.names = e.anon_reads,
    array_to_string(a.names, ', ')
    from anon_reads a, expected e

  union all select 5, 'signed out: writes no table or view', count(*) = 0,
    coalesce('may write ' || string_agg(name, ', '), 'none')
    from rels
   where has_table_privilege('anon', oid, 'delete') or has_table_privilege('anon', oid, 'truncate')
      or has_any_column_privilege('anon', oid, 'insert') or has_any_column_privilege('anon', oid, 'update')

  union all select 6, 'functions: every security definer has an empty search path', count(*) = 0,
    coalesce('not so: ' || string_agg(schema || '.' || name, ', '), 'all of them')
    from funcs
   where prosecdef and not coalesce(proconfig @> array['search_path=""'], false)

  union all select 7, 'signed out: calls nothing in private',
    count(*) = 0 and not has_schema_privilege('anon', 'private', 'usage'),
    coalesce('may call ' || string_agg(name, ', '),
      case when has_schema_privilege('anon', 'private', 'usage') then 'may use the schema private' else 'nothing' end)
    from funcs where schema = 'private' and has_function_privilege('anon', oid, 'execute')

  union all select 8, 'signed out: calls exactly the listed functions', a.names = e.anon_calls,
    cardinality(a.names) || ' functions'
      || coalesce('; not on the list: ' || (select string_agg(x, ', ') from unnest(a.names) x where x <> all (e.anon_calls)), '')
      || coalesce('; on the list but closed or gone: ' || (select string_agg(x, ', ') from unnest(e.anon_calls) x where x <> all (a.names)), '')
    from anon_calls a, expected e

  union all select 9, 'accounts: the rules on sign-in are on', e.auth_triggers <@ t.names,
    coalesce('missing or off: ' || (select string_agg(x, ', ') from unnest(e.auth_triggers) x where x <> all (t.names)), 'all on')
    from auth_triggers t, expected e

  union all select 10, 'accounts: none of our rules is switched off', count(*) = 0,
    coalesce('off: ' || string_agg(t.tgname || ' on ' || c.oid::regclass::text, ', '), 'none off')
    from pg_catalog.pg_trigger t join pg_catalog.pg_class c on c.oid = t.tgrelid
   where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
     and not t.tgisinternal and t.tgenabled = 'D'

  union all select 11, 'accounts: the sign-up hook can be switched on',
    to_regprocedure('private.before_user_created(jsonb)') is not null
      and coalesce(has_function_privilege(to_regrole('supabase_auth_admin'),
        to_regprocedure('private.before_user_created(jsonb)'), 'execute'), false),
    'the function and its grant; whether the hook is on is set in the dashboard'

  union all select 12, 'cron: every job is there and active',
    case when h.cron then e.cron_jobs <@ coalesce(d.jobs, '{}') end,
    case when not h.cron then 'not here: no cron'
         else coalesce('missing or paused: ' || (select string_agg(x, ', ') from unnest(e.cron_jobs) x
                where x <> all (coalesce(d.jobs, '{}'))), 'all ' || cardinality(e.cron_jobs)) end
    from here h, data d, expected e

  union all select 13, 'cron: no job failed on its last run',
    case when h.cron then d.failed is null end,
    case when not h.cron then 'not here: no cron' else coalesce('failed: ' || d.failed, 'none failed') end
    from here h, data d

  union all select 14, 'storage: the buckets exist',
    case when h.storage then e.buckets <@ coalesce(d.buckets, '{}') end,
    case when not h.storage then 'not here: no storage'
         else coalesce('missing: ' || (select string_agg(x, ', ') from unnest(e.buckets) x
                where x <> all (coalesce(d.buckets, '{}'))), 'all ' || cardinality(e.buckets)) end
    from here h, data d, expected e

  union all select 15, 'storage: no bucket is public',
    case when h.storage then d.public_buckets is null end,
    case when not h.storage then 'not here: no storage' else coalesce('public: ' || d.public_buckets, 'none') end
    from here h, data d

  union all select 16, 'storage: nothing for signed-out people, nothing for banned accounts',
    case when h.storage then
      not exists (select 1 from pg_catalog.pg_policies p where p.schemaname = 'storage' and p.roles && array['anon', 'public']::name[])
      and exists (select 1 from pg_catalog.pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects'
                    and p.policyname = 'banned accounts: nothing' and p.permissive = 'RESTRICTIVE') end,
    case when not h.storage then 'not here: no storage' else 'the policies on storage' end
    from here h

  union all select 17, 'realtime: each person hears only their own chat line',
    case when h.realtime then exists (select 1 from pg_catalog.pg_policies p
      where p.schemaname = 'realtime' and p.tablename = 'messages' and p.policyname = 'chat: only your own line') end,
    case when not h.realtime then 'not here: no Realtime' else 'the policy on realtime.messages; public access is set in the dashboard' end
    from here h

  union all select 18, 'vault: every secret is there by name',
    case when h.vault then e.secrets <@ coalesce(d.secrets, '{}') end,
    case when not h.vault then 'not here: no vault'
         else coalesce('missing: ' || (select string_agg(x, ', ') from unnest(e.secrets) x
                where x <> all (coalesce(d.secrets, '{}'))), 'all ' || cardinality(e.secrets)) end
    from here h, data d, expected e

  union all select 19, 'words: the team''s list of refused words is in', d.words,
    case when d.words then 'a list of its own' else 'only the stand-in, or the stand-in is still in it' end
    from data d

  union all select 20, 'production: no sample data', case when not k.test then d.sample_rows = 0 end,
    case when k.test then 'test database: not checked' else d.sample_rows || ' sample rows' end
    from data d, kind k

  union all select 21, 'production: phone codes off', case when not k.test then d.phone_off end,
    case when k.test then 'test database: not checked' when d.phone_off then 'off' else 'on' end
    from data d, kind k

  union all select 22, 'production: no test login', case when not k.test then d.test_logins = 'none' end,
    case when k.test then 'test database: not checked' else 'test_logins is ' || d.test_logins end
    from data d, kind k

  union all select 23, 'production: every account came with Google or Apple',
    case when not k.test then d.other_accounts = 0 end,
    case when k.test then 'test database: not checked' else d.other_accounts || ' by email or phone' end
    from data d, kind k

  union all select 24, 'production: the team has a member', case when not k.test then d.team > 0 end,
    case when k.test then 'test database: not checked' else d.team || ' on the team' end
    from data d, kind k

  -- A code at the door runs out in minutes. The reviewers' project has one that does not (supabase/review/load.sql):
  -- a marked database without the sample world, with the job that keeps it.
  union all select 25, 'tickets: each runs out in minutes', d.lasting_tickets = 0 or r.here,
    d.lasting_tickets || ' that last' || case when r.here then ', on the reviewers'' project' else '' end
    from data d, kind k,
      lateral (select k.test and d.sample_rows = 0 and coalesce('review-keep-fresh' = any (d.jobs), false) as here) r
)
select name, ok, found from checks order by n;
