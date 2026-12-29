-- What organisers write (13.2 to 13.4), the community board (11.2), and both in the sample world.
-- Every name is invented.
-- One snapshot for the whole test, as in test 24: the scheduled jobs run in this database too.
begin isolation level repeatable read;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '280000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
-- The first moment of the month `back` months ago, in Lahore; and that month as "2026-12".
create function pg_temp.starts(back integer) returns timestamptz language sql as $$
  select (date_trunc('month', now() at time zone 'Asia/Karachi') - make_interval(months => back)) at time zone 'Asia/Karachi'
$$;
create function pg_temp.month(back integer) returns text language sql as $$
  select to_char(pg_temp.starts(back) at time zone 'Asia/Karachi', 'YYYY-MM')
$$;
create function pg_temp.today() returns timestamptz language sql as $$
  select date_trunc('day', clock_timestamp() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
$$;
-- The one value a query gives when person n runs it in the app (0: nobody is signed in), or the
-- refusal as "SQLSTATE detail".
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case when n = 0 then '{"role": "authenticated"}'
    else json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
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
create function pg_temp.post(n integer, community integer, words text, event integer default null) returns text language sql as $$
  select pg_temp.act(n, format('select public.post_announcement(%L, %L, %L)', pg_temp.id('a1', community), words, pg_temp.id('e1', event)))
$$;
create function pg_temp.reach(n integer, community integer) returns text language sql as $$
  select pg_temp.act(n, format('select public.announcement_reach(%L)', pg_temp.id('a1', community)))
$$;
-- The events with a message due, as "20 cancelled, 21 changed".
create function pg_temp.due(n integer, community integer) returns text language sql as $$
  select string_agg(right(e ->> 'id', 2) || ' ' || (e ->> 'what'), ', ' order by o)
    from jsonb_array_elements(pg_temp.reach(n, community)::jsonb -> 'events') with ordinality t(e, o)
$$;
create function pg_temp.edit(n integer, community integer, args text) returns text language sql as $$
  select pg_temp.act(n, format('select public.edit_community_page(%L, %s)', pg_temp.id('a1', community), args))
$$;
create function pg_temp.page(n integer, community integer) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.community_announcements(%L)', pg_temp.id('a1', community)))::jsonb
$$;
create function pg_temp.board(n integer, city text, month text default null) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.community_board(%L, %L)', city, month))::jsonb
$$;
-- "1 Name 3/1 Café" for each row: attended / events, and the cafés.
create function pg_temp.standing(b jsonb) returns text language sql as $$
  select string_agg(format('%s %s %s/%s %s', r ->> 'rank', r #>> '{community,name}', r ->> 'attended', r ->> 'events',
           (select string_agg(c, '+') from jsonb_array_elements_text(r -> 'cafes') c)), ', ' order by o)
    from jsonb_array_elements(b -> 'rows') with ordinality t(r, o)
$$;

-- Fixtures: 10 and 11 run community 1, 12 runs community 2, 13 is a member of 1, 14 of nothing.
insert into auth.users (id, phone) select pg_temp.uid(n), '9230028000' || lpad(n::text, 2, '0') from generate_series(1, 29) n;

-- Everybody here is verified, which events ask for. Tests 104 to 109 have everybody else.
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select u.id, array['straight', 'left', 'right'], now(), 'approved', true, 8, now(), now(), true from public.users u;
update public.users u set display_name = 'Person ' || n from generate_series(1, 29) n where u.id = pg_temp.uid(n);
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b1', 1), 'Host Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.id('c1', n), pg_temp.id('b1', 1), name, extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area', city, 'live'
  from (values (1, 'Host One', 'Boardton'), (2, 'Host Two', 'Boardton'), (3, 'Else One', 'Elseton')) t(n, name, city);
insert into public.cafe_staff (id, cafe_id, display_name, role) values (pg_temp.id('f1', 1), pg_temp.id('c1', 1), 'Bilal', 'barista');
insert into public.communities (id, name, slug, kind, tag, area, often)
select pg_temp.id('a1', n), name, 'board-test-' || n, 'Test circle', 'Books', 'Test Area', 'Every week'
  from (values (1, 'Alpha Readers'), (2, 'Bravo Runners'), (3, 'Carom Games'), (4, 'Delta Drafts')) t(n, name);
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a1', 1), pg_temp.uid(10), 'organiser', 'Zara Test'), (pg_temp.id('a1', 1), pg_temp.uid(11), 'co-host', 'Omar Test'),
  (pg_temp.id('a1', 2), pg_temp.uid(12), 'organiser', 'Hina Test');
insert into public.community_members (community_id, user_id)
select pg_temp.id('a1', 1), pg_temp.uid(n) from generate_series(10, 11) n union all select pg_temp.id('a1', 1), pg_temp.uid(13)
union all select pg_temp.id('a1', 2), pg_temp.uid(n) from generate_series(20, 29) n;
-- 1 to 8 are for the board, 6 is on now. 20 is cancelled, 21 has moved, 22 waits for the café, 23 is as it was.
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status)
select pg_temp.id('e1', n), pg_temp.id('a1', m), pg_temp.id('c1', c), 'Evening ' || n, now() + d * interval '1 day' - interval '10 minutes',
       now() + d * interval '1 day' + interval '2 hours', 20, status::public.event_status
  from (values (1, 1, 1, 1, 'confirmed'), (2, 2, 1, 1, 'confirmed'), (3, 3, 1, 1, 'confirmed'), (4, 3, 2, 1, 'confirmed'), (5, 3, 3, 1, 'confirmed'),
    (6, 4, 1, 0, 'confirmed'), (7, 2, 1, 1, 'confirmed'), (8, 3, 1, 1, 'confirmed'),
    (20, 1, 1, 2, 'cancelled'), (21, 1, 1, 3, 'confirmed'), (22, 1, 1, 4, 'requested'), (23, 1, 1, 5, 'confirmed')) t(n, m, c, d, status);
