-- How long a chat is kept, what stays when an account is deleted and erased, and the export (D121, D129).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('12400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

insert into auth.users (id, phone) select pg_temp.uid(n), '92300124' || lpad(n::text, 4, '0') from generate_series(1, 9) n;
update public.users set display_name = 'Person' || right(id::text, 1) || ' Example';
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into private.meeting_terms_acceptances (user_id, version, adult)
select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 9) n;

-- 1 and 2 are friends, 2 and 3 too, and the three have a group.
select pg_temp.befriend(1, 2), pg_temp.befriend(2, 3);
create table private.test_ids as select pg_temp.chat(1, 2) as c, pg_temp.chat(2, 3) as d, private.open_group_chat(pg_temp.uid(500), 'Walk', now() + interval '1 day') as g;
create function pg_temp.c() returns uuid language sql as $$ select c from private.test_ids $$;
create function pg_temp.g() returns uuid language sql as $$ select g from private.test_ids $$;
select private.join_group_chat(pg_temp.g(), pg_temp.uid(n)) from generate_series(1, 3) n;
create function pg_temp.photo(n integer) returns uuid language plpgsql as $$
declare
  v jsonb := pg_temp.act(n, 'select public.start_chat_photo()')::jsonb;
begin
  perform public.finish_chat_photo((v ->> 'id')::uuid, 1200, 1600);
  return (v ->> 'id')::uuid;
end $$;
create function pg_temp.clean() returns text language sql as $$ select concat_ws(' ', s.step, s.error) from private.clean_chats_job() s $$;
create function pg_temp.waiting() returns text language sql as $$
  select coalesce(string_agg(split_part(f.path, '/', 1), ', ' order by f.path), 'nothing') from private.files_to_erase f where f.bucket_id = 'chat-photos'
$$;
-- Read in functions of their own, so that they see what an earlier part of the same line did.
create function pg_temp.words() returns text language sql as $$
  select string_agg(m.text, ', ' order by m.seq) from private.chat_messages m where m.deleted_at is not null
$$;
create function pg_temp.photos() returns bigint language sql as $$ select count(*) from private.chat_photos $$;
create function pg_temp.copies() returns bigint language sql as $$ select count(*) from private.chat_report_messages $$;

select ok(pg_temp.send(1, pg_temp.c(), 1, 'The green scarf') like '{%', '1 writes');
select ok(pg_temp.send(1, pg_temp.c(), 2, '', null, pg_temp.photo(1)) like '{%', 'and sends a photo');
select ok(pg_temp.send(2, pg_temp.c(), 3, 'Nice', pg_temp.msg(1)) like '{%', '2 answers');
select ok(pg_temp.act(1, format('select public.react_to_chat_message(%L, ''heart'')', pg_temp.msg(3))) like '{%', '1 reacts');
select ok(pg_temp.send(1, pg_temp.g(), 4, 'My green scarf again') like '{%' and pg_temp.send(2, pg_temp.g(), 5, 'Something rude') like '{%', 'in the group');
select ok(pg_temp.act(3, format('select public.report_chat_message(%L, ''Rude or hateful'')', pg_temp.msg(5))) like '{%', '3 reports what 2 wrote there');
select ok(pg_temp.act(2, format('select public.report_chat_message(%L, ''Something else'')', pg_temp.msg(1))) like '{%', 'and 2 what 1 wrote');

