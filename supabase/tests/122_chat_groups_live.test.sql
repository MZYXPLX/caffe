-- The chat of a hangout, and the live line: who hears what, and that it stops at once (D129).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('12200000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

insert into auth.users (id, phone) select pg_temp.uid(n), '92300122' || lpad(n::text, 4, '0') from generate_series(1, 9) n;
update public.users set display_name = 'Person' || right(id::text, 1) || ' Example';
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into private.meeting_terms_acceptances (user_id, version, adult)
select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 9) n;

-- What goes on the line, written down instead of sent. private.chat_ping still decides who gets it.
create table private.test_line (id integer generated always as identity, who uuid, payload jsonb);
create or replace function private.chat_line(p_to uuid, p_payload jsonb) returns void language sql security definer set search_path = '' as $$
  insert into private.test_line (who, payload) values (p_to, p_payload)
$$;
-- Who heard what since the last time.
create function pg_temp.heard() returns text language plpgsql as $$
declare
  r text;
begin
  select coalesce(string_agg(x.line, ', ' order by x.line), 'nothing') into r
    from (select right(l.who::text, 1) || ' ' || (l.payload ->> 'what') as line from private.test_line l) x;
  delete from private.test_line;
  return r;
end $$;
create function pg_temp.g() returns uuid language sql as $$ select c.id from private.chats c where c.hangout_id = pg_temp.uid(500) $$;

