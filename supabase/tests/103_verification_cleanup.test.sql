-- Files that have to go, how storage is asked, accounts that are deleted, put back or erased, and the people of a test database.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
create function pg_temp.my(n integer) returns jsonb language sql as $$
  select pg_temp.act(n, 'select public.my_verification()')::jsonb
$$;
create function pg_temp.start(n integer) returns text language sql as $$
  select pg_temp.act(n, 'select public.start_verification()')
$$;
create function pg_temp.try_in(n integer, p_state text) returns uuid language sql as $$
  select t.id from private.verification_tries t where t.user_id = pg_temp.uid(n) and t.state = p_state
$$;
create function pg_temp.path(p_try uuid, p_what text) returns text language sql as $$
  select t.user_id || '/' || t.id || '/' || p_what from private.verification_tries t where t.id = p_try
$$;
-- The storage service puts the file there; only its row counts here.
create function pg_temp.put(p_try uuid, p_what text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('verification-' || p_what || 's', pg_temp.path(p_try, p_what))
$$;
create function pg_temp.send(n integer, p_try uuid, p_woman boolean default true, p_seconds numeric default 8.4)
returns text language sql as $$
  select pg_temp.act(n, format('select public.send_verification(%L, %L, %L)', p_try, p_woman, p_seconds))
$$;
-- A whole request, up to waiting. Its id.
create function pg_temp.request(n integer, p_woman boolean default true) returns uuid language plpgsql as $$
declare
  v_try uuid;
begin
  perform pg_temp.start(n);
  v_try := pg_temp.try_in(n, 'open');
  perform pg_temp.put(v_try, 'video'), pg_temp.put(v_try, 'picture');
  perform pg_temp.send(n, v_try, p_woman);
  return v_try;
end $$;
-- As if everything of this person had happened that much earlier.
create function pg_temp.age(n integer, p_by interval) returns void language sql as $$
  update private.verification_tries t
     set started_at = t.started_at - p_by, expires_at = t.expires_at - p_by, sent_at = t.sent_at - p_by, decided_at = t.decided_at - p_by
   where t.user_id = pg_temp.uid(n)
$$;
create function pg_temp.told(n integer, p_title text) returns bigint language sql as $$
  select count(*) from public.notifications x where x.user_id = pg_temp.uid(n) and x.title = p_title
$$;
-- What is on the list, as "video 1" for person 1.
create function pg_temp.listed() returns text language sql as $$
  select coalesce(string_agg(split_part(d.path, '/', 3) || ' ' || right(split_part(d.path, '/', 1), 3)::integer, ', '
                             order by split_part(d.path, '/', 1), split_part(d.path, '/', 3), d.id), '')
    from private.verification_deletions d
$$;
-- As the storage service, once it deleted a file. It refuses a delete by hand unless it is told so.
create function pg_temp.gone(p_path text) returns void language plpgsql as $$
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects o where o.name = p_path;
end $$;

insert into auth.users (id, phone)
select pg_temp.uid(n), '923100000' || lpad(n::text, 3, '0') from generate_series(1, 9) n;
insert into private.verification_reviewers (user_id) values (pg_temp.uid(8));
insert into public.admins (user_id) values (pg_temp.uid(9));
create function pg_temp.decide(p_try uuid, p_approve boolean) returns text language sql as $$
  select private.record_verification(p_try, p_approve, p_approve, 'turns', '', 'team', pg_temp.uid(8))
$$;
create function pg_temp.files(n integer) returns text language sql as $$
  select coalesce(string_agg(split_part(o.name, '/', 3), ' ' order by split_part(o.name, '/', 3)), '') from storage.objects o
   where o.bucket_id like 'verification%' and o.name like pg_temp.uid(n) || '/%'
$$;
-- What storage was asked to delete, since the requests of before this test.
create function pg_temp.asked() returns bigint language sql as $$ select count(*) from net.http_request_queue q where q.url like 'https://example.test/%' $$;
create function pg_temp.asked_for(p_path text) returns text language sql as $$
  select string_agg(q.method || ' ' || (q.headers ->> 'Authorization'), ', ') from net.http_request_queue q
   where q.url = 'https://example.test/storage/v1/object/verification-' || split_part(p_path, '/', 3) || 's/' || p_path
$$;
delete from vault.secrets s where s.name in ('project_url', 'service_role_key');
create function pg_temp.archive(n integer) returns uuid language sql as $$
  insert into private.archived_accounts (user_id, phone, data, links)
  select u.id, u.phone, a.data, a.links from public.users u cross join lateral private.account_rows(u.id) a where u.id = pg_temp.uid(n);
  delete from auth.users where id = pg_temp.uid(n);
  select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(n);
$$;

select is((select concat_ws(' | ', j.schedule, j.command, j.active) from cron.job j where j.jobname = 'verification-cleanup'),
  '*/10 * * * * | select private.verification_cleanup() | t', 'its own job, every 10 minutes');

-- Tries nobody finished ---------------------------------------------------------------
select pg_temp.start(1);
select pg_temp.put(pg_temp.try_in(1, 'open'), 'video');
select private.verification_cleanup();
select is(pg_temp.listed(), '', 'an open try keeps its files');
update private.verification_tries set expires_at = now() where user_id = pg_temp.uid(1);
select private.verification_cleanup();
select is(pg_temp.listed() || ' ' || (select t.state from private.verification_tries t where t.user_id = pg_temp.uid(1)), 'video 1 expired', 'one that ran out does not');
-- Uploads that arrive late, or that belong to nothing.
select pg_temp.put((select t.id from private.verification_tries t where t.user_id = pg_temp.uid(1)), 'picture');
insert into storage.objects (bucket_id, name) values ('verification-videos', pg_temp.uid(2) || '/' || pg_temp.uid(50) || '/video'), ('verification-videos', 'stray');
select private.verification_cleanup();
select is((select count(*) from private.verification_deletions), 4::bigint, 'files that belong to nothing are found');

select results_eq($$ select distinct d.tries, d.last_error from private.verification_deletions d $$,
  $$ values (0, 'the vault needs project_url and service_role_key') $$, 'and it says why they are still there');

-- Until they are gone -------------------------------------------------------------------
create temp table ids as select d.id, d.path from private.verification_deletions d;
select is(pg_temp.act(9, format('select public.verification_files_checked(%L, ''storage did not answer'')', (select array_agg(id) from ids))), '4', 'a delete that failed leaves the file on the list');
select results_eq($$ select distinct d.tries, d.last_error from private.verification_deletions d $$, $$ values (1, 'storage did not answer') $$, 'with the error');
select is((pg_temp.act(9, 'select public.verification_numbers()')::jsonb -> 'not_deleted' -> 0) - 'id' - 'kind',
  jsonb_build_object('since', now(), 'tries', 1, 'last_error', 'storage did not answer', 'late', false), 'and the team sees it');
select is(pg_temp.told(8, 'A video or picture is not deleted yet'), 0::bigint, 'nobody is told in the first hour');
update private.verification_deletions set queued_at = now() - interval '61 minutes';
select private.verification_cleanup(), private.verification_cleanup();
select is(pg_temp.told(8, 'A video or picture is not deleted yet'), 1::bigint, 'then the reviewers are, once a day');
select is((pg_temp.act(9, 'select public.verification_numbers()')::jsonb -> 'not_deleted' -> 0 ->> 'late'), 'true', 'and it is marked');
select pg_temp.gone(path) from ids where path <> 'stray';
select is(pg_temp.act(8, format('select public.verification_files_checked(%L)', (select array_agg(id) from ids))), '1', 'the server looks for itself what is gone');
select is(jsonb_array_length(pg_temp.act(8, 'select public.verification_files_to_delete()')::jsonb), 1, 'one is left');
select pg_temp.gone('stray');
select private.verification_cleanup();
select is((select count(*) from private.verification_deletions), 0::bigint, 'and then none');

-- Storage is asked at once ---------------------------------------------------------------------
select vault.create_secret('https://example.test/', 'project_url'), vault.create_secret('not-a-real-key', 'service_role_key');
create temp table asked as select pg_temp.path(pg_temp.request(2), 'video') as video;
select is(pg_temp.asked(), 0::bigint, 'not while a request waits');
select pg_temp.decide(pg_temp.try_in(2, 'waiting'), true);
select is(pg_temp.asked_for((select video from asked)) || ' ' || pg_temp.asked(), 'DELETE Bearer not-a-real-key 1', 'a decision asks storage to delete the video, in the same transaction');
select is((select d.tries || ' ' || (d.last_error is null) from private.verification_deletions d), '1 true', 'and that is written down');
select private.verification_cleanup();
select is(pg_temp.asked(), 1::bigint, 'not again right away');
update private.verification_deletions set last_try_at = now() - interval '10 minutes';
select private.verification_cleanup();
select is(pg_temp.asked() || ' ' || (select d.tries || ' ' || d.last_error from private.verification_deletions d), '2 2 storage was asked before, and the file is still there', 'but 10 minutes later');
select pg_temp.gone((select video from asked));
select private.verification_cleanup();
select is((select count(*) from private.verification_deletions), 0::bigint, 'until it is gone');

-- An account that is deleted ---------------------------------------------------------------
select pg_temp.decide(pg_temp.request(3), true);
select pg_temp.gone(d.path) from private.verification_deletions d;
select pg_temp.age(3, '1 hour');
select pg_temp.request(3);
create temp table own as select pg_temp.path(pg_temp.try_in(3, 'waiting'), 'video') as video, pg_temp.path(pg_temp.try_in(3, 'waiting'), 'picture') as picture,
  pg_temp.path(pg_temp.try_in(3, 'approved'), 'picture') as in_use;
create temp table archived as select pg_temp.archive(3) as id;
select ok(pg_temp.asked_for(o.video) is not null and pg_temp.asked_for(o.picture) is not null and pg_temp.asked_for(o.in_use) is null,
  'deleting an account asks for the video at once, not after 30 days') from own o;
select private.verification_cleanup();
select is(pg_temp.files(3) || ', ' || pg_temp.listed(), 'picture picture video, picture 3, video 3', 'the video and the new picture go, the approved picture waits');
select ok(not private.is_verified(pg_temp.uid(3)), 'nobody is verified without an account');
select private.restore_account(id) from archived;
insert into private.friends (person_a, person_b) values (pg_temp.uid(3), pg_temp.uid(4)) on conflict do nothing;
select ok(private.is_verified(pg_temp.uid(3)) and private.profile_picture(pg_temp.uid(4), pg_temp.uid(3)) is not null, 'put back, the person is verified again');

select pg_temp.decide(pg_temp.request(5), true);
select pg_temp.gone(d.path) from private.verification_deletions d;
create temp table erased as select pg_temp.archive(5) as id;
select private.verification_cleanup();
select is(pg_temp.files(5) || '|' || pg_temp.listed(), 'picture|', 'an archived account keeps its picture');
delete from private.archived_accounts where id = (select id from erased);
select private.verification_cleanup();
select is(pg_temp.listed(), 'picture 5', 'once the archive is erased the picture belongs to nothing, and goes too');

-- The people of a test database ----------------------------------------------------------------
delete from private.test_database;
select is(pg_temp.act(6, $$ select public.test_set_my_verification('approved') $$), '42501', 'nobody verifies themselves in production');
select throws_ok(format('select private.sample_set_verification(%L, ''approved'')', pg_temp.uid(6)), '42501', null, 'nor does the SQL editor');
select throws_ok(format($$ insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, sent_at, checker, decided_at, woman)
  values (%L, '{straight,left,right}', now(), 'approved', true, now(), 'sample', now(), true) $$, pg_temp.uid(6)), '42501', null, 'nor a row by hand');
