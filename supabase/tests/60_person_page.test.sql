-- A person's page (7.12 to 7.32): what it shows and never shows, who may open it, and changing it.
-- Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('60000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
create or replace function private.hangout_tie(p_viewer uuid, p_person uuid) returns text
  language sql stable security definer set search_path = '' as $$
  select t.tie from private.test_ties t where t.a = p_viewer and t.b = p_person
$$;

-- 1 has a full page, 2 and 3 meet 1, 4 does not, 9 is on the team.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230060000' || lpad(n::text, 2, '0') from generate_series(1, 9) n;
update public.users set display_name = 'Person ' || right(id::text, 1) where id in (select pg_temp.uid(n) from generate_series(2, 9) n);
update public.users set display_name = 'Zarmina Example Q', created_at = '2026-06-30 20:00+00' where id = pg_temp.uid(1);

-- Before hangouts ------------------------------------------------------------------------------------
select is(pg_temp.state(2, 1), 'unavailable', 'with nothing in common nobody opens a page');
select is(pg_temp.page(2, 1), '{"state": "unavailable"}'::jsonb, 'and hears nothing but that');
select is(pg_temp.act(0, format('select public.person_page(%L)', pg_temp.uid(1))), '42501', 'signed out: nothing');
insert into private.test_ties values (pg_temp.uid(2), pg_temp.uid(1), 'together'), (pg_temp.uid(3), pg_temp.uid(1), 'seen');

-- A page with nothing added (7.27) --------------------------------------------------------------------
select is(pg_temp.page(3, 1), '{"state": "open", "you": false, "name": "Zarmina Example Q", "initials": "ZE", "scanned": false,
  "picture": null, "photos": [], "prompts": [], "communities": [], "shared": [], "since": "2026-07",
  "coffee": {"visits": 0, "cafes": 0, "new_this_month": 0},
  "activities": {"events": 0, "events_hosted": 0, "hangouts": 0, "hangouts_hosted": 0},
  "season": null, "cafe_visits": 0, "hangouts": 0, "area": null, "city": null}'::jsonb, 'a name and the facts, the month in Lahore time, and nothing else');
select is(pg_temp.page(1, 1) - 'you', pg_temp.page(3, 1) - 'you', 'their own page is what others see');
select is(pg_temp.page(1, 1) ->> 'you', 'true', 'and says it is theirs');
select is(pg_temp.act(1, 'select public.my_page()')::jsonb, jsonb_build_object('visibility', 'everyone', 'picture', null, 'photos', '[]'::jsonb,
  'prompts', '[]'::jsonb, 'area', null, 'communities', '[]'::jsonb, 'limits', '{"photos": 6, "pile": 3, "prompts": 3, "answer": 80}'::jsonb,
  'choices', (select jsonb_agg(jsonb_build_object('key', c.key, 'prompt', c.prompt, 'answered', false) order by c.position) from private.page_prompt_choices c)),
  'what Edit your page opens with');
select is((select count(*) from private.page_prompt_choices), 7::bigint, 'seven prompts to pick from');

-- Terms (D117) and the question about a photo (7.28) ----------------------------------------------------
select is(pg_temp.act(1, 'select public.meeting_access()')::jsonb, jsonb_build_object('terms', private.meeting_terms_version(),
  'suspended', null, 'ask_photo', true), 'terms to accept, and no photo yet');
select is(pg_temp.add_photo(1, 1), 'CF070 terms', 'no photo before the terms');
select is(pg_temp.act(1, $$select public.accept_meeting_terms('2020-01-01', true)$$), '22023 version', 'not old ones');
select is(pg_temp.act(1, format('select public.accept_meeting_terms(%L, false)', private.meeting_terms_version())), '22023 adult', 'only 18 or over');
select is(pg_temp.act(1, format('select public.accept_meeting_terms(%L, null)', private.meeting_terms_version())), '22023 adult', 'said, not left open');
select is(pg_temp.agree(1), '', 'accepted');
select is(pg_temp.agree(1), '', 'twice is fine');
select is(pg_temp.act(1, 'select public.meeting_access()')::jsonb ->> 'terms', null, 'nothing left to accept');
select is(pg_temp.act(1, 'select public.mark_photo_asked()'), '', '7.28 was on the screen');
select is(pg_temp.act(1, 'select public.meeting_access()')::jsonb ->> 'ask_photo', 'false', 'and never comes back');
insert into private.meeting_terms (version, starts_at) values ('test-next', now() - interval '1 second'), ('test-later', now() + interval '1 day');
update private.meeting_terms set starts_at = now() - interval '1 day' where version not like 'test-%';
select is(pg_temp.act(1, 'select public.meeting_access()')::jsonb ->> 'terms', 'test-next', 'new terms are asked again, once they start');
delete from private.meeting_terms where version like 'test-%';

-- Photos on the page -------------------------------------------------------------------------------------
select is(pg_temp.act(1, format('select public.add_page_photo(%L)', pg_temp.file(2, 1))), '22023 path', 'not from the folder of another person');
select is(pg_temp.act(1, $$select public.add_page_photo('holiday.jpg')$$), '22023 path', 'nor from anywhere else');
select is(pg_temp.act(1, $$select public.add_page_photo(null)$$), '22023 path', 'nor from nowhere');
select is(jsonb_array_length(pg_temp.add_photo(1, k)::jsonb -> 'photos'), k, 'photo ' || k) from generate_series(1, 6) k;
select is(pg_temp.add_photo(1, 7), 'CF072 six_photos', 'six at most');
select is(jsonb_array_length(pg_temp.act(1, format('select public.add_page_photo(%L)', pg_temp.file(1, 6)))::jsonb -> 'photos'), 6, 'the same one twice is one');
select is(pg_temp.page(3, 1) -> 'photos' -> 0, jsonb_build_object('id', pg_temp.photo(1, 1), 'path', pg_temp.file(1, 1), 'pile', 'coffee'), 'others see them, the first first');
select is(pg_temp.act(1, format('select public.order_page_photos(%L)', array[pg_temp.photo(1, 1), pg_temp.photo(1, 2)])), '55000 changed', 'an order has every photo');
select is(pg_temp.act(1, format('select public.order_page_photos(%L)', array[pg_temp.photo(1, 6), pg_temp.photo(1, 1), pg_temp.photo(1, 2), pg_temp.photo(1, 3), pg_temp.photo(1, 4), pg_temp.photo(1, 5)]))::jsonb -> 'photos' -> 0 ->> 'path',
  pg_temp.file(1, 6), 'a new first one');
select is(pg_temp.act(3, format('select public.remove_page_photo(%L)', pg_temp.photo(1, 6))), 'P0002 not_found', 'nobody takes off a photo of another person');
select is(pg_temp.act(1, format('select public.remove_page_photo(%L)', pg_temp.photo(1, 6)))::jsonb -> 'photos' -> 0 ->> 'path', pg_temp.file(1, 1), 'taken off, the next takes its place');
select ok((select p.removed_at is not null from private.page_photos p where p.path = pg_temp.file(1, 6)), 'and the row is kept');
select is(pg_temp.act(1, format('select public.add_page_photo(%L)', pg_temp.file(1, 6)))::jsonb -> 'photos' -> 0 ->> 'path', pg_temp.file(1, 6), 'Undo puts it back first');
select pg_temp.act(1, format('select public.remove_page_photo(%L)', pg_temp.photo(1, 6)));
update private.page_photos set removed_at = now() - interval '2 minutes' where path = pg_temp.file(1, 6);
select is(pg_temp.act(1, format('select public.add_page_photo(%L)', pg_temp.file(1, 6)))::jsonb -> 'photos' -> 2 ->> 'path', pg_temp.file(1, 6), 'later than that it goes last in its pile');

-- Prompts --------------------------------------------------------------------------------------------------
create function pg_temp.answer(n integer, k text, a text) returns text language sql as $$
  select pg_temp.act(n, format('select public.set_page_prompt(%L, %L)', k, a))
$$;
select is(pg_temp.answer(1, 'usual_order', '  Flat   white ')::jsonb -> 'prompts', '[{"key": "usual_order", "prompt": "My usual order", "answer": "Flat white"}]'::jsonb, 'one line, tidied');
select is(pg_temp.answer(1, 'my_type', 'x'), '22023 prompt', 'only from the list');
select is(pg_temp.answer(1, 'reading', '  '), '22023 answer', 'not empty');
select is(pg_temp.answer(1, 'reading', repeat('a', 81)), '22023 answer', 'nor over 80');
select is(pg_temp.answer(1, 'reading', t.a), 'CF074 contact', 'refused: ' || t.a)
  from unnest(array['Call 0300 1234567', '+92-300-123-4567 any time', '۰۳۰۰ ۱۲۳۴۵۶۷', 'https://example.com', 'www.example', 'see example.com/me']) t(a);
select is(pg_temp.answer(1, 'reading', 'So BlockedWordExample, sadly'), 'CF073 words', 'a word the team does not allow, without saying which');
select ok(pg_temp.answer(1, 'reading', 'blockedwordexamples of 1999 and 2004') like '{%', 'whole words only, and years are not a phone number');
select ok(pg_temp.answer(1, 'reading', repeat('ب', 80)) like '{%', '80 characters of Urdu fit');
select ok(pg_temp.answer(1, 'sunday', 'At the canal') like '{%', 'a third');
select is(pg_temp.answer(1, 'ask_about', 'Trains'), 'CF072 three_prompts', 'three at most');
select is(pg_temp.answer(1, 'usual_order', 'Karak')::jsonb -> 'prompts' -> 0 ->> 'answer', 'Karak', 'changed in its place');
select is(jsonb_array_length(pg_temp.act(1, $$select public.remove_page_prompt('usual_order')$$)::jsonb -> 'prompts'), 2, 'taken off');
select is(pg_temp.act(1, $$select public.remove_page_prompt('usual_order')$$), 'P0002 not_found', 'once');
select is(pg_temp.answer(1, 'usual_order', 'Karak')::jsonb -> 'prompts' -> 0 ->> 'key', 'usual_order', 'Undo puts it back in its place');
update private.page_prompt_choices set active = false where key = 'reading';
select is(jsonb_array_length(pg_temp.page(3, 1) -> 'prompts'), 3, 'an answer stays when its prompt leaves the list');
select ok(not (pg_temp.act(1, 'select public.my_page()')::jsonb -> 'choices') @> '[{"key": "reading"}]', 'which nobody can pick any more');

-- Communities, the leaderboard, the tick ----------------------------------------------------------------------
insert into public.communities (id, name, slug, kind, tag, area, often)
select pg_temp.uid(100 + n), 'Page Circle ' || n, 'page-circle-' || n, 'Book circle', 'Books', 'Page Area', 'Every Thursday' from generate_series(1, 2) n;
insert into public.community_members (community_id, user_id)
values (pg_temp.uid(101), pg_temp.uid(1)), (pg_temp.uid(102), pg_temp.uid(1)), (pg_temp.uid(101), pg_temp.uid(3));
select is(pg_temp.page(3, 1) -> 'communities', '[]'::jsonb, 'no community before they show their name');
select is(pg_temp.act(1, 'select public.my_page()')::jsonb -> 'communities' -> 0, jsonb_build_object('id', pg_temp.uid(101), 'name', 'Page Circle 1', 'kind', 'Book circle', 'shown', false), 'their own list says so');
update public.users set show_name = true where id = pg_temp.uid(1);
select is(pg_temp.page(3, 1) -> 'communities' -> 1, jsonb_build_object('id', pg_temp.uid(102), 'name', 'Page Circle 2', 'kind', 'Book circle', 'events', 0), 'then each of them');
select is(pg_temp.page(3, 1) -> 'shared', '[]'::jsonb, 'the shared line only when both show their name');
update public.users set show_name = true where id = pg_temp.uid(3);
select is(pg_temp.page(3, 1) -> 'shared', jsonb_build_array(jsonb_build_object('id', pg_temp.uid(101), 'name', 'Page Circle 1')), 'both do');
select is(pg_temp.page(1, 1) -> 'shared', '[]'::jsonb, 'never on your own page');

insert into public.season_totals (user_id, season_id, xp, reached_at)
select pg_temp.uid(n), private.season_for('Pageville', now()), xp, now() from (values (1, 120), (4, 300)) t(n, xp);
select is(pg_temp.page(n, 1) -> 'season', 'null'::jsonb, 'no XP and no rank, for others or for themselves') from unnest(array[1, 3]) n;

insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(200), 'Page Brand', 6, 'One free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
values (true, pg_temp.uid(201), pg_temp.uid(200), 'Page Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Page Area', 'Pageville', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role) values (pg_temp.uid(202), pg_temp.uid(201), 'Barista', 'barista');
insert into public.visits (user_id, cafe_id, staff_id, drinks, method, code_window, undone_at, undone_staff_id)
values (pg_temp.uid(1), pg_temp.uid(201), pg_temp.uid(202), 1, 'phone', null, null, null),
       (pg_temp.uid(1), pg_temp.uid(201), pg_temp.uid(202), 1, 'pass', 1, now(), pg_temp.uid(202));
select is((select (p ->> 'scanned') || ' ' || (p ->> 'cafe_visits') from pg_temp.page(3, 1) p), 'false 0', 'added by phone, or taken back: no tick and no visit');
insert into public.visits (user_id, cafe_id, staff_id, drinks, method, code_window)
select pg_temp.uid(1), pg_temp.uid(201), pg_temp.uid(202), 1, 'pass', k from generate_series(2, 3) k;
select is((select (p ->> 'scanned') || ' ' || (p ->> 'cafe_visits') from pg_temp.page(n, 1) p), 'false 0', 'scanned today: that shows tomorrow') from unnest(array[1, 3]) n;
update public.visits v set created_at = v.created_at - interval '1 day' * (v.code_window - 1) where v.user_id = pg_temp.uid(1) and v.code_window in (2, 3);
select is((select (p ->> 'scanned') || ' ' || (p ->> 'cafe_visits') from pg_temp.page(3, 1) p), 'true 2', 'scanned on two days');
select pg_temp.act(1, $$select public.set_home_area('Page Area')$$);
select is((select (p ->> 'area') || ', ' || (p ->> 'city') from pg_temp.page(3, 1) p), 'Page Area, Pageville', 'the neighbourhood');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(pg_temp.page(3, 1)) k),
  'activities area cafe_visits city coffee communities hangouts initials name photos picture prompts scanned season shared since state you', 'these and no more');
