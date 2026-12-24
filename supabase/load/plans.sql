-- The plans of what a screen asks, statements inside functions too: everything over 5 ms, for a person with a full year.
\set ON_ERROR_STOP off
load 'auto_explain';
set auto_explain.log_min_duration = 5;
set auto_explain.log_analyze = on;
set auto_explain.log_buffers = on;
set auto_explain.log_nested_statements = on;
set client_min_messages = log;
select user_id as me from load.counted group by 1 order by count(*) desc offset 50 limit 1 \gset
select user_id as verified from load.counted v join load.people p on p.id = v.user_id where p.verified group by 1 order by count(*) desc offset 50 limit 1 \gset
select a as friend from load.friends order by n limit 1 \gset
select set_config('request.jwt.claims', json_build_object('sub', :'verified', 'role', 'authenticated')::text, false);
set role authenticated;
\o /dev/null
\echo == season_board
select public.season_board('Lahore');
\echo == my_challenges
select public.my_challenges('Lahore');
\echo == my_events
select public.my_events();
\echo == explore_cafes
select public.explore_cafes();
\echo == my_challenge_cafes
select public.my_challenge_cafes('Lahore');
\echo == community_events
select public.community_events();
\echo == communities_meet_at
select public.communities_meet_at();
\echo == community_board
select public.community_board('Lahore');
\echo == my_hangouts
select public.my_hangouts();
\echo == season_result_to_open
select public.season_result_to_open('Lahore');
\echo == my_past_seasons
select public.my_past_seasons('Lahore');
\echo == event_page
select public.event_page(id) from public.events where starts_at > now() order by starts_at limit 1;
\echo == cards, rewards and visits through the row rules
select *, (select to_jsonb(b) from public.brands b where b.id = c.brand_id) from public.cards c where user_id = :'verified';
select * from public.rewards where user_id = :'verified' and voided_at is null;
select v.*, (select jsonb_agg(l) from public.punch_ledger l where l.visit_id = v.id) from public.visits v where user_id = :'verified' order by created_at desc limit 200;
select * from public.cafes;
select c.*, (select jsonb_agg(m) from public.community_members m where m.community_id = c.id and m.user_id = :'verified') from public.communities c order by name;
reset role;
select set_config('request.jwt.claims', json_build_object('sub', :'friend', 'role', 'authenticated')::text, false);
set role authenticated;
\echo == my_chats
select public.my_chats();
\echo == chat_page
select public.chat_page((public.my_chats() -> 'chats' -> 0 ->> 'id')::uuid, null, 50);
reset role;

-- Foreign keys with no index behind them: deleting the parent reads the whole child table.
reset client_min_messages;
\o
select c.conrelid::regclass as child, string_agg(a.attname, ', ') as columns, c.confrelid::regclass as parent,
       (select reltuples::bigint from pg_class where oid = c.conrelid) as rows
  from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
 where c.contype = 'f' and c.connamespace in ('public'::regnamespace, 'private'::regnamespace)
   and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])
 group by c.oid, c.conrelid, c.confrelid order by 4 desc limit 60;
