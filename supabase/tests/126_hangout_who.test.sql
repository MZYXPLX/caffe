-- Hangouts: who sees one, and that nobody finds out where it is before they are accepted.
-- docs/contracts/hangouts.md. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('12600000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
-- "ok" when it answered, or the refusal.
create function pg_temp.short(r text) returns text language sql immutable as $$
  select case when r like '{%' then 'ok' else coalesce(r, 'null') end
$$;
-- A team approval, as a reviewer gives it.
create function pg_temp.verify(n integer, p_woman boolean default false) returns void language sql as $$
  update private.verification_tries set state = 'replaced' where user_id = pg_temp.uid(n) and state = 'approved';
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
  values (pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', p_woman, 5, now(), p_woman, now())
$$;
-- Two cafés 5.5 km apart, far from every other one, and two more beside the first, so that its neighbourhood does not say
-- which one it is. The secret place is 1.4 km from the first.
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(900), 'Corner Brand', 6, 'One free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, city, address, status) values
  (true, pg_temp.uid(901), pg_temp.uid(900), 'Café Quiet Corner', 'Quiet Corner', extensions.st_point(10, 10, 4326)::extensions.geography, 'North Side', 'Testville', 'Shop 5, Secret Street, North Side', 'live'),
  (true, pg_temp.uid(904), pg_temp.uid(900), 'Second Room', null, extensions.st_point(9.999, 10, 4326)::extensions.geography, 'North Side', 'Testville', null, 'live'),
  (true, pg_temp.uid(905), pg_temp.uid(900), 'Third Room', null, extensions.st_point(9.998, 10, 4326)::extensions.geography, 'North Side', 'Testville', null, 'live'),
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
create function pg_temp.page(n integer, hangout uuid) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.hangout_page(%L)', hangout))::jsonb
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
-- What a hangout looks like for person n: status, their own state, the button, and whether the place is in it.
create function pg_temp.look(n integer, hangout uuid) returns text language sql as $$
  select coalesce((select concat_ws(' ', p ->> 'status', p #>> '{mine,status}', coalesce(p #>> '{button,kind}', '-'),
                     case when jsonb_typeof(p -> 'place') = 'object' then 'place' else 'no place' end)
                     from pg_temp.page(n, hangout) p where jsonb_typeof(p) = 'object'), 'nothing')
$$;
-- The state of each person's row, by number.
create function pg_temp.states(hangout uuid) returns text language sql as $$
  select coalesce(string_agg(ltrim(right(p.user_id::text, 4), '0') || ' ' || p.state, ', ' order by p.user_id), 'nobody')
    from private.hangout_people p where p.hangout_id = hangout and p.user_id is not null
$$;
-- Who is in the chat of a hangout now.
create function pg_temp.chat(hangout uuid) returns text language sql as $$
  select coalesce(string_agg(ltrim(right(m.user_id::text, 4), '0'), ' ' order by m.user_id), 'nobody')
    from private.chats c join private.chat_members m on m.chat_id = c.id where c.hangout_id = hangout and m.left_at is null and m.user_id is not null
$$;
-- The titles of person n's notices about hangouts since the last time, by title.
create table pg_temp.told_before (id bigint);
create function pg_temp.told(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  select coalesce(string_agg(x.title, ' + ' order by x.title, x.id), 'nothing') into r
    from public.notifications x where x.user_id = pg_temp.uid(n) and x.kind = 'hangout' and x.id not in (select b.id from pg_temp.told_before b);
  insert into pg_temp.told_before select x.id from public.notifications x where x.user_id = pg_temp.uid(n);
  return r;
end $$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300126' || lpad(n::text, 4, '0') from generate_series(1, 20) n;
update public.users set display_name = 'Person' || ltrim(right(id::text, 4), '0') || ' Example' where id::text like '12600000%';
insert into public.admins (user_id) values (pg_temp.uid(20));
insert into private.meeting_terms_acceptances (user_id, version, adult)
select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 20) n;

-- Who sees a hangout, and that nobody finds out where it is before they are accepted.
--   1 starts one for everybody at a secret place, 8 a women-only one at a café
--   2 accepted, 3 waiting, 4 declined, 5 removed, 6 blocked by 1, 7 a verified man, 8 and 12 verified women,
--   9 not verified, 13 hid 1, 14 suspended, 15 banned, 16 accepted and 17 blocked by 16
select pg_temp.verify(n, n in (8, 12)) from unnest(array[1, 2, 3, 4, 5, 6, 7, 8, 12, 13, 14, 15, 16, 17]) n;
select is(pg_temp.short(pg_temp.start(1)), 'ok', 'one for everybody');
select is(pg_temp.short(pg_temp.start(8, title => 'Book talk', at => now() + interval '2 days', women => true, cafe => pg_temp.uid(901))), 'ok', 'one for women');
create table pg_temp.ids as select pg_temp.h(1) as all_, pg_temp.h(8) as women;
create function pg_temp.a() returns uuid language sql as $$ select all_ from pg_temp.ids $$;
create function pg_temp.w() returns uuid language sql as $$ select women from pg_temp.ids $$;
select is(pg_temp.let_in(1, pg_temp.a(), 2, 5, 16), 'ok', 'three are let in');
select is(pg_temp.short(pg_temp.do_(3, 'ask_hangout', pg_temp.a())) || pg_temp.short(pg_temp.do_(4, 'ask_hangout', pg_temp.a())), 'okok', 'two more ask');
select is(pg_temp.short(pg_temp.answer(1, pg_temp.a(), 4, false)), 'ok', '4 is declined');
select is(pg_temp.short(pg_temp.act(1, format('select public.remove_from_hangout(%L, %L)', pg_temp.a(), pg_temp.uid(5)))), 'ok', '5 is removed');
select pg_temp.act(1, format('select public.block_person(%L)', pg_temp.uid(6)));
select pg_temp.act(13, format('select public.hide_person(%L)', pg_temp.uid(1)));
select pg_temp.act(16, format('select public.block_person(%L)', pg_temp.uid(17)));
select pg_temp.act(20, format('select public.team_suspend_person(%L, ''Rude messages'')', pg_temp.uid(14)));
select pg_temp.act(20, format('select public.team_ban_person(%L, ''Rude messages'')', pg_temp.uid(15)));

-- The one for everybody ------------------------------------------------------------------------------
select is(pg_temp.look(1, pg_temp.a()), 'coming starter - place', 'the starter');
select is(pg_temp.look(2, pg_temp.a()), 'coming going youAreGoing place', 'accepted: the place');
select is(pg_temp.look(3, pg_temp.a()), 'coming asked requestSent no place', 'waiting: no place');
select is(pg_temp.look(4, pg_temp.a()), 'coming declined - no place', 'declined: no place');
select is(pg_temp.look(5, pg_temp.a()), pg_temp.look(4, pg_temp.a()), 'removed: the same as declined, so nobody learns which');
select is(pg_temp.look(7, pg_temp.a()), 'coming none ask no place', 'anybody verified: can ask');
select is(pg_temp.look(12, pg_temp.a()), 'coming none ask no place', 'a woman too');
select is(pg_temp.look(6, pg_temp.a()), 'nothing', 'blocked by the starter: no such hangout');
select is(pg_temp.look(13, pg_temp.a()), 'nothing', 'whoever hid the starter does not see it');
select is(pg_temp.look(17, pg_temp.a()), 'nothing', 'nor somebody whom one of the people going blocked');
select is(pg_temp.look(14, pg_temp.a()), 'nothing', 'nor somebody the team suspended');
select is(pg_temp.do_(15, 'hangout_page', pg_temp.a()), 'CF100 banned', 'a banned person is refused');
select is(pg_temp.do_(0, 'hangout_page', pg_temp.a()), '42501', 'whoever is not signed in too');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(pg_temp.page(9, pg_temp.a())) k), 'area button city coming day id mine now status title until verify where', 'not verified: this and no more');
select is(pg_temp.page(9, pg_temp.a()) - array['id', 'day'], '{"title": "Board games", "area": "North Side", "city": "Testville", "status": "coming", "verify": true, "now": false, "until": null, "where": null, "coming": null, "mine": {"status": "none"}, "button": {"kind": "verify"}}', 'the neighbourhood, and the way to be verified');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(pg_temp.page(7, pg_temp.a())) k),
  'area button chat_id city coming day going guests id mine now people place places_left starter starts_at status title until verify where women_only', 'verified: this and no more');
