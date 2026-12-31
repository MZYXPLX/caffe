-- A photo or an answer somebody took off their own page is erased 30 days later, not while a report about it is open,
-- and then 30 days after its answer. What the team removed stays (20270217100000_taken_off_is_erased.sql).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('34000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- As person n in the app. What it answers, or "code word" of the refusal.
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
create function pg_temp.file(n integer, k integer) returns text language sql immutable as $$
  select pg_temp.uid(n) || '/' || pg_temp.uid(1000 + k) || '.jpg'
$$;
create function pg_temp.pid(k integer) returns uuid language sql immutable as $$ select pg_temp.uid(100000 + k) $$;
create function pg_temp.step() returns text language sql as $$
  select concat_ws(' ', s.step, s.error) from private.daily_step('removed_page_parts') s
$$;
-- Which photos (by k) and answers of person n there are, also those taken off.
create function pg_temp.photos(n integer) returns text language sql as $$
  select string_agg((right(p.id::text, 12)::integer - 100000)::text, ' ' order by p.id) from private.page_photos p where p.user_id = pg_temp.uid(n)
$$;
create function pg_temp.answers(n integer) returns text language sql as $$
  select string_agg(p.answer, ', ' order by p.answer) from private.page_prompts p where p.user_id = pg_temp.uid(n)
$$;
create function pg_temp.files(n integer) returns text language sql as $$
  select string_agg((left(right(f.path, 16), 12)::integer - 1000)::text, ' ' order by f.path) from private.files_to_erase f
   where f.bucket_id = 'person-photos' and f.path like pg_temp.uid(n) || '/%'
$$;

-- 1 has the page, 2 reports, 3 is the team, 4 took off very many, 5 deletes their account.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300340000' || n from generate_series(1, 5) n;
update public.users set display_name = 'Person ' || right(id::text, 1) where id in (select pg_temp.uid(n) from generate_series(1, 5) n);
insert into public.admins (user_id) values (pg_temp.uid(3));
select pg_temp.act(1, format('select public.accept_meeting_terms(%L, true)', private.meeting_terms_version()));

create function pg_temp.photo(n integer, k integer, off interval, team boolean default false) returns void language sql as $$
  insert into private.page_photos (id, user_id, path, position, created_at, removed_at, removed_by_team, removed_reason)
  values (pg_temp.pid(k), pg_temp.uid(n), pg_temp.file(n, k), k, now() - interval '3 years', now() - off, team, case when team then 'Not a photo of you' end)
$$;
-- A report about person 1, sent 70 days ago; `answered` null: open.
create function pg_temp.report(k integer, p_kind text, p_thing text, p_snapshot jsonb, answered interval) returns void language sql as $$
  insert into private.people_reports (id, kind, thing, person_id, reason, snapshot, created_at, status, answered_at)
  values (pg_temp.uid(500 + k), p_kind, p_thing, pg_temp.uid(1), 'Rude or hateful', p_snapshot, now() - interval '70 days',
          case when answered is null then 'open' else 'dismissed' end, now() - answered)
$$;

select pg_temp.photo(1, 1, null);
select pg_temp.photo(1, 2, interval '30 days' - interval '1 second');
select pg_temp.photo(1, 3, interval '30 days');
select pg_temp.photo(1, 4, interval '2 years', true);
select pg_temp.photo(1, k, interval '60 days') from generate_series(5, 10) k;
-- 5: open. 6: answered a second too late. 7: answered 30 days ago. 8: on the page in an open report about the person.
-- 9: not in that report. 10: one answered long ago, one open.
select pg_temp.report(5, 'photo', pg_temp.pid(5)::text, '{}', null);
select pg_temp.report(6, 'photo', pg_temp.pid(6)::text, '{}', interval '30 days' - interval '1 second');
select pg_temp.report(7, 'photo', pg_temp.pid(7)::text, '{}', interval '30 days');
select pg_temp.report(8, 'person', pg_temp.uid(1)::text, jsonb_build_object(
  'photos', jsonb_build_array(jsonb_build_object('id', pg_temp.pid(1), 'path', pg_temp.file(1, 1), 'pile', 'coffee'),
                              jsonb_build_object('id', pg_temp.pid(8), 'path', pg_temp.file(1, 8), 'pile', 'coffee')),
  'prompts', '[{"key": "reading", "prompt": "I am reading", "answer": "In an open report"}]'::jsonb), null);
select pg_temp.report(10, 'photo', pg_temp.pid(10)::text, '{}', interval '50 days');
select pg_temp.report(11, 'photo', pg_temp.pid(10)::text, '{}', null);
-- About somebody's answer, answered 30 days ago.
select pg_temp.report(12, 'person', pg_temp.uid(1)::text,
  '{"photos": [], "prompts": [{"key": "ask_about", "prompt": "Ask me about", "answer": "In an answered report"}]}', interval '30 days');

insert into private.page_prompts (user_id, prompt, answer, position, created_at, removed_at, removed_by_team, removed_reason)
select pg_temp.uid(1), v.prompt, v.answer, v.n, now() - v.made, now() - v.off, v.team, case when v.team then 'Rude' end
  from (values
    (1, 'usual_order', 'On the page', interval '3 years', null::interval, false),
    (2, 'talk_about', 'Not yet 30 days', interval '1 year', interval '30 days' - interval '1 second', false),
    (3, 'sunday', 'Now 30 days', interval '1 year', interval '30 days', false),
    (4, 'going_back', 'By the team', interval '3 years', interval '2 years', true),
    (5, 'reading', 'In an open report', interval '80 days', interval '60 days', false),
    -- Off the page before that report was sent, so the report is not about it.
    (6, 'reading', 'An older one', interval '200 days', interval '150 days', false),
    (7, 'ask_about', 'In an answered report', interval '80 days', interval '60 days', false)) v(n, prompt, answer, made, off, team);

create table pg_temp.before_it as select pg_temp.act(1, 'select public.my_page()') as page;
grant select on pg_temp.before_it to authenticated;

-- The night ------------------------------------------------------------------------------------------------------
select is(pg_temp.step(), 'removed_page_parts', 'the nightly step goes well');
select is(pg_temp.photos(1), '1 2 4 5 6 8 10', 'gone: 30 days off, and 30 days after the answer. Not: on the page, a second too early, by the team, in an open report');
select is(pg_temp.answers(1), 'By the team, In an open report, Not yet 30 days, On the page', 'the same for the answers');
select is(pg_temp.files(1), '3 7 9', 'their files, and only theirs, are to be deleted');
select is(pg_temp.act(1, 'select public.my_page()'), (select page from pg_temp.before_it), 'the page shows what it showed');
select is((select string_agg(r.status, ' ' order by r.id) from private.people_reports r where r.person_id = pg_temp.uid(1)),
  'open dismissed dismissed open dismissed open dismissed', 'the reports stay');
select is((select x.value ->> 'removed_by_team' from (select to_jsonb(p) as value from private.page_photos p where p.id = pg_temp.pid(4)) x), 'true', 'what the team removed is as it was');

select is(pg_temp.step(), 'removed_page_parts', 'a second time at once');
select is(pg_temp.photos(1) || ' / ' || pg_temp.files(1), '1 2 4 5 6 8 10 / 3 7 9', 'changes nothing');

-- The team answers ------------------------------------------------------------------------------------------------
select is(pg_temp.act(3, format('select public.team_dismiss_people_reports(%L)',
    (select array_agg(r.id) from private.people_reports r where r.status = 'open' and r.person_id = pg_temp.uid(1)))), '3', 'the open reports are answered');
select pg_temp.step();
select is(pg_temp.photos(1), '1 2 4 5 6 8 10', 'nothing goes on the day of the answer');
update private.people_reports set answered_at = now() - interval '30 days' where answered_at = now();
select pg_temp.step();
select is(pg_temp.photos(1), '1 2 4 6', '30 days later they go');
select is(pg_temp.answers(1), 'By the team, Not yet 30 days, On the page', 'and the answer');

-- With the app's own functions --------------------------------------------------------------------------------------
create function pg_temp.has_storage() returns boolean language sql as $$ select to_regclass('storage.objects') is not null $$;
create function pg_temp.upload(n integer, k integer) returns void language plpgsql as $$
begin
  if pg_temp.has_storage() then
    execute format('insert into storage.objects (bucket_id, name) values (%L, %L) on conflict do nothing', 'person-photos', pg_temp.file(n, k));
  end if;
end $$;
create function pg_temp.shown(n integer) returns integer language sql as $$
  select count(*)::integer from private.page_photos p where p.user_id = pg_temp.uid(n) and p.removed_at is null
$$;
select pg_temp.upload(1, 20);
select is(left(pg_temp.act(1, format('select public.add_page_photo(%L)', pg_temp.file(1, 20))), 1), '{', 'a photo is put on the page');
create function pg_temp.new_photo() returns uuid language sql as $$ select p.id from private.page_photos p where p.path = pg_temp.file(1, 20) $$;
select pg_temp.act(1, format('select public.remove_page_photo(%L)', pg_temp.new_photo()));
select pg_temp.step();
select is(pg_temp.shown(1), 1, 'taken off');
select is(left(pg_temp.act(1, format('select public.add_page_photo(%L)', pg_temp.file(1, 20))), 1), '{', 'Undo still works after the nightly step');
select is(pg_temp.shown(1), 2, 'and it is back');
select pg_temp.act(1, format('select public.remove_page_photo(%L)', pg_temp.new_photo()));
update private.page_photos set removed_at = now() - interval '30 days' where path = pg_temp.file(1, 20);
select pg_temp.step();
select ok(pg_temp.new_photo() is null, '30 days later it is gone');
select is(pg_temp.act(1, format('select public.add_page_photo(%L)', pg_temp.file(1, 20))), 'CF075 no_file', 'its file is on its way out, so it does not come back');
select is(pg_temp.shown(1) || ' ' || (pg_temp.new_photo() is null), '1 true', 'and nothing of it is left on the page');
select unalike(pg_temp.act(1, 'select public.my_data()'), '%' || pg_temp.file(1, 20) || '%', 'not in the export either');

select is(pg_temp.act(1, $$ select public.set_page_prompt('come_along', 'A walk') $$) like '{%A walk%', true, 'an answer is put on the page');
select pg_temp.act(1, $$ select public.remove_page_prompt('come_along') $$);
update private.page_prompts set removed_at = now() - interval '30 days' where answer = 'A walk';
select is(pg_temp.act(1, $$ select public.set_page_prompt('come_along', 'A run') $$) like '{%A run%', true, 'another one takes its place');
select pg_temp.step();
select is(pg_temp.answers(1), 'A run, By the team, Not yet 30 days, On the page', 'only the old one goes');

-- Very many -----------------------------------------------------------------------------------------------------------
insert into private.page_photos (user_id, path, position, created_at, removed_at)
select pg_temp.uid(4), pg_temp.uid(4) || '/' || pg_temp.uid(10000 + k) || '.jpg', k, now() - interval '90 days', now() - interval '30 days' - k * interval '1 minute'
  from generate_series(1, 3000) k;
insert into private.page_prompts (user_id, prompt, answer, position, created_at, removed_at)
select pg_temp.uid(4), 'sunday', 'Answer ' || k, k, now() - interval '90 days', now() - interval '30 days' - k * interval '1 minute' from generate_series(1, 3000) k;
select is(pg_temp.step(), 'removed_page_parts', 'thousands in one night');
select is((select count(*) from private.page_photos where user_id = pg_temp.uid(4)) || ' ' || (select count(*) from private.page_prompts where user_id = pg_temp.uid(4))
  || ' ' || (select count(*) from private.files_to_erase f where f.path like pg_temp.uid(4) || '/%'), '0 0 3000', 'all of them, each file on the list');

-- An account that is deleted meanwhile, and put back ------------------------------------------------------------------
select pg_temp.photo(5, 51, null);
select pg_temp.photo(5, 52, interval '40 days');
select private.archive_account(pg_temp.uid(5));
select pg_temp.step();
select ok(pg_temp.files(5) is null, 'a deleted account keeps its files for whoever comes back');
select is(private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(5))), '[]'::jsonb, 'it is put back');
select is(pg_temp.photos(5), '51 52', 'with everything');
select pg_temp.step();
select is(pg_temp.photos(5) || ' / ' || pg_temp.files(5), '51 / 52', 'and what was off for 30 days goes that night');

select ok(not has_function_privilege('authenticated', 'private.forget_removed_page_parts()', 'execute')
      and not has_function_privilege('anon', 'private.forget_removed_page_parts()', 'execute'), 'nobody calls it from the app');
select * from finish();
rollback;
