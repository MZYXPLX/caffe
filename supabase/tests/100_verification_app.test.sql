-- Verifying people, for the app: the turns, sending, the limits, the counts, and what verified means.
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
select pg_temp.uid(n), '923100000' || lpad(n::text, 3, '0') from generate_series(1, 9) n
union all select pg_temp.uid(n), '923100000' || n from generate_series(101, 140) n;
update public.users set display_name = 'Example Person' where id = pg_temp.uid(1);
insert into private.verification_reviewers (user_id, scope) values
  (pg_temp.uid(6), 'others'), (pg_temp.uid(7), 'women'), (pg_temp.uid(8), 'all');
create function pg_temp.record(p_try uuid, p_approve boolean, p_woman boolean, p_reason text default null) returns text language sql as $$
  select private.record_verification(p_try, p_approve, p_woman, p_reason, '', 'team', pg_temp.uid(8))
$$;

-- Who may call and read what ---------------------------------------------------
select is(pg_temp.act(0, 'select public.my_verification()') || ' ' || pg_temp.start(0) || ' '
  || pg_temp.act(0, $$ select public.count_verification_step('seen') $$), '42501 42501 42501', 'signed out: nothing');
select is((select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like '%verification%'
  and (has_function_privilege('anon', p.oid, 'execute'))), 0::bigint, 'no function is open to signed-out people');
select is((select array_agg(p.proname::text order by p.proname) from pg_proc p
  where p.pronamespace = 'private'::regnamespace and (p.proname like '%verif%' or p.proname like '%review%er%' or p.proname in ('profile_picture', 'may_review'))
    and has_function_privilege('authenticated', p.oid, 'execute')),
  '{may_add_verification_file,may_delete_verification_file,may_read_verification_file}', 'only the policies'' own checks are open, and no schema leads to them');
select is(pg_temp.act(1, 'select count(*) from private.verification_tries') || ' ' || pg_temp.act(1, format('select private.is_verified(%L)', pg_temp.uid(2))),
  '42501 42501', 'nobody reads the states of another person');
select ok((select bool_and(c.relrowsecurity) and count(*) = 7 from pg_class c
            where c.relnamespace = 'private'::regnamespace and c.relkind = 'r' and c.relname like 'verification%'), 'RLS is on for every table');
select is((select count(*) from information_schema.role_table_grants g where g.table_schema = 'private' and g.table_name like 'verification%'
  and g.grantee in ('anon', 'authenticated', 'PUBLIC')), 0::bigint, 'and no app role has a right to one');

-- The turns ----------------------------------------------------------------------
select is((select count(distinct pg_temp.start(n)::jsonb ->> 'turns') from generate_series(101, 140) n), 2::bigint, 'both orders come up');
select is((select count(*) from private.verification_tries t where t.turns[1] = 'straight' and t.turns[2:3] <@ array['left', 'right'] and t.turns[2] <> t.turns[3]),
  40::bigint, 'straight first, then left and right');
delete from private.verification_counts;

select is(pg_temp.my(1), '{"verified": false, "woman": false, "state": "not_started", "says_woman": null, "sent_at": null, "declined": null,
  "picture": null, "new_picture": null, "can_start": true, "blocked_by": null, "again_at": null,
  "answer_hours": {"from": "12:00", "to": "22:00"}}'::jsonb, 'nothing yet');
create temp table kept (k text primary key, v jsonb);
insert into kept values ('a', pg_temp.start(1)::jsonb);
insert into kept values ('b', pg_temp.start(1)::jsonb);
select is((select v - 'turns' from kept where k = 'b'), jsonb_build_object(
  'id', pg_temp.try_in(1, 'open'), 'expires_at', now() + interval '15 minutes',
  'video', jsonb_build_object('bucket', 'verification-videos', 'path', pg_temp.path(pg_temp.try_in(1, 'open'), 'video'), 'max_bytes', 20971520,
    'types', '["video/mp4", "video/quicktime"]'::jsonb, 'min_seconds', 2, 'max_seconds', 20),
  'picture', jsonb_build_object('bucket', 'verification-pictures', 'path', pg_temp.path(pg_temp.try_in(1, 'open'), 'picture'),
    'small', pg_temp.path(pg_temp.try_in(1, 'open'), 'small'), 'max_bytes', 5242880,
    'types', '["image/jpeg", "image/png", "image/webp"]'::jsonb)), 'where the files go, and for how long');
select is((select t.turns from private.verification_tries t where t.id = pg_temp.try_in(1, 'open')),
  (select array(select jsonb_array_elements_text(v -> 'turns')) from kept where k = 'b'), 'the order is kept for the reviewer');