select is((select concat_ws(' ', p ->> 'going', p ->> 'places_left', p ->> 'chat_id', p #>> '{starter,name}', p #>> '{guests,0,name}', p #>> '{guests,1,name}') from pg_temp.page(7, pg_temp.a()) p),
  '2 2 Person1 Person2 Person16', 'who starts it and who goes, by first name, and no chat');
select ok(pg_temp.page(2, pg_temp.a()) ->> 'chat_id' is not null, 'whoever goes gets the chat');
select is((select string_agg(g.value ->> 'name', ' ') from jsonb_array_elements(pg_temp.page(2, pg_temp.a()) -> 'guests') g), 'Person16', 'and who else is going');

-- What a row says about a person
update public.users set show_name = true where id = pg_temp.uid(2);
insert into public.communities (id, name, slug, kind, tag, area, often) values (pg_temp.uid(950), 'Example Readers', 'example-readers-126', 'Book circle', 'Books', 'North Side', 'Every week');
insert into public.community_members (community_id, user_id) values (pg_temp.uid(950), pg_temp.uid(2)), (pg_temp.uid(950), pg_temp.uid(16));
select is(pg_temp.page(7, pg_temp.a()) #> '{guests,0}', jsonb_build_object('id', pg_temp.uid(2), 'name', 'Person2', 'initials', 'PE', 'photo', null,
  'picture', (select t.picture_path from private.verification_tries t where t.user_id = pg_temp.uid(2) and t.state = 'approved'),
  'since', private.season_month(now()), 'communities', jsonb_build_array(jsonb_build_object('id', pg_temp.uid(950), 'name', 'Example Readers', 'kind', 'Book circle'))), 'first name, picture, since when, and the communities they show');
select is(pg_temp.page(7, pg_temp.a()) #> '{guests,1,communities}', '[]', 'nobody shows theirs without having said so');
select pg_temp.act(2, 'select public.set_page_visibility(''private'')');
select is((select concat_ws(' ', g ->> 'name', g ->> 'photo', g ->> 'picture') from (select pg_temp.page(7, pg_temp.a()) #> '{guests,0}' as g) x), 'Person2', 'a private page gives no pictures');
select pg_temp.act(2, 'select public.set_page_visibility(''everyone'')');

-- The women-only one ---------------------------------------------------------------------------------
select is(pg_temp.look(12, pg_temp.w()), 'coming none ask no place', 'a verified woman sees it');
select is((select string_agg(n || ' ' || pg_temp.look(n, pg_temp.w()), ', ' order by n) from unnest(array[1, 3, 7, 9]) n), '1 nothing, 3 nothing, 7 nothing, 9 nothing', 'nobody else does, a verified man and somebody not verified');
select is(pg_temp.do_(7, 'ask_hangout', pg_temp.w()), pg_temp.do_(7, 'ask_hangout', pg_temp.uid(999)), 'asking gives a man the same as for one that is not there');
select is(pg_temp.do_(7, 'ask_hangout', pg_temp.w()), 'P0002 not_found', 'which is this');
select is(pg_temp.act(7, format('select public.report_hangout(%L, ''Something else'')', pg_temp.w())), 'P0002 not_found', 'reporting too');
select is((select string_agg(pg_temp.do_(7, f, pg_temp.w()), ', ') from unnest(array['leave_hangout', 'withdraw_hangout_request', 'cancel_hangout', 'hangout_requests']) f),
  'P0002 not_found, P0002 not_found, P0002 not_found, P0002 not_found', 'and everything else');
-- What she says about herself is not enough.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at) values (pg_temp.uid(9), array['straight', 'left', 'right'], now(), 'waiting', true, 5, now());
select is(pg_temp.look(9, pg_temp.w()), 'nothing', 'a woman who waits for her answer does not see it yet');

-- The list ------------------------------------------------------------------------------------------
create function pg_temp.list(n integer) returns text language sql as $$
  select concat_ws(' | ', l ->> 'access',
      (select coalesce(string_agg(x.value ->> 'title', ', ' order by x.o), '-') from jsonb_array_elements(l -> 'yours') with ordinality x(value, o)),
      (select coalesce(string_agg(x.value ->> 'title', ', ' order by x.o), '-') from jsonb_array_elements(l -> 'open') with ordinality x(value, o)))
    from (select pg_temp.act(n, 'select public.my_hangouts()')::jsonb as l) t
$$;
select is(pg_temp.list(1), 'ok | Board games | -', 'their own on top, and nothing of a women-only one');
select is(pg_temp.list(2), 'ok | Board games | -', 'where they go');
select is(pg_temp.list(3), 'ok | Board games | -', 'and what they wait for');
select is(pg_temp.list(4), 'ok | - | -', 'not one they were declined from');
select is(pg_temp.list(5), 'ok | - | -', 'or removed from');
select is(pg_temp.list(6), 'ok | - | -', 'nor of somebody who blocked them');
select is(pg_temp.list(7), 'ok | - | Board games', 'a man sees one');
select is(pg_temp.list(12), 'ok | - | Board games, Book talk', 'a woman two, the soonest first');
select is(pg_temp.list(8), 'ok | Book talk | Board games', 'theirs on top, though it is later');
select is(pg_temp.list(9), 'verify | - | Board games', 'somebody not verified the first, locked');
select is((pg_temp.act(9, 'select public.my_hangouts()')::jsonb #> '{open,0}') - array['id', 'day'], pg_temp.page(9, pg_temp.a()) - array['id', 'day'], 'with nothing more than on its page');
select is(pg_temp.list(14), 'suspended | - | -', 'a suspended person none');
select is(pg_temp.act(0, 'select public.my_hangouts()'), '42501', 'signed out: refused');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(pg_temp.act(7, 'select public.my_hangouts()')::jsonb #> '{open,0}') k),
  'area button city coming day going id mine now people places_left starter starts_at status title until verify where women_only', 'a row says no more than the page');
select is((select concat_ws(' ', o ->> 'where', o ->> 'coming', o ->> 'until') from (select pg_temp.act(7, 'select public.my_hangouts()')::jsonb #> '{open,0}' as o) t), '', 'and not where it is, nor who is coming');
select is((select concat_ws(' | ', y ->> 'where', y ->> 'coming') from (select pg_temp.act(1, 'select public.my_hangouts()')::jsonb #> '{yours,0}' as y) t), 'House 77, Hidden Lane | ["Person2", "Person16"]', 'the starter''s own row says both');
select is((select concat_ws(' | ', y ->> 'where', y ->> 'coming') from (select pg_temp.act(2, 'select public.my_hangouts()')::jsonb #> '{yours,0}' as y) t), 'House 77, Hidden Lane', 'and that of who is going the place');
update private.hangouts set people = 2 where id = pg_temp.a();
select is(pg_temp.list(7), 'ok | - | -', 'a full one leaves the list');
select is(pg_temp.look(7, pg_temp.a()), 'coming none full no place', 'and says so on its page');
update private.hangouts set people = 4 where id = pg_temp.a();

-- The place, whatever they call -----------------------------------------------------------------------
-- All that person n can ask, about either hangout and everybody in it, in one text.
create function pg_temp.everything(n integer) returns text language plpgsql as $$
declare
  r text := '';
  f text;
  x uuid;
  p integer;
begin
  foreach f in array array['my_hangouts()', 'my_chats()', 'my_friends()', 'my_page()', 'my_blocked_people()', 'my_data()', 'my_verification()', 'my_settings()', 'meeting_access()'] loop
    r := concat_ws(' ', r, pg_temp.act(n, 'select public.' || f));
  end loop;
  foreach x in array array[pg_temp.a(), pg_temp.w()] loop
    foreach f in array array['hangout_page', 'hangout_requests', 'ask_hangout', 'withdraw_hangout_request', 'leave_hangout', 'cancel_hangout'] loop
      continue when n = 3 and f = 'withdraw_hangout_request';
      r := concat_ws(' ', r, pg_temp.do_(n, f, x));
    end loop;
    r := concat_ws(' ', r, pg_temp.act(n, format('select public.change_hangout(%L)', x)), pg_temp.act(n, format('select public.report_hangout(%L, ''Something else'')', x)),
      pg_temp.answer(n, x, 7, true), pg_temp.act(n, format('select public.remove_from_hangout(%L, %L)', x, pg_temp.uid(2))),
      pg_temp.act(n, format('select public.chat_page(%L)', (select c.id from private.chats c where c.hangout_id = x))));
    foreach p in array array[1, 2, 8] loop
      r := concat_ws(' ', r, pg_temp.act(n, format('select public.person_page(%L)', pg_temp.uid(p))),
        pg_temp.act(n, format('select public.report_from_hangout(%L, %L, ''Something else'')', x, pg_temp.uid(p))));
    end loop;
  end loop;
  return concat_ws(' ', r, pg_temp.act(n, 'select jsonb_agg(n)::text from public.notifications n'));
end $$;
create function pg_temp.tells(t text) returns boolean language sql immutable as $$
  select t ~* 'house 77|hidden lane|\m10\.0123\M|\m10\.0045\M|quiet corner|shop 5|secret street' or position(pg_temp.uid(901)::text in t) > 0
$$;
select ok(pg_temp.tells(pg_temp.do_(2, 'hangout_page', pg_temp.a())), 'the check finds the place where it is meant to be');
select ok(pg_temp.tells(pg_temp.do_(8, 'hangout_page', pg_temp.w())), 'the café too');
select is((select string_agg(n::text, ' ' order by n) from unnest(array[0, 3, 4, 5, 6, 7, 9, 12, 13, 14, 15, 17]) n where pg_temp.tells(pg_temp.everything(n))), null, 'nobody else gets a word of it, whatever they call');
select ok(not exists (select 1 from public.notifications n where pg_temp.tells(concat_ws(' ', n.title, n.body, n.target))), 'no notice says it, to anybody');
select ok(not exists (select 1 from private.push_outbox o where pg_temp.tells(concat_ws(' ', o.title, o.body, o.target))), 'and no push');
select ok(not exists (select 1 from private.people_reports r where pg_temp.tells(r.snapshot::text)), 'nor the copy in a report');
select ok(exists (select 1 from private.people_reports r where r.kind = 'hangout'), 'of which there are some');
select ok(not pg_temp.tells(pg_temp.act(20, 'select public.team_people_reports()')), 'so the team does not read it there either');
select is((select string_agg(pg_temp.act(n, format('select count(*) from private.%I', t)), ' ') from unnest(array[7, 2, 0]) n, unnest(array['hangouts', 'hangout_places', 'hangout_people']) t),
  '42501 42501 42501 42501 42501 42501 42501 42501 42501', 'the tables are closed to everybody');

-- Not verified any more: gone at the next look, also when nothing told the hangout.
update auth.users set banned_until = now() + interval '1 day' where id = pg_temp.uid(2);
select ok(not pg_temp.tells(pg_temp.do_(2, 'hangout_page', pg_temp.a())), 'somebody accepted who is not verified now does not get the place');
update auth.users set banned_until = null where id = pg_temp.uid(2);
select is(pg_temp.look(2, pg_temp.a()), 'coming going youAreGoing place', 'and does again');

-- Once it began -------------------------------------------------------------------------------------
-- Whoever is not verified knows the day and not the time, so nothing they read changes at the start.
update private.hangouts set starts_at = greatest(private.lahore_midnight(), now() - interval '1 minute') where id = pg_temp.a();
select is(pg_temp.look(7, pg_temp.a()), 'on none over no place', 'it began: over for a stranger');
select is(pg_temp.look(9, pg_temp.a()) || ', ' || pg_temp.list(9), 'coming none verify no place, verify | - | Board games', 'not for somebody who is not verified, until the day is over');
update private.hangouts set starts_at = private.lahore_midnight() - interval '1 second' where id = pg_temp.a();
select is(pg_temp.look(9, pg_temp.a()) || ', ' || pg_temp.list(9), 'over none over no place, verify | - | -', 'which it is now');
update private.hangouts set starts_at = now() - interval '23 hours' where id = pg_temp.a();
select is(pg_temp.look(2, pg_temp.a()), 'on going youAreGoing place', 'the place is there while it is on');
select is(pg_temp.list(2), 'ok | Board games | -', 'and it is in the list');
select is(pg_temp.look(12, pg_temp.a()), 'on none over no place', 'for others it is over');
select is((select concat_ws(' ', p ->> 'starter', p ->> 'guests') from pg_temp.page(12, pg_temp.a()) p), '[]', 'and who it was is not for them');
update private.hangouts set starts_at = now() - interval '24 hours' where id = pg_temp.a();
select is(pg_temp.look(2, pg_temp.a()), 'over going over no place', 'a day after the start the place is gone');
select is(pg_temp.look(1, pg_temp.a()), 'over starter - place', 'but for the starter');
select is(pg_temp.list(2), 'ok | - | -', 'and it leaves the list');

select * from finish();
rollback;
