-- The small copy of a profile picture: who may add and read it is answered for the picture, answers give it where there is
-- one, and it goes when the picture goes, however that happens.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- As person n in the app or in storage. What it answers, or the code of the refusal.
create function pg_temp.act(n integer, q text, p_doing text default '') returns text language plpgsql as $$
declare
  r text;
begin
  perform set_config('storage.operation', p_doing, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    if q ~ '^insert' then
      execute q;
      r := 'done';
    else
      execute q into r;
    end if;
  exception when others then
    r := sqlstate;
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('storage.operation', '', true);
  return r;
end $$;
create function pg_temp.try_in(n integer, p_state text) returns uuid language sql as $$
  select t.id from private.verification_tries t where t.user_id = pg_temp.uid(n) and t.state = p_state
$$;
create function pg_temp.path(p_try uuid, p_what text) returns text language sql as $$
  select t.user_id || '/' || t.id || '/' || p_what from private.verification_tries t where t.id = p_try
$$;
create function pg_temp.adds(n integer, p_name text, p_bucket text default 'pictures', p_doing text default 'storage.object.upload')
returns text language sql as $$
  select pg_temp.act(n, format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'verification-' || p_bucket, p_name), p_doing)
$$;
-- A whole request, up to waiting, with these pictures. Its id.
create function pg_temp.request(n integer, variadic p_pictures text[]) returns uuid language plpgsql as $$
declare
  v_try uuid;
  v_what text;
begin
  -- Two or three in a day are too many for the limits, which are not what is tested here.
  update private.verification_tries t
     set started_at = t.started_at - interval '2 days', expires_at = t.expires_at - interval '2 days',
         sent_at = t.sent_at - interval '2 days', decided_at = t.decided_at - interval '2 days' where t.user_id = pg_temp.uid(n);
  perform pg_temp.act(n, 'select public.start_verification()');
  v_try := pg_temp.try_in(n, 'open');
  perform pg_temp.adds(n, pg_temp.path(v_try, 'video'), 'videos');
  foreach v_what in array p_pictures loop
    perform pg_temp.adds(n, pg_temp.path(v_try, v_what));
  end loop;
  perform pg_temp.act(n, format('select public.send_verification(%L, false, 8)', v_try));
  return v_try;
end $$;
create function pg_temp.decide(p_try uuid, p_approve boolean) returns text language sql as $$
  select private.record_verification(p_try, p_approve, false, 'turns', '', 'team', pg_temp.uid(8))
$$;
-- Who gets a link to the picture and to the small copy: "1348 1348".
create function pg_temp.readers(p_try uuid) returns text language plpgsql as $$
declare
  r text[] := '{"",""}';
  n integer;
  i integer;
begin
  foreach n in array array[1, 2, 3, 4, 8, 9] loop
    for i in 1..2 loop
      if pg_temp.act(n, format('select count(*) from storage.objects o where o.name = %L', pg_temp.path(p_try, (array['picture', 'small'])[i])),
                     'storage.object.sign') = '1' then
        r[i] := r[i] || n;
      end if;
    end loop;
  end loop;
  return array_to_string(r, ' ');
end $$;
-- What is on the list to go, as "picture 1" for person 1.
create function pg_temp.listed() returns text language sql as $$
  select coalesce(string_agg(split_part(d.path, '/', 3) || ' ' || right(split_part(d.path, '/', 1), 3)::integer, ', '
                             order by split_part(d.path, '/', 1), split_part(d.path, '/', 3), d.id), '')
    from private.verification_deletions d where d.bucket = 'verification-pictures'
$$;
-- As the storage service, once it deleted what is on the list.
create function pg_temp.sweep() returns void language plpgsql as $$
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects o using private.verification_deletions d where o.bucket_id = d.bucket and o.name = d.path;
  delete from private.verification_deletions;
end $$;
create function pg_temp.files(n integer) returns text language sql as $$
  select coalesce(string_agg(split_part(o.name, '/', 3), ' ' order by split_part(o.name, '/', 3)), '') from storage.objects o
   where o.bucket_id = 'verification-pictures' and o.name like pg_temp.uid(n) || '/%'
$$;
create function pg_temp.archive(n integer) returns uuid language sql as $$
  insert into private.archived_accounts (user_id, phone, data, links)
  select u.id, u.phone, a.data, a.links from public.users u cross join lateral private.account_rows(u.id) a where u.id = pg_temp.uid(n);
  delete from auth.users where id = pg_temp.uid(n);
  select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(n) and a.restored_at is null;
$$;

