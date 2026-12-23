-- Messages between two friends: sending, order, answers, reactions, deleting, reading and pushes (D129).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('12100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

insert into auth.users (id, phone) select pg_temp.uid(n), '92300121' || lpad(n::text, 4, '0') from generate_series(1, 9) n;
update public.users set display_name = 'Person' || right(id::text, 1) || ' Example';
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into private.meeting_terms_acceptances (user_id, version, adult)
select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 9) n;

-- 1, 2 and 3 are friends of each other, and 2 has a phone that takes pushes.
select pg_temp.befriend(1, 2), pg_temp.befriend(1, 3), pg_temp.befriend(2, 3);
insert into public.devices (id, user_id, platform, push_token, created_at)
values (pg_temp.uid(102), pg_temp.uid(2), 'ios', 'ExponentPushToken[t2]', now() - interval '1 hour');
create table private.test_ids as select pg_temp.chat(1, 2) as c, pg_temp.chat(1, 3) as d;
create function pg_temp.c() returns uuid language sql as $$ select c from private.test_ids $$;
create function pg_temp.list(n integer) returns jsonb language sql as $$ select pg_temp.act(n, 'select public.my_chats()')::jsonb $$;
create function pg_temp.unread(n integer) returns text language sql as $$
  select pg_temp.list(n) ->> 'unread' || ' ' || coalesce((select v.value ->> 'unread' from jsonb_array_elements(pg_temp.list(n) -> 'chats') v where v.value ->> 'id' = pg_temp.c()::text), 'none')
$$;
create function pg_temp.push(n integer) returns text language sql as $$
  select coalesce(string_agg(concat_ws(' | ', o.title, o.body, o.status, o.error), ', ' order by o.id), 'nothing') from private.push_outbox o where o.user_id = pg_temp.uid(n)
$$;

-- What can be sent ------------------------------------------------------------------------------
select is(pg_temp.list(2) -> 'chats', '[]', 'a chat without messages is in no list');
select is(pg_temp.send(1, pg_temp.c(), 90, E' \n '), '22023 text', 'an empty message');
select is(pg_temp.send(1, pg_temp.c(), 90, repeat('a', 2001)), '22023 text', 'one too long');
select is(pg_temp.send(1, pg_temp.c(), 90, 'A BlockedWordExample, there'), 'CF073 words', 'a word that is not allowed, without saying which');
select is(pg_temp.act(1, format('select public.send_chat_message(%L, null, ''Hi'')', pg_temp.c())), '22023 client_id', 'one without a number');
select ok(pg_temp.send(1, pg_temp.c(), 1, E'  Call me on +92 300 1234567, https://example.com/map \n') like '{%', 'a number and a link are fine');
select is(pg_temp.seen(2, pg_temp.c(), 1) - array['id', 'seq', 'rev', 'at'], jsonb_build_object('client_id', null, 'from', pg_temp.uid(1), 'mine', false,
  'state', 'ok', 'text', 'Call me on +92 300 1234567, https://example.com/map', 'photo', null, 'reply', null, 'reactions', '[]'::jsonb), 'as the friend gets it');
select is((pg_temp.seen(1, pg_temp.c(), 1) ->> 'client_id')::uuid, pg_temp.uid(1001), 'the writer knows which it was');

-- Sent twice, and in order ----------------------------------------------------------------------
select is(pg_temp.send(1, pg_temp.c(), 1, 'Other words')::jsonb ->> 'text', 'Call me on +92 300 1234567, https://example.com/map', 'the same number again gives the first message');
select is((select count(*) from private.chat_messages), 1::bigint, 'and is saved once');
select ok(pg_temp.send(1, pg_temp.c(), 2, 'One') like '{%' and pg_temp.send(2, pg_temp.c(), 3, 'Two') like '{%' and pg_temp.send(1, pg_temp.c(), 4, 'Three') like '{%', 'three more');
select is(pg_temp.act(2, format('select public.send_chat_message(%L, %L, ''Mine'')', pg_temp.c(), pg_temp.uid(1002)))::jsonb ->> 'mine', 'true', 'the number of somebody else is not taken');
select is((select string_agg(m.text, ', ' order by m.seq) from private.chat_messages m where m.seq > 1), 'One, Two, Three, Mine', 'each has its place');
select is((select count(distinct m.seq) from private.chat_messages m where m.chat_id = pg_temp.c()), 5::bigint, 'and no two share one');
delete from private.chat_messages where text = 'Mine';

