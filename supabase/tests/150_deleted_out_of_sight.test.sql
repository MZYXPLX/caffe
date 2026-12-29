-- A deleted account is out of everyone's sight at once, and whole again when the team puts it back (D121):
-- chats, hangouts and the notices of others. Payments are in 151. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('15000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
-- Message k, sent by person n. Each k is used once.
create function pg_temp.send(n integer, chat uuid, k integer, words text, reply uuid default null, photo uuid default null)
returns text language sql as $$
  select pg_temp.act(n, format('select public.send_chat_message(%L, %L, %L, %L, %L)', chat, pg_temp.uid(1000 + k), words, photo, reply))
$$;
create function pg_temp.msg(k integer) returns uuid language sql as $$
  select m.id from private.chat_messages m where m.client_id = pg_temp.uid(1000 + k)
$$;
create function pg_temp.page(n integer, chat uuid) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.chat_page(%L)', chat))::jsonb
$$;
-- What person n reads in a chat, the oldest first, or the refusal.
create function pg_temp.reads(n integer, chat uuid) returns text language plpgsql as $$
declare
  r text := pg_temp.act(n, format('select public.chat_page(%L)', chat));
begin
  if r not like '{%' then return r; end if;
  return (select coalesce(string_agg(case m.value ->> 'state' when 'ok' then m.value ->> 'text' else m.value ->> 'state' end, ', '
                 order by (m.value ->> 'seq')::bigint), 'nothing') from jsonb_array_elements(r::jsonb -> 'messages') m);
end $$;
-- One message as person n gets it.
create function pg_temp.seen(n integer, chat uuid, k integer) returns jsonb language sql as $$
  select m.value from jsonb_array_elements(pg_temp.page(n, chat) -> 'messages') m where m.value ->> 'id' = pg_temp.msg(k)::text
$$;
create function pg_temp.befriend(a integer, b integer) returns void language sql as $$
  insert into private.friends (person_a, person_b)
  values (least(pg_temp.uid(a), pg_temp.uid(b)), greatest(pg_temp.uid(a), pg_temp.uid(b)))
$$;
-- The chat of two friends, made if there was none.
create function pg_temp.chat(a integer, b integer) returns uuid language plpgsql as $$
begin
  if private.friends_chat(pg_temp.uid(a), pg_temp.uid(b)) is null then
    perform pg_temp.act(a, format('select public.friend_chat(%L)', pg_temp.uid(b)));
  end if;
  return private.friends_chat(pg_temp.uid(a), pg_temp.uid(b));
end $$;

create function pg_temp.photo(n integer) returns uuid language plpgsql as $$
declare
  v jsonb := pg_temp.act(n, 'select public.start_chat_photo()')::jsonb;
begin
  perform public.finish_chat_photo((v ->> 'id')::uuid, 1200, 1600);
  return (v ->> 'id')::uuid;
end $$;
-- A team approval, as a reviewer gives it.
create function pg_temp.verify(n integer, p_woman boolean default false) returns void language sql as $$
  update private.verification_tries set state = 'replaced' where user_id = pg_temp.uid(n) and state = 'approved';
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
  values (pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', p_woman, 5, now(), p_woman, now())
$$;
-- Two cafés 5.5 km apart, far from every other one. The secret place is 1.4 km from the first.
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(900), 'Corner Brand', 6, 'One free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, city, address, status) values
  (true, pg_temp.uid(901), pg_temp.uid(900), 'Café Quiet Corner', 'Quiet Corner', extensions.st_point(10, 10, 4326)::extensions.geography, 'North Side', 'Testville', 'Shop 5, Secret Street, North Side', 'live'),
  (true, pg_temp.uid(902), pg_temp.uid(900), 'South Room', null, extensions.st_point(10, 10.05, 4326)::extensions.geography, 'South Side', 'Testville', null, 'live'),
  (true, pg_temp.uid(903), pg_temp.uid(900), 'Not Yet', null, extensions.st_point(10, 10.01, 4326)::extensions.geography, 'Nowhere', 'Testville', null, 'draft');
create function pg_temp.start(
  n integer, title text default 'Board games', at timestamptz default now() + interval '1 day', people integer default 4,
  women boolean default false, place text default 'House 77, Hidden Lane', lat double precision default 10.0123,
  lon double precision default 10.0045, cafe uuid default null
) returns text language sql as $$
  select pg_temp.act(n, format('select public.start_hangout(%L, %L, %L, %L, %L, %L, %L, %L)', title, at, people, women, cafe, place, lat, lon))
$$;
-- The hangout of person n that was not cancelled.
create function pg_temp.h(n integer) returns uuid language sql as $$
  select h.id from private.hangouts h where h.starter_id = pg_temp.uid(n) and h.cancelled_at is null
$$;
create function pg_temp.do_(n integer, what text, hangout uuid) returns text language sql as $$
  select pg_temp.act(n, format('select public.%I(%L)', what, hangout))
$$;
create function pg_temp.answer(n integer, hangout uuid, person integer, yes boolean) returns text language sql as $$
  select pg_temp.act(n, format('select public.answer_hangout_request(%L, %L, %L)', hangout, pg_temp.uid(person), yes))
$$;
-- Person n asks and the starter says yes.
create function pg_temp.let_in(starter integer, hangout uuid, variadic people integer[]) returns text language plpgsql as $$
declare
  n integer;
  r text := 'ok';
begin
  foreach n in array people loop
    if pg_temp.short(pg_temp.do_(n, 'ask_hangout', hangout)) <> 'ok' then return n || ' could not ask'; end if;
    if pg_temp.short(pg_temp.answer(starter, hangout, n, true)) <> 'ok' then return n || ' was not let in'; end if;
  end loop;
  return r;
end $$;
create function pg_temp.short(r text) returns text language sql immutable as $$
  select case when r like '{%' then 'ok' else coalesce(r, 'null') end
$$;
-- The chats and hangouts of this test, by a word.
create table private.test_ids (k text primary key, id uuid);
create function pg_temp.x(k text) returns uuid language sql as $$ select i.id from private.test_ids i where i.k = $1 $$;
-- Every notice of person n, as it reads.
create function pg_temp.notices(n integer) returns text language sql as $$
  select string_agg(x.title || ' / ' || x.body, ' + ' order by x.title, x.body, x.id) from public.notifications x where x.user_id = pg_temp.uid(n)
$$;
-- All that person n can read about their chats and hangouts, as text.
create function pg_temp.all_of(n integer) returns text language sql as $$
  select concat_ws(' ', pg_temp.act(n, 'select public.my_chats()'), pg_temp.act(n, 'select public.my_hangouts()'), pg_temp.notices(n),
    pg_temp.act(n, format('select public.chat_page(%L)', pg_temp.x('two'))), pg_temp.act(n, format('select public.chat_page(%L)', pg_temp.x('group'))),
    pg_temp.act(n, format('select public.hangout_page(%L)', pg_temp.x('hers'))), pg_temp.act(n, format('select public.hangout_page(%L)', pg_temp.x('his'))),
    pg_temp.act(n, 'select public.my_data()'))
$$;
create function pg_temp.changes(n integer, k text, since bigint) returns text language sql as $$
  select c ->> 'reload' from (select pg_temp.act(n, format('select public.chat_changes(%L, %L)', pg_temp.x(k), since))::jsonb as c) x
$$;
create function pg_temp.opens(n integer, photo_of integer) returns text language plpgsql as $$
declare
  r text;
begin
  grant usage on schema private to authenticated;
  r := pg_temp.act(n, format('select private.may_read_chat_photo(%L)::text',
    (select p.path from private.chat_photos p where p.path like pg_temp.uid(photo_of) || '/%')));
  revoke usage on schema private from authenticated;
  return r;
end $$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300150' || lpad(n::text, 4, '0') from generate_series(1, 9) n;
update public.users set display_name = 'Person' || right(id::text, 1) || ' Example' where id::text like '15000000%';
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into private.meeting_terms_acceptances (user_id, version, adult)
select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 9) n;
select pg_temp.verify(n) from generate_series(1, 9) n;

-- 1 is a friend of 2 and 3 and has a hangout with both. 2 has a hangout that 1 goes to.
select pg_temp.befriend(1, 2), pg_temp.befriend(1, 3);
insert into private.test_ids values ('two', pg_temp.chat(1, 2)), ('silent', pg_temp.chat(1, 3));
select is(pg_temp.short(pg_temp.start(1, 'Dinner, Sat 2 Jan, for my birthday')), 'ok', 'a hangout of 1');
select is(pg_temp.short(pg_temp.start(2, 'Board games')), 'ok', 'and one of 2');
insert into private.test_ids values ('hers', pg_temp.h(1)), ('his', pg_temp.h(2));
select is(pg_temp.let_in(1, pg_temp.x('hers'), 2, 3) || ' ' || pg_temp.let_in(2, pg_temp.x('his'), 1, 3), 'ok ok', 'they go');
insert into private.test_ids select 'group', c.id from private.chats c where c.hangout_id = pg_temp.x('hers');
insert into private.test_ids select 'other', c.id from private.chats c where c.hangout_id = pg_temp.x('his');
select private.tell_hangout(pg_temp.uid(3), k, h, 'A title', h.title || ', ' || private.when_text(h.starts_at) || '. The rest, as it was.', ':1')
  from private.hangouts h cross join unnest(array['hangout_moved', 'hangout_no']) k where h.id = pg_temp.x('hers');

select ok(pg_temp.send(1, pg_temp.x('two'), 1, 'The green scarf') like '{%' and pg_temp.send(1, pg_temp.x('two'), 2, '', null, pg_temp.photo(1)) like '{%'
  and pg_temp.send(2, pg_temp.x('two'), 3, 'Nice', pg_temp.msg(1)) like '{%' and pg_temp.send(1, pg_temp.x('two'), 4, 'Something rude') like '{%', 'the two write');
select ok(pg_temp.act(1, format('select public.react_to_chat_message(%L, ''heart'')', pg_temp.msg(3))) like '{%', 'and 1 reacts');
select ok(pg_temp.send(1, pg_temp.x('silent'), 5, 'Hello three') like '{%', '3 has not answered yet');
select ok(pg_temp.send(1, pg_temp.x('group'), 6, 'Bring a chair') like '{%' and pg_temp.send(2, pg_temp.x('group'), 7, 'I will', pg_temp.msg(6)) like '{%'
  and pg_temp.send(3, pg_temp.x('group'), 8, 'So will I') like '{%', 'the group writes');
select ok(pg_temp.send(1, pg_temp.x('other'), 9, 'See you there') like '{%', 'and 1 in the other one');
select ok(pg_temp.act(2, format('select public.report_chat_message(%L, ''Rude or hateful'')', pg_temp.msg(4))) like '{%', '2 reports a message');

-- As it was.
create function pg_temp.picture() returns table (what text, line jsonb) language sql as $$
  select n || ' ' || k, pg_temp.page(n, pg_temp.x(k)) -> 'messages' from unnest(array[2, 3]) n cross join unnest(array['two', 'group', 'other']) k where n = 2 or k <> 'two'
  union all select n || ' silent', pg_temp.page(n, pg_temp.x('silent')) -> 'messages' from unnest(array[3]) n
  union all select 'notice ' || x.id, jsonb_build_array(x.title, x.body, x.target, x.read_at) from public.notifications x where x.user_id in (pg_temp.uid(2), pg_temp.uid(3))
$$;
create table private.test_before as select * from pg_temp.picture();
create table private.test_revs as select c.id, c.rev from private.chats c;
create function pg_temp.rev(k text) returns bigint language sql as $$ select r.rev from private.test_revs r where r.id = pg_temp.x(k) $$;
select is(pg_temp.changes(2, 'two', pg_temp.rev('two')) || ' ' || pg_temp.opens(2, 1), 'false true', 'the phone of 2 is up to date, and opens the photo');
select ok(pg_temp.all_of(3) ~ 'birthday' and pg_temp.all_of(3) ~ 'chair' and pg_temp.all_of(2) ~ 'Person1' and pg_temp.all_of(2) ~ 'scarf', 'all of it is there to read');

-- Deleted ---------------------------------------------------------------------------------------
select private.archive_account(pg_temp.uid(1));
select is(pg_temp.reads(2, pg_temp.x('two')), 'Nice', 'one to one: 2 keeps their own words, and nothing else');
select is((select concat_ws(' ', c ->> 'state', c ->> 'person' is null, c ->> 'unread') from (select pg_temp.page(2, pg_temp.x('two')) -> 'chat' as c) x), 'closed t 0', 'closed, without a name, and nothing to read');
select is(pg_temp.seen(2, pg_temp.x('two'), 3) #>> '{reply,state}', 'unavailable', 'the answer does not quote them any more');
select is(pg_temp.seen(2, pg_temp.x('two'), 3) -> 'reactions', '[]', 'the reaction is not counted');
select is((select string_agg(c.value #>> '{last,text}', ', ') from jsonb_array_elements(pg_temp.act(2, 'select public.my_chats()')::jsonb -> 'chats') c where c.value ->> 'kind' = 'friends'), 'Nice', 'the list shows the last message that is left');
select is((select count(*) from jsonb_array_elements(pg_temp.act(3, 'select public.my_chats()')::jsonb -> 'chats') c where c.value ->> 'kind' = 'friends'), 0::bigint, 'a chat in which only they wrote is not in the list');
select is(pg_temp.opens(2, 1), 'false', 'the photo does not open');
select is(pg_temp.reads(3, pg_temp.x('group')) || ' | ' || pg_temp.reads(3, pg_temp.x('other')), 'I will, So will I | nothing', 'in a group the others keep what they wrote');
select is(pg_temp.page(3, pg_temp.x('group')) #>> '{chat,title}', 'A hangout', 'its name was theirs');
select is(pg_temp.act(3, format('select public.hangout_page(%L) ->> ''title''', pg_temp.x('hers'))) || ', ' || pg_temp.act(3, format('select public.hangout_page(%L) ->> ''title''', pg_temp.x('his'))),
  'A hangout, Board games', 'so was the title of the hangout, and not that of the other');
select is(pg_temp.changes(2, 'two', pg_temp.rev('two')) || ' ' || pg_temp.changes(3, 'group', pg_temp.rev('group')), 'true true', 'a phone that kept the old messages has to load the page again');
select is(pg_temp.changes(2, 'two', (pg_temp.page(2, pg_temp.x('two')) #>> '{chat,rev}')::bigint), 'false', 'once');
select is(pg_temp.act(2, format('select public.react_to_chat_message(%L, ''sad'')', pg_temp.msg(1))) || ', ' || pg_temp.send(2, pg_temp.x('two'), 90, 'Hello'), 'P0002 not_found, CF121 closed', 'nothing can be done with it');
select ok(pg_temp.notices(2) like '%Someone asks to join / Board games, %' and pg_temp.notices(2) like '%Someone left your hangout / Board games, %'
  and pg_temp.notices(2) like '%You are going to a hangout / %' and pg_temp.notices(2) like '%A hangout is cancelled / %', 'the notices of 2 say someone and a hangout');
select is((select string_agg(regexp_replace(x.body, ', [A-Z].*[ap]m\.', ', when.'), ' + ' order by x.source_key) from public.notifications x
  where x.user_id = pg_temp.uid(3) and split_part(x.source_key, ':', 1) in ('hangout_moved', 'hangout_no')), 'A hangout, when. The rest, as it was. + A hangout, when. The rest, as it was.', 'also where the title stands before the day');
select ok(pg_temp.all_of(n) !~ ('Person1|scarf|birthday|chair|rude|Hello three|See you there|' || pg_temp.uid(1)), 'nothing of 1 is left for ' || n) from unnest(array[2, 3]) n;
select ok(pg_temp.act(9, format('select public.team_open_chat_report(%L)', (select r.id from private.people_reports r where r.kind = 'message'))) ~ 'Something rude', 'the team still has the copy of the report');
select ok(pg_temp.act(2, format('select public.report_chat_message(%L, ''Something else'')', pg_temp.msg(1))) like '{%', 'and deleting an account is no way out of a report');
delete from private.people_reports where thing = pg_temp.msg(1)::text;

-- Put back --------------------------------------------------------------------------------------
select is(private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(1))), '[]'::jsonb, 'the team puts it back');
select is_empty('select * from private.test_before except select * from pg_temp.picture()', 'every message, photo, answer, reaction and notice is as it was');
select is((select count(*) from private.hidden_notices), 0::bigint, 'and nothing is kept twice');
select is(pg_temp.page(2, pg_temp.x('two')) #>> '{chat,person,name}' || ' ' || (pg_temp.page(2, pg_temp.x('two')) #>> '{chat,state}') || ' ' || (pg_temp.page(3, pg_temp.x('group')) #>> '{chat,title}'),
  'Person1 open Dinner, Sat 2 Jan, for my birthday', 'the name, the chat and the title');
select ok(pg_temp.notices(2) like '%Person1 left your hangout / %' and pg_temp.notices(2) like '%Dinner, Sat 2 Jan, for my birthday is cancelled / %', 'the notices of the deletion itself have their words too');
select is(pg_temp.opens(2, 1) || ' ' || pg_temp.changes(2, 'two', pg_temp.rev('two') + 1), 'true true', 'the photo opens, and a phone loads the page again');

-- Somebody else was away meanwhile ----------------------------------------------------------------
select private.archive_account(pg_temp.uid(n)) from unnest(array[2, 1]) n;
select ok(private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(2) and a.restored_at is null)) is not null, '2 comes back, 1 does not');
select ok(pg_temp.all_of(2) !~ ('Person1|scarf|birthday|chair|rude|' || pg_temp.uid(1)), 'and 2 finds nothing of 1, not in the notices that came back either');

-- Erased ----------------------------------------------------------------------------------------
select ok((select count(*) from private.hidden_notices) > 0, 'the old words wait for the 30 days');
update private.archived_accounts set erase_after = now() where user_id = pg_temp.uid(1) and restored_at is null;
select is((select private.erase_archive(a.id) from private.archived_accounts a where a.user_id = pg_temp.uid(1) and a.restored_at is null), true, 'then they go');
select is((select count(*) from private.hidden_notices), 0::bigint, 'for good');
select is(pg_temp.reads(2, pg_temp.x('two')) || ' | ' || pg_temp.reads(3, pg_temp.x('group')), 'Nice | I will, So will I', 'what others wrote is as before');
select is((select count(*) from private.chat_messages m where m.text ~ 'scarf|chair|rude|Hello three|See you'), 0::bigint, 'and what they wrote is not in the table any more');

select * from finish();
rollback;