update public.events set walk_ins = true;
update public.events set cancelled_at = now() - interval '1 minute' where id = pg_temp.id('e1', 20);
insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, answer_by, status, answered_at)
select e.id, 'change', e.cafe_id, e.starts_at, e.ends_at, now() + interval '1 day', 'accepted', now() - interval '1 minute'
  from public.events e where e.id = pg_temp.id('e1', 21);

-- Who may --------------------------------------------------------------------------
select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('edit_community_page', 'announcement_reach', 'post_announcement', 'delete_announcement', 'community_announcements', 'community_board')
     and (has_function_privilege('anon', p.oid, 'execute') or not has_function_privilege('authenticated', p.oid, 'execute'))
$$, 'only signed-in people can call any of it');
select is(pg_temp.post(0, 1, 'Hello'), '42501 signed_out', 'nobody posts signed out');
select is(pg_temp.post(13, 1, 'Hello'), '42501 not_organiser', 'a member cannot post');
select is(pg_temp.post(12, 1, 'Hello'), '42501 not_organiser', 'nor can the organiser of another community');
select is(pg_temp.post(10, 9, 'Hello'), 'P0002 not_found', 'there is no such community');
select is(pg_temp.reach(13, 1), '42501 not_organiser', 'a member cannot read who a post reaches');
select is(pg_temp.edit(13, 1, 'null, ''Mine now'''), '42501 not_organiser', 'a member cannot edit the page');
select is(pg_temp.edit(12, 1, 'null, ''Mine now'''), '42501 not_organiser', 'nor can the organiser of another community');
select is(pg_temp.edit(0, 1, 'null, ''Mine now'''), '42501 signed_out', 'nor anyone signed out');
select is(pg_temp.act(10, 'insert into public.announcements (community_id, author_id, text) values (' || quote_literal(pg_temp.id('a1', 1)) || ', ' || quote_literal(pg_temp.uid(10)) || ', ''Straight in'') returning 1'),
  '42501', 'an organiser cannot write the table itself');
select is(pg_temp.act(10, 'update public.communities set about = ''Straight in'' where id = ' || quote_literal(pg_temp.id('a1', 1)) || ' returning 1'), null,
  'nor the community''s row');

-- The page (13.2) --------------------------------------------------------------------
select is(pg_temp.edit(10, 1, 'E'' Reading circle\n'', ''We read.'', ''https://chat.whatsapp.com/AbCdEf123456'''),
  '{"kind": "Reading circle", "about": "We read.", "whatsapp": "https://chat.whatsapp.com/AbCdEf123456"}', 'an organiser edits what the community is, About and the link');