insert into private.test_database default values;
select is(pg_temp.act(6, $$ select public.test_set_my_verification('approved', true) $$)::jsonb - 'answer_hours' - 'sent_at',
  '{"verified": true, "woman": true, "state": "approved", "says_woman": true, "declined": null, "picture": null, "new_picture": null, "can_start": true, "blocked_by": null, "again_at": null}'::jsonb,
  'on a test database a tap-through does');
select is((select string_agg(pg_temp.act(6, format('select public.test_set_my_verification(%L)', s))::jsonb ->> 'state', ' ') from unnest(array['waiting', 'declined', 'not_started']) s), 'waiting declined not_started', 'every state');
select is(pg_temp.act(6, $$ select public.test_set_my_verification('nonsense') $$), '22023 state', 'and no other');
select private.sample_set_verification(pg_temp.uid(6), 'approved');
delete from private.test_database;
select ok(not private.is_verified(pg_temp.uid(6)), 'without the mark such a person is not verified');
insert into private.test_database default values;
insert into private.sample_rows (kind, id, n) select 'user', pg_temp.uid(n), n from unnest(array[1, 2, 4, 7]) n;
create temp table made as select private.sample_verification(1) as n;
select is((select n from made), (select count(*)::integer from unnest(array[1, 2, 4, 7]) p where private.is_verified(pg_temp.uid(p))), 'the sample people');
select is(private.sample_verification(1), (select n from made), 'the same each time');
select ok(private.is_verified(pg_temp.uid(3)), 'and nobody else changes');

select * from finish();
rollback;
