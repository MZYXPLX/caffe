-- The outbox of pushes: what is queued, for whom, and who may touch it. Every name is invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('00900000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
begin
  perform set_config('request.jwt.claims', case when n = 0 then '{"role": "authenticated"}'
    else json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into r;
  exception when others then
    r := sqlstate;
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
-- The pushes of person n since the last look: "kind title / body status", in order. Then gone.
create function pg_temp.queued(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  select coalesce(string_agg(concat_ws(' | ', o.kind, o.title, o.body, o.status), E'\n' order by o.id), 'nothing')
    into r from private.push_outbox o where o.user_id = pg_temp.uid(n);
  delete from private.push_outbox o where o.user_id = pg_temp.uid(n);
  return r;
end $$;

-- 1 to 4 have a phone that takes pushes, 5 one that does not, 6 a phone signed out. 9 is in the team.
insert into auth.users (id, phone) select pg_temp.uid(n), '9230090000' || lpad(n::text, 2, '0') from generate_series(1, 9) n;
insert into public.devices (id, user_id, platform, push_token, created_at, revoked_at)
select pg_temp.uid(100 + n), pg_temp.uid(n), 'ios', case when n = 5 then null else 'ExponentPushToken[t' || n || ']' end,
       now() - interval '1 hour', case when n = 6 then now() end
  from generate_series(1, 9) n;
insert into public.admins (user_id) values (pg_temp.uid(9));
delete from private.push_outbox;

-- Telling -----------------------------------------------------------------------------------
select private.tell(pg_temp.uid(1), 'punches', '2 punches added at Test Café', '4 more for your reward.',
                    '{"screen": "card", "cafeId": "c1"}', 'visit:1');
select private.tell(pg_temp.uid(1), 'punches', 'Again', 'Again', null, 'visit:1');
select is((select o.target from private.push_outbox o), '{"screen": "card", "cafeId": "c1"}'::jsonb, 'a push has the screen it opens');
select is((select o.notification_id from private.push_outbox o),
  (select n.id from public.notifications n where n.user_id = pg_temp.uid(1)), 'and the notification it speaks for');
select is(pg_temp.queued(1), 'punches | 2 punches added at Test Café | 4 more for your reward. | waiting', 'told once, queued once');

select private.tell(pg_temp.uid(5), 'punches', 'A', 'B', null, 'visit:2');
select private.tell(pg_temp.uid(6), 'punches', 'A', 'B', null, 'visit:2');
select is(pg_temp.queued(5) || pg_temp.queued(6), 'nothingnothing', 'no push without a token, or for a phone signed out');
select is((select count(*) from public.notifications n where n.user_id in (pg_temp.uid(5), pg_temp.uid(6))), 2::bigint, 'but both are in the list');

select private.tell(pg_temp.uid(1), 'punches', 'Old', 'B', null, 'visit:3', now() - interval '2 hours');
select is(pg_temp.queued(1), 'nothing', 'a punch of 2 hours ago is in the list, and too late to push');
select private.tell(pg_temp.uid(1), 'event', 'At Test Café', 'Bring "The Glass River"', null, 'x:1',
                    p_push_title => 'Tonight', p_push_body => 'Open the app.');
select is(pg_temp.queued(1), 'event | Tonight | Open the app. | waiting', 'its own words for a locked screen');
select is((select n.title from public.notifications n where n.source_key = 'x:1'), 'At Test Café', 'and the list keeps the whole of it');
select private.tell(pg_temp.uid(1), 'review_reply', 'Test Café replied to your review', 'What a person wrote', null, 'reply:1');
select is(pg_temp.queued(1), 'review_reply | Test Café replied to your review | Open the app to read it. | waiting', 'the words of a café never show');
select private.tell(pg_temp.uid(1), 'community', repeat('a', 200), E'one\n\n two', null, 'x:2');
select is(pg_temp.queued(1), 'community | ' || repeat('a', 137) || '... | one two | waiting', 'one short line');

-- Switches (7.3) ----------------------------------------------------------------------------
select pg_temp.act(2, $$select public.set_notice_switch('punches', false)$$);
select private.tell(pg_temp.uid(2), 'punches', 'A', 'B', null, 'visit:4');
select is(pg_temp.queued(2), 'nothing', 'a switch that is off stops the push');
select ok(exists (select 1 from public.notifications n where n.user_id = pg_temp.uid(2) and n.source_key = 'visit:4'), 'and not the list');
select private.tell(pg_temp.uid(2), 'season', 'A', 'B', null, 'season:1');
select private.tell(pg_temp.uid(2), 'organiser', 'C', 'D', null, 'asked:1');
select is(pg_temp.queued(2), 'organiser | C | D | waiting', 'the season starts off; no switch speaks for an organiser''s');
insert into private.notice_switches values ('chats', true);
insert into private.notice_kinds (kind, switch, channel, urgent) values ('chat', 'chats', 'messages', true);
select is(pg_temp.act(2, 'select public.my_settings()')::jsonb -> 'switches' -> 'chats', 'true'::jsonb, 'a switch another job adds is there');
select pg_temp.act(2, $$select public.set_notice_switch('chats', false)$$);
select is(pg_temp.act(2, 'select public.my_settings()')::jsonb -> 'switches',
  '{"punches": false, "rewards": true, "challenges": true, "events": true, "season": false, "chats": false, "hangouts": true, "friend_hangouts": true}'::jsonb, 'and kept beside the others');
select private.push_only(pg_temp.uid(2), 'chat', 'A', 'B', null, 'chat:1');
select is(pg_temp.queued(2), 'nothing', 'and stops its kind');

-- A push with no row in the list ------------------------------------------------------------
select private.push_only(pg_temp.uid(3), 'chat', 'Board games', '1 new message', null, 'chat:1');
select private.push_only(pg_temp.uid(3), 'chat', 'Another', '1 new message', null, 'chat:2');
select private.push_only(pg_temp.uid(3), 'chat', 'Board games', '2 new messages', null, 'chat:1');
select is(pg_temp.queued(3), E'chat | Board games | 1 new message | dropped\nchat | Another | 1 new message | waiting\nchat | Board games | 2 new messages | waiting',
  'the newer takes the place of the one still waiting');
select is((select count(*) from public.notifications n where n.user_id = pg_temp.uid(3)), 0::bigint, 'and the list has none of them');
select throws_ok($$select private.push_only(pg_temp.uid(3), 'nonsense', 'A', 'B', null, 'c')$$, '22023', null, 'no such kind');
select throws_ok($$select private.tell(pg_temp.uid(3), 'nonsense', 'A', 'B', null, 'c')$$, '23503', null, 'nor in the list');

-- People apart ------------------------------------------------------------------------------
insert into public.hidden_people (user_id, hidden_user_id) values (pg_temp.uid(3), pg_temp.uid(4));
select private.tell(pg_temp.uid(3), 'event', 'A', 'B', null, 'walk_in:1', p_about => pg_temp.uid(4));
select private.push_only(pg_temp.uid(4), 'chat', 'A', 'B', null, 'chat:3', pg_temp.uid(3));
select is(pg_temp.queued(3) || pg_temp.queued(4), 'nothingnothing', 'nothing about someone they hid, either way round');
select is((select count(*) from public.notifications n where n.source_key = 'walk_in:1'), 0::bigint, 'and nothing in the list');
insert into private.person_blocks (user_id, blocked_user_id) values (pg_temp.uid(1), pg_temp.uid(2));
select private.tell(pg_temp.uid(2), 'event', 'A', 'B', null, 'walk_in:2', p_about => pg_temp.uid(1));
select private.tell(pg_temp.uid(4), 'event', 'A', 'B', null, 'walk_in:2', p_about => pg_temp.uid(1));
select is(pg_temp.queued(2) || ' ' || pg_temp.queued(4), 'nothing event | A | B | waiting', 'blocked: nothing; anyone else hears it');

insert into private.account_bans (user_id, reason) values (pg_temp.uid(4), 'A test.');
select private.tell(pg_temp.uid(4), 'event', 'A', 'B', null, 'walk_in:3');
select is(pg_temp.queued(4), 'nothing', 'somebody banned gets no push, even with a token left');

-- The team ----------------------------------------------------------------------------------
select private.tell_team('team', 'A check is waiting', 'Someone sent a video.', null, 'check:1', p_push_body => 'Open the admin page.');
select is(pg_temp.queued(9), 'team | A check is waiting | Open the admin page. | waiting', 'the team hears it on their own phone');
select is(pg_temp.queued(1), 'nothing', 'and nobody else');

-- Calling the sender ------------------------------------------------------------------------
select is(private.wake_push_sender(), false, 'not set up: nothing is called');
select vault.create_secret('http://127.0.0.1:9/', 'project_url');
select vault.create_secret('a key of this test', 'service_role_key');
delete from net.http_request_queue;
select private.tell(pg_temp.uid(1), 'community', 'A', 'B', null, 'x:3');
select is((select count(*) from net.http_request_queue), 0::bigint, 'a kind that is not urgent waits for the next minute');
select private.tell(pg_temp.uid(1), 'event', 'A', 'B', null, 'x:4');
select private.tell(pg_temp.uid(3), 'event', 'A', 'B', null, 'x:4');
select is((select count(*) || ' ' || min(q.url) from net.http_request_queue q), '1 http://127.0.0.1:9/functions/v1/send-pushes', 'an urgent one calls it, once for all of them');
select is((select q.headers ->> 'apikey' from net.http_request_queue q), 'a key of this test', 'with the key');

-- Nobody else -------------------------------------------------------------------------------
select is(pg_temp.act(1, 'select count(*) from private.push_outbox'), '42501', 'no person reads the outbox');
select is(pg_temp.act(1, $$select private.tell(auth.uid(), 'punches', 'A', 'B', null, 'k')$$), '42501', 'or tells anyone anything');
select is(pg_temp.act(1, $$select private.push_only(auth.uid(), 'chat', 'A', 'B', null, 'k')$$), '42501', 'or pushes');
select is(pg_temp.act(1, 'select public.claim_pushes()'), '42501', 'or claims pushes, which have the tokens');
select is(pg_temp.act(1, $$select public.report_pushes(gen_random_uuid(), '[]')$$), '42501', 'or reports them');
select is(pg_temp.act(1, 'select public.pushes_to_check()'), '42501', 'or reads tickets');
select is(pg_temp.act(1, $$select public.check_pushes('[]')$$), '42501', 'or receipts');
select ok(not has_function_privilege('anon', 'public.claim_pushes(integer)', 'execute')
  and has_function_privilege('service_role', 'public.claim_pushes(integer)', 'execute'), 'only the edge function does');

select * from finish();
rollback;