select is(pg_temp.edit(11, 1, 'p_about => ''We read together.''')::jsonb,
  '{"kind": "Reading circle", "about": "We read together.", "whatsapp": "https://chat.whatsapp.com/AbCdEf123456"}', 'a co-host changes one part and the rest stays');
select is(pg_temp.edit(10, 1, 'p_about => repeat(''é'', 400)')::jsonb ->> 'about', repeat('é', 400), 'About has room for 400 characters');
select is(pg_temp.edit(10, 1, 'p_about => repeat(''a'', 401)'), '22023 about', 'and no more');
select is(pg_temp.edit(10, 1, 'p_kind => '' '''), '22023 kind', 'a community is something');
select is(pg_temp.edit(10, 1, 'p_kind => repeat(''a'', 41)'), '22023 kind', 'in up to 40 characters');
select is(pg_temp.edit(10, 1, 'p_whatsapp => ''https://example.com/AbCdEf123456'''), '22023 whatsapp', 'the link is a WhatsApp group link');
select is(pg_temp.edit(10, 1, 'p_about => '''', p_whatsapp => ''''')::jsonb, '{"kind": "Reading circle", "about": "", "whatsapp": null}', 'About and the link can be taken away');
select is((select jsonb_build_array(name, kind, area, often, about, whatsapp) from public.communities where id = pg_temp.id('a1', 1)),
  '["Alpha Readers", "Reading circle", "Test Area", "Every week", "", null]', 'the name and the rest are as they were');

-- Announcements (13.3, 13.4) -----------------------------------------------------------
select is(pg_temp.reach(10, 1)::jsonb - 'events', '{"members": 3, "followers": 0, "next_at": null}', 'a post reaches the members and can go out now');
select is(pg_temp.due(10, 1), '20 cancelled, 21 changed', 'a cancelled event and one that moved each have a message due');
select is(pg_temp.reach(12, 2)::jsonb -> 'events', '[]', 'and only to the community they are of');
select is(pg_temp.post(10, 1, E' \n '), '22023 length', 'an announcement says something');
select is(pg_temp.post(10, 1, repeat('a', 301)), '22023 length', 'in up to 300 characters');
select is(pg_temp.post(10, 1, 'Hello', 2), '22023 event', 'the event is the community''s own');
select is(pg_temp.post(10, 1, 'Hello', 22), '22023 event', 'and one that people can see');

select is(pg_temp.post(10, 1, 'Tuesday is off, sorry', 20)::jsonb - 'id' - 'warnings', '{"members": 3, "followers": 0}', 'a message about a cancelled event goes out');
select is(pg_temp.reach(10, 1)::jsonb ->> 'next_at', null, 'and is not the day''s announcement');
select is(pg_temp.due(10, 1), '21 changed', 'the one it was about has none left');
create temp table first_post as select (pg_temp.post(10, 1, repeat('é', 300), 23)::jsonb ->> 'id')::uuid as id;
select ok((select id is not null from first_post), 'the day''s announcement has room for 300 characters');
select is((pg_temp.reach(11, 1)::jsonb ->> 'next_at')::timestamptz, pg_temp.today() + interval '1 day', 'the next one can go out at midnight in Pakistan');
select is(pg_temp.due(11, 1), '21 changed', 'but the message about the event that moved is still due');
select is((pg_temp.post(10, 1, repeat('é', 300), 23)::jsonb ->> 'id')::uuid, (select id from first_post), 'the same post again is the first');
select is(pg_temp.post(11, 1, 'One more'), 'CF040 one_a_day', 'a co-host cannot post a second');
select is(pg_temp.post(10, 1, 'One more', 23), 'CF040 one_a_day', 'nor can anyone about an event that did not change');
select is(pg_temp.post(11, 1, 'Again about Tuesday', 20), 'CF040 one_a_day', 'nor a second time about the same cancelled event');
select is(pg_temp.post(11, 1, 'Wednesday starts later', 21)::jsonb - 'id' - 'warnings', '{"members": 3, "followers": 0}', 'but one about an event that moved goes out');
select is(pg_temp.due(11, 1), null, 'after which nothing is due');
select is(pg_temp.post(11, 1, 'And again', 21), 'CF040 one_a_day', 'nor can a second one about it go out');
select is(pg_temp.post(12, 2, 'Hello from the other one')::jsonb - 'id' - 'warnings', '{"members": 10, "followers": 0}', 'each community has its own day');
select is((select count(*) from public.announcements where community_id = pg_temp.id('a1', 1)), 3::bigint, 'three posts in all');