select is(pg_temp.send(1, (select (v ->> 'id')::uuid from kept where k = 'a')), 'CF162 expired', 'a new start ends the one before');

-- Sending ------------------------------------------------------------------------
select is(pg_temp.send(2, pg_temp.try_in(1, 'open')), 'P0002 not_found', 'not the try of another person');
select is(pg_temp.send(1, pg_temp.try_in(1, 'open'), null), '22023 woman', 'the question has to be answered');
select is(pg_temp.send(1, pg_temp.try_in(1, 'open'), true, 1.9) || ', ' || pg_temp.send(1, pg_temp.try_in(1, 'open'), true, 20.1) || ', ' || pg_temp.send(1, pg_temp.try_in(1, 'open'), true, null),
  '22023 seconds, 22023 seconds, 22023 seconds', '2 to 20 seconds');
select is(pg_temp.send(1, pg_temp.try_in(1, 'open')), 'CF163 no_video', 'not without a video');
select pg_temp.put(pg_temp.try_in(1, 'open'), 'video');
select is(pg_temp.send(1, pg_temp.try_in(1, 'open')), 'CF163 no_picture', 'nor without a picture');
select pg_temp.put(pg_temp.try_in(1, 'open'), 'picture');
select is(pg_temp.send(1, pg_temp.try_in(1, 'open'))::jsonb ->> 'state', 'waiting', 'then it waits');
select is(pg_temp.my(1) - 'answer_hours' - 'declined' - 'picture' - 'again_at', jsonb_build_object('verified', false, 'woman', false, 'state', 'waiting',
  'says_woman', true, 'sent_at', now(), 'new_picture', pg_temp.path(pg_temp.try_in(1, 'waiting'), 'picture'), 'can_start', false, 'blocked_by', 'waiting'),
  'sent is not verified');
select is(pg_temp.send(1, pg_temp.try_in(1, 'waiting'))::jsonb ->> 'state', 'waiting', 'sending it again after a lost answer is safe');
select is(pg_temp.start(1), 'CF160 waiting', 'one at a time');
select is(pg_temp.told(8, 'Somebody new to verify') || ' ' || pg_temp.told(7, 'Somebody new to verify') || ' ' || pg_temp.told(6, 'Somebody new to verify'),
  '1 1 0', 'the reviewers whose scope it is are told, once');
select is((select count(*) from public.notifications x where x.user_id = pg_temp.uid(8) and x.title || x.body like '%Example%'), 0::bigint, 'without a name');

select pg_temp.start(2);
update private.verification_tries set expires_at = now() where id = pg_temp.try_in(2, 'open');
select pg_temp.put(pg_temp.try_in(2, 'open'), 'video'), pg_temp.put(pg_temp.try_in(2, 'open'), 'picture');
select is(pg_temp.send(2, pg_temp.try_in(2, 'open')), 'CF162 expired', 'the turns run out');

