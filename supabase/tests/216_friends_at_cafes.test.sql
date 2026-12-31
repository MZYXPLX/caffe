-- Friends at a café (20270123100000): only a friend who is one now, only after a yes, only while it is on. Everybody
-- else, and every other answer of the server, tries to find out here. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('21600000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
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
  return coalesce(r, 'null');
end $$;
create function pg_temp.go(n integer, p_cafe integer, p_id integer, p_share text default 'true') returns text language sql as $$
  select left(pg_temp.act(n, format('select public.check_in(%L, %L)', pg_temp.uid(200 + p_cafe), pg_temp.uid(1000 + p_id))), 5)
      || case when p_share <> 'null' then left(pg_temp.act(n, format('select public.share_check_in(%L, %s, 1)', pg_temp.uid(1000 + p_id), p_share)), 0) else '' end
$$;
-- Whom person n sees, and where: "Sana 01, Omar 03", or the refusal.
create function pg_temp.sees(n integer) returns text language plpgsql as $$
declare
  a text := pg_temp.act(n, 'select public.friends_at_cafes()');
begin
  if a !~ '^\{' then
    return a;
  end if;
  return coalesce((select string_agg((f -> 'person' ->> 'name') || ' ' || right(f -> 'cafe' ->> 'name', 2), ', ' order by o)
                     from jsonb_array_elements(a::jsonb -> 'friends') with ordinality x(f, o)), 'nobody');
end $$;
create function pg_temp.befriend(a integer, b integer) returns void language sql as $$
  insert into private.friends (person_a, person_b) values (least(pg_temp.uid(a), pg_temp.uid(b)), greatest(pg_temp.uid(a), pg_temp.uid(b)))
$$;

-- 1 Sana is the one at a café. 2 Omar, 3 Bilal and 4 Hina are friends of hers, and 2 and 3 of each other; 5 is a
-- stranger, 6 works at her café, 7 owns it, 8 runs a community, 9 is on the team, 10 waits for an answer on a hangout.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300216' || lpad(n::text, 4, '0') from generate_series(1, 14) n;
update public.users u set display_name = x.name from (values (1, 'Sana Tariq'), (2, 'Omar Aziz'), (3, 'Bilal Raza'), (4, 'Hina Shah'),
  (5, 'Kamran Butt'), (6, 'Barista Six'), (7, 'Owner Seven'), (8, 'Organiser Eight'), (9, 'Team Nine'), (10, 'Guest Ten'), (11, 'Zoya Malik'),
  (12, 'Adil Noor'), (13, 'Maha Khan')) x(n, name)
 where u.id = pg_temp.uid(x.n);
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(100), 'There Brand', 8, 'A free drink');
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card)
select pg_temp.uid(200 + n), pg_temp.uid(100), 'There Café ' || lpad(n::text, 2, '0'),
       extensions.st_point(31, 31, 4326)::extensions.geography, 'There Area', 'Thereville', 'live', n = 1
  from generate_series(1, 3) n;
insert into public.cafe_staff (id, cafe_id, display_name, user_id, role)
values (pg_temp.uid(306), pg_temp.uid(201), 'Six', pg_temp.uid(6), 'barista'), (pg_temp.uid(307), pg_temp.uid(201), 'Seven', pg_temp.uid(7), 'owner');
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.uid(400), 'There Readers', 'there-readers-216', 'Book circle', 'Books', 'There Area', 'Every week');
insert into public.community_roles (community_id, user_id, display_name) values (pg_temp.uid(400), pg_temp.uid(8), 'Eight');
insert into public.admins (user_id) values (pg_temp.uid(9));
select pg_temp.befriend(1, 2), pg_temp.befriend(1, 3), pg_temp.befriend(1, 4), pg_temp.befriend(2, 3);

-- ---------------------------------------------------------------------------
-- Nothing before a yes
-- ---------------------------------------------------------------------------
select is(pg_temp.sees(2), 'nobody', 'nobody is anywhere yet');
select pg_temp.go(1, 1, 1, 'null');
select is(pg_temp.sees(2), 'nobody', 'she checked in and was not asked yet: nobody sees it');
select pg_temp.act(1, format('select public.share_check_in(%L, false, 1)', pg_temp.uid(1001)));
select is(pg_temp.sees(2), 'nobody', 'she said not now: nobody sees it');
select pg_temp.act(1, format('select public.share_check_in(%L, true, 2)', pg_temp.uid(1001)));
select is(pg_temp.sees(2), 'Sana 01', 'after a yes a friend does');
select is(pg_temp.act(2, 'select public.friends_at_cafes()')::jsonb, jsonb_build_object('friends', jsonb_build_array(jsonb_build_object(
    'person', jsonb_build_object('id', pg_temp.uid(1), 'name', 'Sana', 'initials', 'ST', 'photo', null, 'picture', null),
    'cafe', jsonb_build_object('id', pg_temp.uid(201), 'name', 'There Café 01', 'area', 'There Area'),
    'until', now() + interval '2 hours'))), 'the first name, the café and until when, and nothing more');
