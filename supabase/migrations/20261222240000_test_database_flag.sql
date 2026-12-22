-- The "Sample data" mark (C1b, D105): the app asks whether this is a test database, whose cafés
-- and communities carry real names with invented ratings, visits and people. It says yes or no and
-- nothing else; private.test_database itself stays closed to every app role.
create or replace function public.is_test_database()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.test_database)
$$;

comment on function public.is_test_database() is
  'True when private.test_database has its row. The app then shows its "Sample data" mark.';

revoke all on function public.is_test_database() from public;
grant execute on function public.is_test_database() to anon, authenticated, service_role;
