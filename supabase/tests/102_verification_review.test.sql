-- Verifying people, for the reviewers: the queue, looking, deciding, and what follows from it.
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
update public.users set display_name = 'Example Person' where id = pg_temp.uid(1);
update public.users set display_name = 'Example Reviewer' where id = pg_temp.uid(8);
insert into private.verification_reviewers (user_id, scope) values (pg_temp.uid(7), 'women'), (pg_temp.uid(8), 'all');
insert into public.admins (user_id) values (pg_temp.uid(9));
create function pg_temp.queue(n integer, p_woman boolean default null) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.verification_queue(%L)', p_woman))::jsonb -> 'waiting'
$$;
create function pg_temp.see(n integer, p_try uuid) returns text language sql as $$
  select pg_temp.act(n, format('select public.verification_request(%L)', p_try))
$$;
create function pg_temp.open(n integer, p_try uuid) returns text language sql as $$
  select pg_temp.act(n, format('select public.open_verification_video(%L)', p_try))
$$;
create function pg_temp.decide(n integer, p_try uuid, p_approve boolean, p_woman boolean default null, p_reason text default null, p_note text default '')
returns text language sql as $$
  select pg_temp.act(n, format('select public.decide_verification(%L, %L, %L, %L, %L)', p_try, p_approve, p_woman, p_reason, p_note))
$$;
create temp table r (n integer primary key, id uuid);
insert into r values (1, pg_temp.request(1, true));
insert into r values (2, pg_temp.request(2, false));
update private.verification_tries set sent_at = now() - interval '3 hours' where user_id = pg_temp.uid(2);

-- Who -----------------------------------------------------------------------------
select is(pg_temp.act(1, 'select public.is_verification_reviewer()') || ' ' || pg_temp.act(9, 'select public.is_verification_reviewer()') || ' ' || pg_temp.act(8, 'select public.is_verification_reviewer()'),
  'false false true', 'an admin is not a reviewer by itself');
select is((select string_agg(pg_temp.act(p, 'select public.verification_queue()') || ' ' || pg_temp.see(p, r.id) || ' ' || pg_temp.open(p, r.id) || ' ' || pg_temp.decide(p, r.id, true, true), ' | ')
             from unnest(array[1, 3, 9]) p, r where r.n = 1), '42501 42501 42501 42501 | 42501 42501 42501 42501 | 42501 42501 42501 42501', 'and only a reviewer looks and decides');
select is(pg_temp.act(3, 'select public.verification_numbers()') || ' ' || pg_temp.act(3, 'select public.verification_files_to_delete()') || ' ' || pg_temp.act(3, 'select public.verification_files_checked(''{1}'')'),
  '42501 42501 42501', 'the numbers are for the team');
select is(pg_temp.act(9, 'select public.verification_numbers()')::jsonb - 'days', jsonb_build_object('waiting', 2, 'oldest_at', now() - interval '3 hours', 'not_deleted', '[]'::jsonb), 'an admin sees them too');
select is(pg_temp.act(9, 'select public.verification_numbers()')::jsonb -> 'days' -> 0, jsonb_build_object('day', private.lahore_date(now()), 'seen', 0, 'started', 2, 'finished', 2, 'not_now', 0), 'by day, today first');
select is(jsonb_array_length(pg_temp.act(9, 'select public.verification_numbers()')::jsonb -> 'days'), 14, 'for two weeks');

-- The queue -----------------------------------------------------------------------
select is(pg_temp.queue(8), jsonb_build_array(
  jsonb_build_object('id', (select id from r where n = 2), 'name', 'Commotion member', 'sent_at', now() - interval '3 hours', 'says_woman', false, 'new_picture', false, 'earlier', 0, 'video_there', true),
  jsonb_build_object('id', (select id from r where n = 1), 'name', 'Example Person', 'sent_at', now(), 'says_woman', true, 'new_picture', false, 'earlier', 0, 'video_there', true)),
  'who waits longest comes first');
select is(pg_temp.queue(8, true) -> 0 ->> 'name' || ' ' || jsonb_array_length(pg_temp.queue(8, true)) || ' ' || jsonb_array_length(pg_temp.queue(8, false)), 'Example Person 1 1', 'it can be filtered');
select is(jsonb_array_length(pg_temp.queue(7)) || ' ' || jsonb_array_length(pg_temp.queue(7, false)), '1 0', 'a reviewer for women sees women''s requests only');
select is(pg_temp.see(7, (select id from r where n = 2)) || ', ' || pg_temp.open(7, (select id from r where n = 2)) || ', ' || pg_temp.decide(7, (select id from r where n = 2), true, false),
  'P0002 not_found, P0002 not_found, P0002 not_found', 'the others do not exist for them');

-- One request -----------------------------------------------------------------------
select is(pg_temp.see(8, (select id from r where n = 1))::jsonb - 'reasons' - 'person', (select jsonb_build_object('id', t.id, 'sent_at', now(), 'says_woman', true, 'turns', to_jsonb(t.turns), 'seconds', 8.4,
  'video', '{"there": true}'::jsonb, 'picture', jsonb_build_object('path', t.picture_path, 'small', null, 'there', true), 'picture_in_use', null, 'views', '[]'::jsonb, 'earlier', '[]'::jsonb, 'changes', '[]'::jsonb)
  from private.verification_tries t join r on r.id = t.id and r.n = 1), 'what was asked and what was sent');
select is(pg_temp.see(8, (select id from r where n = 1))::jsonb -> 'person', (select jsonb_build_object('id', u.id, 'name', 'Example Person', 'initials', 'EP', 'since', u.created_at, 'suspended', false)
  from public.users u where u.id = pg_temp.uid(1)), 'and who it is');
