-- Photos of people in storage: who may add, who may read, and that nobody lists. The storage service asks
-- the same policies. Skipped where the database has no storage.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('61000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- As person n in the app; 0 is signed out. What it answers, or "code word" of the refusal.
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.page(n integer, who integer) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.person_page(%L)', pg_temp.uid(who)))::jsonb
$$;
create function pg_temp.state(n integer, who integer) returns text language sql as $$ select pg_temp.page(n, who) ->> 'state' $$;
create function pg_temp.file(n integer, k integer) returns text language sql immutable as $$
  select pg_temp.uid(n) || '/' || pg_temp.uid(1000 + k) || '.jpg'
$$;
-- The storage service puts the file there; only its row counts here.
create function pg_temp.upload(n integer, k integer) returns void language plpgsql as $$
begin
  if to_regclass('storage.objects') is not null then
    insert into storage.objects (bucket_id, name) values ('person-photos', pg_temp.file(n, k)) on conflict do nothing;
  end if;
end $$;
create function pg_temp.add_photo(n integer, k integer) returns text language sql as $$
  select pg_temp.upload(n, k);
  select pg_temp.act(n, format('select public.add_page_photo(%L)', pg_temp.file(n, k)));
$$;
create function pg_temp.photo(n integer, k integer) returns uuid language sql as $$
  select p.id from private.page_photos p where p.path = pg_temp.file(n, k)
$$;
create function pg_temp.agree(n integer) returns text language sql as $$
  select pg_temp.act(n, format('select public.accept_meeting_terms(%L, true)', private.meeting_terms_version()))
$$;
-- Hangouts, until there are any: who has what to do with whom.
create table private.test_ties (a uuid, b uuid, tie text, primary key (a, b));
create or replace function private.hangout_tie_of(v private.hangout_viewer, p_person uuid) returns text
  language sql stable security definer set search_path = '' as $$
  select t.tie from private.test_ties t where t.a = (v).id and t.b = p_person
$$;

insert into auth.users (id, phone)
select pg_temp.uid(n), '9230061000' || lpad(n::text, 2, '0') from generate_series(1, 9) n;
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into private.test_ties
select pg_temp.uid(n), pg_temp.uid(1), 'together' from unnest(array[2, 3, 5]) n;
-- How many of the files of person `who` person n can read, as the storage service would find out.
create function pg_temp.reads(n integer, who integer) returns text language sql as $$
  select pg_temp.act(n, format('select count(*) from storage.objects o where o.bucket_id = ''person-photos'' and o.name like %L', pg_temp.uid(who) || '/%'))
$$;
-- The same for a change: 'done' when it was allowed, also when it found nothing to change.
create function pg_temp.does(n integer, q text) returns text language plpgsql as $$
declare
  r text := 'done';
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q;
  exception when others then
    r := sqlstate;
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.puts(n integer, p_name text) returns text language sql as $$
  select pg_temp.does(n, format('insert into storage.objects (bucket_id, name) values (''person-photos'', %L)', p_name))
$$;

-- Everything below is one function, so that a database without storage skips it in one place.
create function pg_temp.checks() returns setof text language plpgsql as $$
begin
  if to_regclass('storage.objects') is null then
    return next extensions.skip('no storage in this database', 1);
    return;
  end if;
  return next extensions.is((select format('%s %s %s', b.public, b.file_size_limit, b.allowed_mime_types) from storage.buckets b where b.id = 'person-photos'),
    'f 5242880 {image/jpeg,image/png,image/webp}', 'a private bucket, 5 MB, three types');

  return next extensions.is(pg_temp.puts(1, pg_temp.file(1, 1)), '42501', 'no upload before the terms');
  perform pg_temp.agree(n) from generate_series(1, 5) n;
  return next extensions.is(pg_temp.puts(1, pg_temp.file(1, 1)), 'done', 'into your own folder');
  return next extensions.is(pg_temp.puts(1, pg_temp.file(2, 1)), '42501', 'not into the folder of another person');
  return next extensions.is(pg_temp.puts(1, pg_temp.uid(1) || '/me.jpg'), '42501', 'nor with another kind of name');
  return next extensions.is(pg_temp.puts(1, replace(pg_temp.file(1, 2), '.jpg', '.svg')), '42501', 'nor another kind of file');
  return next extensions.is(pg_temp.puts(0, pg_temp.file(1, 2)), '42501', 'nor signed out');

  return next extensions.is(pg_temp.reads(1, 1) || pg_temp.reads(2, 1), '10', 'before it is on the page only you read it');
  perform pg_temp.act(1, format('select public.add_page_photo(%L)', pg_temp.file(1, 1)));
  return next extensions.is(pg_temp.reads(1, 1) || pg_temp.reads(2, 1) || pg_temp.reads(4, 1) || pg_temp.reads(0, 1), '1100', 'then whoever may open the page, and nobody else');
  perform set_config('storage.operation', 'storage.object.list', true);
  return next extensions.is(pg_temp.reads(1, 1) || pg_temp.reads(2, 1), '00', 'nobody lists a folder');
  perform set_config('storage.operation', 'storage.object.sign', true);
  return next extensions.is(pg_temp.reads(2, 1), '1', 'a link can be made');
  perform set_config('storage.operation', '', true);
  perform pg_temp.does(2, format('update storage.objects set name = %L where name = %L', pg_temp.file(2, 9), pg_temp.file(1, 1)));
  perform pg_temp.does(1, format('update storage.objects set metadata = ''{}'' where name = %L', pg_temp.file(1, 1)));
  return next extensions.is((select count(*) from storage.objects o where o.name = pg_temp.file(1, 1) and o.metadata is null), 1::bigint, 'nobody replaces a file, not even their own');
  return next extensions.is((select count(*) from pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects' and p.policyname like 'person-photos:%'
    and p.cmd in ('SELECT', 'INSERT') and p.roles = '{authenticated}'), 2::bigint, 'there are two policies, to read and to add');

  perform pg_temp.act(1, $q$select public.set_page_visibility('private')$q$);
  return next extensions.is(pg_temp.reads(2, 1), '0', 'a private page takes its photos along');
  perform pg_temp.act(1, $q$select public.set_page_visibility('everyone')$q$);
  perform pg_temp.act(5, format('select public.hide_person(%L)', pg_temp.uid(1)));
  return next extensions.is(pg_temp.reads(5, 1), '0', 'so does hiding somebody');

  -- Two different people (D117).
  perform pg_temp.act(2, format('select public.report_page_photo(%L, ''Something else'')', pg_temp.photo(1, 1)));
  perform pg_temp.act(2, format('select public.report_page_photo(%L, ''Rude or hateful'')', pg_temp.photo(1, 1)));
  return next extensions.is(pg_temp.reads(3, 1), '1', 'one person twice does not hide a photo');
  perform pg_temp.act(3, format('select public.report_page_photo(%L, ''Not their own photo'')', pg_temp.photo(1, 1)));
  return next extensions.is(pg_temp.reads(2, 1) || pg_temp.reads(3, 1) || pg_temp.reads(1, 1) || pg_temp.reads(9, 1), '0011', 'two do; its owner and the team still read it');
  return next extensions.is(pg_temp.act(9, format('select public.team_dismiss_people_reports(%L)', array(select r.id from private.people_reports r))), '2', 'the team keeps it');
  return next extensions.is(pg_temp.reads(2, 1), '1', 'and it shows again');
  perform pg_temp.act(9, format('select public.team_remove_page_photo(%L, ''Not your own photo'')', pg_temp.photo(1, 1)));
  return next extensions.is(pg_temp.reads(2, 1) || pg_temp.reads(1, 1) || pg_temp.reads(9, 1), '001', 'removed by the team: only the team reads it');

  -- Suspended, and too many.
  perform pg_temp.act(9, format('select public.team_suspend_person(%L, ''Asked for money'')', pg_temp.uid(4)));
  return next extensions.is(pg_temp.puts(4, pg_temp.file(4, 1)), '42501', 'not while suspended');
  insert into storage.objects (bucket_id, name) select 'person-photos', pg_temp.file(2, k) from generate_series(1, 29) k;
  return next extensions.is(pg_temp.puts(2, pg_temp.file(2, 30)) || ' ' || pg_temp.puts(2, pg_temp.file(2, 31)), 'done 42501', '30 files in a day');

  -- A deleted account: the files stay and nobody reads them, not with an old sign-in and not as the team.
  delete from auth.users where id = pg_temp.uid(1);
  return next extensions.is((select count(*) from storage.objects o where o.name like pg_temp.uid(1) || '/%'), 1::bigint, 'the file stays');
  return next extensions.is(pg_temp.reads(1, 1) || pg_temp.reads(2, 1) || pg_temp.reads(9, 1), '000', 'and nobody reads it');
end $$;
select * from pg_temp.checks();

select * from finish();
rollback;
