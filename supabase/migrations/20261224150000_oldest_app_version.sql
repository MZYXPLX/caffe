-- Update Commotion (board 18.10): the oldest version of the app this server still works with. Empty
-- means every version may carry on. The app reads it as it starts, in the one question it already
-- asked then (is_test_database), and shows the board when its own version is older.
create table private.app_versions (
  only_row boolean primary key default true check (only_row),
  -- "1.4.0": two or three numbers, as in app/app.config.ts.
  oldest_accepted text check (oldest_accepted ~ '^\d{1,4}(\.\d{1,4}){1,2}$')
);
insert into private.app_versions default values;

comment on table private.app_versions is
  'One row. Only the Commotion team changes it, by hand (supabase/README.md). Null accepts every version.';

revoke all on private.app_versions from public, anon, authenticated, service_role;

-- What the app must know before anything else, signed in or not, also on a counter phone. The app
-- published before this one still asks is_test_database().
create function public.app_start()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'test_database', public.is_test_database(),
    'oldest_version', (select v.oldest_accepted from private.app_versions v)
  )
$$;

comment on function public.app_start() is
  'Asked once per start of the app: whether this is a test database, and the oldest app version it accepts.';

revoke all on function public.app_start() from public;
grant execute on function public.app_start() to anon, authenticated, service_role;