insert into auth.users (id, phone)
select pg_temp.uid(n), '923100000' || lpad(n::text, 3, '0') from generate_series(1, 9) n;
insert into private.verification_reviewers (user_id) values (pg_temp.uid(8));
insert into public.admins (user_id) values (pg_temp.uid(9));

-- Adding -----------------------------------------------------------------------------
create temp table t as select pg_temp.act(1, 'select public.start_verification()')::jsonb as v;
select is((select v -> 'picture' ->> 'small' from t), pg_temp.path(pg_temp.try_in(1, 'open'), 'small'), 'the server says where it goes');
select is(pg_temp.adds(2, pg_temp.path(pg_temp.try_in(1, 'open'), 'small')) || ' '
  || pg_temp.adds(1, pg_temp.path(pg_temp.try_in(1, 'open'), 'small'), 'videos') || ' '
  || pg_temp.adds(1, pg_temp.path(pg_temp.try_in(1, 'open'), 'tiny')) || ' '
  || pg_temp.adds(1, pg_temp.path(pg_temp.try_in(1, 'open'), 'small'), 'pictures', 'storage.object.sign_upload_url'),
  '42501 42501 42501 42501', 'not by another person, not among the videos, by no other name, and with no link that outlives the try');
select is(pg_temp.adds(1, pg_temp.path(pg_temp.try_in(1, 'open'), 'small')) || ' ' || pg_temp.adds(1, pg_temp.path(pg_temp.try_in(1, 'open'), 'small')),
  'done 23505', 'once');
update private.verification_tries set expires_at = now() where user_id = pg_temp.uid(1);
select private.verification_cleanup();
select is(pg_temp.listed(), 'small 1', 'it goes with a try that ran out, also when the picture never came');
select pg_temp.sweep();

-- Who reads it -----------------------------------------------------------------------
create temp table r as select pg_temp.request(1, 'picture', 'small') as first;
select is(pg_temp.adds(1, pg_temp.path((select first from r), 'small')), '42501', 'nothing more once it is sent');
select is(pg_temp.readers((select first from r)), '18 18', 'while it waits: the person and the reviewer, as for the picture');
select is(pg_temp.act(8, format('select public.verification_request(%L)', (select first from r)))::jsonb -> 'picture',
  jsonb_build_object('path', pg_temp.path((select first from r), 'picture'), 'small', pg_temp.path((select first from r), 'small'), 'there', true), 'the reviewer is shown both');
select pg_temp.decide((select first from r), true);
select is(pg_temp.readers((select first from r)) || ', ' || pg_temp.listed(), '18 18, ', 'approved: nobody who only knows the path, and it stays');
insert into private.friends (person_a, person_b) values (pg_temp.uid(1), pg_temp.uid(3));
select is(pg_temp.readers((select first from r)), '138 138', 'a friend');
insert into private.page_settings (user_id, visibility) values (pg_temp.uid(1), 'private');
select is(pg_temp.readers((select first from r)) || ' ' || coalesce(private.profile_picture(pg_temp.uid(3), pg_temp.uid(1)), 'none'), '18 18 none', 'not once the page is private');
delete from private.page_settings;
insert into private.person_blocks (user_id, blocked_user_id) values (pg_temp.uid(3), pg_temp.uid(1));
select is(pg_temp.readers((select first from r)), '18 18', 'nor after a block');
delete from private.person_blocks;
insert into private.friends (person_a, person_b) values (pg_temp.uid(1), pg_temp.uid(3)) on conflict do nothing;
select is(pg_temp.act(3, 'select count(*) from storage.objects o where o.bucket_id = ''verification-pictures''', 'storage.object.list'), '0', 'nobody lists');

