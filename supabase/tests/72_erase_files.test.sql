-- The files of a deleted account: who reads them in the 30 days, that they are asked away after the erase
-- and forgotten once they are gone, and what a banned person can do with files. The storage service itself
-- is not in this test: its rows stand for the files. Skipped where the database has no storage.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('72000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.file(n integer, k integer) returns text language sql immutable as $$
  select pg_temp.uid(n) || '/' || pg_temp.uid(1000 + k) || '.jpg'
$$;
-- How many files of person `who` person n can read.
create function pg_temp.reads(n integer, who integer) returns text language plpgsql as $$
declare
  r text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  execute format('select count(*) from storage.objects o where o.name like %L', pg_temp.uid(who) || '/%') into r;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return r;
end $$;
create function pg_temp.step() returns text language sql as $$
  select concat_ws(' ', s.step, s.error) from private.daily_step('erase_files') s
$$;
create function pg_temp.erase(n integer) returns void language sql as $$
  update private.archived_accounts set erase_after = now() where user_id = pg_temp.uid(n);
  select private.erase_accounts();
$$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300720000' || n from generate_series(1, 4) n;
insert into public.admins (user_id) values (pg_temp.uid(4));

create function pg_temp.checks() returns setof text language plpgsql as $$
declare
  v_asked bigint;
begin
  if to_regclass('storage.objects') is null then
    return next extensions.skip('no storage in this database', 1);
    return;
  end if;
  insert into storage.buckets (id, name, public) values ('test-other-72', 'test-other-72', false);
  insert into storage.objects (bucket_id, name) values ('person-photos', pg_temp.file(1, 1)), ('person-photos', pg_temp.file(1, 2)),
    ('test-other-72', pg_temp.file(1, 3)), ('person-photos', pg_temp.file(2, 1)), ('person-photos', pg_temp.file(3, 1));
  insert into private.page_photos (user_id, path, position) values (pg_temp.uid(1), pg_temp.file(1, 1), 1), (pg_temp.uid(3), pg_temp.file(3, 1), 1);

  -- In the 30 days.
  perform private.archive_account(pg_temp.uid(1));
  return next extensions.is(pg_temp.reads(2, 1) || pg_temp.reads(1, 1) || pg_temp.reads(4, 1), '002', 'deleted: only the team opens the photos, not with an old sign-in');
  perform set_config('storage.operation', 'storage.object.list', true);
  return next extensions.is(pg_temp.reads(4, 1), '0', 'and lists nothing');
  perform set_config('storage.operation', '', true);
  return next extensions.is(pg_temp.step(), 'erase_files', 'nothing to delete yet');

  -- Erased.
  perform pg_temp.erase(1);
  return next extensions.is((select string_agg(f.bucket_id || ' ' || f.path, ', ' order by f.path) from private.files_to_erase f),
    format('person-photos %s, person-photos %s, test-other-72 %s', pg_temp.file(1, 1), pg_temp.file(1, 2), pg_temp.file(1, 3)), 'every file in their folder, in every bucket, and nobody else''s');
  return next extensions.is(pg_temp.reads(4, 1), '0', 'the team does not open them any more');
  delete from vault.secrets s where s.name in ('project_url', 'service_role_key');
  return next extensions.is(pg_temp.step(), 'erase_files 3 files wait: the vault needs project_url and service_role_key', 'the log says when the job cannot reach the storage service');
  perform vault.create_secret('https://example.test/', 'project_url');
  perform vault.create_secret('not-a-real-key', 'service_role_key');
  select count(*) into v_asked from net.http_request_queue;
  return next extensions.is(pg_temp.step(), 'erase_files', 'with the two secrets it asks');
  return next extensions.is((select count(*) from net.http_request_queue) - v_asked, 3::bigint, 'once for each file');
  return next extensions.is((select format('%s %s %s', q.method, q.url, q.headers ->> 'Authorization') from net.http_request_queue q where q.url like '%' || pg_temp.file(1, 1)),
    'DELETE https://example.test/storage/v1/object/person-photos/' || pg_temp.file(1, 1) || ' Bearer not-a-real-key', 'as the storage service wants it');

  -- The next night: one is gone, two are not. (Rows go with the file; here the bucket's name changes.)
  update private.files_to_erase set since = now() - interval '1 day';
  update storage.objects set name = 'gone/' || right(name, 40) where name = pg_temp.file(1, 1);
  return next extensions.is(pg_temp.step(), 'erase_files 2 files are still there a night after the storage service was asked to delete them', 'one is gone, and the log says that two are not');
  return next extensions.is((select count(*) from net.http_request_queue) - v_asked, 5::bigint, 'and they are asked for again');
  update storage.objects set name = 'gone/' || right(name, 40) where name like pg_temp.uid(1) || '/%';
  return next extensions.is(pg_temp.step(), 'erase_files', 'all gone');
  return next extensions.is((select count(*) from private.files_to_erase), 0::bigint, 'and forgotten');
  return next extensions.is((select count(*) from storage.objects o where o.name in (pg_temp.file(2, 1), pg_temp.file(3, 1))), 2::bigint, 'the files of others are there');

  -- Banned: nothing, with what is left of a token.
  return next extensions.is(pg_temp.reads(3, 3), '1', 'before the ban they read their own');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(4), 'role', 'authenticated')::text, true);
  perform public.team_ban_person(pg_temp.uid(3), 'Asked for money');
  return next extensions.is(pg_temp.reads(3, 3) || pg_temp.reads(4, 3), '01', 'after it they do not, and the team does');
end $$;
select * from pg_temp.checks();

select ok((select c.relrowsecurity from pg_class c where c.oid = 'private.files_to_erase'::regclass)
      and not has_table_privilege('anon', 'private.files_to_erase', 'select') and not has_table_privilege('authenticated', 'private.files_to_erase', 'select, insert, update, delete'),
  'no app role reads what is waiting');

select * from finish();
rollback;
