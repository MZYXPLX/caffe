-- supabase/checks/hosted.sql, the checks of a finished server (docs/PRODUCTION.md), run on this
-- database. The CLI shows the tests only their own folder, so the file is first written beside them,
-- as the body of a view; the workflow does that (.github/workflows/db-ci.yml). Locally, from the
-- repository root:
--   (echo 'create temporary view hosted_checks as'; cat supabase/checks/hosted.sql) \
--     > supabase/tests/hosted_checks.inc && npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

\ir hosted_checks.inc

-- The local database runs its own cron jobs; what they met here says nothing about the file.
delete from cron.job_run_details;

create function pg_temp.failing() returns text language sql as $$
  select coalesce(string_agg(name, '; '), '') from hosted_checks where ok is false
$$;

select is((select count(*) from hosted_checks), 24::bigint, 'one row for each check');
select is((select array_agg(name) from hosted_checks where name is null or found is null), null,
  'each says its name and what it found');

-- The lists in the file against this database: the newest migration, what a signed-out person may
-- read and call, the sign-in rules, the cron jobs.
select is((select string_agg(name || ': ' || found, ' | ') from hosted_checks
    where ok is false and name not like 'production:%' and name not like 'vault:%' and name not like 'words:%'),
  null, 'what the migrations build passes');

-- As a finished production server: the secrets (made up), the team's words, the switches off.
select vault.create_secret('http://example.test', 'project_url')
 where not exists (select 1 from vault.secrets where name = 'project_url');
select vault.create_secret('not-a-key', 'service_role_key')
 where not exists (select 1 from vault.secrets where name = 'service_role_key');
delete from private.blocked_words where word = 'blockedwordexample';
insert into private.blocked_words (word) values ('a stand-in of the test') on conflict do nothing;
update private.sign_in_settings set phone_codes = false, test_logins = 'none';

-- What is left is the local seed: accounts made with a phone number, and nobody on the team.
select is(pg_temp.failing(), 'production: every account came with Google or Apple; production: the team has a member',
  'only the local seed stands between this database and production');

-- A test database says so, and the production checks step aside.
savepoint marked;
insert into private.test_database default values on conflict do nothing;
select is(pg_temp.failing(), '', 'a marked database passes');
select is((select count(*) from hosted_checks where ok is null and found = 'test database: not checked'), 5::bigint,
  'and says which checks it left out');
rollback to marked;

-- Faults, to see that the checks see them.
savepoint faults;
alter table public.cafes disable row level security;
grant select, update on public.users to anon;
create function public.zz_hosted_probe() returns int language sql security definer as 'select 1';
grant execute on function public.zz_hosted_probe() to anon;
select cron.unschedule('paid-events');
update private.sign_in_settings set phone_codes = true, test_logins = 'staff';

select is((select ok from hosted_checks where name like 'tables:%'), false, 'row level security off is seen');
select is((select string_agg(ok::text, ',') from hosted_checks where name like 'signed out: reads%' or name like 'signed out: writes%'),
  'false,false', 'a table opened to signed-out people is seen');
select is((select string_agg(ok::text, ',') from hosted_checks where name like 'functions:%' or name like '%exactly the listed%'),
  'false,false', 'a new open function without a search path is seen');
select is((select ok from hosted_checks where name = 'cron: every job is there and active'), false, 'a missing job is seen');
select is((select string_agg(ok::text, ',') from hosted_checks where name in ('production: phone codes off', 'production: no test login')),
  'false,false', 'the switches left on are seen');
rollback to faults;

select is((select count(*) from hosted_checks where name like 'vault:%' and ok), 1::bigint, 'and all is well again');

select * from finish();
rollback;