-- The export ------------------------------------------------------------------------------------
select ok(private.my_chat_data(pg_temp.uid(2))::text like '%"text": "Nice"%', 'what 2 wrote is in the export');
select ok(private.my_chat_data(pg_temp.uid(2))::text not like '%scarf%', 'and nothing that others wrote');
select is(private.my_chat_data(pg_temp.uid(1)) #>> '{reactions,0,reaction}', 'heart', 'a reaction');
select is((select string_agg(c.value ->> 'with', ', ' order by c.value ->> 'with') from jsonb_array_elements(private.my_chat_data(pg_temp.uid(1)) -> 'chats') c), 'Person2, Walk', 'with whom');
select is(private.my_chat_data(pg_temp.uid(4)), '{"show_read": true, "chats": [], "reactions": []}', 'somebody without a chat');

-- An account is deleted -------------------------------------------------------------------------
select private.archive_account(pg_temp.uid(1));
select is(pg_temp.page(2, pg_temp.c()) #> '{chat,person}', 'null', 'the name is gone at once');
select is(pg_temp.page(2, pg_temp.c()) #>> '{chat,state}', 'closed', 'the chat is closed');
select is(pg_temp.reads(2, pg_temp.c()), 'The green scarf, , Nice', 'the messages are there, from nobody');
select is(pg_temp.seen(2, pg_temp.c(), 1) -> 'from', 'null', 'not even an id');
select is(pg_temp.seen(2, pg_temp.c(), 2) #>> '{photo,state}', 'gone', 'the photo does not open');
select is(pg_temp.seen(2, pg_temp.c(), 3) #> '{reactions,0,people}', '[]', 'the reaction is from nobody');
select is(pg_temp.send(2, pg_temp.c(), 6, 'Are you there'), 'CF121 closed', 'nobody can be written to who is not there');
select ok(pg_temp.page(2, pg_temp.c())::text not like '%Person1%' and pg_temp.page(3, pg_temp.g())::text not like '%Person1%', 'no name anywhere, in the group either');
select is(pg_temp.page(3, pg_temp.g()) #>> '{chat,count}', '2', 'where two are left');
select is(pg_temp.act(2, format('select public.friend_chat(%L)', pg_temp.uid(1))), 'P0002 not_found', 'and it is not found by the id');

-- And comes back --------------------------------------------------------------------------------
select is(private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(1))), '[]'::jsonb, 'the team puts it back');
select is(pg_temp.page(2, pg_temp.c()) #>> '{chat,person,name}' || ' ' || (pg_temp.page(2, pg_temp.c()) #>> '{chat,state}'), 'Person1 open', 'name and chat are back');
select is(pg_temp.seen(2, pg_temp.c(), 2) #>> '{photo,state}', 'ok', 'the photo too');
select is(pg_temp.page(3, pg_temp.g()) #>> '{chat,count}', '3', 'and the third in the group');

-- The erase, 30 days later ----------------------------------------------------------------------
select private.archive_account(pg_temp.uid(1));
update private.archived_accounts set erase_after = now() where restored_at is null;
select is((select concat_ws(' ', s.step, s.error) from private.daily_step('erase_accounts') s), 'erase_accounts', 'the erase runs');
select is(pg_temp.reads(2, pg_temp.c()), 'Nice', 'what 1 wrote is gone, and what 2 wrote stays');
select is(pg_temp.seen(2, pg_temp.c(), 3) -> 'reply' || (pg_temp.seen(2, pg_temp.c(), 3) -> 'reactions'), 'null'::jsonb || '[]'::jsonb, 'without what it answered, and the reaction');
select is(pg_temp.reads(3, pg_temp.g()), 'Something rude', 'in the group too');
select is((select string_agg(x.text, ', ' order by x.place) from private.chat_report_messages x), 'Something rude', 'and out of the copy in a report about somebody else');
select is((select count(*) from private.people_reports r where r.kind = 'message'), 1::bigint, 'the report about 1 is gone');
select is((select count(*) from private.chat_photos p), 0::bigint, 'nothing of the photo');
select is_empty(format($$ select 1 from (select to_jsonb(m)::text as line from private.chat_messages m union all select to_jsonb(e)::text from private.chat_members e
  union all select to_jsonb(p)::text from private.chat_photos p union all select to_jsonb(x)::text from private.chat_report_messages x) w where w.line like '%%' || %L || '%%' or w.line like '%%scarf%%' $$, pg_temp.uid(1)), 'and nothing says who it was');

-- The nightly cleaning --------------------------------------------------------------------------
select is(pg_temp.clean(), 'clean_chats', 'it runs, and says so in the log');
select ok(pg_temp.send(2, (select d from private.test_ids), k, 'To three ' || k) like '{%', 'message ' || k) from generate_series(10, 13) k;
select ok(pg_temp.send(2, (select d from private.test_ids), 14, 'Look', null, pg_temp.photo(2)) like '{%', 'and a photo');
select is(pg_temp.act(2, format('select public.delete_chat_message(%L, true)', pg_temp.msg(k))), '', 'deleted for everyone') from unnest(array[10, 14]) k;
select is(pg_temp.clean() || ' ' || pg_temp.words(), 'clean_chats To three 10, Look', 'the words are kept for a report');
update private.chat_messages set deleted_at = now() - interval '7 days' where deleted_at is not null;
update private.chat_photos set created_at = now() - interval '7 days';
select is(pg_temp.clean() || ' ' || pg_temp.words(), 'clean_chats , ', 'and gone after 7 days');
select is((select count(*) from private.chat_photos) || ' ' || pg_temp.waiting(), '0 ' || pg_temp.uid(2), 'the photo with them: its file waits for the storage service');
select is(pg_temp.reads(3, (select d from private.test_ids)), 'deleted, To three 11, To three 12, To three 13, deleted', 'a line stays in the chat');

select is(pg_temp.act(2, format('select public.clear_chat(%L)', (select d from private.test_ids))), '', '2 deletes the chat');
select is(pg_temp.act(3, format('select public.delete_chat_message(%L, false)', pg_temp.msg(12))), '', 'and 3 one message');
select is(pg_temp.clean() || ' ' || pg_temp.reads(3, (select d from private.test_ids)), 'clean_chats deleted, To three 11, To three 13, deleted', '3 still has the others');
select is((select count(*) from private.chat_messages m where m.id = pg_temp.msg(12)), 0::bigint, 'what both deleted is gone for good');

delete from private.files_to_erase;
select isnt(pg_temp.photo(3), null, 'a photo that is never sent');
select is(pg_temp.clean() || ' ' || pg_temp.photos(), 'clean_chats 1', 'waits for a day');
update private.chat_photos set created_at = now() - interval '1 day';
select is(pg_temp.clean() || ' ' || pg_temp.photos() || ' ' || pg_temp.waiting(), 'clean_chats 0 ' || pg_temp.uid(3), 'and goes');

-- A group, and a report in it -------------------------------------------------------------------
update private.chats set closes_at = now() - interval '29 days' where id = pg_temp.g();
select is(pg_temp.clean() || ' ' || pg_temp.reads(2, pg_temp.g()), 'clean_chats Something rude', 'a group can be read for 30 days after it closed');
update private.chats set closes_at = now() - interval '30 days' where id = pg_temp.g();
select is(pg_temp.clean() || ' ' || pg_temp.reads(2, pg_temp.g()), 'clean_chats Something rude', 'and longer while a report in it has its copy');
update private.people_reports set status = 'dismissed', answered_at = now() - interval '29 days' where kind = 'message';
select is(pg_temp.clean() || ' ' || pg_temp.copies(), 'clean_chats 1', 'which stays for 30 days after the answer');
update private.people_reports set answered_at = now() - interval '30 days' where kind = 'message';
select is(pg_temp.clean() || ' ' || pg_temp.copies() || ' ' || pg_temp.reads(2, pg_temp.g()), 'clean_chats 0 P0002 not_found', 'then both are gone');
select is((select count(*) from private.people_reports r where r.kind = 'message'), 1::bigint, 'the report itself stays, without the words');

select * from finish();
rollback;