-- What verified means --------------------------------------------------------------
select ok(not private.is_verified(pg_temp.uid(1)) and not private.is_verified(null) and not private.is_verified_woman(pg_temp.uid(1)), 'not while it waits');
select throws_ok(format('select private.require_verified(%L)', pg_temp.uid(1)), 'CF164', null, 'and other jobs refuse with CF164');
select is(pg_temp.record(pg_temp.try_in(1, 'waiting'), true, true), 'approved', 'a reviewer approves');
select ok(private.is_verified(pg_temp.uid(1)) and private.is_verified_woman(pg_temp.uid(1)), 'verified, and as a woman');
select lives_ok(format('select private.require_verified(%L)', pg_temp.uid(1)), 'and let in');
insert into kept values ('old', to_jsonb(pg_temp.path(pg_temp.try_in(1, 'approved'), 'picture')));
select is(private.profile_picture(pg_temp.uid(3), pg_temp.uid(1)), null, 'somebody who shares nothing with them is not given the picture');
insert into private.friends (person_a, person_b) values (pg_temp.uid(1), pg_temp.uid(3));
select is(private.profile_picture(pg_temp.uid(3), pg_temp.uid(1)), (select v #>> '{}' from kept where k = 'old'), 'a friend is');
insert into private.person_blocks (user_id, blocked_user_id) values (pg_temp.uid(2), pg_temp.uid(1));
select ok(private.profile_picture(pg_temp.uid(2), pg_temp.uid(1)) is null and private.profile_picture(pg_temp.uid(1), pg_temp.uid(1)) is not null
  and private.profile_picture(pg_temp.uid(1), pg_temp.uid(3)) is null, 'not after a block, always your own, and not one there is none of');

select pg_temp.age(1, '2 days');
select pg_temp.request(1, false);
select is(pg_temp.my(1) - 'answer_hours' - 'declined' - 'sent_at' - 'again_at', jsonb_build_object('verified', true, 'woman', true, 'state', 'waiting',
  'says_woman', false, 'picture', (select v from kept where k = 'old'), 'new_picture', pg_temp.path(pg_temp.try_in(1, 'waiting'), 'picture'),
  'can_start', false, 'blocked_by', 'waiting'), 'while a new picture waits the old one stays, and so does verified');
select is(pg_temp.told(8, 'A new picture to check') || ' ' || pg_temp.told(7, 'A new picture to check') || ' ' || pg_temp.told(6, 'A new picture to check'), '1 0 1', 'the reviewers know what it is');
select is(pg_temp.record(pg_temp.try_in(1, 'waiting'), false, null, 'not_the_same'), 'declined', 'it is declined');
select is(pg_temp.my(1) -> 'verified' || (pg_temp.my(1) -> 'state') || (pg_temp.my(1) -> 'declined'), jsonb_build_array(true, 'declined', jsonb_build_object(
  'reason', 'not_the_same', 'text', 'The picture and the video do not look like the same person', 'note', '', 'at', now())), 'still verified, with the reason');
select is(pg_temp.my(1) ->> 'picture', (select v #>> '{}' from kept where k = 'old'), 'and the old picture');
select pg_temp.request(1, false);
select is(pg_temp.record(pg_temp.try_in(1, 'waiting'), true, false), 'approved', 'another try is approved');
select ok(private.is_verified(pg_temp.uid(1)) and not private.is_verified_woman(pg_temp.uid(1)), 'the approval in use says whether it is a woman');
select isnt(pg_temp.my(1) ->> 'picture', (select v #>> '{}' from kept where k = 'old'), 'the new picture is in use');
select is((select array_agg(t.state order by t.state) from private.verification_tries t where t.user_id = pg_temp.uid(1)), '{approved,declined,expired,replaced}', 'the history is kept');
select is(jsonb_array_length(private.verification_data(pg_temp.uid(1))), 4, 'and is in the person''s own data');

insert into private.people_suspensions (user_id, reason) values (pg_temp.uid(1), 'An example');
select ok(private.is_verified(pg_temp.uid(1)), 'a suspension is another question');
select is(pg_temp.start(1) || ', ' || (pg_temp.my(1) ->> 'blocked_by'), 'CF071 suspended, suspended', 'but a suspended person cannot send');
delete from private.people_suspensions;
update auth.users set banned_until = now() + interval '1 day' where id = pg_temp.uid(1);
select ok(not private.is_verified(pg_temp.uid(1)) and not private.is_verified_woman(pg_temp.uid(1)), 'a banned person is not verified');
select is(pg_temp.start(1), '42501', 'and cannot start');

-- Limits ------------------------------------------------------------------------
select pg_temp.record(pg_temp.request(3), false, null, 'turns') from generate_series(1, 3);
select is(pg_temp.start(3), 'CF161 limit', 'three requests in 24 hours');
select is((pg_temp.my(3) ->> 'again_at')::timestamptz, now() + interval '1 day', 'and when it is open again');
select pg_temp.age(3, '24 hours');
select ok((pg_temp.my(3) ->> 'can_start')::boolean, 'a day later there is another try');
select pg_temp.start(4) from generate_series(1, 10);
select is(pg_temp.start(4), 'CF161 limit', 'ten starts in 24 hours');

-- Counts ------------------------------------------------------------------------
select pg_temp.act(5, $$ select public.count_verification_step('seen') $$) from generate_series(1, 2);
select pg_temp.act(5, $$ select public.count_verification_step('not_now') $$);
select is(pg_temp.act(5, $$ select public.count_verification_step('started') $$), '22023 step', 'started is counted by the server only');
select is((select jsonb_object_agg(c.step, c.n) from private.verification_counts c where c.day = private.lahore_date(now())),
  '{"seen": 2, "not_now": 1, "started": 5, "finished": 3}'::jsonb, 'started and finished once a day for each person');
select is((select array_agg(a.attname::text order by a.attnum) from pg_attribute a where a.attrelid = 'private.verification_counts'::regclass and a.attnum > 0),
  '{day,step,n}', 'and nothing about who');

select * from finish();
rollback;
