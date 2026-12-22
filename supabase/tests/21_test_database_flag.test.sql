-- The "Sample data" mark: the app may ask whether this is a test database, and learns nothing else.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.login(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '21000000-0000-4000-8000-000000000001', 'role', who)::text, true);
  perform set_config('role', who, true);
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select has_function('public', 'is_test_database', array[]::text[], 'the function takes no argument');
select function_returns('public', 'is_test_database', array[]::text[], 'boolean', 'it returns yes or no');
select is_definer('public', 'is_test_database', array[]::text[], 'it reads the mark with its own rights');
select volatility_is('public', 'is_test_database', array[]::text[], 'stable', 'it changes nothing');

-- A fresh database is not a test database.
select pg_temp.login('anon');
select is(public.is_test_database(), false, 'signed out: false on a fresh database');
reset role;
select pg_temp.login('authenticated');
select is(public.is_test_database(), false, 'signed in: false on a fresh database');
reset role;

insert into private.test_database default values;

select pg_temp.login('anon');
select is(public.is_test_database(), true, 'signed out: true once the database is marked');
select throws_ok('select * from private.test_database', '42501', null,
  'signed out: the mark itself cannot be read');
reset role;
select pg_temp.login('authenticated');
select is(public.is_test_database(), true, 'signed in: true once the database is marked');
select throws_ok('select * from private.test_database', '42501', null,
  'signed in: the mark itself cannot be read');
select throws_ok('insert into private.test_database default values', '42501', null,
  'signed in: nobody can mark a database from the app');
reset role;

select * from finish();
rollback;
