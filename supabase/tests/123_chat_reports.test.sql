-- Reporting a message or a photo, and that the team sees nothing of a chat but what was reported (D129).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('12300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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

insert into auth.users (id, phone) select pg_temp.uid(n), '92300123' || lpad(n::text, 4, '0') from generate_series(1, 9) n;
update public.users set display_name = 'Person' || right(id::text, 1) || ' Example';
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into private.meeting_terms_acceptances (user_id, version, adult)
select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 9) n;

-- 1 and 2 are friends, and write twelve messages in turn. 8 and 9 are in the team.
insert into public.admins (user_id) values (pg_temp.uid(8));
select pg_temp.befriend(1, 2), pg_temp.befriend(1, 3);
create table private.test_ids as select pg_temp.chat(1, 2) as c;
create function pg_temp.c() returns uuid language sql as $$ select c from private.test_ids $$;
select ok(pg_temp.send(2 - k % 2, pg_temp.c(), k, 'secret ' || k) like '{%', 'message ' || k) from generate_series(1, 12) k;
create function pg_temp.report(n integer, k integer, reason text default 'Rude or hateful') returns text language sql as $$
  select pg_temp.act(n, format('select public.report_chat_message(%L, %L, ''A note'')', pg_temp.msg(k), reason))
$$;
create function pg_temp.report_of(k integer) returns uuid language sql as $$
  select r.id from private.people_reports r where r.kind = 'message' and r.thing = pg_temp.msg(k)::text order by r.created_at desc limit 1
$$;
create function pg_temp.opens(n integer, k integer) returns text language sql as $$
  select pg_temp.act(n, format('select public.team_open_chat_report(%L)', pg_temp.report_of(k)))
$$;
create function pg_temp.queue() returns jsonb language sql as $$ select pg_temp.act(9, 'select public.team_people_reports()')::jsonb $$;

-- Before anything is reported -------------------------------------------------------------------
select is(pg_temp.reads(n, pg_temp.c()), 'P0002 not_found', 'person ' || n || ' of the team does not open the chat') from generate_series(8, 9) n;
select is(pg_temp.queue() -> 'open', '[]', 'nothing in the queue');
select is(pg_temp.act(9, format('select public.team_open_chat_report(%L)', x)), 'P0002 not_found', 'there is nothing to open') from unnest(array[pg_temp.c(), pg_temp.msg(6), gen_random_uuid(), null]) x;
select is(pg_temp.act(9, format('select public.team_remove_chat_message(%L, ''A reason'')', pg_temp.msg(6))), 'P0002 not_found', 'and nothing to remove');

-- A report --------------------------------------------------------------------------------------
select is(pg_temp.report(0, 6), '42501', 'signed out');
select is(pg_temp.report(3, 6), 'P0002 not_found', 'somebody who is not in the chat');
select is(pg_temp.report(9, 6), 'P0002 not_found', 'nor the team');
select is(pg_temp.report(2, 6), '22023 yourself', 'your own');
select is(pg_temp.report(1, 6, 'Because'), '22023 reason', 'a reason that is not on the list');
select is(pg_temp.report(1, 6)::jsonb ->> 'status', 'open', '1 reports a message of 2');
select is(pg_temp.report(1, 6)::jsonb ->> 'id', pg_temp.report_of(6)::text, 'twice is one report');
select is((select string_agg(c.text || case when c.reported then ' reported' else '' end, ', ' order by c.place) from private.chat_report_messages c),
  'secret 1, secret 2, secret 3, secret 4, secret 5, secret 6 reported, secret 7, secret 8, secret 9, secret 10, secret 11', 'the copy has it with 5 before and 5 after, and not the twelfth');
