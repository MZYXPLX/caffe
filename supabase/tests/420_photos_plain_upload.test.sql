-- A photo for a page is added with a plain upload and in no other way, and at most 30 in a day.
-- Skipped where the database has no storage.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('42000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.file(n integer, k integer) returns text language sql immutable as $$
  select pg_temp.uid(n) || '/' || pg_temp.uid(1000 + k) || '.jpg'
$$;
-- Person n adds file k of person whose, while the storage service does p_doing: 'added', or the code of the refusal.
create function pg_temp.add(n integer, whose integer, k integer, p_doing text) returns text language plpgsql as $$
declare
  r text := 'added';
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('storage.operation', p_doing, true);
  perform set_config('role', 'authenticated', true);
  begin
    insert into storage.objects (bucket_id, name) values ('person-photos', pg_temp.file(whose, k));
  exception when others then
    r := sqlstate;
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('storage.operation', '', true);
  return r;
end $$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92342000000' || n from generate_series(1, 3) n;

do $$
declare
  n integer;
begin
  for n in 1..2 loop
    perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
    perform public.accept_meeting_terms(private.meeting_terms_version(), true);
  end loop;
end $$;

create function pg_temp.photos() returns setof text language plpgsql as $$
begin
  if to_regclass('storage.objects') is null then
    return next extensions.skip('no storage in this database', 1);
    return;
  end if;
  -- As the app sends it, in one piece or in parts.
  return next extensions.is(pg_temp.add(1, 1, 1, 'storage.object.upload'), 'added', 'a plain upload adds a photo');
  return next extensions.is(pg_temp.add(1, 1, 2, 'storage.tus.upload.create'), 'added', 'so does one in parts');
  return next extensions.is(pg_temp.add(1, 1, 3, ''), 'added', 'and one where the service does not say what it does');

  -- In no other way.
  return next extensions.is(pg_temp.add(1, 1, 4, 'storage.object.sign_upload_url'), '42501', 'no address to upload to later');
  return next extensions.is(pg_temp.add(1, 1, 5, 'storage.object.upload_signed'), '42501', 'nor an upload to one');
  return next extensions.is(pg_temp.add(1, 1, 6, 'storage.object.copy'), '42501', 'no copy');
  return next extensions.is(pg_temp.add(1, 1, 7, 'storage.object.move'), '42501', 'nothing moved there');

  -- What was refused before still is.
  return next extensions.is(pg_temp.add(1, 2, 5, 'storage.object.upload'), '42501', 'not into the folder of somebody else');
  return next extensions.is(pg_temp.add(3, 3, 5, 'storage.object.upload'), '42501', 'not before the terms');

  -- Thirty in a day.
  return next extensions.is((select count(*)::integer from generate_series(11, 40) k where pg_temp.add(2, 2, k, 'storage.object.upload') = 'added'),
    30, 'thirty files in a day');
  return next extensions.is(pg_temp.add(2, 2, 41, 'storage.object.upload'), '42501', 'and no more');
end $$;
select * from pg_temp.photos();

select * from finish();
rollback;