select is(pg_temp.sees(1), 'nobody', 'she is not a friend of herself');

-- ---------------------------------------------------------------------------
-- Nobody else, whatever they are
-- ---------------------------------------------------------------------------
select is(pg_temp.sees(0), '42501', 'signed out: refused');
select is(pg_temp.sees(n), 'nobody', what || ': nobody') from (values (5, 'a stranger'), (6, 'a barista of the café'), (7, 'its owner'),
  (8, 'an organiser'), (9, 'the team'), (10, 'anybody else')) x(n, what);
select pg_temp.befriend(2, 5);
select is(pg_temp.sees(5), 'nobody', 'a friend of a friend: nobody');

-- Every read of the server that anybody can call without knowing more than ids, asked by the stranger, the owner, the
-- organiser, the team and a friend: none says where she is. The one that may is the friend's, above.
create function pg_temp.answers(n integer) returns table (what text, answer text) language plpgsql as $$
declare
  q text;
begin
  foreach q in array array[
    'select jsonb_agg(to_jsonb(x)) from public.explore_cafes(''Thereville'') x', 'select public.explore_map(''Thereville'')',
    format('select public.cafe_page(%L)', pg_temp.uid(201)), format('select public.cafe_reviews(%L)', pg_temp.uid(201)),
    format('select public.person_page(%L)', pg_temp.uid(1)), 'select public.my_friends()', 'select public.my_data()', 'select public.my_home()',
    'select public.my_check_in()', 'select public.my_chats()', 'select public.my_blocked_people()',
    format('select public.owner_cafe(%L)', pg_temp.uid(201)), format('select public.community_more(%L)', pg_temp.uid(400)),
    'select jsonb_agg(to_jsonb(x)) from public.communities_meet_at() x',
    'select public.team_flags()', 'select public.team_people_reports()', 'select public.team_cafes()', 'select public.team_bans()',
    'select public.team_card_asks()', 'select jsonb_agg(to_jsonb(v)) from public.visits v', 'select jsonb_agg(to_jsonb(u)) from public.users u where u.id <> auth.uid()',
    'select jsonb_agg(to_jsonb(o)) from public.notifications o']
  loop
    what := q;
    answer := pg_temp.act(n, q);
    return next;
  end loop;
end $$;
-- The check-in's own marks: its id, and the café with her name or id in one answer that is not a list of friends.
create temporary table asked as select x.n, a.what, a.answer from unnest(array[2, 5, 6, 7, 8, 9]) x(n) cross join lateral pg_temp.answers(x.n) a;
select is((select string_agg(a.n || ' ' || a.what, ', ') from asked a where a.answer like '%' || pg_temp.uid(1001) || '%'), null, 'no answer has the check-in');
select is((select string_agg(a.n || ' ' || a.what, ', ') from asked a
            where (a.answer like '%' || pg_temp.uid(1) || '%' or a.answer like '%Sana%') and a.answer like '%' || pg_temp.uid(201) || '%'),
  null, 'and none has her and the café together');
select cmp_ok((select count(*) from asked a where a.answer !~ '^[0-9A-Z]{5}( |$)' and a.answer <> 'null'), '>', 40::bigint, 'most of them did answer');
select is((select string_agg(p.oid::regprocedure::text, ', ' order by p.proname) from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.prosrc like '%private.check_ins%'
              and p.proname not in ('check_in', 'share_check_in', 'leave_cafe', 'my_check_in', 'friends_at_cafes', 'my_data', 'my_home', 'start_hangout_now')), null,
  'and no other public function reads the check-ins at all: my_home and start_hangout_now only ask for the caller''s own');
select is((select count(*) from pg_publication_tables t where t.tablename = 'check_ins'), 0::bigint, 'they are not sent out live either');

-- ---------------------------------------------------------------------------
-- It ends at once for the other person
-- ---------------------------------------------------------------------------
select is(pg_temp.sees(3), 'Sana 01', 'Bilal sees her');
select pg_temp.go(1, 2, 2, 'null');
select is(pg_temp.sees(3), 'nobody', 'a check-in elsewhere ends it, and the new one is not shown before she says so');
select pg_temp.act(1, format('select public.share_check_in(%L, true, 1)', pg_temp.uid(1002)));
select is(pg_temp.sees(3), 'Sana 02', 'then he sees the new one, and only that');
select pg_temp.act(1, format('select public.leave_cafe(%L)', pg_temp.uid(1002)));
select is(pg_temp.sees(3), 'nobody', 'I''ve left');

select pg_temp.go(1, 3, 3);
select is(pg_temp.sees(3), 'Sana 03', 'at a third');
update private.check_ins k set created_at = k.created_at - interval '2 hours', ends_at = k.ends_at - interval '2 hours'
 where k.user_id = pg_temp.uid(1) and k.id = pg_temp.uid(1003);
