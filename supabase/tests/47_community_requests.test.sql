-- Asking for a community (12.17 to 12.21): what is refused, one at a time, withdrawing without
-- deleting, the team's answer, what the sender is told, and the export.
begin;
create extension if not exists pgtap with schema extensions;
select plan(57);

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('47000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
-- "code word" of the refusal, or 'none' when the call went through.
create function pg_temp.refusal(p_sql text) returns text language plpgsql as $$
declare v_code text; v_detail text;
begin
  execute p_sql;
  return 'none';
exception when others then
  get stacked diagnostics v_code = returned_sqlstate, v_detail = pg_exception_detail;
  return btrim(v_code || ' ' || coalesce(v_detail, ''));
end $$;
-- Sends as the person signed in, with everything right but what is given.
create function pg_temp.send(
  p_name text default 'Test Chess Nights', p_kind text default 'Games', p_about text default 'Chess for all.',
  p_link text default 'instagram.com/example', p_people text default '10 to 30', p_often text default 'Every week'
) returns text language sql volatile as $$
  select pg_temp.refusal(format('select public.submit_community_request(%L, %L, %L, %L, %L, %L)',
    p_name, p_kind, p_about, p_link, p_people, p_often))
$$;
create function pg_temp.mine() returns jsonb language sql stable as $$ select public.my_community_request() $$;
-- The id of the request with this name that waits, as the team's queue gives it.
create function pg_temp.waiting(p_name text) returns uuid language sql stable as $$
  select (x ->> 'id')::uuid from jsonb_array_elements(public.team_community_requests() -> 'waiting') x
   where x ->> 'name' = p_name
$$;
create function pg_temp.approve(p_id uuid, p_slug text) returns text language sql volatile as $$
  select pg_temp.refusal(format(
    'select public.team_approve_community_request(%L, %L, %L, %L, %L, %L, %L, %L, %L)',
    p_id, p_slug, 'Chess nights', 'Games', 'Test Area', 'Every week', 'Chess for all.', '', 'Asad K'))
$$;

-- Fixtures, all invented. Person 9 is on the team, person 8 already runs a community.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230047000' || lpad(n::text, 2, '0') from generate_series(1, 9) n;
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.uid(100), 'Test Request Circle', 'test-request-circle', 'Book circle', 'Books', 'Test Area', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name)
values (pg_temp.uid(100), pg_temp.uid(8), 'co-host', 'Person Eight');

-- Who may call what ---------------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.submit_community_request(text,text,text,text,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.my_community_request()', 'execute')
  and not has_function_privilege('anon', 'public.withdraw_community_request()', 'execute')
  and not has_function_privilege('anon', 'public.team_community_requests()', 'execute'), 'signed out: nothing');
select ok(not has_table_privilege('authenticated', 'private.community_requests', 'select')
  and not has_table_privilege('authenticated', 'private.community_requests', 'insert'), 'the app never reaches the table');
select pg_temp.login(1);
select is(pg_temp.refusal('select public.team_community_requests()'), '42501', 'a customer does not see the queue');
select is(pg_temp.approve(pg_temp.uid(1), 'mine-only'), '42501', 'nor approve');
select is(pg_temp.refusal(format('select public.team_decline_community_request(%L, %L)', pg_temp.uid(1), 'No')),
  '42501', 'nor decline');

