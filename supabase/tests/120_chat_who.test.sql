-- Who can be in a chat, and when it ends: friends only, and nobody else, the team included (D129). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('12000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

insert into auth.users (id, phone) select pg_temp.uid(n), '92300120' || lpad(n::text, 4, '0') from generate_series(1, 9) n;
update public.users set display_name = 'Person' || right(id::text, 1) || ' Example';
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into private.meeting_terms_acceptances (user_id, version, adult)
select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 9) n;

-- 1 and 2 are friends, 1 and 3 too. 4 knows nobody. 5 is suspended and 6 banned, both friends of 1.
-- 7 is a barista and 8 the owner of the café where 1 and 2 are customers. 9 is in the team.
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(701), 'Chat Brand', 6, 'One free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status) values
  (true, pg_temp.uid(702), pg_temp.uid(701), 'Chat Café', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Chat Area', 'Chattown', 'live');
insert into public.cafe_staff (cafe_id, user_id, display_name, role) values
  (pg_temp.uid(702), pg_temp.uid(7), 'Barista', 'barista'), (pg_temp.uid(702), pg_temp.uid(8), 'Owner', 'owner');
select pg_temp.befriend(1, n) from unnest(array[2, 3, 5, 6]) n;
select pg_temp.chat(1, n) from unnest(array[2, 3, 5, 6]) n;
insert into private.people_suspensions (user_id, reason) values (pg_temp.uid(5), 'A reason');

-- Starting --------------------------------------------------------------------------------------
select is(pg_temp.act(2, format('select public.friend_chat(%L)', pg_temp.uid(1)))::jsonb ->> 'id', pg_temp.chat(1, 2)::text, 'both open the same chat');
select is((select count(*) from private.chats), 4::bigint, 'and there is one for each pair');
select is(pg_temp.act(4, format('select public.friend_chat(%L)', pg_temp.uid(1))), 'P0002 not_found', 'nobody starts a chat with somebody who is no friend');
select is(pg_temp.act(n, format('select public.friend_chat(%L)', pg_temp.uid(1))), 'P0002 not_found', 'nor does the café, or the team: ' || n) from generate_series(7, 9) n;
select is(pg_temp.act(1, format('select public.friend_chat(%L)', pg_temp.uid(1))), '22023 yourself', 'nor with yourself');
select is(pg_temp.act(1, 'select public.friend_chat(null)'), 'P0002 not_found', 'nor with nobody');
select is((select count(*) from private.chats), 4::bigint, 'nothing was made');

-- The terms -------------------------------------------------------------------------------------
delete from private.meeting_terms_acceptances where user_id = pg_temp.uid(1);
select is(pg_temp.send(1, pg_temp.chat(1, 2), 1, 'Hello'), 'CF070 terms', 'the terms for meeting people come before a first message');
insert into private.meeting_terms_acceptances (user_id, version, adult) values (pg_temp.uid(1), private.meeting_terms_version(), true);
select ok(pg_temp.send(1, pg_temp.chat(1, 2), 1, 'Hello') like '{%', 'then it goes');
select is(pg_temp.reads(2, pg_temp.chat(1, 2)), 'Hello', 'and the friend reads it');

-- Everybody else --------------------------------------------------------------------------------
create function pg_temp.calls(chat uuid, message uuid) returns setof text language sql as $$
  select format(q, chat) from unnest(array['select public.chat_page(%L)', 'select public.chat_changes(%L, 0)',
    'select public.mark_chat_read(%L, 1)', 'select public.mute_chat(%L, true)', 'select public.clear_chat(%L)',
    'select public.set_chat_open(%L, true)', 'select public.chat_typing(%L)',
    'select public.send_chat_message(%L, gen_random_uuid(), ''Let me in'')']) q
  union all
  select format(q, message) from unnest(array['select public.react_to_chat_message(%L, ''like'')',
    'select public.delete_chat_message(%L, false)', 'select public.delete_chat_message(%L, true)',
    'select public.report_chat_message(%L, ''Rude or hateful'')']) q
$$;
select is_empty(format($$ select c from pg_temp.calls(%L, %L) c where pg_temp.act(%s, c) <> 'P0002 not_found' $$, pg_temp.chat(1, 2), pg_temp.msg(1), n),
  'every way in is shut for person ' || n) from unnest(array[3, 4, 7, 8, 9]) n;
select is_empty(format($$ select c from pg_temp.calls(%L, %L) c where pg_temp.act(0, c) not like '42501%%' $$, pg_temp.chat(1, 2), pg_temp.msg(1)),
  'and for somebody who is not signed in');
select is(pg_temp.act(0, q), '42501', 'signed out: ' || q) from unnest(array['select public.my_chats()', 'select public.set_show_read(false)', 'select public.start_chat_photo()']) q;
select is(pg_temp.act(n, 'select public.my_chats()')::jsonb -> 'chats', '[]', 'the list of person ' || n || ' is empty') from unnest(array[4, 7, 8, 9]) n;
select is_empty($$
  select c.relname, r.role from pg_class c, (values ('anon'), ('authenticated'), ('service_role')) r(role)
   where c.relnamespace = 'private'::regnamespace and c.relkind = 'r' and c.relname ~ '^chats?(_|$)'
     and (has_table_privilege(r.role, c.oid, 'select, insert, update, delete, truncate') or not c.relrowsecurity)
$$, 'every table is closed, also for the service role, and has row security');
select is((select count(*) from pg_class c where c.relnamespace = 'private'::regnamespace and c.relkind = 'r' and c.relname ~ '^chats?(_|$)'), 10::bigint, 'all ten');
select is_empty($$
  select p.proname, r.role from pg_proc p, (values ('anon'), ('service_role')) r(role)
   where p.pronamespace = 'public'::regnamespace and p.proname ~ 'chat|show_read' and p.proname <> 'finish_chat_photo'
     and has_function_privilege(r.role, p.oid, 'execute')
$$, 'no function of the chat is for somebody who is not a person');
select ok(has_function_privilege('service_role', 'public.finish_chat_photo(uuid, integer, integer)', 'execute')
      and not has_function_privilege('authenticated', 'public.finish_chat_photo(uuid, integer, integer)', 'execute'), 'but the end of an upload, which is for nobody else');
select is((select string_agg(p.proname, ', ' order by p.proname) from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname ~ 'chat'
            and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))),
  'may_hear_chat, may_read_chat_photo', 'of the helpers a client reaches the two of the policies');