select is((select jsonb_agg(p - 'id' - 'at' - 'verify' order by o) from jsonb_array_elements(pg_temp.page(14, 1)) with ordinality t(p, o)), jsonb_build_array(
  jsonb_build_object('author', 'Omar Test', 'role', 'co-host', 'text', 'Wednesday starts later', 'event_id', pg_temp.id('e1', 21)),
  jsonb_build_object('author', 'Zara Test', 'role', 'organiser', 'text', repeat('é', 300), 'event_id', pg_temp.id('e1', 23)),
  jsonb_build_object('author', 'Zara Test', 'role', 'organiser', 'text', 'Tuesday is off, sorry', 'event_id', pg_temp.id('e1', 20))),
  'everyone signed in reads them on the page, newest first');
select is(pg_temp.act(0, 'select public.community_announcements(gen_random_uuid())'), '42501 signed_out', 'and nobody signed out');
select is(pg_temp.act(14, 'select count(*) from public.announcements'), '0', 'the table itself shows nothing');

create function pg_temp.remove(n integer) returns text language sql as $$
  select pg_temp.act(n, format('select public.delete_announcement(%L)', (select id from first_post)))
$$;
select is(pg_temp.remove(13), '42501 not_organiser', 'a member cannot delete one');
select is(pg_temp.remove(12), '42501 not_organiser', 'nor the organiser of another community');
select is(pg_temp.remove(11), 'true', 'a co-host can');
select is(jsonb_array_length(pg_temp.page(13, 1)), 2, 'and it is off the page');
select is(pg_temp.remove(10), 'P0002 not_found', 'once');
select is(pg_temp.post(10, 1, 'Instead of that one'), 'CF040 one_a_day', 'it was still the day''s announcement');

update public.announcements set created_at = pg_temp.today() where id = (select id from first_post);
select is(pg_temp.post(10, 1, 'Instead of that one'), 'CF040 one_a_day', 'the day begins at midnight in Pakistan');
update public.announcements set created_at = pg_temp.today() - interval '1 second' where id = (select id from first_post);
select is(pg_temp.post(10, 1, 'A new day')::jsonb - 'id' - 'warnings', '{"members": 3, "followers": 0}', 'and a new day has its own');

-- A new change, a cancelled request nobody saw, and an event that would be over.
update public.event_requests set answered_at = clock_timestamp() where event_id = pg_temp.id('e1', 21);
update public.events set status = 'cancelled', withdrawn = true, cancelled_at = now() where id = pg_temp.id('e1', 22);
select is(pg_temp.due(10, 1), '21 changed', 'an event that moves again has a message due again, one nobody saw has none');
update public.events set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' where id = pg_temp.id('e1', 21);
select is(pg_temp.due(10, 1), null, 'and none once it would have ended');

-- The board (11.2) -----------------------------------------------------------------------
create function pg_temp.came(event integer, person integer, at timestamptz) returns void language sql as $$
  with v as (
    insert into public.visits (user_id, cafe_id, staff_id, drinks, method, code_window, event_id, created_at)
    select pg_temp.uid(person), e.cafe_id, pg_temp.id('f1', 1), 0, 'pass', private.code_window(at), e.id, at
      from public.events e where e.id = pg_temp.id('e1', event)
    returning id, user_id, event_id, created_at
  )
  insert into public.event_attendance (visit_id, user_id, event_id, created_at) select * from v
$$;
select is(pg_temp.act(0, 'select public.community_board(''Boardton'')'), '42501', 'nobody reads the board signed out');
select is(pg_temp.act(14, 'select public.community_board(''Boardton'', ''December'')'), '22023', 'a month is written YYYY-MM');
select is(pg_temp.board(14, 'Boardton') - 'starts_at' - 'ends_at',
  jsonb_build_object('season', pg_temp.month(0), 'city', 'Boardton', 'closed', false, 'rows', '[]'::jsonb), 'a month nobody was scanned in has an empty board');