-- Refusals ------------------------------------------------------------------------------------------
select is(pg_temp.mine(), null, 'nothing sent: null');
select is(pg_temp.send(p_name => ' TEST  requestcircle '), 'CF060 name_taken', 'a listed name, whatever its capitals and spaces');
select is(pg_temp.send(p_link => 'https://example.com/chess'), 'CF061 bad_link', 'a link elsewhere');
select is(pg_temp.send(p_link => 'https://example.com/instagram.com/chess'), 'CF061 bad_link', 'one that only mentions Instagram');
select is(pg_temp.send(p_link => 'https://instagram.com.example.com/chess'), 'CF061 bad_link', 'one that looks like it');
select is(pg_temp.send(p_link => 'instagram.com'), 'CF061 bad_link', 'Instagram, but nobody there');
select is(pg_temp.send(p_link => 'https://wa.me/923004700001'), 'CF061 bad_link', 'a WhatsApp number is not a group');
select is(pg_temp.send(p_link => ' '), 'CF061 bad_link', 'no link');
select is(pg_temp.send(p_link => null), 'CF061 bad_link', 'nor null');
select is(pg_temp.send(p_name => '  '), '22023 name', 'no name');
select is(pg_temp.send(p_name => repeat('n', 61)), '22023 name', 'a name over 60');
select is(pg_temp.send(p_kind => 'Drawing'), '22023 kind', 'a kind Discover does not have');
select is(pg_temp.send(p_kind => null), '22023 kind', 'no kind');
select is(pg_temp.send(p_about => ''), '22023 about', 'no About');
select is(pg_temp.send(p_about => repeat('a', 401)), '22023 about', 'an About over 400');
select is(pg_temp.send(p_people => repeat('p', 41)), '22023 people', 'people over 40');
select is(pg_temp.send(p_often => ''), '22023 often', 'no often');
select is(pg_temp.mine(), null, 'a refusal keeps nothing');

-- Sent ----------------------------------------------------------------------------------------------
select is(pg_temp.send(p_name => ' Test  Chess Nights ', p_link => 'https://www.Instagram.com/example/?x=1'), 'none', 'sent');
select is(pg_temp.mine() - 'id' - 'sent_at' - 'answer_by',
  '{"status": "waiting", "name": "Test Chess Nights", "kind": "Games", "about": "Chess for all.",
    "link": "instagram.com/example", "people": "10 to 30", "often": "Every week", "answered_at": null,
    "reason": null, "can_send_again": false, "community_id": null}'::jsonb, 'what comes back');
select is((pg_temp.mine() ->> 'answer_by')::timestamptz, now() + interval '7 days', 'answered within 7 days');
select is(pg_temp.send(p_name => 'Another'), 'CF062 already_waiting', 'one at a time');
select pg_temp.login(8);
select is(pg_temp.send(p_name => 'Second One'), 'CF063 already_organiser', 'who runs one asks the team for a second');

-- Withdrawn, and sent again at once ------------------------------------------------------------------
select pg_temp.login(1);
select lives_ok('select public.withdraw_community_request()', 'withdrawn');
select is(pg_temp.mine(), null, 'a withdrawn one does not show');
select lives_ok('select public.withdraw_community_request()', 'withdrawing nothing does nothing');
select is(pg_temp.send(p_link => 'https://chat.whatsapp.com/AbCdEfGhIjKlMn?mode=x'), 'none', 'sent again at once');
select is(pg_temp.mine() ->> 'link', 'chat.whatsapp.com/AbCdEfGhIjKlMn', 'with a WhatsApp group');
reset role;
select is((select string_agg(q.status, ' ' order by q.status) from private.community_requests q where q.user_id = pg_temp.uid(1)),
  'waiting withdrawn', 'the withdrawn one is kept');

-- The queue -----------------------------------------------------------------------------------------
select pg_temp.login(2);
select is(pg_temp.send(), 'none', 'a name somebody else waits with is no refusal');
select pg_temp.login(3);
select is(pg_temp.send(p_name => 'Test Late Runs', p_kind => 'Running'), 'none', 'a third person');
reset role;
update private.community_requests q set sent_at = now() - interval '8 days' where q.user_id = pg_temp.uid(3);
update private.community_requests q set sent_at = now() - interval '1 day' where q.user_id = pg_temp.uid(2);
select pg_temp.login(9);
select is((select string_agg((x ->> 'name') || ' ' || (x ->> 'overdue'), ', ')
             from jsonb_array_elements(public.team_community_requests() -> 'waiting') x
            where x ->> 'name' like 'Test %'),
  'Test Late Runs true, Test Chess Nights false, Test Chess Nights false', 'the oldest first, late ones marked');

-- Declined ------------------------------------------------------------------------------------------
select is(pg_temp.refusal(format('select public.team_decline_community_request(%L, %L)', pg_temp.waiting('Test Late Runs'), ' ')),
  '22023 reason', 'a reason is needed');
select is(pg_temp.refusal(format('select public.team_decline_community_request(%L, %L)', pg_temp.waiting('Test Late Runs'), repeat('r', 301))),
  '22023 reason', 'of up to 300');