-- Suspended, banned -----------------------------------------------------------------------------
select ok(pg_temp.send(1, pg_temp.chat(1, 5), 2, 'Are you there') like '{%', 'a suspended friend can be written to');
select is(pg_temp.reads(5, pg_temp.chat(1, 5)), 'Are you there', 'and reads');
select is(pg_temp.send(5, pg_temp.chat(1, 5), 3, 'Yes'), 'CF071 suspended', 'but does not write');
select is(pg_temp.act(5, format('select public.react_to_chat_message(%L, ''like'')', pg_temp.msg(2))), 'CF071 suspended', 'or react');
select is(pg_temp.act(5, 'select public.start_chat_photo()'), 'CF071 suspended', 'or send a photo');
select ok(pg_temp.send(6, pg_temp.chat(1, 6), 4, 'Before the ban') like '{%', '6 writes');
select is(pg_temp.act(9, format('select public.team_ban_person(%L, ''A reason'')', pg_temp.uid(6))), '', 'and is banned');
select is_empty(format($$ select c from pg_temp.calls(%L, %L) c where pg_temp.act(6, c) <> 'CF100 banned' $$, pg_temp.chat(1, 6), pg_temp.msg(4)), 'a banned person gets nothing');
select is(pg_temp.act(6, 'select public.my_chats()'), 'CF100 banned', 'not even the list');

-- Removing a friend -----------------------------------------------------------------------------
create table private.test_ids as select pg_temp.chat(1, 2) as chat;
select is(pg_temp.act(2, format('select public.remove_friend(%L)', pg_temp.uid(1))), '', '2 removes 1');
select is(pg_temp.send(1, (select chat from private.test_ids), 5, 'Hello again'), 'CF121 closed', 'a phone that still has the chat open cannot write');
select is(pg_temp.send(2, (select chat from private.test_ids), 6, 'Nor I'), 'CF121 closed', 'nor can the one who did it');
select is(pg_temp.act(1, format('select public.react_to_chat_message(%L, ''like'')', pg_temp.msg(1))), 'CF121 closed', 'or react');
select is(pg_temp.act(1, format('select public.chat_typing(%L)', (select chat from private.test_ids))), '', 'typing goes nowhere, quietly');
select is(pg_temp.act(1, format('select public.friend_chat(%L)', pg_temp.uid(2)))::jsonb ->> 'state', 'closed', 'opening it again gives it closed');
select is(pg_temp.reads(1, (select chat from private.test_ids)), 'Hello', 'both can still read');
select is(pg_temp.act(2, 'select public.my_chats()')::jsonb #>> '{chats,0,state}', 'closed', 'and it is in the list, closed');
select is(pg_temp.send(1, (select chat from private.test_ids), 1, 'Hello')::jsonb ->> 'id', pg_temp.msg(1)::text, 'a message that was saved before is still answered');
select is((select count(*) from private.chat_messages m where m.chat_id = (select chat from private.test_ids)), 1::bigint, 'and nothing was added');

-- Friends again ---------------------------------------------------------------------------------
select pg_temp.befriend(1, 2);
select is(pg_temp.chat(1, 2), (select chat from private.test_ids), 'the same chat');
select is(pg_temp.page(1, pg_temp.chat(1, 2)) #>> '{chat,state}', 'open', 'opens again');
select ok(pg_temp.send(1, pg_temp.chat(1, 2), 7, 'Good to see you') like '{%', 'and takes messages');
select is(pg_temp.reads(2, pg_temp.chat(1, 2)), 'Hello, Good to see you', 'with the old ones');

-- Blocking --------------------------------------------------------------------------------------
select is(pg_temp.act(1, format('select public.block_person(%L)', pg_temp.uid(2))), '', '1 blocks 2');
select is(pg_temp.reads(n, (select chat from private.test_ids)), 'P0002 not_found', 'the chat is gone for ' || n) from generate_series(1, 2) n;
select is(pg_temp.send(2, (select chat from private.test_ids), 8, 'Why'), 'P0002 not_found', 'nothing gets through');
select is(pg_temp.act(2, 'select public.my_chats()')::jsonb -> 'chats', '[]', 'it is in no list');
select is(pg_temp.act(2, format('select public.friend_chat(%L)', pg_temp.uid(1))), 'P0002 not_found', 'and does not open');
select is(pg_temp.act(1, format('select public.unblock_person(%L)', pg_temp.uid(2))), '', 'unblocked');
select is(pg_temp.page(1, (select chat from private.test_ids)) #>> '{chat,state}', 'closed', 'it is there again, closed');
select is(pg_temp.send(2, (select chat from private.test_ids), 9, 'Why'), 'CF121 closed', 'and stays closed');
select is(pg_temp.reads(3, pg_temp.chat(1, 3)), 'nothing', 'the chat with 3 is as it was');

select * from finish();
rollback;