select ok(pg_temp.page(3, 1)::text !~ '3006000001|phone|birth|reward|punch', 'no phone number, age, card or reward');

-- Who may open it ------------------------------------------------------------------------------------------------
select is(pg_temp.act(1, $$select public.set_page_visibility('friends')$$), '22023 visibility', 'three choices');
select is(pg_temp.act(1, $$select public.set_page_visibility('hangouts')$$)::jsonb ->> 'visibility', 'hangouts', 'only people in their hangouts');
select is(pg_temp.state(2, 1), 'open', 'somebody in the same hangout opens it');
select is(pg_temp.page(3, 1), '{"state": "private", "name": "Zarmina Example Q", "initials": "ZE"}'::jsonb, 'somebody who only sees them does not');
select is(pg_temp.page(4, 1), '{"state": "unavailable"}'::jsonb, 'and somebody else does not hear that it is private');
select is(pg_temp.act(1, $$select public.set_page_visibility('private')$$)::jsonb ->> 'visibility', 'private', 'nobody');
select is(pg_temp.state(2, 1), 'private', 'nobody it is');
select is(pg_temp.state(1, 1), 'open', 'but they do');
select pg_temp.act(1, $$select public.set_page_visibility('everyone')$$);
select is(pg_temp.state(2, 1) || pg_temp.state(3, 1) || pg_temp.state(4, 1), 'openopenunavailable', 'everyone: whoever meets them');