select is(jsonb_array_length(pg_temp.see(8, (select id from r where n = 1))::jsonb -> 'reasons'), 6, 'with the reasons to choose from');
select pg_temp.open(8, id), pg_temp.open(7, id) from r where n = 1;
select results_eq($$ select v.viewer_id, v.viewed_at from private.verification_views v join r on r.id = v.try_id and r.n = 1 order by 1 $$,
  $$ values (pg_temp.uid(7), now()), (pg_temp.uid(8), now()) $$, 'each look at a video is written down');
select is(pg_temp.see(8, (select id from r where n = 1))::jsonb -> 'views' @> jsonb_build_array(jsonb_build_object('by', 'Example Reviewer', 'at', now())), true, 'and shown');

-- Deciding -------------------------------------------------------------------------
select is(pg_temp.decide(8, (select id from r where n = 1), true), '22023 woman', 'approving confirms the answer');
select is(pg_temp.decide(8, (select id from r where n = 1), false) || ', ' || pg_temp.decide(8, (select id from r where n = 1), false, null, 'nonsense') || ', '
  || pg_temp.decide(8, (select id from r where n = 1), false, null, 'other', ' ') || ', ' || pg_temp.decide(8, (select id from r where n = 1), false, null, 'turns', repeat('a', 301)),
  '22023 reason, 22023 reason, 22023 note, 22023 note', 'declining needs a reason');
create temp table answer as select pg_temp.decide(8, (select id from r where n = 1), false, null, 'turns', ' Slowly, please ')::jsonb as v;
select is((select v from answer),
  (select jsonb_build_object('state', 'declined', 'delete', jsonb_agg(jsonb_build_object('id', d.id, 'bucket', d.bucket, 'path', d.path) order by d.id)) from private.verification_deletions d),
  'declined, with the files that have to go now');
select is(pg_temp.listed(), 'picture 1, video 1', 'the picture and the video');
select is((select x.body from public.notifications x where x.user_id = pg_temp.uid(1) and x.title = 'We could not verify you yet' and x.target = '{"screen": "verification"}'),
  'You can try again. The reason: The turns do not match what was asked. Slowly, please', 'the person is told why');
select is(pg_temp.decide(7, (select id from r where n = 1), true, true) || ', ' || pg_temp.see(8, (select id from r where n = 1)) || ', ' || pg_temp.open(8, (select id from r where n = 1)),
  '55000 answered, 55000 answered, 55000 answered', 'it is answered once');

-- The reviewer corrects the answer.
select is(pg_temp.decide(8, (select id from r where n = 2), true, true)::jsonb ->> 'state', 'approved', 'approved');
select ok(private.is_verified_woman(pg_temp.uid(2)) and pg_temp.my(2) @> '{"verified": true, "woman": true, "says_woman": false, "state": "approved"}', 'what the reviewer says counts');
select is(pg_temp.told(2, 'You are verified'), 1::bigint, 'and the person is told');
select is((select count(*) from public.notifications x where x.title || x.body ilike '%woman%'), 0::bigint, 'the answer about being a woman is in no notice');
select is(pg_temp.listed(), 'picture 1, video 1, video 2', 'the approved picture stays');

-- A new picture, and the history.
create temp table before as select t.picture_path from private.verification_tries t where t.user_id = pg_temp.uid(2);
select pg_temp.age(2, '1 hour');
update r set id = pg_temp.request(2, true) where n = 2;
select is(pg_temp.queue(8) -> 0 -> 'new_picture' || (pg_temp.queue(8) -> 0 -> 'earlier'), '[true, 1]', 'the queue says that it is a new picture');
select is(pg_temp.see(8, (select id from r where n = 2))::jsonb ->> 'picture_in_use', (select picture_path from before), 'with the picture in use beside it');
select is((pg_temp.see(8, (select id from r where n = 2))::jsonb -> 'earlier' -> 0) - 'id' - 'turns' - 'views' - 'sent_at' - 'decided_at',
  '{"state": "approved", "says_woman": false, "woman": true, "reason": null, "note": "", "decided_by": "Example Reviewer", "own": false}', 'and what was decided before, by whom');
select is(pg_temp.decide(8, (select id from r where n = 2), true, true)::jsonb ->> 'state', 'approved', 'approved again');
select is((select t.state from private.verification_tries t join before b on b.picture_path = t.picture_path), 'replaced', 'the new one takes its place');
select ok(exists (select 1 from private.verification_deletions d join before b on b.picture_path = d.path), 'and the old picture goes');
select is(pg_temp.told(2, 'Your new picture is approved'), 1::bigint, 'the person knows');

-- A video that is not there.
insert into r values (4, pg_temp.request(4, true));
select pg_temp.gone(pg_temp.path((select id from r where n = 4), 'video'));
select is(pg_temp.queue(8) -> 0 ->> 'video_there' || ' ' || (pg_temp.see(8, (select id from r where n = 4))::jsonb -> 'video' ->> 'there'), 'false false', 'a missing video shows');
select is(pg_temp.open(8, (select id from r where n = 4)) || ', ' || pg_temp.decide(8, (select id from r where n = 4), true, true), '55000 no_video, 55000 no_video', 'and there is nothing to approve');
select is(pg_temp.decide(8, (select id from r where n = 4), false, null, 'video_broken')::jsonb ->> 'state', 'declined', 'only to ask for another');

-- Somebody who loses the role.
delete from private.verification_reviewers where user_id = pg_temp.uid(8);
select is(pg_temp.act(8, 'select public.verification_queue()'), '42501', 'without the role there is no queue');

select * from finish();
rollback;