-- What answers give -------------------------------------------------------------------
select is(pg_temp.act(3, 'select public.my_friends()')::jsonb #>> '{friends,0,picture}', pg_temp.path((select first from r), 'small'), 'a row gives the small copy');
select is(pg_temp.act(1, 'select public.my_verification()')::jsonb ->> 'picture', pg_temp.path((select first from r), 'small'), 'and so does what shows the picture large: the app finds the full one from it');
select pg_temp.decide(pg_temp.request(2, 'picture'), true);
select is(private.profile_picture(pg_temp.uid(2), pg_temp.uid(2)), pg_temp.path(pg_temp.try_in(2, 'approved'), 'picture'), 'without a small copy it is the picture');
select pg_temp.request(4, 'picture');
insert into storage.objects (bucket_id, name) values ('verification-pictures', pg_temp.path(pg_temp.try_in(4, 'waiting'), 'small'));
select is(pg_temp.act(8, format('select public.verification_request(%L)', pg_temp.try_in(4, 'waiting')))::jsonb #> '{picture,small}', 'null'::jsonb, 'one that arrived after the request is not shown to the reviewer');
select pg_temp.decide(pg_temp.try_in(4, 'waiting'), true);
select is(private.profile_picture(pg_temp.uid(4), pg_temp.uid(4)), pg_temp.path(pg_temp.try_in(4, 'approved'), 'picture'), 'nor to anybody else');
select is(pg_temp.act(8, 'select public.verification_people()')::jsonb @> jsonb_build_array(jsonb_build_object('picture', pg_temp.path((select first from r), 'picture'))), true, 'the team sees the full one');

-- How it goes --------------------------------------------------------------------------
select pg_temp.sweep();
select pg_temp.decide(pg_temp.request(1, 'picture', 'small'), false);
select is(pg_temp.listed(), 'picture 1, small 1', 'declined: both');
select is(pg_temp.readers((select t.id from private.verification_tries t where t.user_id = pg_temp.uid(1) and t.state = 'declined')), ' ', 'and nobody reads either, before they are gone');
select pg_temp.sweep();
select pg_temp.request(1, 'picture', 'small');
create temp table answer as select pg_temp.act(8, format('select public.decide_verification(%L, true, false)', pg_temp.try_in(1, 'waiting')))::jsonb as v;
select is(pg_temp.listed(), 'picture 1, small 1', 'a new picture: both of the old one');
select is((select count(*) from answer, jsonb_array_elements(v -> 'delete') d where d ->> 'path' in (pg_temp.path((select first from r), 'picture'), pg_temp.path((select first from r), 'small'))), 2::bigint, 'the reviewer''s page is told to delete both');
select is(pg_temp.readers((select first from r)), ' ', 'nobody reads the old one');
select pg_temp.sweep();
select private.verification_cleanup();
select is(pg_temp.files(1) || ', ' || pg_temp.listed(), 'picture small, ', 'the new ones stay');
select pg_temp.act(9, format('select public.take_back_verification(%L, ''An example'')', pg_temp.uid(1)));
select is(pg_temp.listed(), 'picture 1, small 1', 'the approval taken back: both');
select pg_temp.sweep();

-- One without its picture, or without a try, belongs to nothing.
insert into storage.objects (bucket_id, name) values ('verification-pictures', pg_temp.uid(6) || '/' || pg_temp.uid(50) || '/small');
select private.verification_cleanup();
select is(pg_temp.listed(), 'small 6', 'a small copy of nothing is found');
select pg_temp.sweep();

-- An account that is deleted ------------------------------------------------------------
select pg_temp.decide(pg_temp.request(5, 'picture', 'small'), true);
select pg_temp.request(5, 'picture', 'small');
create temp table a as select pg_temp.try_in(5, 'approved') as in_use, null::uuid as id;
create temp table gone as select pg_temp.path(in_use, 'small') as small from a;
update a set id = pg_temp.archive(5);
select is(pg_temp.listed() || ', ' || pg_temp.files(5), 'picture 5, small 5, picture picture small small', 'what nobody approved goes at once');
select pg_temp.sweep();
select private.verification_cleanup();
select is(pg_temp.listed() || pg_temp.files(5), 'picture small', 'the approved picture and its small copy wait 30 days');
select is(pg_temp.act(8, format('select count(*) from storage.objects o where o.name = %L', (select small from gone)), 'storage.object.sign'), '0', 'and nobody reads them');
select private.restore_account(id) from a;
select is(private.profile_picture(pg_temp.uid(5), pg_temp.uid(5)), (select small from gone), 'put back, the row gives it again');

update a set id = pg_temp.archive(5);
delete from private.archived_accounts where id = (select id from a);
select private.verification_cleanup();
select is(pg_temp.listed(), 'picture 5, small 5', 'once the archive is erased both belong to nothing');
select pg_temp.sweep();

-- One that was archived before there were small copies: its rows say nothing about one.
update a set id = pg_temp.archive(2);
update private.archived_accounts x
   set data = jsonb_set(x.data, '{private.verification_tries}', (
     select jsonb_agg(e - 'small' - 'shown_picture') from jsonb_array_elements(x.data -> 'private.verification_tries') e))
 where x.id = (select id from a);
select private.restore_account(id) from a;
select is(private.profile_picture(pg_temp.uid(2), pg_temp.uid(2)), pg_temp.path(pg_temp.try_in(2, 'approved'), 'picture'), 'it comes back with its picture');

select * from finish();
rollback;