select is(pg_temp.sees(3), 'nobody', 'two hours later it is over, and no job had to run');
update private.check_ins k set created_at = k.created_at + interval '1 minute', ends_at = k.ends_at + interval '1 minute'
 where k.user_id = pg_temp.uid(1) and k.id = pg_temp.uid(1003);
select is(pg_temp.sees(3), 'Sana 03', 'a minute before that it was not');

select pg_temp.act(3, format('select public.remove_friend(%L)', pg_temp.uid(1)));
select is(pg_temp.sees(3), 'nobody', 'he removed her: nobody');
select pg_temp.befriend(1, 3);
select is(pg_temp.sees(3), 'Sana 03', 'friends again: he sees her');
select pg_temp.act(1, format('select public.remove_friend(%L)', pg_temp.uid(3)));
select is(pg_temp.sees(3), 'nobody', 'she removed him: nobody');

select is(pg_temp.sees(4), 'Sana 03', 'Hina sees her');
select pg_temp.act(4, format('select public.block_person(%L)', pg_temp.uid(1)));
select is(pg_temp.sees(4), 'nobody', 'she blocked her: nobody');
-- A friendship that a block did not end, as after a mistake somewhere else: the block still counts, both ways.
select pg_temp.befriend(1, 4);
select is(pg_temp.sees(4), 'nobody', 'blocked and a friend: still nobody');
delete from private.person_blocks;
select is(pg_temp.sees(4), 'Sana 03', 'without the block she would');
select pg_temp.act(1, format('select public.block_person(%L)', pg_temp.uid(4)));
select pg_temp.befriend(1, 4);
select is(pg_temp.sees(4), 'nobody', 'blocked by her: nobody');

-- ---------------------------------------------------------------------------
-- Suspended, banned, deleted: either way
-- ---------------------------------------------------------------------------
select is(pg_temp.sees(2), 'Sana 03', 'Omar still sees her');
insert into private.people_suspensions (user_id, reason) values (pg_temp.uid(1), 'Rude in a hangout');
select is(pg_temp.sees(2), 'nobody', 'she is suspended: nobody sees her');
update private.people_suspensions set lifted_at = now();
select is(pg_temp.sees(2), 'Sana 03', 'lifted');
insert into private.people_suspensions (user_id, reason) values (pg_temp.uid(2), 'Rude in a hangout');
select is(pg_temp.sees(2), 'nobody', 'he is suspended: he sees nobody');
update private.people_suspensions set lifted_at = now() where lifted_at is null;
insert into private.account_bans (user_id, reason) values (pg_temp.uid(1), 'A threat');
select is(pg_temp.sees(2), 'nobody', 'she is banned: nobody sees her');
update private.account_bans set lifted_at = now();
insert into private.account_bans (user_id, reason) values (pg_temp.uid(2), 'A threat');
select is(pg_temp.sees(2), 'nobody', 'he is banned: he sees nobody with what is left of his token');
update private.account_bans set lifted_at = now() where lifted_at is null;
select is(pg_temp.sees(2), 'Sana 03', 'lifted');
update public.cafes set status = 'paused' where id = pg_temp.uid(203);
select is(pg_temp.sees(2), 'nobody', 'the café is not open to people any more: nobody');
update public.cafes set status = 'live' where id = pg_temp.uid(203);

select private.archive_account(pg_temp.uid(1));
select is(pg_temp.sees(2), 'nobody', 'she deleted her account: nobody');
select pg_temp.go(2, 2, 7);
select is(pg_temp.sees(5), 'Omar 02', 'his friend sees him');
select private.archive_account(pg_temp.uid(5));
select is(pg_temp.sees(5), 'nobody', 'an account that is gone sees nobody');

-- ---------------------------------------------------------------------------
-- Several friends, a photo, and a page that is private
-- ---------------------------------------------------------------------------
select pg_temp.befriend(11, 12), pg_temp.befriend(11, 13), pg_temp.befriend(11, 2);
select pg_temp.go(12, 2, 8), pg_temp.go(13, 1, 9);
select is(pg_temp.sees(11), 'Adil 02, Maha 01, Omar 02', 'by name, at cafés with a card and without');
insert into private.page_photos (user_id, path, position) values (pg_temp.uid(12), pg_temp.uid(12) || '/a.jpg', 1);
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
values (pg_temp.uid(12), array['straight', 'left', 'right'], now(), 'approved', false, 5, now(), false, now());
select is(pg_temp.act(11, 'select public.friends_at_cafes()')::jsonb -> 'friends' -> 0 -> 'person' ->> 'picture', (select t.picture_path from private.verification_tries t where t.user_id = pg_temp.uid(12)), 'with the approved picture');
insert into private.page_settings (user_id, visibility) values (pg_temp.uid(12), 'private')
on conflict (user_id) do update set visibility = excluded.visibility;
select is(pg_temp.act(11, 'select public.friends_at_cafes()')::jsonb -> 'friends' -> 0 -> 'person' ->> 'picture', null, 'whose page is private shows none, as in the list of friends');

select * from finish();
rollback;