select is(pg_temp.board(14, 'Boardton', pg_temp.month(1)), null, 'a month before that has none');
select is(pg_temp.board(14, 'Nowhere'), null, 'nor has a city without cafés');

-- This month 1 and 2 reach three people, 1 first; 3 reaches two over two events, and one in another city.
select pg_temp.came(e, p, pg_temp.starts(0) + m * interval '1 minute')
  from (values (1, 1, 0), (1, 2, 1), (1, 3, 30), (2, 4, 5), (2, 5, 6), (2, 6, 40), (3, 8, 10), (4, 9, 50), (5, 14, 20)) t(e, p, m);
-- Last month, to its last second.
select pg_temp.came(e, p, at) from (values (7, 4, pg_temp.starts(1)), (7, 5, pg_temp.starts(1) + interval '1 day'),
  (8, 8, pg_temp.starts(0) - interval '1 second')) t(e, p, at);

select is(pg_temp.standing(pg_temp.board(13, 'Boardton')),
  '1 Alpha Readers 3/1 Host One, 2 Bravo Runners 3/1 Host One, 3 Carom Games 2/2 Host One+Host Two',
  'most people scanned first, never most members; a tie goes to who got there first');
select is(pg_temp.standing(pg_temp.board(13, 'Elseton')), '1 Carom Games 1/1 Else One', 'city by city');
select is((select jsonb_agg(r - 'cafes' - 'events' - 'attended' order by o) from jsonb_array_elements(pg_temp.board(13, 'Boardton') -> 'rows') with ordinality t(r, o) where o < 3),
  jsonb_build_array(
    jsonb_build_object('rank', 1, 'community', jsonb_build_object('id', pg_temp.id('a1', 1), 'name', 'Alpha Readers', 'kind', 'Reading circle'), 'yours', true),
    jsonb_build_object('rank', 2, 'community', jsonb_build_object('id', pg_temp.id('a1', 2), 'name', 'Bravo Runners', 'kind', 'Test circle'), 'yours', false)),
  'a row has what the list needs, and says which is yours');

-- A scan and its undo, at the counter.
insert into public.devices (id, user_id, platform) values (pg_temp.id('d1', 7), pg_temp.uid(7), 'android');
insert into private.device_secrets (device_id, totp_secret) values (pg_temp.id('d1', 7), extensions.gen_random_bytes(20));
insert into public.counter_devices (id, cafe_id) values (pg_temp.id('d2', 1), pg_temp.id('c1', 1));
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
values (private.secret_digest('tok-28'), pg_temp.id('d2', 1), pg_temp.id('c1', 1), pg_temp.id('f1', 1), now(), now() + interval '12 hours');
create function pg_temp.scan(step integer) returns jsonb language sql as $$
  select public.staff_record_visit('tok-28', 'caffe1:' || s.device_id || ':' || private.totp_code(s.totp_secret, private.code_window(now()) + step), 0, pg_temp.id('e1', 6))
    from private.device_secrets s where s.device_id = pg_temp.id('d1', 7)
