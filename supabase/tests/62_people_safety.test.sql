-- Blocking, hiding, reporting and what the team does about it (7.17, 7.20, 21.19, D117), and that an archived
-- account comes back with all of it (D114). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
-- The leaderboard is hidden and its board is closed (20270124110000). Opened here, so that the kept code stays tested.
grant execute on function public.season_board(text, text) to authenticated;

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('62000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
select pg_temp.uid(n), '9230062000' || lpad(n::text, 2, '0') from generate_series(1, 9) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
update public.users set display_name = 'Person' || right(id::text, 1) || ' Example', show_name = true;
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into private.test_ties
select pg_temp.uid(a), pg_temp.uid(b), 'together' from generate_series(1, 5) a, generate_series(1, 5) b where a <> b;
select is(pg_temp.agree(1), '', 'terms');
select ok(pg_temp.add_photo(1, k) like '{%', 'photo ' || k) from generate_series(1, 2) k;
select ok(pg_temp.act(1, $$select public.set_page_prompt('usual_order', 'Something rude')$$) like '{%', 'an answer');

-- Where names show: a community, an event, a review and the leaderboard. Setting it up tells nobody.
select set_config('commotion.tell_nobody', 'on', true);
insert into public.communities (id, name, slug, kind, tag, area, often) values (pg_temp.uid(100), 'Safe Circle', 'safe-circle', 'Book circle', 'Books', 'Safe Area', 'Every Thursday');
insert into public.community_members (community_id, user_id) select pg_temp.uid(100), pg_temp.uid(n) from generate_series(1, 3) n;
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(200), 'Safe Brand', 6, 'One free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
values (true, pg_temp.uid(201), pg_temp.uid(200), 'Safe Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Safe Area', 'Safeville', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role) values (pg_temp.uid(202), pg_temp.uid(201), 'Barista', 'barista');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
values (pg_temp.uid(300), pg_temp.uid(100), pg_temp.uid(201), 'Evening', now() + interval '2 days', now() + interval '2 days 2 hours', 10, 'confirmed');
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.uid(300), pg_temp.uid(n), 'going' from generate_series(1, 3) n;
insert into public.visits (id, user_id, cafe_id, staff_id, drinks, code_window)
select pg_temp.uid(400 + n), pg_temp.uid(n), pg_temp.uid(201), pg_temp.uid(202), 1, n from generate_series(1, 3) n;
insert into public.reviews (id, cafe_id, user_id, visit_id, visited_at, stars, body)
select pg_temp.uid(500 + n), pg_temp.uid(201), pg_temp.uid(n), pg_temp.uid(400 + n), now(), n, 'Good.' from generate_series(1, 3) n;
insert into public.season_totals (user_id, season_id, xp, reached_at)
select pg_temp.uid(n), private.season_for('Safeville', now()), n * 10, now() from generate_series(1, 3) n;

select set_config('commotion.tell_nobody', '', true);

create function pg_temp.names(n integer, what text) returns text language sql as $$
  select pg_temp.act(n, case what
    when 'community' then format('select string_agg(left(name, 7), '' '' order by name) from public.community_shown_members(%L)', pg_temp.uid(100))
    when 'event' then format('select string_agg(left(name, 7), '' '' order by name) from public.event_shown_going(%L)', pg_temp.uid(300))
    when 'reviews' then format('select string_agg(left(x ->> ''name'', 7), '' '' order by x ->> ''name'') from jsonb_array_elements(public.cafe_reviews(%L) -> ''reviews'') x', pg_temp.uid(201))
    when 'board' then 'select string_agg(coalesce(left(x ->> ''name'', 7), ''hidden''), '' '' order by (x ->> ''rank'')::integer) from jsonb_array_elements(public.season_board(''Safeville'') -> ''top'') x'
  end)
$$;
select is(string_agg(pg_temp.names(2, w), ' | ' order by w), 'Person3 Person2 Person1 | Person1 Person2 Person3 | Person1 Person2 Person3 | Person1 Person2 Person3', 'before: every name')
  from unnest(array['board', 'community', 'event', 'reviews']) w;

-- Blocking ---------------------------------------------------------------------------------------------------
select is(pg_temp.act(1, format('select public.block_person(%L)', pg_temp.uid(1))), '22023 yourself', 'not yourself');
select is(pg_temp.act(1, format('select public.block_person(%L)', pg_temp.uid(88))), 'P0002 not_found', 'nor nobody');
select is(pg_temp.state(1, 2) || ' ' || pg_temp.state(2, 1), 'open open', 'before: both open');
create temp table score_before as select to_jsonb(s) as s from public.cafe_scores s where s.cafe_id = pg_temp.uid(201);
select is(pg_temp.act(1, format('select public.block_person(%L)', pg_temp.uid(2))), '', '1 blocks 2');
select is(pg_temp.act(1, format('select public.block_person(%L)', pg_temp.uid(2))), '', 'twice is fine');
select is(pg_temp.page(1, 2), '{"state": "unavailable"}'::jsonb, '1 does not open the page of 2');
select is(pg_temp.page(2, 1), pg_temp.page(6, 1), 'and 2 sees what a stranger sees');
select is(string_agg(pg_temp.names(2, w), ' | ' order by w), 'Person3 Person2 hidden | Person2 Person3 | Person2 Person3 | Person2 Person3', '2 has no name of 1 anywhere')
  from unnest(array['board', 'community', 'event', 'reviews']) w;
select is(string_agg(pg_temp.names(1, w), ' | ' order by w), 'Person3 hidden Person1 | Person1 Person3 | Person1 Person3 | Person1 Person3', 'nor 1 of 2')
  from unnest(array['board', 'community', 'event', 'reviews']) w;
select is(pg_temp.names(3, 'reviews'), 'Person1 Person2 Person3', 'for everybody else nothing changes');
select is(pg_temp.act(2, format('select public.review_to_report(%L)', pg_temp.uid(501))), null, 'nor through the review');
select is((select to_jsonb(s) from public.cafe_scores s where s.cafe_id = pg_temp.uid(201)), (select s from score_before), 'the score of the café is the same');
select is((select (r ->> 'count') || ' ' || (r ->> 'spread') from (select pg_temp.act(2, format('select public.cafe_reviews(%L)', pg_temp.uid(201)))::jsonb as r) t), '3 [0, 0, 1, 1, 1]', 'and so is what the café shows of it');
select is((select count(*) from public.notifications n where n.user_id = pg_temp.uid(2)), 0::bigint, '2 is not told');
select is(pg_temp.act(2, 'select public.my_blocked_people()')::jsonb, '{"blocked": [], "hidden": []}'::jsonb, 'also not by their own list');
select is(pg_temp.act(3, format('select public.hide_person(%L)', pg_temp.uid(4))), '', '3 hides 4');
select is(pg_temp.state(3, 4) || ' ' || pg_temp.state(4, 3), 'unavailable unavailable', 'neither opens the page of the other');
select is(pg_temp.act(3, 'select public.my_blocked_people()')::jsonb #- '{hidden,0,since}', jsonb_build_object('blocked', '[]'::jsonb, 'hidden', jsonb_build_array(jsonb_build_object('id', pg_temp.uid(4), 'name', 'Person4', 'initials', 'PE'))), 'a list to undo it from');
select is(pg_temp.act(3, format('select public.unhide_person(%L)', pg_temp.uid(4))), '', 'undone');
select is(pg_temp.act(2, format('select public.unblock_person(%L)', pg_temp.uid(1))), '', '2 cannot undo the block of 1');
select is(pg_temp.state(2, 1) || ' ' || pg_temp.state(3, 4), 'unavailable open', 'it stands');

-- Reporting --------------------------------------------------------------------------------------------------------
create function pg_temp.report(n integer, who integer, why text default 'Rude or hateful', note text default '') returns text language sql as $$
  select pg_temp.act(n, format('select public.report_person(%L, %L, %L)', pg_temp.uid(who), why, note))
$$;
select is(pg_temp.report(6, 1), 'P0002 not_found', 'nobody reports a stranger');
select is(pg_temp.report(1, 1), '22023 yourself', 'nor themselves');
select is(pg_temp.report(3, 1, 'Boring'), '22023 reason', 'a reason from the list');
select is(pg_temp.report(3, 1, 'Something else', repeat('n', 301)), '22023 note', 'a note of up to 300');
select is(pg_temp.act(6, format('select public.report_page_photo(%L, ''Something else'')', pg_temp.photo(1, 1))), 'P0002 not_found', 'nor a photo they cannot open');
select ok(pg_temp.report(2, 1, 'Makes me feel unsafe', ' Wrote to me at night. ') like '{%', 'who was blocked can still report');
select is((pg_temp.report(3, 1)::jsonb ->> 'answer_by')::timestamptz, now() + interval '24 hours', 'answered within 24 hours');
select is((pg_temp.report(3, 1, 'Something else')::jsonb) - 'answer_by', (select jsonb_build_object('id', r.id, 'status', 'open') from private.people_reports r where r.reporter_id = pg_temp.uid(3)), 'again gives the first one');
select is((select r.snapshot - 'photos' from private.people_reports r where r.reporter_id = pg_temp.uid(2)),
  '{"name": "Person1 Example", "prompts": [{"key": "usual_order", "prompt": "My usual order", "answer": "Something rude"}]}'::jsonb, 'with the page as it was');
select is((select count(*) from public.notifications n where n.user_id = pg_temp.uid(1)), 0::bigint, 'the person hears nothing');
select pg_temp.act(n, format('select public.report_page_photo(%L, ''Not their own photo'')', pg_temp.photo(1, 1))) from generate_series(3, 4) n;
select is(jsonb_array_length(pg_temp.page(5, 1) -> 'photos'), 1, 'two people reported a photo: others do not see it');
select is(pg_temp.page(5, 1) #>> '{photos,0,path}', pg_temp.file(1, 2), 'the next one takes its place');
select is(jsonb_array_length(pg_temp.page(1, 1) -> 'photos'), 2, 'its owner is told nothing');
select pg_temp.report(4, 5);
update private.people_reports set answer_by = now() - interval '1 hour' where person_id = pg_temp.uid(5);

-- The team ------------------------------------------------------------------------------------------------------------
create function pg_temp.queue() returns jsonb language sql as $$ select pg_temp.act(9, 'select public.team_people_reports()')::jsonb $$;
select is(pg_temp.act(1, q), '42501', 'not the team: ' || q) from unnest(array['select public.team_people_reports()',
  'select public.team_dismiss_people_reports(''{}'')', 'select public.team_remove_page_photo(null, ''x'')', 'select public.team_clear_page_prompt(null, null, ''x'')',
  'select public.team_suspend_person(null, ''x'')', 'select public.team_lift_suspension(null)']) q;
select is((select string_agg(format('%s %s %s %s %s', x ->> 'kind', x ->> 'name', x ->> 'overdue', x ->> 'unsafe', x ->> 'held'), '; ' order by n) from jsonb_array_elements(pg_temp.queue() -> 'open') with ordinality t(x, n)),
  'person Person5 Example true false false; person Person1 Example false true false; photo Person1 Example false false true', 'late first, then who feels unsafe');
select ok(pg_temp.queue()::text !~ 'Person[234]' and pg_temp.queue()::text !~ 'reporter', 'who reported is not said');
select is(pg_temp.queue() -> 'open' -> 1 -> 'person', jsonb_build_object('id', pg_temp.uid(1), 'name', 'Person1 Example', 'suspended', false), 'whom it is about');
select is((select jsonb_array_length(x -> 'reports') || ' ' || jsonb_array_length(x -> 'page' -> 'photos') || ' ' || (x -> 'page' -> 'photos' -> 0 ->> 'held') from (select pg_temp.queue() -> 'open' -> 1 as x) t), '2 2 true', 'with both reports and the page now');

select is(pg_temp.act(9, 'select public.team_dismiss_people_reports(''{}'')'), '22023 reports', 'which ones');
select is(pg_temp.act(9, format('select public.team_dismiss_people_reports(%L)', array(select r.id from private.people_reports r where r.person_id = pg_temp.uid(5)))), '1', 'nothing wrong with 5');
select is(pg_temp.act(9, format('select public.team_remove_page_photo(%L, '' '')', pg_temp.photo(1, 1))), '22023 reason', 'a reason is needed');
select is(pg_temp.act(9, format('select public.team_remove_page_photo(%L, ''Not your own photo.'')', pg_temp.photo(1, 1))), '', 'a photo is removed');
select is(pg_temp.act(9, format('select public.team_remove_page_photo(%L, ''Again'')', pg_temp.photo(1, 1))), '55000 removed', 'once');
select is((select string_agg(r.status, ' ') from private.people_reports r where r.kind = 'photo'), 'photo_removed photo_removed', 'which answers the reports on it');
select is(pg_temp.act(1, format('select public.add_page_photo(%L)', pg_temp.file(1, 1))), '55000 removed', 'its owner cannot put it back');
select ok(exists (select 1 from private.page_photos p where p.id = pg_temp.photo(1, 1)), 'and the row stays');
select is((select n.title || ': ' || n.body from public.notifications n where n.user_id = pg_temp.uid(1)), 'The Commotion team removed a photo from your page: Not your own photo.', 'its owner reads why');
select is(pg_temp.act(9, format('select public.team_clear_page_prompt(%L, ''usual_order'', ''Rude.'', %L)', pg_temp.uid(1), array(select r.id from private.people_reports r where r.reporter_id = pg_temp.uid(3) and r.kind = 'person'))), '', 'an answer is cleared');
select is(pg_temp.act(9, format('select public.team_clear_page_prompt(%L, ''usual_order'', ''Rude.'')', pg_temp.uid(1))), 'P0002 not_found', 'once');
select is(jsonb_array_length(pg_temp.page(5, 1) -> 'prompts'), 0, 'and is off the page');
select is(pg_temp.act(9, format('select public.team_suspend_person(%L, ''Messages at night.'', %L)', pg_temp.uid(1), array(select r.id from private.people_reports r where r.status = 'open'))), '', 'suspended');
select is(pg_temp.act(9, format('select public.team_suspend_person(%L, ''Again'')', pg_temp.uid(1))), '55000 already_suspended', 'once');
select is(pg_temp.queue() -> 'open', '[]'::jsonb, 'every report has an answer');
select is((select string_agg(x ->> 'status', ' ' order by x ->> 'status') from jsonb_array_elements(pg_temp.queue() -> 'answered') x), 'dismissed photo_removed photo_removed prompt_cleared suspended', 'these');
select is((select (x ->> 'name') || ': ' || (x ->> 'reason') || ', ' || (x ->> 'by') from (select pg_temp.queue() -> 'suspended' -> 0 as x) t), 'Person1 Example: Messages at night., Person9 Example', 'who is suspended, and why');
select is(pg_temp.act(1, 'select public.meeting_access()')::jsonb -> 'suspended' ->> 'reason', 'Messages at night.', 'they read why');
select is(pg_temp.add_photo(1, 3), 'CF071 suspended', 'no photos');
select is(pg_temp.act(1, $$select public.set_page_prompt('sunday', 'Home')$$), 'CF071 suspended', 'no answers');
select throws_ok(format('select private.require_meeting(%L)', pg_temp.uid(1)), 'CF071', null, 'no hangouts and no messages');
select throws_ok(format('select private.require_meeting(%L)', pg_temp.uid(4)), 'CF070', null, 'and nobody before the terms');
select is(pg_temp.act(3, format('select public.report_page_photo(%L, ''Something else'')', pg_temp.photo(1, 2)))::jsonb ->> 'status', 'open', 'their page stays, and can be reported');

-- The export ------------------------------------------------------------------------------------------------------------------
create temp table exported as select pg_temp.act(1, 'select public.my_data()')::jsonb as d;
select is((select jsonb_array_length(d -> 'page' -> 'photos') || ' ' || (d -> 'page' -> 'photos' -> 0 ->> 'path') || ' ' || (d -> 'page' -> 'prompts' -> 0 ->> 'answer') || ' ' || (d -> 'blocked_people' -> 0 ->> 'name')
  || ' ' || jsonb_array_length(d -> 'meeting_terms') || ' ' || (d -> 'suspensions' -> 0 ->> 'reason') || ' ' || (d ? 'visits') from exported),
  '2 ' || pg_temp.file(1, 1) || ' Something rude Person2 1 Messages at night. true', 'photos, answers, blocks, terms and suspensions, with all there was before');
select ok(pg_temp.act(3, 'select public.my_data()')::jsonb -> 'people_reports' @> '[{"kind": "person", "reason": "Rude or hateful"}]', 'their own reports');
select ok((select d ->> 'people_reports' from exported) = '[]', 'and not those about them');

-- Archived, and back ---------------------------------------------------------------------------------------------------------------
create function pg_temp.kept() returns table (tab text, line jsonb) language sql as $$
  select 'settings', to_jsonb(x) from private.page_settings x union all select 'photos', to_jsonb(x) from private.page_photos x
  union all select 'prompts', to_jsonb(x) from private.page_prompts x union all select 'terms', to_jsonb(x) from private.meeting_terms_acceptances x
  union all select 'suspensions', to_jsonb(x) from private.people_suspensions x union all select 'blocks', to_jsonb(x) from private.person_blocks x
  union all select 'reports', to_jsonb(x) from private.people_reports x
$$;
select pg_temp.act(1, $$select public.set_page_visibility('hangouts')$$);
create temp table k_before as select * from pg_temp.kept();
create function pg_temp.leave(n integer) returns text language plpgsql as $$
declare v_state text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated',
    'amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, true);
  perform public.delete_my_account();
  return 'gone';
exception when others then
  get stacked diagnostics v_state = returned_sqlstate;
  return v_state;
end $$;
select is(pg_temp.leave(1), 'gone', 'the person leaves');
select is(pg_temp.page(5, 1), '{"state": "left"}'::jsonb, 'their page says so');
select is((select string_agg(distinct tab, ' ' order by tab) from pg_temp.kept()), 'reports', 'nothing of theirs is left but the reports');
select is(pg_temp.queue() -> 'open' -> 0 -> 'person', 'null'::jsonb, 'which the team still sees');
select is(pg_temp.queue() -> 'open' -> 0 ->> 'name', 'Person1 Example', 'with the name it was about');
select is(private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(1))), '[]'::jsonb, 'the team puts the account back');
select is_empty($$ (select * from k_before except all select * from pg_temp.kept()) union all (select * from pg_temp.kept() except all select * from k_before) $$, 'with everything as it was');

select is(pg_temp.act(9, format('select public.team_lift_suspension(%L)', pg_temp.uid(1))), '', 'the suspension is lifted');
select is(pg_temp.act(9, format('select public.team_lift_suspension(%L)', pg_temp.uid(1))), '55000 not_suspended', 'once');
select ok(pg_temp.add_photo(1, 4) like '{%', 'and photos are open again');

select * from finish();
rollback;