create temp table late as select pg_temp.waiting('Test Late Runs') as id;
grant select on late to authenticated;
select lives_ok($$ select public.team_decline_community_request(id, 'The link does not open.') from late $$, 'declined');
select is(pg_temp.refusal($$ select public.team_decline_community_request(id, 'Again') from late $$),
  '55000 not_waiting', 'answered once');
select pg_temp.login(3);
select is(pg_temp.mine() ->> 'status' || ' ' || (pg_temp.mine() ->> 'reason') || ' ' || (pg_temp.mine() ->> 'can_send_again'),
  'declined The link does not open. true', 'the sender reads why, and can send again');
select is((select n.kind || '|' || n.title || '|' || n.body || '|' || n.target::text from public.notifications n),
  'community|Test Late Runs was not approved|The link does not open.|{"screen": "communityRequest"}', 'and is told');
select is(pg_temp.send(p_name => 'Test Late Runs', p_kind => 'Running'), 'none', 'sent again');
select pg_temp.login(9);
select lives_ok(format('select public.team_decline_community_request(%L, %L, true)', pg_temp.waiting('Test Late Runs'), 'Against the rules.'),
  'declined for breaking the rules');
select pg_temp.login(3);
select is(pg_temp.mine() ->> 'can_send_again', 'false', 'no sending again');
select is(pg_temp.send(), 'CF064 not_allowed', 'which the server holds to');

-- Approved ------------------------------------------------------------------------------------------
-- Person 2 has become an organiser since they sent it.
reset role;
insert into public.community_roles (community_id, user_id, display_name) values (pg_temp.uid(100), pg_temp.uid(2), 'Person Two');
create temp table two as
  select q.user_id, q.id from private.community_requests q where q.status = 'waiting' and q.name = 'Test Chess Nights';
grant select on two to authenticated;
select pg_temp.login(9);
select is((select x -> 'runs' from jsonb_array_elements(public.team_community_requests() -> 'waiting') x
            where x ->> 'id' = (select id::text from two where user_id = pg_temp.uid(2))),
  '["Test Request Circle"]'::jsonb, 'the queue says what the sender runs by now');
select ok(pg_temp.approve((select id from two where user_id = pg_temp.uid(2)), 'test-request-circle') like '23505 Key (slug)%',
  'a link name another community has');
select is(pg_temp.approve((select id from two where user_id = pg_temp.uid(2)), 'test-chess-nights'), 'none',
  'approved, also for someone who runs one already');
select is(pg_temp.approve((select id from two where user_id = pg_temp.uid(1)), 'test-chess-nights-2'), '23505 name_taken',
  'the name is gone for the other one');
select is((select c.name || '|' || c.kind || '|' || c.tag || '|' || r.role || '|' || r.display_name
             from public.communities c join public.community_roles r on r.community_id = c.id
            where c.slug = 'test-chess-nights'),
  'Test Chess Nights|Chess nights|Games|organiser|Asad K', 'the community, and its first organiser');
select pg_temp.login(2);
select ok(exists (select 1 from public.community_members m join public.communities c on c.id = m.community_id
                   where c.slug = 'test-chess-nights' and m.user_id = pg_temp.uid(2)), 'who is a member too');
select is(pg_temp.mine() ->> 'status' || ' ' || (pg_temp.mine() ->> 'community_id'),
  'approved ' || (select c.id::text from public.communities c where c.slug = 'test-chess-nights'), 'approved, with the community');
select is((select n.title || '|' || n.body || '|' || (n.target ->> 'screen') from public.notifications n where n.title like '%approved'),
  'Test Chess Nights is approved|People can find it in Discover from now on.|community', 'and the sender is told');

-- Export --------------------------------------------------------------------------------------------
select pg_temp.login(1);
select is((select string_agg(x ->> 'status', ' ' order by x ->> 'status')
             from jsonb_array_elements(public.my_data() -> 'community_requests') x),
  'waiting withdrawn', 'the export has every request of theirs');
select pg_temp.login(3);
select is((select jsonb_agg(x ->> 'reason' order by x ->> 'reason') from jsonb_array_elements(public.my_data() -> 'community_requests') x),
  '["Against the rules.", "The link does not open."]'::jsonb, 'with the reasons');

select * from finish();
rollback;