select is(pg_temp.queue() #> '{open,0,reports,0,snapshot}', '{"name": "Person2 Example", "chat": "friends", "photo": false}', 'the queue says of whom');
select ok(pg_temp.queue()::text not like '%secret%', 'and has none of the words');
select is(pg_temp.queue() #>> '{open,0,person,name}', 'Person2 Example', 'the writer');
select is((select count(*) from private.chat_report_openings), 0::bigint, 'looking at the queue opens nothing');

-- Opening it ------------------------------------------------------------------------------------
select is(pg_temp.opens(0, 6), '42501', 'signed out');
select is(pg_temp.opens(n, 6), '42501', 'person ' || n || ' does not open it') from generate_series(1, 3) n;
select is(jsonb_array_length(pg_temp.opens(9, 6)::jsonb -> 'messages'), 11, 'the team does');
select is((pg_temp.opens(8, 6)::jsonb #> '{messages,5}') - 'at', jsonb_build_object('reported', true, 'from', jsonb_build_object('id', pg_temp.uid(2), 'name', 'Person2 Example'), 'text', 'secret 6', 'photo', null, 'state', 'ok'), 'and reads it');
select is((select string_agg(right(o.opened_by::text, 1), ', ' order by o.id) from private.chat_report_openings o where o.report_id = pg_temp.report_of(6)), '9, 8', 'each opening is in the log, with who');
select is((select string_agg(o.value ->> 'by', ', ' order by o.ordinality) from jsonb_array_elements(pg_temp.opens(9, 6)::jsonb -> 'opened') with ordinality o), 'Person9 Example, Person8 Example, Person9 Example', 'and on the page');
select ok(pg_temp.act(1, format('select public.report_person(%L, ''Something else'')', pg_temp.uid(2))) like '{%', 'a report of the person');
select is(pg_temp.act(9, format('select public.team_open_chat_report(%L)', (select r.id from private.people_reports r where r.kind = 'person'))), 'P0002 not_found', 'opens no chat');
select is(pg_temp.act(2, format('select public.delete_chat_message(%L, true)', pg_temp.msg(6))), '', '2 deletes the message');
select is(pg_temp.opens(9, 6)::jsonb #>> '{messages,5,text}', 'secret 6', 'the copy is as it was');
select ok(pg_temp.opens(9, 6) not like '%secret 12%', 'and nothing comes to it');

-- No other way in. A new function that reads a chat belongs on neither list ------------------------
select is((
  select string_agg(p.proname, ', ' order by p.proname) from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.prosrc ~ 'private\.(chats|chat_members|chat_messages|chat_page|chat_view|chat_visible|chat_message_view|chat_report_messages|my_message|my_chat_member|my_chat_data)\M'
     and p.prosrc !~ 'private\.chat_me\(\)'), 'team_open_chat_report, team_remove_chat_message', 'every function that touches a chat asks who is in it, but the two for a report');
select is_empty($$ select p.proname from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
  and p.prosrc ~ 'private\.chat_(messages|visible|message_view)\M' and p.prosrc ~ '(require_team|is_admin)' and p.proname not in ('team_open_chat_report', 'team_remove_chat_message', 'may_read_chat_photo') $$,
  'and none of them asks for the team instead');
select is_empty($$ select v.schemaname, v.viewname from pg_views v where v.schemaname in ('public', 'private') and v.definition ~ '\mchats?(_|\M)' $$, 'there is no view of a chat');
select is(pg_temp.act(9, 'select public.my_chats()')::jsonb -> 'chats', '[]', 'the team has no chats of others in its list');
select is_empty($$ select q from unnest(array['select text from private.chat_messages', 'select text from private.chat_report_messages', 'select private.my_chat_data(null)',
  'delete from private.chat_report_openings', 'insert into private.chat_report_openings (report_id) values (null)']) q where pg_temp.act(9, q) not like '42501%' $$, 'nor another way to the tables, or to the log');

-- Removing it -----------------------------------------------------------------------------------
delete from public.notifications;
select is(pg_temp.act(1, format('select public.team_remove_chat_message(%L, ''A reason'')', pg_temp.msg(6))), '42501', 'only the team');
select is(pg_temp.act(9, format('select public.team_remove_chat_message(%L, '' '')', pg_temp.msg(6))), '22023 reason', 'with a reason');
select is(pg_temp.act(9, format('select public.team_remove_chat_message(%L, ''Not kind'', array[%L]::uuid[])', pg_temp.msg(6), pg_temp.report_of(6))), '', 'removes it');
select is(pg_temp.seen(n, pg_temp.c(), 6) ->> 'state', 'removed', 'for person ' || n) from generate_series(1, 2) n;
select is((select r.status from private.people_reports r where r.id = pg_temp.report_of(6)), 'message_removed', 'the report is answered');
select is((select string_agg(n.title || ' | ' || n.body, ', ') from public.notifications n where n.user_id = pg_temp.uid(2)), 'The Commotion team removed a message you sent | Not kind', 'the writer reads why');
select is((select w.push_title || ' | ' || w.push_body from private.push_words w where w.key_start = 'chat_message'), 'A message from the Commotion team | Open the app to read it.', 'and a locked screen does not say it');
select is(pg_temp.act(9, format('select public.team_remove_chat_message(%L, ''Again'')', pg_temp.msg(6))), '55000 removed', 'once');
select is(pg_temp.report(1, 6), 'P0002 not_found', 'it is not reported again');
select is(pg_temp.act(9, format('select public.team_remove_chat_message(%L, ''A reason'')', pg_temp.msg(8))), 'P0002 not_found', 'one beside it, that nobody reported, stays');

-- A photo ---------------------------------------------------------------------------------------
create function pg_temp.photo(n integer) returns uuid language plpgsql as $$
declare
  v jsonb := pg_temp.act(n, 'select public.start_chat_photo()')::jsonb;
begin
  if not public.finish_chat_photo((v ->> 'id')::uuid, 1200, 1600) then raise exception 'not finished'; end if;
  return (v ->> 'id')::uuid;
end $$;
create function pg_temp.path(k integer) returns text language sql as $$
  select p.path from private.chat_photos p join private.chat_messages m on m.photo_id = p.id where m.id = pg_temp.msg(k)
$$;
-- Whether the policy lets each of these people have the file: 1 yes, 0 no.
create function pg_temp.files(k integer, people integer[]) returns text language plpgsql as $$
declare
  r text := '';
  n integer;
begin
  foreach n in array people loop
    perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
      else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
    r := r || private.may_read_chat_photo(pg_temp.path(k))::integer;
  end loop;
  return r;
end $$;
select ok(pg_temp.act(2, 'select public.start_chat_photo()')::jsonb ->> 'path' ~ ('^' || pg_temp.uid(2) || '/[0-9a-f-]{36}\.jpg$'), 'a photo goes in the folder of its person');
select is(pg_temp.send(2, pg_temp.c(), 20, '', null, (select p.id from private.chat_photos p where p.ready_at is null)), '22023 photo', 'a photo without its file is not sent');
select is(pg_temp.send(1, pg_temp.c(), 20, '', null, pg_temp.photo(2)), '22023 photo', 'nor that of somebody else');
create table private.test_photo as select pg_temp.photo(2) as id;
select is(pg_temp.send(2, pg_temp.c(), 20, '', null, (select id from private.test_photo))::jsonb -> 'photo', jsonb_build_object('id', (select id from private.test_photo), 'state', 'ok', 'path', pg_temp.path(20), 'width', 1200, 'height', 1600), 'a photo without words');
select is(pg_temp.send(2, pg_temp.c(), 21, 'Again', null, (select id from private.test_photo)), '22023 photo', 'once');
select is(pg_temp.files(20, array[1, 2, 3, 4, 8, 9, 0]), '1100000', 'the two open it, and nobody else');
select set_config('storage.operation', 'storage.object.list', true);
select is(pg_temp.files(20, array[1, 2]), '00', 'nobody lists a folder');
select set_config('storage.operation', '', true);
create table private.test_rev (rev bigint, sender jsonb);
-- Everything the sender's phone can ask, and who hears something on the live line.
create function pg_temp.sender() returns jsonb language sql as $$
  select jsonb_build_array(pg_temp.page(2, pg_temp.c()), pg_temp.act(2, format('select public.chat_changes(%L, 0)', pg_temp.c()))::jsonb,
    pg_temp.act(2, 'select public.my_chats()')::jsonb, pg_temp.files(20, array[2]), (select count(*) from public.notifications n where n.user_id = pg_temp.uid(2)))
$$;
create function pg_temp.new_for(n integer) returns text language sql as $$
  select coalesce((select string_agg(coalesce(m.value #>> '{photo,state}', 'no photo'), ', ') from jsonb_array_elements(
    pg_temp.act(n, format('select public.chat_changes(%L, %s)', pg_temp.c(), (select t.rev from private.test_rev t)))::jsonb -> 'messages') m), 'nothing')
$$;
create table private.test_line (who uuid, payload jsonb);
create or replace function private.chat_line(p_to uuid, p_payload jsonb) returns void language sql security definer set search_path = '' as $$
  insert into private.test_line (who, payload) values (p_to, p_payload)
$$;
create function pg_temp.heard() returns text language sql as $$
  select coalesce(string_agg(right(l.who::text, 1) || ' ' || (l.payload ->> 'what'), ', '), 'nothing') from private.test_line l
$$;
select pg_temp.reads(n, pg_temp.c()) from generate_series(1, 2) n;
insert into private.test_rev select c.rev, pg_temp.sender() from private.chats c where c.id = pg_temp.c();
delete from private.test_line;
select is(pg_temp.report(1, 20)::jsonb ->> 'status', 'open', '1 reports it');
select is(pg_temp.heard(), '1 messages', 'the line tells everybody but the sender');
select is(pg_temp.files(20, array[1]), '0', 'one report, and the other does not open it');
select is(pg_temp.seen(1, pg_temp.c(), 20) #>> '{photo,state}' || coalesce(pg_temp.seen(1, pg_temp.c(), 20) #>> '{photo,path}', ' without a path'), 'hidden without a path', 'it is hidden for 1');
select is(pg_temp.new_for(1), 'hidden', 'and a phone that has it is told');
select is(pg_temp.files(20, array[2]), '1', 'the sender still opens it');
select is(pg_temp.new_for(2), 'nothing', 'has nothing new');
select is(pg_temp.sender(), (select t.sender from private.test_rev t), 'and sees no difference anywhere');
select is(pg_temp.files(20, array[8, 9]), '00', 'the team does not see it from the queue');
select is(pg_temp.opens(9, 20)::jsonb #>> '{messages,5,photo,path}', pg_temp.path(20), '9 opens the report');
select is(pg_temp.files(20, array[8, 9]), '01', 'and sees the photo; 8 did not');
delete from private.test_line;
select is(pg_temp.act(9, format('select public.team_dismiss_people_reports(array[%L]::uuid[])', pg_temp.report_of(20))), '1', 'it can stay');
select is(pg_temp.heard(), '1 messages', 'the others look again');
select is(pg_temp.new_for(1) || ' ' || pg_temp.files(20, array[1, 2]), 'ok 11', 'and it is there again');
select is(pg_temp.sender(), (select t.sender from private.test_rev t), 'the sender never knew');
select is(pg_temp.report(1, 20)::jsonb ->> 'status', 'dismissed', 'the same person does not hide it again');
update private.test_rev set rev = (select c.rev from private.chats c where c.id = pg_temp.c());
select is(pg_temp.report(1, 10)::jsonb ->> 'status', 'open', 'a report of words');
select is((select c.rev from private.chats c where c.id = pg_temp.c()), (select rev from private.test_rev), 'shows on no phone');
select is(pg_temp.act(2, format('select public.delete_chat_message(%L, true)', pg_temp.msg(20))) || pg_temp.files(20, array[1, 2, 8, 9]), '0001', 'deleted, it opens for nobody but whoever judges it');

-- A photo that the team removes ------------------------------------------------------------------
select ok(pg_temp.send(2, pg_temp.c(), 22, '', null, pg_temp.photo(2)) like '{%' and pg_temp.report(1, 22, 'Makes me feel unsafe') like '{%', 'another photo is reported');
select is(pg_temp.files(22, array[1, 2]), '01', 'hidden for 1 only');
delete from public.notifications;
select is(pg_temp.act(9, format('select public.team_remove_chat_message(%L, ''Not a photo for here'')', pg_temp.msg(22))), '', 'the team removes it');
select is(pg_temp.files(22, array[1, 2]), '00', 'now nobody opens it');
select is(pg_temp.seen(2, pg_temp.c(), 22) ->> 'state', 'removed', 'the sender sees that it was removed');
select is((select string_agg(n.title || ' | ' || n.body, ', ') from public.notifications n where n.user_id = pg_temp.uid(2)), 'The Commotion team removed a message you sent | Not a photo for here', 'and reads the reason, and nothing about who reported it');
select ok(not exists (select 1 from public.notifications n where to_jsonb(n)::text like '%' || pg_temp.uid(1) || '%' or to_jsonb(n)::text like '%Person1%' or to_jsonb(n)::text like '%unsafe%'), 'nor what they said');

-- After the end ---------------------------------------------------------------------------------
select is(pg_temp.act(2, format('select public.block_person(%L)', pg_temp.uid(1))), '', '2 blocks 1');
select is(pg_temp.report(1, 12)::jsonb ->> 'status', 'open', 'which does not keep 1 from reporting');
update private.chat_messages set deleted_at = now() - interval '7 days' where id = pg_temp.msg(4);
select is(pg_temp.report(1, 4), 'P0002 not_found', 'a message that was deleted 7 days ago is gone');

-- The bucket ------------------------------------------------------------------------------------
create function pg_temp.bucket() returns setof text language plpgsql as $$
begin
  if to_regclass('storage.buckets') is null then
    return next extensions.skip('no storage here', 1);
    return;
  end if;
  return next extensions.is((select concat_ws(' ', b.public, b.file_size_limit, b.allowed_mime_types) from storage.buckets b where b.id = 'chat-photos'), 'f 5242880 {image/jpeg}', 'private, 5 MB, only JPEG');
  return next extensions.is((select string_agg(p.policyname || ' ' || p.cmd, ', ') from pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects' and concat(p.qual, p.with_check) like '%chat-photos%'), 'chat-photos: read what the chat shows SELECT', 'there is no policy to add a file');
  return next extensions.is(pg_temp.act(2, format('insert into storage.objects (bucket_id, name) values (''chat-photos'', %L)', pg_temp.uid(2) || '/' || pg_temp.uid(77) || '.jpg')), '42501', 'so a phone cannot put one there past the function that cleans it');
end $$;
select * from pg_temp.bucket();

select * from finish();
rollback;