-- A row or a name in the chat --------------------------------------------------------------------------------------
select is(private.person_tag(pg_temp.uid(3), pg_temp.uid(1)), jsonb_build_object('id', pg_temp.uid(1), 'name', 'Zarmina', 'initials', 'ZE', 'photo', pg_temp.file(1, 1)), 'the first name and the main photo');
select is(private.person_tag(pg_temp.uid(4), pg_temp.uid(1)) ->> 'photo', null, 'no photo where the page does not open');

-- People who left ---------------------------------------------------------------------------------------------------
select is(pg_temp.page(3, 88), '{"state": "left"}'::jsonb, 'nobody has this account');
select is(pg_temp.act(3, 'select public.person_page(null)')::jsonb, '{"state": "left"}'::jsonb, 'nor none');
create temp table stand_in as select private.new_stand_in() as id;
insert into private.test_ties select pg_temp.uid(3), id, 'together' from stand_in;
select is(pg_temp.act(3, format('select public.person_page(%L)', (select id from stand_in)))::jsonb, '{"state": "left"}'::jsonb, 'the empty account that holds their visits is nobody');
select is(private.person_tag(pg_temp.uid(3), pg_temp.uid(88)), null, 'and they are no row');

-- Nobody reads the tables ----------------------------------------------------------------------------------------------
select is_empty($$
  select c.relname, r.role from pg_class c, (values ('anon'), ('authenticated')) r(role)
   where c.relnamespace = 'private'::regnamespace and c.relkind = 'r'
     and c.relname in ('page_settings', 'page_photos', 'page_prompt_choices', 'page_prompts', 'meeting_terms',
       'meeting_terms_acceptances', 'people_suspensions', 'person_blocks', 'blocked_words', 'people_reports')
     and (has_table_privilege(r.role, c.oid, 'select, insert, update, delete') or not c.relrowsecurity)
$$, 'every table is closed and has row security');
select is_empty($$
  select p.proname from pg_proc p
   where p.pronamespace = 'private'::regnamespace
     and p.proname in ('may_open_page', 'blocked_between', 'person_tag', 'shown_photos', 'write_people_report', 'answer_people_reports', 'my_people_data', 'page_numbers')
     and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
$$, 'and so are the helpers');

select * from finish();
rollback;