-- Making it -------------------------------------------------------------------------------------
select ok(private.open_group_chat(pg_temp.uid(500), E' Board \n games ', now() + interval '2 days') is not null, 'a chat for a hangout');
select is((select concat_ws(' ', c.kind, c.title) from private.chats c), 'group Board games', 'with its title');
select is(private.open_group_chat(pg_temp.uid(500), 'Other', now()), pg_temp.g(), 'the same hangout has one chat');
select throws_ok(format('select private.open_group_chat(%L, '' '', now())', pg_temp.uid(501)), '22023', null, 'a title is needed');
select throws_ok(format('select private.open_group_chat(%L, ''Title'', null)', pg_temp.uid(501)), '22023', null, 'and a time when it closes');
select throws_ok(format('select private.join_group_chat(%L, %L)', pg_temp.g(), pg_temp.uid(99)), 'P0002', null, 'nobody is let in who does not exist');
select private.join_group_chat(pg_temp.g(), pg_temp.uid(n)) from generate_series(1, 3) n;
select private.join_group_chat(pg_temp.g(), pg_temp.uid(2));
select is((pg_temp.act(2, 'select public.my_chats()')::jsonb #> '{chats,0}') - array['id', 'at', 'closes_at', 'hangout_id'], '{"kind": "group", "state": "open", "title": "Board games", "person": null, "count": 3, "muted": false, "unread": 0, "rev": 0, "last": null}', 'it is in the list before anybody wrote');
select is(pg_temp.reads(4, pg_temp.g()), 'P0002 not_found', 'somebody else does not see it');
select is(pg_temp.act(1, format('select public.friend_chat(%L)', pg_temp.uid(2))), 'P0002 not_found', 'being in one group is no way to a chat of two');

-- The line --------------------------------------------------------------------------------------
select pg_temp.heard();
select ok(pg_temp.send(1, pg_temp.g(), 1, 'A secret place') like '{%', '1 writes');
select ok(not exists (select 1 from private.test_line l where l.payload::text like '%secret%' or l.payload - array['what', 'chat_id', 'rev'] <> '{}'), 'nothing of the words goes over the line');
select is(pg_temp.heard(), '2 messages, 3 messages', 'the others hear that there is something');
select is(pg_temp.act(1, format('select public.chat_typing(%L)', pg_temp.g())) || pg_temp.act(1, format('select public.chat_typing(%L)', pg_temp.g())), '', '1 types');
select is(pg_temp.heard(), '2 typing, 3 typing', 'once in 3 seconds');
select is(pg_temp.reads(2, pg_temp.g()), 'A secret place', '2 gets it');
select is((select l.payload - 'chat_id' from private.test_line l), jsonb_build_object('what', 'seen', 'person_id', pg_temp.uid(2), 'delivered', 1, 'read', 0), 'the writer hears that it arrived');
select is(pg_temp.heard(), '1 seen', 'and only the writer');
select is(pg_temp.reads(2, pg_temp.g()), 'A secret place', 'again');
select is(pg_temp.heard(), 'nothing', 'and nobody hears it twice');
select is(pg_temp.act(2, format('select public.mark_chat_read(%L, 1)', pg_temp.g())), '0', '2 reads it');
select is((select l.payload ->> 'read' from private.test_line l), '1', 'the writer hears that too');
select is(pg_temp.act(3, 'select public.set_show_read(false)') || pg_temp.reads(3, pg_temp.g()), 'A secret place', '3 does not show what they read');
select is((select l.payload -> 'read' from private.test_line l where l.payload ->> 'person_id' = pg_temp.uid(3)::text), 'null', 'the line says only that it arrived');
select pg_temp.heard();
select is(pg_temp.act(3, format('select public.mark_chat_read(%L, 1)', pg_temp.g())), '0', 'and when 3 reads it');
select is(pg_temp.heard(), 'nothing', 'there is nothing on the line, which would say when');

-- Somebody comes later --------------------------------------------------------------------------
select private.join_group_chat(pg_temp.g(), pg_temp.uid(5));
select is(pg_temp.heard(), '1 chat, 2 chat, 3 chat, 5 chat', 'everybody hears of 5');
select is(pg_temp.reads(5, pg_temp.g()), 'nothing', 'who does not read what was said before');
select ok(pg_temp.send(2, pg_temp.g(), 2, 'Answer', pg_temp.msg(1)) like '{%', 'an answer to it');
select is(pg_temp.seen(5, pg_temp.g(), 2) #>> '{reply,state}', 'unavailable', 'does not show it either');
select is(pg_temp.seen(3, pg_temp.g(), 2) #>> '{reply,text}', 'A secret place', 'as it does for the others');
select is(pg_temp.act(5, format('select public.react_to_chat_message(%L, ''like'')', pg_temp.msg(1))), 'P0002 not_found', 'and 5 cannot reach it');

-- Two of them block each other -------------------------------------------------------------------
select ok(pg_temp.send(3, pg_temp.g(), 3, 'From three') like '{%' and pg_temp.act(3, format('select public.react_to_chat_message(%L, ''heart'')', pg_temp.msg(2))) like '{%', '3 writes and reacts');
select pg_temp.heard();
select is(pg_temp.act(2, format('select public.block_person(%L)', pg_temp.uid(3))), '', '2 blocks 3');
select is(pg_temp.heard(), '2 chat, 3 chat', 'both load the chat again, and nobody else hears of it');
select is(pg_temp.reads(2, pg_temp.g()) || ' / ' || pg_temp.reads(3, pg_temp.g()) || ' / ' || pg_temp.reads(1, pg_temp.g()),
  'A secret place, Answer / A secret place, From three / A secret place, Answer, From three', 'neither sees the other, and 1 sees both');
select is(pg_temp.seen(2, pg_temp.g(), 2) -> 'reactions', '[]', 'nor what the other thinks of it');
select ok(not pg_temp.page(2, pg_temp.g()) #> '{chat,people}' @> jsonb_build_array(jsonb_build_object('id', pg_temp.uid(3))), 'nor the name');
select is(pg_temp.page(2, pg_temp.g()) #>> '{chat,count}', '4', 'the number of people stays');
select pg_temp.heard();
select ok(pg_temp.send(1, pg_temp.g(), 4, 'To all', pg_temp.msg(3)) like '{%' and pg_temp.heard() = '2 messages, 3 messages, 5 messages', 'what 1 writes is for all');
select is(pg_temp.seen(2, pg_temp.g(), 4) #>> '{reply,state}', 'unavailable', 'an answer to the one blocked does not quote them');
select pg_temp.heard();
select ok(pg_temp.send(3, pg_temp.g(), 5, 'Again three') like '{%' and pg_temp.heard() = '1 messages, 5 messages', 'what 3 writes does not reach 2');
select is(pg_temp.act(3, format('select public.chat_typing(%L)', pg_temp.g())) || pg_temp.heard(), '1 typing, 5 typing', 'nor that they type');
select is(pg_temp.act(2, format('select public.mark_chat_read(%L, 999)', pg_temp.g())) || ' ' || pg_temp.heard(), '0 1 seen', 'and 3 does not hear that 2 read');
select is(pg_temp.act(2, format('select public.unblock_person(%L)', pg_temp.uid(3))), '', 'unblocked');
select is(pg_temp.reads(2, pg_temp.g()), 'A secret place, Answer, From three, To all, Again three', 'it is all there again');

-- Out, and in again -----------------------------------------------------------------------------
select ok(pg_temp.send(5, pg_temp.g(), 6, 'Five was here') like '{%', '5 writes');
select pg_temp.heard();
select private.leave_group_chat(pg_temp.g(), pg_temp.uid(5));
select is(pg_temp.heard(), '1 chat, 2 chat, 3 chat, 5 chat', '5 is removed, and everybody hears it');
select is(pg_temp.reads(5, pg_temp.g()) || ' ' || pg_temp.send(5, pg_temp.g(), 7, 'Hello'), 'P0002 not_found P0002 not_found', 'the chat is gone for 5');
select ok(pg_temp.send(1, pg_temp.g(), 8, 'Without five') like '{%' and pg_temp.heard() = '2 messages, 3 messages', '5 hears nothing from that moment');
select is((select p.value ->> 'name' || ' ' || (p.value ->> 'here') from jsonb_array_elements(pg_temp.page(1, pg_temp.g()) #> '{chat,people}') p where p.value ->> 'id' = pg_temp.uid(5)::text), 'Person5 false', 'their messages keep a name');
select is(pg_temp.page(1, pg_temp.g()) #>> '{chat,count}', '3', 'three are left');
select private.leave_group_chat(pg_temp.g(), pg_temp.uid(5));
select private.join_group_chat(pg_temp.g(), pg_temp.uid(5));
select is(pg_temp.reads(5, pg_temp.g()), 'nothing', 'let in again, they start anew');

-- Banned ----------------------------------------------------------------------------------------
select is(pg_temp.act(9, format('select public.team_ban_person(%L, ''A reason'')', pg_temp.uid(3))), '', '3 is banned');
select pg_temp.heard();
select ok(pg_temp.send(1, pg_temp.g(), 9, 'After the ban') like '{%' and pg_temp.heard() = '2 messages, 5 messages', 'and hears nothing from then on');

-- The line belongs to one person ----------------------------------------------------------------
create function pg_temp.hears(n integer, topic text) returns boolean language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  return private.may_hear_chat(topic);
end $$;
select ok(pg_temp.hears(1, 'chat:' || pg_temp.uid(1)), 'your own line');
select ok(not pg_temp.hears(n, 'chat:' || pg_temp.uid(1)), 'not that of 1, for ' || n) from unnest(array[0, 2, 4, 9]) n;
select ok(not pg_temp.hears(3, 'chat:' || pg_temp.uid(3)), 'nor your own once you are banned');
select ok(not pg_temp.hears(1, t), 'nor any other: ' || coalesce(t, 'none')) from unnest(array['chat:' || pg_temp.g(), 'chat:', 'chat:%', null]) t;
create function pg_temp.realtime() returns setof text language plpgsql as $$
begin
  if to_regclass('realtime.messages') is null then
    return next extensions.skip('no Realtime here', 1);
    return;
  end if;
  return next extensions.is((select string_agg(concat_ws(' ', p.policyname, p.cmd, p.roles), ', ') from pg_policies p where p.schemaname = 'realtime' and p.tablename = 'messages'),
    'chat: only your own line SELECT {authenticated}', 'a phone listens, and cannot speak');
  perform realtime.send('{"what": "test"}', 'chat', 'chat:' || pg_temp.uid(1), true);
  if not exists (select 1 from realtime.messages m where m.topic = 'chat:' || pg_temp.uid(1)) then
    -- The service makes a partition for each day; without it running there may be none.
    return next extensions.skip('no partition for today', 1);
    return;
  end if;
  perform set_config('realtime.topic', 'chat:' || pg_temp.uid(1), true);
  return next extensions.is(pg_temp.act(1, 'select count(*) from realtime.messages') || pg_temp.act(2, 'select count(*) from realtime.messages'), '10', 'only 1 gets what is on the line of 1');
end $$;
select * from pg_temp.realtime();

-- The end ---------------------------------------------------------------------------------------
select pg_temp.heard();
select private.set_group_chat(pg_temp.g(), 'Board games', (select c.closes_at from private.chats c where c.id = pg_temp.g()));
select is(pg_temp.heard(), 'nothing', 'nothing changed, nothing is said');
select private.set_group_chat(pg_temp.g(), 'Card games', now());
select is(pg_temp.heard(), '1 chat, 2 chat, 5 chat', 'it closes');
select is(pg_temp.page(2, pg_temp.g()) #>> '{chat,state}' || ' ' || (pg_temp.page(2, pg_temp.g()) #>> '{chat,title}'), 'closed Card games', 'for everybody');
select is(pg_temp.send(1, pg_temp.g(), 10, 'Hello'), 'CF121 closed', 'nobody writes any more');
select is(pg_temp.act(1, format('select public.chat_typing(%L)', pg_temp.g())) || pg_temp.act(1, format('select public.react_to_chat_message(%L, ''like'')', pg_temp.msg(2))), 'CF121 closed', 'or reacts');
select ok(pg_temp.reads(2, pg_temp.g()) like 'A secret place,%', 'and it can be read');

select * from finish();
rollback;
