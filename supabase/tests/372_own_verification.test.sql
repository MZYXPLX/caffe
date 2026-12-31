-- Nobody answers their own request to be verified while another reviewer can (20270220120000). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('37200000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.short(r text) returns text language sql immutable as $$ select case when r like '{%' then 'ok' else coalesce(r, 'null') end $$;
-- A whole request of person n, up to waiting. Its id.
create function pg_temp.request(n integer, p_woman boolean) returns uuid language plpgsql as $$
declare
  t private.verification_tries;
begin
  perform pg_temp.act(n, 'select public.start_verification()');
  select x.* into t from private.verification_tries x where x.user_id = pg_temp.uid(n) and x.state = 'open';
  insert into storage.objects (bucket_id, name) values ('verification-videos', t.user_id || '/' || t.id || '/video'), ('verification-pictures', t.user_id || '/' || t.id || '/picture');
  perform pg_temp.act(n, format('select public.send_verification(%L, %L, 6)', t.id, p_woman));
  return t.id;
end $$;
create function pg_temp.queue(n integer) returns text language sql as $$
  select coalesce(string_agg(q ->> 'name', ', ' order by q ->> 'name'), 'nobody')
    from jsonb_array_elements(pg_temp.act(n, 'select public.verification_queue()')::jsonb -> 'waiting') q
$$;
create function pg_temp.look(n integer, t uuid) returns text language sql as $$
  select concat_ws(', ', pg_temp.short(pg_temp.act(n, format('select public.verification_request(%L)', t))), pg_temp.short(pg_temp.act(n, format('select public.open_verification_video(%L)', t))))
$$;
create function pg_temp.decide(n integer, t uuid, p_woman boolean, p_yes boolean default true) returns text language sql as $$
  select case when r like '{%' then r::jsonb ->> 'state' else r end
    from pg_temp.act(n, format('select public.decide_verification(%L, %L, %L, %L)', t, p_yes, p_woman, case when not p_yes then 'dark' end)) r
$$;
create function pg_temp.told(n integer) returns integer language sql as $$
  select count(*)::integer from public.notifications x where x.user_id = pg_temp.uid(n) and x.source_key like 'verification_sent:%'
$$;

-- 1 and 2 are reviewers, 3 is on the team, 4 is a person.
delete from private.verification_reviewers;
insert into auth.users (id, phone) select pg_temp.uid(n), '92300372' || lpad(n::text, 4, '0') from generate_series(1, 6) n;
update public.users set display_name = (array['Rev One', 'Rev Two', 'Team Three', 'Person Four', 'Person Five', 'Person Six'])[right(id::text, 2)::integer] where id::text like '37200000%';
insert into public.admins (user_id) values (pg_temp.uid(3));
insert into private.verification_reviewers (user_id) values (pg_temp.uid(1)), (pg_temp.uid(2));
create temporary table t (who integer, id uuid);

insert into t values (1, pg_temp.request(1, true)), (4, pg_temp.request(4, false));
select is(pg_temp.queue(1), 'Person Four', 'their own request is not in their list');
select is(pg_temp.queue(2), 'Person Four, Rev One', 'it is in the list of the other reviewer');
select is(pg_temp.told(1) || ' ' || pg_temp.told(2), '1 2', 'who is told of it as well');
select is(pg_temp.look(1, (select id from t where who = 1)), 'CF241 own, CF241 own', 'they cannot look at it or open the video');
select is(pg_temp.decide(1, (select id from t where who = 1), true), 'CF241 own', 'nor approve it');
select is(pg_temp.decide(1, (select id from t where who = 1), false, false), 'CF241 own', 'nor decline it');
select is((select state from private.verification_tries where id = (select id from t where who = 1)), 'waiting', 'it waits');
select is(pg_temp.look(1, (select id from t where who = 4)), 'ok, ok', 'somebody else''s they look at');
select is(pg_temp.decide(2, (select id from t where who = 1), true), 'approved', 'the other reviewer answers it');
select is(pg_temp.act(3, 'select public.verification_people(''Rev One'') -> 0 ->> ''own'''), 'false', 'which was not their own answer');

-- The other one is there no more: banned, then not a reviewer.
insert into private.account_bans (user_id, reason) values (pg_temp.uid(2), 'A test');
insert into t values (11, pg_temp.request(1, true));
select is(pg_temp.queue(1), 'Person Four, Rev One', 'the only reviewer left finds their own');
delete from private.account_bans where user_id = pg_temp.uid(2);
select is(pg_temp.queue(1), 'Person Four', 'and not when there is another again');
delete from private.verification_reviewers where user_id = pg_temp.uid(2);
select is(pg_temp.look(1, (select id from t where who = 11)), 'ok, ok', 'the only reviewer opens their own');
select is(pg_temp.decide(1, (select id from t where who = 11), true), 'approved', 'and answers it');
select is(pg_temp.act(3, 'select public.verification_people(''Rev One'') -> 0 ->> ''own'''), 'true', 'the log says that it was their own');
insert into private.verification_reviewers (user_id) values (pg_temp.uid(2));
insert into t values (12, pg_temp.request(1, true));
select is(pg_temp.act(2, format('select string_agg(e ->> ''own'', '' '' order by e ->> ''own'') from jsonb_array_elements(public.verification_request(%L) -> ''earlier'') e', (select id from t where who = 12))),
  'false true', 'also for a reviewer who looks at the next one');
select is(pg_temp.act(3, format('select public.take_back_verification(%L, ''Look again'')', pg_temp.uid(1))), '', 'the team takes it back');
select is(pg_temp.act(2, format('select public.verification_request(%L) #>> ''{changes,0,own}''', (select id from t where who = 12))), 'true', 'and that says so too');

-- The other reviewer looks at women only. A request they cannot see is answered by the first one, but only as it was sent.
update private.verification_reviewers set scope = 'women' where user_id = pg_temp.uid(2);
select is(pg_temp.decide(2, (select id from t where who = 12), true), 'approved', 'a reviewer of women answers the one of a woman');
-- As if everything of theirs was two days ago: only so many requests a day.
update private.verification_tries t set started_at = t.started_at - interval '2 days', expires_at = t.expires_at - interval '2 days',
       sent_at = t.sent_at - interval '2 days', decided_at = t.decided_at - interval '2 days' where t.user_id = pg_temp.uid(1);
insert into t values (13, pg_temp.request(1, false));
select is(pg_temp.queue(2), 'nobody', 'the next one is not for them');
select is(pg_temp.queue(1), 'Person Four, Rev One', 'so the first one has it');
select is(pg_temp.decide(1, (select id from t where who = 13), true), 'CF241 own', 'but not to say that they are a woman');
select is(pg_temp.decide(1, (select id from t where who = 13), false), 'approved', 'what they sent they can approve');

select is((select string_agg(p.proname, ', ') from pg_catalog.pg_proc p where p.proname = 'another_reviewer'
            and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), null, 'the app does not call the new function');
select * from finish();
rollback;
