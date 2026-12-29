-- Hangouts: who is out at once, and what happens to theirs.
-- docs/contracts/hangouts.md. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('12800000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
-- "ok" when it answered, or the refusal.
create function pg_temp.short(r text) returns text language sql immutable as $$
  select case when r like '{%' then 'ok' else coalesce(r, 'null') end
$$;
-- A team approval, as a reviewer gives it.
create function pg_temp.verify(n integer, p_woman boolean default false) returns void language sql as $$
  update private.verification_tries set state = 'replaced' where user_id = pg_temp.uid(n) and state = 'approved';
  insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
  values (pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', p_woman, 5, now(), p_woman, now())
$$;
-- Two cafés 5.5 km apart, far from every other one. The secret place is 1.4 km from the first.
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(900), 'Corner Brand', 6, 'One free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, city, address, status) values
  (true, pg_temp.uid(901), pg_temp.uid(900), 'Café Quiet Corner', 'Quiet Corner', extensions.st_point(10, 10, 4326)::extensions.geography, 'North Side', 'Testville', 'Shop 5, Secret Street, North Side', 'live'),
  (true, pg_temp.uid(902), pg_temp.uid(900), 'South Room', null, extensions.st_point(10, 10.05, 4326)::extensions.geography, 'South Side', 'Testville', null, 'live'),
  (true, pg_temp.uid(903), pg_temp.uid(900), 'Not Yet', null, extensions.st_point(10, 10.01, 4326)::extensions.geography, 'Nowhere', 'Testville', null, 'draft');
create function pg_temp.start(
  n integer, title text default 'Board games', at timestamptz default now() + interval '1 day', people integer default 4,
  women boolean default false, place text default 'House 77, Hidden Lane', lat double precision default 10.0123,
  lon double precision default 10.0045, cafe uuid default null
) returns text language sql as $$
  select pg_temp.act(n, format('select public.start_hangout(%L, %L, %L, %L, %L, %L, %L, %L)', title, at, people, women, cafe, place, lat, lon))
$$;
-- The hangout of person n that was not cancelled.
create function pg_temp.h(n integer) returns uuid language sql as $$
  select h.id from private.hangouts h where h.starter_id = pg_temp.uid(n) and h.cancelled_at is null
$$;
create function pg_temp.page(n integer, hangout uuid) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.hangout_page(%L)', hangout))::jsonb
$$;
create function pg_temp.do_(n integer, what text, hangout uuid) returns text language sql as $$
  select pg_temp.act(n, format('select public.%I(%L)', what, hangout))
$$;
create function pg_temp.answer(n integer, hangout uuid, person integer, yes boolean) returns text language sql as $$
  select pg_temp.act(n, format('select public.answer_hangout_request(%L, %L, %L)', hangout, pg_temp.uid(person), yes))
$$;
-- Person n asks and the starter says yes.
create function pg_temp.let_in(starter integer, hangout uuid, variadic people integer[]) returns text language plpgsql as $$
declare
  n integer;
  r text := 'ok';
begin
  foreach n in array people loop
    if pg_temp.short(pg_temp.do_(n, 'ask_hangout', hangout)) <> 'ok' then return n || ' could not ask'; end if;
    if pg_temp.short(pg_temp.answer(starter, hangout, n, true)) <> 'ok' then return n || ' was not let in'; end if;
  end loop;
  return r;
end $$;
-- What a hangout looks like for person n: status, their own state, the button, and whether the place is in it.
create function pg_temp.look(n integer, hangout uuid) returns text language sql as $$
  select coalesce((select concat_ws(' ', p ->> 'status', p #>> '{mine,status}', coalesce(p #>> '{button,kind}', '-'),
                     case when jsonb_typeof(p -> 'place') = 'object' then 'place' else 'no place' end)
                     from pg_temp.page(n, hangout) p where jsonb_typeof(p) = 'object'), 'nothing')
$$;
-- The state of each person's row, by number.
create function pg_temp.states(hangout uuid) returns text language sql as $$
  select coalesce(string_agg(ltrim(right(p.user_id::text, 4), '0') || ' ' || p.state, ', ' order by p.user_id), 'nobody')
    from private.hangout_people p where p.hangout_id = hangout and p.user_id is not null
$$;
-- Who is in the chat of a hangout now.
create function pg_temp.chat(hangout uuid) returns text language sql as $$
  select coalesce(string_agg(ltrim(right(m.user_id::text, 4), '0'), ' ' order by m.user_id), 'nobody')
    from private.chats c join private.chat_members m on m.chat_id = c.id where c.hangout_id = hangout and m.left_at is null and m.user_id is not null
$$;
-- The titles of person n's notices about hangouts since the last time, by title.
create table pg_temp.told_before (id bigint);
create function pg_temp.told(n integer) returns text language plpgsql as $$
declare
  r text;
begin
  select coalesce(string_agg(x.title, ' + ' order by x.title, x.id), 'nothing') into r
    from public.notifications x where x.user_id = pg_temp.uid(n) and x.kind = 'hangout' and x.id not in (select b.id from pg_temp.told_before b);
  insert into pg_temp.told_before select x.id from public.notifications x where x.user_id = pg_temp.uid(n);
  return r;
end $$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300128' || lpad(n::text, 4, '0') from generate_series(1, 20) n;
update public.users set display_name = 'Person' || ltrim(right(id::text, 4), '0') || ' Example' where id::text like '12800000%';
insert into public.admins (user_id) values (pg_temp.uid(20));
insert into private.meeting_terms_acceptances (user_id, version, adult)
select pg_temp.uid(n), private.meeting_terms_version(), true from generate_series(1, 20) n;

-- Somebody who may not be in a hangout any more is out at once: a block, a suspension, a ban, a verification
-- that is taken back or corrected, a deleted account.
select pg_temp.verify(n, n in (1, 2, 3)) from generate_series(1, 19) n;
create function pg_temp.block(n integer, person integer) returns text language sql as $$
  select coalesce(pg_temp.act(n, format('select public.block_person(%L)', pg_temp.uid(person))), '')
$$;
create function pg_temp.team(what text, person integer) returns text language sql as $$
  select coalesce(pg_temp.act(20, format('select public.%I(%L, ''Rude messages'')', what, pg_temp.uid(person))), '')
$$;
create table pg_temp.ids (k text primary key, id uuid);
create function pg_temp.x(k text) returns uuid language sql as $$ select i.id from pg_temp.ids i where i.k = $1 $$;
create function pg_temp.make(k text, n integer, women boolean default false) returns text language plpgsql as $$
declare
  r text := pg_temp.short(pg_temp.start(n, women => women, people => 8));
begin
  insert into pg_temp.ids values (k, pg_temp.h(n));
  return r;
end $$;

-- Blocks --------------------------------------------------------------------------------------------
select is(pg_temp.make('blocks', 4), 'ok', 'a hangout of 4');
select is(pg_temp.let_in(4, pg_temp.x('blocks'), 5, 6, 7, 8, 9), 'ok', 'five are going');
select is((select string_agg(pg_temp.short(pg_temp.do_(n, 'ask_hangout', pg_temp.x('blocks'))), ' ') from unnest(array[10, 11, 12]) n), 'ok ok ok', 'three wait');
select pg_temp.told(n) from generate_series(4, 12) n;
select is(pg_temp.block(4, 5), '', 'the starter blocks somebody going');
select is(pg_temp.told(5) || ', ' || pg_temp.told(4), 'There is no place for you in this hangout, nothing', 'who is out, and told as anybody else who is');
select is(pg_temp.look(5, pg_temp.x('blocks')), 'nothing', 'and sees nothing of it any more');
select is(pg_temp.block(6, 4), '', 'somebody going blocks the starter');
select is(pg_temp.told(4) || ', ' || pg_temp.told(6), 'Person6 left your hangout, nothing', 'and is out: to the starter they left');
select is(pg_temp.block(7, 8), '', 'one who goes blocks another who goes');
select is(pg_temp.look(8, pg_temp.x('blocks')), 'coming going youAreGoing place', 'the blocked one stays, and notices nothing');
select is(pg_temp.look(7, pg_temp.x('blocks')) || ', ' || pg_temp.told(4), 'nothing, Person7 left your hangout', 'whoever blocked leaves');
select is(pg_temp.block(9, 10), '', 'one who goes blocks one who waits');
select is(pg_temp.told(10) || ', ' || pg_temp.told(4) || ', ' || pg_temp.look(10, pg_temp.x('blocks')), 'nothing, nothing, nothing', 'the request is gone, without a word');
select is(pg_temp.block(11, 12), '', 'two who wait');
select is(pg_temp.states(pg_temp.x('blocks')), '5 removed, 6 left, 7 left, 8 accepted, 9 accepted, 10 lapsed, 11 asked, 12 asked', 'both still wait');
select is(pg_temp.short(pg_temp.answer(4, pg_temp.x('blocks'), 11, true)), 'ok', 'one of them is let in');
select is(pg_temp.states(pg_temp.x('blocks')), '5 removed, 6 left, 7 left, 8 accepted, 9 accepted, 10 lapsed, 11 accepted, 12 lapsed', 'and the other does not wait any more');
select is(pg_temp.answer(4, pg_temp.x('blocks'), 12, true), 'P0002 not_found', 'the starter reads that they are not waiting');
select is(pg_temp.chat(pg_temp.x('blocks')), '4 8 9 11', 'the chat follows');
select is(pg_temp.do_(5, 'ask_hangout', pg_temp.x('blocks')) || ', ' || pg_temp.do_(10, 'ask_hangout', pg_temp.x('blocks')) || ', ' || pg_temp.do_(12, 'ask_hangout', pg_temp.x('blocks')),
  'P0002 not_found, P0002 not_found, P0002 not_found', 'nobody gets back in');
update private.hangouts set starts_at = now() - interval '1 hour' where id = pg_temp.x('blocks');
select is(pg_temp.block(8, 9), '', 'a block once it is on');
select is(pg_temp.chat(pg_temp.x('blocks')), '4 8 9 11', 'takes nobody out: they are there');

-- The team suspends or bans --------------------------------------------------------------------------
select is(pg_temp.make('hers', 1) || pg_temp.make('theirs', 13), 'okok', 'two hangouts');
select is(pg_temp.let_in(1, pg_temp.x('hers'), 13, 14, 15), 'ok', '13, 14 and 15 go to the first');
select is(pg_temp.let_in(13, pg_temp.x('theirs'), 1, 14), 'ok', '1 and 14 to the second');
select is(pg_temp.short(pg_temp.do_(16, 'ask_hangout', pg_temp.x('theirs'))), 'ok', '16 waits for an answer');
select pg_temp.told(n) from unnest(array[1, 13, 14, 15, 16]) n;
select is(pg_temp.team('team_suspend_person', 13), '', '13 is suspended');
select is(pg_temp.states(pg_temp.x('hers')) || ', chat ' || pg_temp.chat(pg_temp.x('hers')), '13 left, 14 accepted, 15 accepted, chat 1 14 15', 'out of the one of somebody else');
select is((select h.cancelled_at is not null from private.hangouts h where h.id = pg_temp.x('theirs')), true, 'their own is cancelled');
select is(pg_temp.chat(pg_temp.x('theirs')), '1 14', 'and they are out of its chat');
select is(pg_temp.told(1), 'Board games is cancelled + Person13 left your hangout', 'the others hear that, and not why');
select is(pg_temp.told(14) || ', ' || pg_temp.told(16), 'Board games is cancelled, Board games is cancelled', 'whoever waited too');
select is(pg_temp.told(13), 'nothing', 'the person has the reason from the team');
select is(pg_temp.look(13, pg_temp.x('hers')), 'nothing', 'and no hangout');
select is(pg_temp.start(13) || ', ' || pg_temp.do_(13, 'ask_hangout', pg_temp.x('hers')), 'CF071 suspended, CF071 suspended', 'nor a new one');
select is(coalesce(pg_temp.act(20, format('select public.team_lift_suspension(%L)', pg_temp.uid(13))), ''), '', 'once it is lifted');
select is(pg_temp.look(13, pg_temp.x('hers')), 'coming none ask no place', 'they can ask again, and are not back by themselves');
select is(pg_temp.team('team_ban_person', 14), '', '14 is banned');
select is(pg_temp.states(pg_temp.x('hers')) || ', chat ' || pg_temp.chat(pg_temp.x('hers')), '13 left, 14 left, 15 accepted, chat 1 15', 'and out');

-- Verification --------------------------------------------------------------------------------------
create function pg_temp.take_back(n integer) returns void language sql as $$
  update private.verification_tries set state = 'declined', reason = 'other', note = 'Not the same person', woman = null where user_id = pg_temp.uid(n) and state = 'approved'
$$;
select pg_temp.verify(15);
select is(pg_temp.look(15, pg_temp.x('hers')), 'coming going youAreGoing place', 'a new picture takes nobody out');
select pg_temp.take_back(15);
select is(pg_temp.states(pg_temp.x('hers')), '13 left, 14 left, 15 left', 'an approval that is taken back does');
select is(pg_temp.look(15, pg_temp.x('hers')), 'coming none verify no place', 'and they see as much as anybody who is not verified');
select is(pg_temp.make('women', 2, true), 'ok', 'a women-only one');
select is(pg_temp.let_in(2, pg_temp.x('women'), 1, 3), 'ok', 'two women go');
select is(pg_temp.let_in(1, pg_temp.x('hers'), 3), 'ok', 'one of them to the one for everybody too');
update private.verification_tries set woman = false where user_id = pg_temp.uid(3) and state = 'approved';
select is(pg_temp.states(pg_temp.x('women')) || ' / ' || pg_temp.states(pg_temp.x('hers')), '1 accepted, 3 left / 3 accepted, 13 left, 14 left, 15 left', 'corrected to not a woman: out of the women-only one alone');
select ok(not exists (select 1 from public.notifications n where n.user_id = pg_temp.uid(3) and n.target ->> 'hangoutId' = pg_temp.x('women')::text), 'and no notice speaks of it any more');
select is(pg_temp.look(3, pg_temp.x('women')), 'nothing', 'it is not there for them');
update private.verification_tries set woman = false where user_id = pg_temp.uid(2) and state = 'approved';
select is((select h.cancelled_at is not null from private.hangouts h where h.id = pg_temp.x('women')), true, 'and one that such a person started is cancelled');

-- A deleted account ---------------------------------------------------------------------------------
select is(pg_temp.make('home', 17), 'ok', 'a hangout at somebody''s home');
select is(pg_temp.let_in(17, pg_temp.x('home'), 18, 19), 'ok', 'two go');
select is(pg_temp.make('other', 18), 'ok', 'and one of 18');
select is(pg_temp.let_in(18, pg_temp.x('other'), 17, 19), 'ok', 'to which 17 goes');
select pg_temp.told(n) from unnest(array[18, 19]) n;
select lives_ok(format('select private.archive_account(%L)', pg_temp.uid(17)), '17 deletes the account');
select is(pg_temp.told(18), 'A hangout is cancelled + Someone left your hangout', 'the others are told both, without the name and the title');
select is((select concat_ws(' ', h.starter_id, h.cancelled_at is not null) from private.hangouts h where h.id = pg_temp.x('home')), 't', 'their hangout is cancelled, and nobody''s');
select ok(not exists (select 1 from private.hangout_places p where p.hangout_id = pg_temp.x('home')), 'the address is gone at once');
select is(pg_temp.states(pg_temp.x('other')) || ', chat ' || pg_temp.chat(pg_temp.x('other')), '19 accepted, chat 18 19', 'and they are out of the other');
select is((select p.state from private.hangout_people p where p.hangout_id = pg_temp.x('other') and p.user_id is null), 'left', 'where a row without a name stays');
select is(pg_temp.page(19, pg_temp.x('home')) -> 'starter', 'null', 'the page has no name either');
select is(private.restore_account((select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(17))), '[]', 'the account is put back');
select is((select concat_ws(' ', h.starter_id = pg_temp.uid(17), h.cancelled_at is not null) from private.hangouts h where h.id = pg_temp.x('home')), 't t', 'the hangout is theirs again, and still cancelled');
select is(pg_temp.states(pg_temp.x('other')) || ', chat ' || pg_temp.chat(pg_temp.x('other')), '17 left, 19 accepted, chat 18 19', 'and they are not back in the other');

-- And the erase
update private.hangouts set title = 'Dinner for my birthday' where id = pg_temp.x('home');
select private.archive_account(pg_temp.uid(17));
update private.archived_accounts set erase_after = now() where user_id = pg_temp.uid(17) and restored_at is null;
select is((select private.erase_archive(a.id) from private.archived_accounts a where a.user_id = pg_temp.uid(17) and a.restored_at is null), true, '30 days later');
select is((select h.title from private.hangouts h where h.id = pg_temp.x('home')), 'A hangout', 'what they wrote is gone');
select is((select c.title from private.chats c where c.hangout_id = pg_temp.x('home')), 'A hangout', 'from the chat too');
select is((select h.title from private.hangouts h where h.id = pg_temp.x('other')), 'Board games', 'and nothing of anybody else');

select * from finish();
rollback;