$$;
create temp table scanned as select pg_temp.scan(0) as r;
select is(pg_temp.board(7, 'Boardton') #>> '{rows,3,community,name}', 'Delta Drafts', 'a scan puts its community on the board');
select pg_temp.scan(0);
select is(pg_temp.board(7, 'Boardton') #>> '{rows,3,attended}', '1', 'the same scan again counts once');
select is((select public.staff_undo_visit('tok-28', (r ->> 'visit_id')::uuid) ->> 'status' from scanned), 'undone', 'the barista takes it back');
select is(jsonb_array_length(pg_temp.board(7, 'Boardton') -> 'rows'), 3, 'and it is off the board');
delete from public.event_attendance where event_id = pg_temp.id('e1', 1) and user_id = pg_temp.uid(3);
select is(pg_temp.standing(pg_temp.board(13, 'Boardton')),
  '1 Bravo Runners 3/1 Host One, 2 Alpha Readers 2/1 Host One, 3 Carom Games 2/2 Host One+Host Two', 'without its last one, 1 dates from the one before');

-- Closing the month.
select isnt(private.season_for('Boardton', pg_temp.starts(1)), null, 'last month has a season');
create temp table running as select pg_temp.board(13, 'Boardton', pg_temp.month(1)) as b;
select is(pg_temp.standing(b), '1 Bravo Runners 2/1 Host One, 2 Carom Games 1/1 Host One', 'last month''s board, to its last second') from running;
select is((select count(*) from public.community_season_results r join public.seasons s on s.id = r.season_id where s.city = 'Boardton'), 0::bigint, 'nothing is frozen while it is open');
select private.close_seasons(pg_temp.starts(0) + interval '1 hour');
select is(pg_temp.board(13, 'Boardton', pg_temp.month(1)), b || '{"closed": true}', 'closing freezes it as it was') from running;
select is_empty($$
  select s.id from public.seasons s
   where s.closed_at is not null and (select coalesce(sum(r.attended), 0) from public.community_season_results r where r.season_id = s.id) <>
     (select count(*) from public.event_attendance a join public.visits v on v.id = a.visit_id join public.cafes c on c.id = v.cafe_id
       where c.city = s.city and a.created_at >= s.starts_at and a.created_at < s.ends_at)
$$, 'the totals are the attendances');
delete from public.event_attendance where event_id = pg_temp.id('e1', 7) and user_id = pg_temp.uid(4);
select private.close_seasons(pg_temp.starts(0) + interval '2 hours');
select is(pg_temp.board(13, 'Boardton', pg_temp.month(1)), b || '{"closed": true}', 'and nothing moves it after that') from running;
select is(pg_temp.act(14, 'select count(*) from public.community_season_results'), '0', 'the table itself shows nothing');
update public.seasons set closed_at = null, people = null, top_xp = null where city = 'Boardton' and starts_at = pg_temp.starts(1);
select is(pg_temp.standing(pg_temp.board(13, 'Boardton', pg_temp.month(1))), '1 Bravo Runners 1/1 Host One, 2 Carom Games 1/1 Host One', 'opened again it is counted again');

-- The sample world --------------------------------------------------------------------------
-- The seed's months were closed above too; the loader closes them itself.
delete from public.season_results;
update public.seasons set closed_at = null, people = null, top_xp = null where closed_at is not null;
create function pg_temp.snap() returns table (tbl text, line jsonb) language plpgsql as $$
declare
  t record;
begin
  for t in
    select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'r' and (n.nspname in ('public', 'private') or (n.nspname, c.relname) = ('auth', 'users'))
  loop
    return query execute format('select %L::text, to_jsonb(x) - %L::text from %I.%I x', t.nspname || '.' || t.relname,
      case when t.relname in ('punch_ledger', 'xp_ledger') then 'id' when t.relname = 'staff_pins' then 'pin_hash' else '' end,
      t.nspname, t.relname);
  end loop;
end $$;
create function pg_temp.sample(p_kind text) returns setof uuid language sql as $$ select id from private.sample_rows where kind = p_kind $$;
create temp view wrong_totals as
  select 1 as wrong
    from (select user_id, season_id, xp::bigint, reached_at from public.season_totals where user_id in (select pg_temp.sample('user'))) t
    full join (select user_id, season_id, sum(delta) as xp, max(created_at) as reached_at from public.xp_ledger
                where user_id in (select pg_temp.sample('user')) group by 1, 2) l using (user_id, season_id, xp, reached_at)
   where t.user_id is null or l.user_id is null;

select throws_ok(f, '42501', 'this database is not marked as a test database', f || ' refuses without the mark')
  from unnest(array['select private.sample_announcements()', 'select private.sample_community_board()']) f;
insert into private.test_database default values;
select throws_ok(f, '55000', 'the sample world is not loaded', f || ' refuses before the world is loaded')
  from unnest(array['select private.sample_announcements()', 'select private.sample_community_board()']) f;

select private.refresh_cafe_scores();
create temp table before as select * from pg_temp.snap();
create temp table loaded as select private.sample_load((
    select jsonb_agg(jsonb_build_object('osm_type', 'node', 'osm_id', n, 'name', 'Test Room ' || n, 'lat', 31.40 + n * 0.005, 'lon', 74.25 + n * 0.005,
      'area', case when n <= 7 then 'Gulberg' else 'DHA' end)) from generate_series(1, 14) n),
  '[{"name": "Dog Ear Readers", "kind": "book club"}, {"name": "Slow Mile Crew", "kind": "run club"}, {"name": "Table Eight", "kind": "social meetup"},
    {"name": "Second Draft", "kind": "writing group"}, {"name": "Rook and Pawn", "kind": "board games"}]') as made;
create temp table made as select private.sample_announcements() as posts, private.sample_community_board() as board;
select diag('posts: ' || posts || ', board: ' || board::text) from made;
create temp table after as select * from pg_temp.snap();

create temp view posts as select a.* from public.announcements a where a.community_id in (select pg_temp.sample('community'));
select ok((select count(*) >= 4 and count(distinct community_id) >= 4 from posts), 'the sample communities have announcements');
select is_empty($$ select community_id from posts group by community_id having count(*) > 2 $$, 'one or two each');
select is_empty($$ select id from posts where created_at >= pg_temp.today() or created_at < now() - interval '15 days' $$, 'from the last two weeks, with today''s still free');
select is_empty($$ select p.id from posts p left join public.community_roles r on r.community_id = p.community_id and r.user_id = p.author_id
  where r.user_id is null or p.created_at <= r.created_at $$, 'by someone who runs it');
select ok((select count(*) > 0 from posts p join public.events e on e.id = p.event_id and e.community_id = p.community_id and e.starts_at > now()), 'some about the next event');

select set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(14), 'role', 'authenticated')::text, true);
select ok((select jsonb_array_length(public.community_board('Lahore', pg_temp.month(1)) -> 'rows') >= 4), 'last month''s board has communities on it');
select ok((select jsonb_array_length(public.community_board('Lahore') -> 'rows') >= 4), 'and so has this month''s')
 where extract(day from now() at time zone 'Asia/Karachi') >= 10;