-- Paging ----------------------------------------------------------------------------------------
select is(pg_temp.act(2, format('select public.chat_page(%L, null, 2)', pg_temp.c()))::jsonb #>> '{messages,0,text}', 'Three', 'the newest comes first');
select is((select concat_ws(' ', r -> 'more', jsonb_array_length(r -> 'messages')) from (select pg_temp.act(2, format('select public.chat_page(%L, null, 2)', pg_temp.c()))::jsonb r) x), 'true 2', 'and there are older ones');
select is((select concat_ws(' ', r -> 'more', r #>> '{messages,0,text}', jsonb_array_length(r -> 'messages'))
  from (select pg_temp.act(2, format('select public.chat_page(%L, %s, 2)', pg_temp.c(), (select seq from private.chat_messages where id = pg_temp.msg(3))))::jsonb r) x), 'false One 2', 'the page before it, which is the last');

-- Answers ---------------------------------------------------------------------------------------
select is(pg_temp.send(2, pg_temp.c(), 5, 'Yes to that', pg_temp.msg(2))::jsonb -> 'reply', jsonb_build_object('id', pg_temp.msg(2), 'state', 'ok', 'text', 'One', 'photo', false, 'from', pg_temp.uid(1)), 'an answer quotes the message');
select ok(pg_temp.send(1, (select d from private.test_ids), 6, 'Only for 3') like '{%', 'in the other chat');
select is(pg_temp.send(1, pg_temp.c(), 90, 'Look', pg_temp.msg(6)), '22023 reply', 'a message of another chat is not quoted');
select is(pg_temp.send(2, pg_temp.c(), 90, 'Look', pg_temp.msg(6)), 'P0002 not_found', 'and one of a chat you are not in does not exist');

-- Reactions -------------------------------------------------------------------------------------
create function pg_temp.react(n integer, k integer, r text) returns text language sql as $$
  select pg_temp.act(n, format('select public.react_to_chat_message(%L, %L)', pg_temp.msg(k), r))
$$;
select is(pg_temp.react(2, 2, 'party'), '22023 reaction', 'no such reaction');
select is(pg_temp.react(2, 2, 'like')::jsonb -> 'reactions', jsonb_build_array(jsonb_build_object('reaction', 'like', 'count', 1, 'mine', true, 'people', jsonb_build_array(pg_temp.uid(2)))), 'a reaction');
select is(pg_temp.react(2, 2, 'heart')::jsonb #>> '{reactions,0,reaction}', 'heart', 'another takes its place');
select is(pg_temp.react(1, 2, 'heart')::jsonb #>> '{reactions,0,count}', '2', 'two of the same');
select is(pg_temp.seen(1, pg_temp.c(), 2) #>> '{reactions,0,mine}', 'true', 'each sees their own');
select is(pg_temp.react(1, 2, null)::jsonb #>> '{reactions,0,count}', '1', 'and takes it back');

-- What changed ----------------------------------------------------------------------------------
create function pg_temp.changes(n integer, since bigint) returns text language sql as $$
  select coalesce((select string_agg(coalesce(nullif(m.value ->> 'text', ''), m.value ->> 'state'), ', ' order by m.ordinality) from jsonb_array_elements(r -> 'messages') with ordinality m), 'nothing') || ' ' || (r ->> 'reload')
    from (select pg_temp.act(n, format('select public.chat_changes(%L, %s)', pg_temp.c(), coalesce(since::text, 'null')))::jsonb r) x
$$;
create function pg_temp.rev() returns bigint language sql as $$ select c.rev from private.chats c where c.id = pg_temp.c() $$;
create table private.test_rev as select pg_temp.rev() as rev;
select is(pg_temp.changes(2, (select rev from private.test_rev)), 'nothing false', 'nothing new');
select ok(pg_temp.react(1, 3, 'laugh') like '{%', 'a reaction to an older one');
select ok(pg_temp.send(1, pg_temp.c(), 7, 'Four') like '{%', 'and a new one');
select is(pg_temp.changes(2, (select rev from private.test_rev)), 'Two, Four false', 'both come, in their places');
select is(pg_temp.changes(2, null), 'nothing true', 'without a number the app starts again');

-- Deleting --------------------------------------------------------------------------------------
create function pg_temp.del(n integer, k integer, everyone boolean) returns text language sql as $$
  select pg_temp.act(n, format('select public.delete_chat_message(%L, %L)', pg_temp.msg(k), everyone))
$$;
select is(pg_temp.del(2, 7, false), '', '2 deletes one for themselves');
select ok(pg_temp.reads(2, pg_temp.c()) not like '%Four%' and pg_temp.reads(1, pg_temp.c()) like '%Four%', 'it is gone for 2 only');
select is(pg_temp.del(2, 2, true), 'P0002 not_found', 'nobody deletes for everyone what another wrote');
update private.test_rev set rev = pg_temp.rev();
select is(pg_temp.del(1, 2, true), '', '1 deletes a message for everyone');
select is(pg_temp.seen(2, pg_temp.c(), 2) - array['id', 'seq', 'rev', 'at', 'client_id', 'from', 'mine'], '{"state": "deleted", "text": "", "photo": null, "reply": null, "reactions": []}', 'a line stays, without the words');
select is(pg_temp.seen(2, pg_temp.c(), 5) -> 'reply', jsonb_build_object('id', pg_temp.msg(2), 'state', 'unavailable'), 'and no answer quotes it any more');
select is(pg_temp.changes(2, (select rev from private.test_rev)), 'deleted, Yes to that false', 'a phone that has both is told of both');
select is(pg_temp.react(2, 2, 'sad'), 'CF123 deleted', 'it takes no reaction');
select is(pg_temp.send(2, pg_temp.c(), 90, 'What was it', pg_temp.msg(2)), 'CF123 deleted', 'and no answer');
select is(pg_temp.del(1, 2, true), '', 'twice changes nothing');
select is((select m.text from private.chat_messages m where m.id = pg_temp.msg(2)), 'One', 'the words stay 7 days for a report');

-- Unread, delivered, read -----------------------------------------------------------------------
create function pg_temp.ticks(n integer, who integer) returns text language sql as $$
  select concat_ws(' ', case when (p.value ->> 'delivered')::bigint >= m.seq then 'delivered' end, case when (p.value ->> 'read')::bigint >= m.seq then 'read' end)
    from jsonb_array_elements(pg_temp.page(n, pg_temp.c()) #> '{chat,people}') p, private.chat_messages m
   where p.value ->> 'id' = pg_temp.uid(who)::text and m.id = pg_temp.msg(8)
$$;
create function pg_temp.read(n integer, k integer) returns text language sql as $$
  select pg_temp.act(n, format('select public.mark_chat_read(%L, %s)', pg_temp.c(), (select m.seq from private.chat_messages m where m.id = pg_temp.msg(k))))
$$;
select is(pg_temp.read(2, 7), '0', '2 has read everything');
select ok(pg_temp.send(1, pg_temp.c(), 8, 'Five') like '{%' and pg_temp.send(1, pg_temp.c(), 9, 'Six') like '{%', 'two more');
select is(pg_temp.ticks(1, 2), '', 'sent');
select is(pg_temp.unread(2), '2 2', 'two are not read');
select is(pg_temp.unread(1), '2 2', 'for 1 the two that 2 wrote: your own do not count');
select is(pg_temp.ticks(1, 2), 'delivered', 'the list was loaded: delivered');
select is(pg_temp.read(2, 8), '1', '2 reads the first');
select is(pg_temp.ticks(1, 2), 'delivered read', 'read');
select is(pg_temp.act(2, 'select public.set_show_read(false)'), '', '2 switches "read" off');
select is(pg_temp.ticks(1, 2), 'delivered', '1 does not see it any more');
select is(pg_temp.page(2, pg_temp.c()) #> '{chat,people}' @> '[{"read": 0}]', false, 'and 2 sees nobody''s');
select is((select count(*) from jsonb_array_elements(pg_temp.page(2, pg_temp.c()) #> '{chat,people}') p where p.value -> 'read' <> 'null'), 0::bigint, 'not one');
select is(pg_temp.list(2) ->> 'show_read', 'false', 'the switch is in the list');
select is(pg_temp.act(2, format('select public.mark_chat_read(%L, 999999)', pg_temp.c())), '0', 'a place that is not there yet');
select ok(pg_temp.send(1, pg_temp.c(), 10, 'Seven') like '{%', 'another');
select is(pg_temp.unread(2), '1 1', 'does not count what comes later as read');

-- Pushes ----------------------------------------------------------------------------------------
delete from private.push_outbox;
update private.chat_counts set n = 0;
select ok(pg_temp.send(1, pg_temp.c(), 11, 'A secret plan') like '{%', 'one more');
select is(pg_temp.push(2), 'Person1 | 2 new messages | waiting', 'a push with the name and how many, and never the words');
select is((select o.target || jsonb_build_object('kind', o.kind, 'collapse', o.collapse) from private.push_outbox o), jsonb_build_object('screen', 'chat', 'chatId', pg_temp.c(), 'kind', 'message', 'collapse', 'chat:' || pg_temp.c()), 'it opens the chat');
select ok(pg_temp.send(1, pg_temp.c(), 12, 'More') like '{%', 'and another');
select is(pg_temp.push(2), 'Person1 | 2 new messages | dropped | replaced, Person1 | 3 new messages | waiting', 'takes its place');
update private.push_outbox set status = 'sent' where status = 'waiting';
select ok(pg_temp.send(1, pg_temp.c(), 13, 'More') like '{%', 'soon after one went');
select ok((select o.next_at = now() + interval '30 seconds' from private.push_outbox o where o.status = 'waiting'), 'the next waits its turn');
select is(private.badge_count(pg_temp.uid(2)), 4, 'the number on the icon has them');
select is(pg_temp.read(2, 13), '0', '2 reads');
select is((select count(*) from private.push_outbox o where o.status = 'waiting'), 0::bigint, 'and the one that waited does not go');
delete from private.push_outbox;
select is(pg_temp.act(2, format('select public.set_chat_open(%L, true)', pg_temp.c())), '', 'the chat is on the screen');
select ok(pg_temp.send(1, pg_temp.c(), 14, 'Now') like '{%' and pg_temp.push(2) = 'nothing', 'no push');
update private.chat_members set open_until = now() - interval '1 second' where open_until is not null;
select ok(pg_temp.send(1, pg_temp.c(), 15, 'Now') like '{%' and pg_temp.push(2) like '%2 new messages | waiting', '45 seconds later there is');
delete from private.push_outbox;
select is(pg_temp.act(2, format('select public.mute_chat(%L, true)', pg_temp.c())), '', 'muted');
select ok(pg_temp.send(1, pg_temp.c(), 16, 'Now') like '{%' and pg_temp.push(2) = 'nothing', 'no push');
select is(pg_temp.unread(2), '0 3', 'its own number stays, and is not in the total');
select is(private.badge_count(pg_temp.uid(2)), 0, 'nor on the icon');
select is(pg_temp.act(2, format('select public.mute_chat(%L, false)', pg_temp.c())), '', 'and again not');
select is(pg_temp.push(1), 'nothing', 'nobody gets one for their own');
insert into public.hidden_people (user_id, hidden_user_id) values (pg_temp.uid(2), pg_temp.uid(1));
select ok(pg_temp.send(1, pg_temp.c(), 17, 'Now') like '{%' and pg_temp.push(2) = 'nothing', 'nor from somebody they hid');

-- Clearing --------------------------------------------------------------------------------------
select is(pg_temp.act(2, format('select public.clear_chat(%L)', pg_temp.c())), '', '2 deletes the chat');
select is(pg_temp.reads(2, pg_temp.c()) || ' ' || pg_temp.unread(2), 'nothing 0 none', 'it is empty and not in the list');
select ok(pg_temp.reads(1, pg_temp.c()) like '%Seven%', '1 still has it');
select ok(pg_temp.send(1, pg_temp.c(), 18, 'Fresh', pg_temp.msg(17)) like '{%', 'until somebody writes');
select is(pg_temp.reads(2, pg_temp.c()) || ' ' || pg_temp.unread(2), 'Fresh 1 1', 'then it has the new one');
select is(pg_temp.seen(2, pg_temp.c(), 18) #>> '{reply,state}', 'unavailable', 'which does not bring back what it answers');

-- Limits ----------------------------------------------------------------------------------------
delete from private.chat_counts;
select is((select count(*) from generate_series(101, 130) k where pg_temp.send(1, pg_temp.c(), k, 'Quick') like '{%'), 30::bigint, '30 in a minute');
select is(pg_temp.send(1, pg_temp.c(), 131, 'Quick'), 'CF122 minute', 'and not one more');
select is(pg_temp.send(1, (select d from private.test_ids), 131, 'Quick'), 'CF122 minute', 'in any chat');
select ok(pg_temp.send(1, pg_temp.c(), 130, 'Quick') like '{%', 'sending again what was saved is always answered');
update private.chat_counts set since = now() - interval '1 minute' where what = 'messages_minute';
select ok(pg_temp.send(1, pg_temp.c(), 131, 'Quick') like '{%', 'a minute later it goes');
update private.chat_counts set n = 1000 where what = 'messages_day';
select is(pg_temp.send(1, pg_temp.c(), 132, 'Quick'), 'CF122 day', '1,000 in a day');
select is((select count(*) from generate_series(1, 60) k where pg_temp.react(2, 18, case when k % 2 = 0 then 'like' else 'wow' end) like '{%') || ' ' || pg_temp.react(2, 18, 'sad'), '60 CF122 minute', '60 reactions in a minute');
select is((select count(*) from generate_series(1, 60) k where pg_temp.act(3, 'select public.start_chat_photo()') like '{%') || ' ' || pg_temp.act(3, 'select public.start_chat_photo()'), '60 CF122 photos', 'and 60 photos in a day');

select * from finish();
rollback;
