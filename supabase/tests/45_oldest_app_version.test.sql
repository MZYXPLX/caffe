-- The oldest version of the app the server accepts (18.10): empty at first, read by anyone as the app
-- starts, changed by the team only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

delete from private.test_database;
select is(public.app_start(), '{"test_database": false, "oldest_version": null}'::jsonb,
  'as made: every version may carry on');
select is((select count(*)::int from private.app_versions), 1, 'the setting is there, empty');

select throws_ok($$insert into private.app_versions default values$$, '23505', null, 'one row');
select throws_ok($$insert into private.app_versions (only_row) values (false)$$, '23514', null,
  'and no other kind of row');
select throws_ok($$update private.app_versions set oldest_accepted = '$$ || bad || $$'$$, '23514', null,
  'refuses "' || bad || '"')
  from unnest(array['', '2', 'v1.2.0', '1.2.0-beta', '1.2.0.1']) bad;
select lives_ok($$update private.app_versions set oldest_accepted = '1.10'$$, 'takes two numbers');
select lives_ok($$update private.app_versions set oldest_accepted = '1.2.0'$$, 'takes three');

insert into private.test_database default values;
set local role anon;
select is(public.app_start(), '{"test_database": true, "oldest_version": "1.2.0"}'::jsonb,
  'someone signed out reads both');
select throws_ok($$update private.app_versions set oldest_accepted = null$$, '42501', null,
  'and changes nothing');
reset role;
set local role authenticated;
select is(public.app_start() ->> 'oldest_version', '1.2.0', 'someone signed in reads it');
select throws_ok($$update private.app_versions set oldest_accepted = null$$, '42501', null,
  'and changes nothing');
select throws_ok($$select * from private.app_versions$$, '42501', null, 'nor reads the table');
reset role;

update private.app_versions set oldest_accepted = null;
select is(public.app_start() ->> 'oldest_version', null, 'taken off again');
select ok(public.is_test_database(), 'the question older apps ask still answers');

select * from finish();
rollback;
