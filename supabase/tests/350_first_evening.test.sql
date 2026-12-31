-- A whole first evening through the server's functions, as two phones see it (e2e/flows/50-first-evening.yaml plays both on
-- one phone): somebody new checks in at a café, becomes friends with somebody there, writes to them and leaves. After each
-- step, what the friend sees. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir hangouts_world.inc

-- 50 has just signed in with Apple, which gave no name. 2 is at the café too, and 3 is a friend of 2 and not of 50.
insert into auth.users (id, created_at, raw_app_meta_data) values (pg_temp.uid(50), now(), '{"provider": "apple"}');
select pg_temp.befriend(2, 3);
create function pg_temp.first_day(n integer) returns text language sql as $$ select pg_temp.act(n, 'select public.my_home()')::jsonb ->> 'first_day' $$;
create function pg_temp.with_(n integer, who integer) returns uuid language sql as $$
  select (pg_temp.act(n, format('select public.friend_chat(%L)', pg_temp.uid(who)))::jsonb ->> 'id')::uuid
$$;
create function pg_temp.write(n integer, chat uuid, k integer, words text) returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, format('select public.send_chat_message(%L, %L, %L)', chat, pg_temp.uid(7000 + k), words)))
$$;
-- Every chat of person n: with whom, the last words, how many are not read.
create function pg_temp.chats(n integer) returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', coalesce(c #>> '{person,name}', c ->> 'title') || ':', c #>> '{last,text}', '(' || (c ->> 'unread') || ')'), ', '), 'none')
    from jsonb_array_elements(pg_temp.act(n, 'select public.my_chats()')::jsonb -> 'chats') c
$$;

select is(pg_temp.first_day(50), 'true', 'nothing has happened yet: Home shows the first day');
select is(pg_temp.go(0, 2, 1), '42501', 'signed out, the check-in is refused: the app asks to sign in');
select is(pg_temp.act(50, format('update public.users set display_name = ''Sana'' where id = %L returning display_name', pg_temp.uid(50))), 'Sana', 'she says her name');
select is(pg_temp.go(2, 2, 2, true), 'ok', 'somebody she does not know yet is at the café, and lets friends see it');
select is(pg_temp.friends(50) || ', ' || pg_temp.friends(3), 'nobody, Person2 at Copper Pot for 120', 'which their friends see, and she does not');

select is(pg_temp.go(50, 2, 1), 'ok', 'signed in, the check-in she tapped is made');
select is(pg_temp.go(50, 2, 1) || ' ' || (select count(*) from private.check_ins k where k.user_id = pg_temp.uid(50)), 'ok 1', 'once, also when the phone sends it again');
select is(pg_temp.first_day(50), 'false', 'and it is not her first day any more');
select is(pg_temp.act(50, format('select public.share_check_in(%L, true, 1)', pg_temp.uid(3001)))::jsonb ->> 'share', 'true', 'friends may see her');
select is(pg_temp.friends(2), 'nobody', 'and she has none');

select is(pg_temp.act(50, format('select public.add_friend(%L)', pg_temp.act(2, 'select public.my_friend_code()')::jsonb ->> 'code'))::jsonb ->> 'status', 'added', 'she scans the code of the one beside her');
select is(pg_temp.friends(2) || ' | ' || pg_temp.friends(50), 'Sana at Copper Pot for 120 | Person2 at Copper Pot for 120', 'at once each sees the other at the café: no second check-in, no second question');
select is(pg_temp.friends(3), 'Person2 at Copper Pot for 120', 'a friend of the friend sees nothing of her');

select is(pg_temp.write(50, pg_temp.with_(50, 2), 1, 'Are you staying long'), 'CF070 terms', 'before a first message come the terms for meeting people');
select is(pg_temp.chats(2), 'none', 'and nothing has arrived');
select pg_temp.act(50, format('select public.accept_meeting_terms(%L, true)', private.meeting_terms_version()));
select is(pg_temp.write(50, pg_temp.with_(50, 2), 1, 'Are you staying long'), 'ok', 'then the same message goes');
select is(pg_temp.chats(2), 'Sana: Are you staying long (1)', 'and is there, not read');
select is(pg_temp.with_(2, 50), pg_temp.with_(50, 2), 'Message on either page opens the same chat');
select is(pg_temp.write(2, pg_temp.with_(2, 50), 2, 'Till six'), 'ok', 'the friend answers');
select is(pg_temp.chats(50), 'Person2: Till six (1)', 'which she can read');

select pg_temp.act(50, 'select public.leave_cafe()');
select is(pg_temp.friends(2) || ', ' || pg_temp.mine(50), 'nobody, nowhere', 'she leaves: the friend does not see her any more');
select is(pg_temp.friends(50), 'Person2 at Copper Pot for 120', 'she still sees the friend, who stayed');
select is(pg_temp.chats(2), 'Sana: Till six (1)', 'and the chat stays, with her words still to be read');
select is(pg_temp.told(2) || ', ' || pg_temp.told(50), 'nothing, nothing', 'nobody got a notice about any of it');

select * from finish();
rollback;