select is(public.community_board('Lahore', pg_temp.month(1)) -> 'closed', 'true', 'last month is closed');
select is_empty($$
  select s.id from public.seasons s
   where s.city = 'Lahore' and s.closed_at is not null and (select coalesce(sum(r.attended), 0) from public.community_season_results r where r.season_id = s.id) <>
     (select count(*) from public.event_attendance a join public.visits v on v.id = a.visit_id join public.cafes c on c.id = v.cafe_id
       where c.city = s.city and a.created_at >= s.starts_at and a.created_at < s.ends_at)
$$, 'its totals are the attendances');
select is_empty($$
  select a.visit_id from public.event_attendance a join public.visits v on v.id = a.visit_id join public.events e on e.id = a.event_id
    left join public.event_rsvps r on r.event_id = a.event_id and r.user_id = a.user_id and r.status = 'going'
   where a.user_id in (select pg_temp.sample('user')) and (r.user_id is null or r.created_at >= e.starts_at or v.cafe_id <> e.cafe_id or v.event_id <> e.id
      or v.created_at > now() or v.created_at not between e.starts_at - interval '30 minutes' and e.ends_at)
$$, 'each attendance is a visit by someone going, at the host café, inside the event''s window');
select is_empty('select e.id from public.events e where public.going_count(e) > e.capacity', 'nobody is over capacity');
select is_empty('select * from wrong_totals', 'every XP total still equals its ledger, and dates from its last XP');
select is_empty($$
  select 1 from (select user_id, season_id, xp from public.season_results where user_id in (select pg_temp.sample('user'))) r
    full join (select t.user_id, t.season_id, t.xp from public.season_totals t join public.seasons s on s.id = t.season_id
                where s.closed_at is not null and t.xp > 0 and t.user_id in (select pg_temp.sample('user'))) t using (user_id, season_id, xp)
   where r.user_id is null or t.user_id is null
$$, 'and the people''s results of closed months follow');

select is(private.sample_announcements(), 0, 'a second call adds no announcement');
select is(private.sample_community_board(), '{"events": 0, "attended": 0}', 'and no event');
select is_empty('(select * from after except all select * from pg_temp.snap()) union all (select * from pg_temp.snap() except all select * from after)', 'and changes nothing');
select is(private.sample_unload(), '{"kept": {}}', 'unload keeps nothing');
select is_empty('(select * from before except all select * from pg_temp.snap()) union all (select * from pg_temp.snap() except all select * from before)',
  'after unload every table is exactly as before');

select * from finish();
rollback;
