-- How a hangout that is on now ends, and who is told what: the end before its time in every way, what goes on while it is
-- on, "Ayesha started a hangout", "Your hangout is in 2 hours", the switches, the numbers on a page and what is kept.
-- docs/contracts/hangouts.md. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir hangouts_world.inc

-- 1 and 2 are verified women, 3 to 30 verified men, 31 and 32 are not verified. 40 is the team.
select pg_temp.verify(n, n in (1, 2)) from generate_series(1, 30) n;

-- One on now of person 1: 3 is in, 4 waits. Gives back what was not ok.
create temporary sequence seq start 100;
create function pg_temp.scene(women boolean default false) returns text language plpgsql as $$
declare
  k integer := nextval('seq');
  a integer := case when women then 2 else 3 end;
  r text;
begin
  delete from private.chat_counts;
  perform pg_temp.act(1, 'select public.leave_cafe()');
  delete from private.check_ins where user_id = pg_temp.uid(1);
  r := concat_ws(' ', pg_temp.go(1, 1, k, true), pg_temp.short(pg_temp.start(1, k, k, women => women)), pg_temp.let_in(1, pg_temp.h(1), a));
  if not women then r := r || ' ' || pg_temp.do_(4, 'ask_hangout', pg_temp.h(1)); end if;
  perform pg_temp.told(n) from unnest(array[1, 2, 3, 4]) n;
  perform pg_temp.later(interval '30 minutes');
  return r;
end $$;
-- After the end: the hangout for its starter, the check-in, who is in the chat, what 3 and 4 read and what is left of them.
create function pg_temp.after() returns text language sql as $$
  select concat_ws(E'\n', pg_temp.look(1, pg_temp.h(1)), pg_temp.mine(1), 'chat ' || pg_temp.chat(pg_temp.h(1)), '3: ' || pg_temp.told(3), '4: ' || pg_temp.told(4), pg_temp.states(pg_temp.h(1)))
$$;
create function pg_temp.closes(hangout uuid) returns text language sql as $$
  select private.when_text(c.closes_at) from private.chats c where c.hangout_id = hangout
$$;

-- Whether person n can still write in the chat of 1's hangout.
create function pg_temp.writes(n integer) returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, format('select public.send_chat_message(%L, %L, ''Hello'')', (select c.id from private.chats c where c.hangout_id = pg_temp.h(1)), gen_random_uuid())))
$$;

-- The starter leaves -------------------------------------------------------------------------------
select is(pg_temp.scene(), 'ok ok ok ok', 'one on now, for half an hour');
select isnt(pg_temp.act(1, 'select public.leave_cafe()'), '55000', 'she leaves the café');
select is(pg_temp.after(), format(E'over starter - at Paper Lantern in Old Town\nnowhere\nchat 1 3\n3: The hangout has ended: Coffee and a chat. The chat stays open until %s.\n4: The hangout has ended: Coffee and a chat. There are others in the app.\n3 accepted, 4 lapsed', pg_temp.closes(pg_temp.h(1))),
  'it is over, who is going and who waits are told, and the chat stays');
select is(pg_temp.told(1), 'nothing', 'she is not');
select is(pg_temp.writes(1) || ' ' || pg_temp.writes(3), 'ok ok', 'and both can still write');
select is((select h.cancelled_at from private.hangouts h where h.id = pg_temp.h(1)), null, 'it was not cancelled');
select pg_temp.act(1, 'select public.leave_cafe()');
select is(pg_temp.told(3) || ', ' || pg_temp.told(4), 'nothing, nothing', 'leaving again tells nobody');
select is(pg_temp.do_(5, 'ask_hangout', pg_temp.h(1)) || ', ' || pg_temp.do_(4, 'ask_hangout', pg_temp.h(1)), 'P0002 not_found, CF183 over', 'nobody asks any more: for who had not asked it is not there');
select is(pg_temp.act(1, format('select public.answer_hangout_request(%L, %L, true)', pg_temp.h(1), pg_temp.uid(4))), 'CF183 over', 'and nobody is let in');
select is(pg_temp.do_(3, 'leave_hangout', pg_temp.h(1)) || ' ' || pg_temp.chat(pg_temp.h(1)), 'ok 1', 'who was in it can leave its chat');
select is(pg_temp.told(1), 'nothing', 'without a word about a free place');

-- A check-in of before does not end it, and one that was over already ends nothing.
select is(pg_temp.scene(), 'ok ok ok ok', 'one on now, with one in it and one who waits');
select pg_temp.act(1, format('select public.leave_cafe(%L)', pg_temp.uid(3100)));
select is(pg_temp.look(3, pg_temp.h(1)), 'on going youAreGoing at Paper Lantern in Old Town', 'leaving with the id of an old check-in leaves it on');
select pg_temp.act(1, format('select public.leave_cafe(%L)', (select k.id from private.check_ins k where k.user_id = pg_temp.uid(1) and k.left_at is null)));
select is(pg_temp.look(3, pg_temp.h(1)), 'over going over no place in Old Town', 'with its own it ends');

-- Checking in somewhere else -------------------------------------------------------------------------
select is(pg_temp.scene(), 'ok ok ok ok', 'one on now, with one in it and one who waits');
select is(pg_temp.go(1, 2, 60), 'CF187 hangout_on', 'checking in elsewhere asks first');
select is(pg_temp.mine(1) || ', ' || pg_temp.told(3), 'at Paper Lantern yes for 90 Coffee and a chat 1, nothing', 'and changes nothing');
select is(pg_temp.go(1, 1, 60), 'ok', 'at the same café it is the same visit');
select is(pg_temp.go(1, 999, 60, end_hangout => true), 'P0002 not_found', 'a café that is not there');
select is(pg_temp.mine(1), 'at Paper Lantern yes for 90 Coffee and a chat 1', 'does not end it');
insert into private.check_ins (user_id, id, cafe_id, created_at, ends_at, left_at, counted) select pg_temp.uid(1), pg_temp.uid(3900 + n), pg_temp.uid(200 + n), now(), now() + interval '1 hour', now(), false from generate_series(3, 7) n;
select is(pg_temp.go(1, 2, 60) || ', ' || pg_temp.go(1, 2, 60, end_hangout => true), 'CF220 day_limit, CF220 day_limit', 'where they could not check in anyway, nobody asks');
select is(pg_temp.mine(1), 'at Paper Lantern yes for 90 Coffee and a chat 1', 'and it is still on');
delete from private.check_ins k where k.id in (select pg_temp.uid(3900 + n) from generate_series(3, 7) n);
select is(pg_temp.go(1, 2, 60, end_hangout => true), 'ok', 'having said so, it goes');
select is(pg_temp.after(), format(E'over starter - at Paper Lantern in Old Town\nat Copper Pot not asked for 120\nchat 1 3\n3: The hangout has ended: Coffee and a chat. The chat stays open until %s.\n4: The hangout has ended: Coffee and a chat. There are others in the app.\n3 accepted, 4 lapsed', pg_temp.closes(pg_temp.h(1))),
  'and ends the hangout');

-- What a notice gives away -----------------------------------------------------------------------------
-- The newest one of person n with all that is in it, but which hangout and chat it is: those are checked and left out.
create function pg_temp.whole(n integer) returns text language sql as $$
  select concat_ws(' | ', x.kind, x.title, replace(x.body, pg_temp.closes(pg_temp.h(1)), 'then'), x.target ->> 'screen',
      (select string_agg(k, ' ' order by k) from jsonb_object_keys(x.target) k),
      x.target ->> 'hangoutId' = pg_temp.h(1)::text and coalesce(x.target ->> 'chatId' = private.hangout_chat(pg_temp.h(1))::text, true),
      x.created_at = (select h.ends_at from private.hangouts h where h.id = pg_temp.h(1)), split_part(x.source_key, ':', 1), x.read_at,
      (select concat_ws(', ', o.title, o.body, o.kind, o.urgent, o.target = x.target, o.about_id) from private.push_outbox o where o.notification_id = x.id))
    from public.notifications x where x.user_id = pg_temp.uid(n) order by x.id desc limit 1
$$;
insert into public.devices (user_id, platform, push_token) select pg_temp.uid(n), 'android', 'ExponentPushToken[242-w' || n || ']' from unnest(array[3, 4]) n;
create temporary table ways (way text, going text, waiting text);
create function pg_temp.way(w text, q text) returns text language plpgsql as $$
declare
  r text := pg_temp.scene();
begin
  perform pg_temp.act(1, replace(q, '@', (select k.id::text from private.check_ins k where k.user_id = pg_temp.uid(1) and k.left_at is null)));
  insert into ways values (w, pg_temp.whole(3), pg_temp.whole(4));
  return r;
end $$;
select is(pg_temp.way('left', 'select public.leave_cafe(''@'')') || ', ' || pg_temp.way('signed out', 'select public.leave_cafe()') || ', '
  || pg_temp.way('elsewhere', format('select public.check_in(%L, %L, true)', pg_temp.uid(202), pg_temp.uid(3997))), 'ok ok ok ok, ok ok ok ok, ok ok ok ok', 'she taps I''ve left, signs out, checks in elsewhere');
select is((select string_agg(distinct w.going, E'\n') from ways w), 'hangout | The hangout has ended | Coffee and a chat. The chat stays open until then. | chat | chatId hangoutId screen | t | t | hangout_over | The hangout has ended, Open the app to see which one., hangout, t, t',
  'who was in it reads the same each time, and it opens the chat');
select is((select string_agg(distinct w.waiting, E'\n') from ways w), 'hangout | The hangout has ended | Coffee and a chat. There are others in the app. | hangout | hangoutId screen | t | t | hangout_over | The hangout has ended, Open the app to see which one., hangout, t, t',
  'and who waited, whose notice opens the page: they have no chat');
delete from public.devices d where d.push_token like 'ExponentPushToken[242-w%';
-- What is found by its hangout is still found.
select private.forget_hangout_notices(pg_temp.uid(3), pg_temp.h(1));
select is_empty('select 1 from public.notifications n where n.user_id = pg_temp.uid(3) and n.target ->> ''hangoutId'' = pg_temp.h(1)::text', 'and it goes with the others about that hangout');

-- The team, a suspension, a verification taken back ---------------------------------------------------
select is(pg_temp.scene(), 'ok ok ok ok', 'one on now, with one in it and one who waits');
select pg_temp.told(1);
select pg_temp.act(40, format('select public.team_end_hangout(%L, ''Not a real meeting'')', pg_temp.h(1)));
select is(pg_temp.told(1), 'The Commotion team ended your hangout: Not a real meeting', 'the team ends it: she reads why');
select is(pg_temp.after(), format(E'over starter - at Paper Lantern in Old Town\nat Paper Lantern yes for 90\nchat 1 3\n3: The hangout has ended: Coffee and a chat. The chat is closed.\n4: The hangout has ended: Coffee and a chat. There are others in the app.\n3 accepted, 4 lapsed'),
  'the others only that it is over, and she is still at the café, for the rest of her two hours');
select ok(pg_temp.whole(3) like '% | hangout | hangoutId screen | %' and pg_temp.whole(4) like '% | hangout | hangoutId screen | %', 'and it opens the page for both: there is no chat to open');
select is(pg_temp.writes(1) || ', ' || pg_temp.writes(3), 'CF121 closed, CF121 closed', 'its chat is closed at once: the team had a reason to end it');
select is(pg_temp.act(40, format('select public.team_end_hangout(%L, ''Again'')', pg_temp.h(1))), '55000 over', 'once');
select is(pg_temp.scene(), 'ok ok ok ok', 'one on now, with one in it and one who waits');
select pg_temp.act(40, format('select public.team_suspend_person(%L, ''Rude messages'')', pg_temp.uid(1)));
select is(pg_temp.look(3, pg_temp.h(1)) || ', ' || pg_temp.chat(pg_temp.h(1)) || ', ' || pg_temp.states(pg_temp.h(1)) || ', ' || pg_temp.told(4), 'over going over no place in Old Town, 3, 3 accepted, 4 lapsed, The hangout has ended: Coffee and a chat. There are others in the app.', 'suspended: over, and she is out of the chat');
select pg_temp.act(40, format('select public.team_lift_suspension(%L)', pg_temp.uid(1)));
delete from private.people_suspensions where user_id = pg_temp.uid(1);
select is(pg_temp.scene(), 'ok ok ok ok', 'one on now, with one in it and one who waits');
update private.verification_tries set state = 'declined', reason = 'other', note = 'Not the same person', woman = null where user_id = pg_temp.uid(1) and state = 'approved';
select is(pg_temp.look(3, pg_temp.h(1)) || ', ' || pg_temp.told(4), 'over going over no place in Old Town, The hangout has ended: Coffee and a chat. There are others in the app.', 'no longer verified: over');
select pg_temp.verify(1, true);
select is(pg_temp.scene(true), 'ok ok ok', 'one for women, with 2 in it');
select pg_temp.verify(1, false);
select is(pg_temp.look(2, pg_temp.h(1)) || ', ' || pg_temp.told(2), format('over going over no place in Old Town, The hangout has ended: Coffee and a chat. The chat stays open until %s.', pg_temp.closes(pg_temp.h(1))), 'corrected to not a woman: a women-only one is over');
select is(pg_temp.scene(), 'ok ok ok ok', 'one on now, with one in it and one who waits');
select pg_temp.verify(1, true);
select is(pg_temp.look(3, pg_temp.h(1)), 'on going youAreGoing at Paper Lantern in Old Town', 'and one for everybody goes on');

-- now() is when a call began. One that ends it can have begun before the start did and waited for its turn: that is no error.
create function pg_temp.ended_before_it_began(n integer, q text) returns text language plpgsql as $$
declare
  r text := pg_temp.scene();
begin
  update private.hangouts h set starts_at = now() + interval '1 second', ends_at = now() + interval '2 hours 1 second' where h.id = pg_temp.h(1);
  perform pg_temp.act(n, q);
  r := concat_ws(' | ', r, (select case when h.ends_at = h.starts_at then 'over' else 'still on' end from private.hangouts h where h.id = pg_temp.h(1)), split_part(pg_temp.told(3), ':', 1), pg_temp.states(pg_temp.h(1)));
  perform pg_temp.later(interval '1 minute');
  perform pg_temp.act(40, format('select public.team_lift_suspension(%L)', pg_temp.uid(1)));
  return r;
end $$;
select is(pg_temp.ended_before_it_began(1, 'select public.leave_cafe()'), 'ok ok ok ok | over | The hangout has ended | 3 accepted, 4 lapsed', 'left in the second it began: over');
select is(pg_temp.ended_before_it_began(1, format('select public.check_in(%L, %L, true)', pg_temp.uid(202), pg_temp.uid(3998))), 'ok ok ok ok | over | The hangout has ended | 3 accepted, 4 lapsed', 'checked in elsewhere');
select is(pg_temp.ended_before_it_began(40, format('select public.team_suspend_person(%L, ''Rude messages'')', pg_temp.uid(1))), 'ok ok ok ok | over | The hangout has ended | 3 accepted, 4 lapsed', 'suspended');

-- A deleted account, and a banned one -------------------------------------------------------------------
select is(pg_temp.go(20, 1, 20) || pg_temp.short(pg_temp.start(20, 20, 20, title => 'Chess')) || pg_temp.let_in(20, pg_temp.h(20), 21) || pg_temp.do_(22, 'ask_hangout', pg_temp.h(20)), 'okokokok', '20 has one on');
create temporary table gone as select pg_temp.h(20) as id;
select pg_temp.told(n) from unnest(array[21, 22]) n;
select is(pg_temp.act(20, 'select public.delete_my_account()'), '', '20 deletes the account');
select is(pg_temp.look(21, (select id from gone)), 'over going over no place in Old Town', 'an account deleted while it is on: over at once');
select is(pg_temp.told(22), 'The hangout has ended: There are others in the app.', 'and who waited is told, without the words of who is gone');
select unalike(coalesce((select string_agg(n.title || n.body, ' ') from public.notifications n where n.user_id = pg_temp.uid(21)), ''), '%Chess%', 'nor does anybody else keep them');
select is(pg_temp.go(23, 1, 23) || pg_temp.short(pg_temp.start(23, 23, 23)) || pg_temp.let_in(23, pg_temp.h(23), 21), 'okokok', '23 has one on');
create temporary table banned as select pg_temp.h(23) as id;
select pg_temp.act(40, format('select public.team_ban_person(%L, ''Threats'')', pg_temp.uid(23)));
select is(pg_temp.look(21, (select id from banned)) in ('over going over no place in Old Town', 'nothing'), true, 'banned: over too');

-- While it is on ------------------------------------------------------------------------------------
select is(pg_temp.scene(), 'ok ok ok ok', 'one on now, with one in it and one who waits');
select is(pg_temp.do_(5, 'ask_hangout', pg_temp.h(1)), 'ok', 'somebody asks while it is on');
select is(pg_temp.told(1), 'Person5 asks to join: Coffee and a chat, now.', 'she hears of it');
select is(pg_temp.answer(1, pg_temp.h(1), 5), 'ok', 'and lets them in');
select is((select concat_ws(' ', r ->> 'now', r ->> 'status', (r ->> 'until')::timestamptz - now(), r ->> 'going', r ->> 'full', r #>> '{waiting,0,name}') from (select pg_temp.act(1, format('select public.hangout_requests(%L)', pg_temp.h(1)))::jsonb as r) x), 'true on 01:30:00 2 false Person4', 'and reads who is in, who waits and until when');
select is(pg_temp.told(5), 'You are going to Coffee and a chat: It is on now. The place is in the app.', 'who hears that, and not where');
select is(pg_temp.do_(5, 'leave_hangout', pg_temp.h(1)) || ' ' || pg_temp.told(1), 'ok Person5 left your hangout: Coffee and a chat, now. Their place is open again.', 'and leaves');
select is(pg_temp.do_(4, 'withdraw_hangout_request', pg_temp.h(1)) || ' ' || pg_temp.states(pg_temp.h(1)), 'ok 3 accepted, 4 withdrawn, 5 left', 'who waits takes it back');
select is(pg_temp.do_(4, 'ask_hangout', pg_temp.h(1)) || ' ' || pg_temp.answer(1, pg_temp.h(1), 4, false) || ' ' || pg_temp.told(4), 'ok ok There is no place for you in this hangout: Coffee and a chat, now. There are others in the app.', 'or is declined');
select is(pg_temp.do_(4, 'ask_hangout', pg_temp.h(1)), 'CF182 declined', 'for good');
select is(pg_temp.short(pg_temp.act(1, format('select public.remove_from_hangout(%L, %L)', pg_temp.h(1), pg_temp.uid(3)))) || ' ' || pg_temp.told(3), 'ok There is no place for you in this hangout: Coffee and a chat, now. There are others in the app.', 'removed reads the same');
select is(pg_temp.look(3, pg_temp.h(1)) || ', ' || pg_temp.chat(pg_temp.h(1)), 'on declined - no place in Old Town, 1', 'and has no place and no chat any more');
select is(pg_temp.let_in(1, pg_temp.h(1), 6, 7, 8) || ' ' || pg_temp.do_(9, 'ask_hangout', pg_temp.h(1)), 'ok CF181 full', 'three are in: full');
-- Somebody who is in it and a block
select pg_temp.told(6);
select pg_temp.act(6, format('select public.block_person(%L)', pg_temp.uid(1)));
select is(pg_temp.look(6, pg_temp.h(1)) || ', ' || pg_temp.states(pg_temp.h(1)) || ', ' || pg_temp.chat(pg_temp.h(1)), 'nothing, 3 removed, 4 declined, 5 left, 6 left, 7 accepted, 8 accepted, 1 7 8', 'who blocks her is out of it at once');
select is((select count(*)::integer from public.notifications n where n.user_id = pg_temp.uid(6) and n.target ->> 'hangoutId' = pg_temp.h(1)::text), 0, 'and their notices of it are gone');

-- "Person1 started a hangout" -------------------------------------------------------------------------
insert into public.devices (user_id, platform, push_token) select pg_temp.uid(n), 'android', 'ExponentPushToken[242-' || n || ']' from unnest(array[2, 3, 10, 11, 14, 31]) n;
-- Friends of 1: 10, 11 and 31, who is not verified; 2, a verified woman; 12 whom she hid; 13 who hid her.
select pg_temp.befriend(1, 2, 10, 11, 12, 13, 31);
select pg_temp.act(1, format('select public.hide_person(%L)', pg_temp.uid(12)));
select pg_temp.act(13, format('select public.hide_person(%L)', pg_temp.uid(1)));
create function pg_temp.friends_told() returns text language sql as $$
  select coalesce(string_agg(n || ' ' || t, ', ' order by o), 'nobody') from (select n, o, pg_temp.told(n, 'friend_hangout') as t from unnest(array[2, 10, 11, 12, 13, 31]) with ordinality x(n, o)) y where t <> 'nothing'
$$;
create function pg_temp.fresh() returns void language sql as $$
  delete from private.chat_counts;
  delete from private.check_ins where user_id = pg_temp.uid(1);
  delete from private.chats where hangout_id in (select h.id from private.hangouts h where h.starter_id = pg_temp.uid(1));
  delete from private.hangouts where starter_id = pg_temp.uid(1);
  delete from public.notifications where kind = 'friend_hangout';
$$;
create function pg_temp.starts(title text default 'Coffee and a chat', women boolean default false) returns text language plpgsql as $$
declare
  k integer := nextval('seq');
begin
  delete from private.chat_counts;
  perform pg_temp.act(1, 'select public.leave_cafe()');
  return pg_temp.go(1, 1, k) || ' ' || pg_temp.short(pg_temp.start(1, k, k, title => title, women => women));
end $$;
select pg_temp.fresh();
select is(pg_temp.starts(), 'ok ok', 'she starts one');
select is((select string_agg(n || ' ' || pg_temp.told(n, 'friend_hangout'), ', ') from unnest(array[10]) n), '10 Person1 started a hangout: Coffee and a chat, now at Paper Lantern', 'her friend reads who, what and where');
select is(pg_temp.friends_told(), '2 Person1 started a hangout: Coffee and a chat, now at Paper Lantern, 11 Person1 started a hangout: Coffee and a chat, now at Paper Lantern, 31 Person1 started a hangout: Coffee and a chat, now at Paper Lantern',
  'and so do the others, verified or not, but nobody across a hide');
select is((select string_agg(distinct concat_ws(' ', n.target ->> 'screen', n.target ->> 'hangoutId' = pg_temp.h(1)::text), ', ') from public.notifications n where n.kind = 'friend_hangout'), 'hangout t', 'the tap opens it');
select is((select concat_ws(' | ', o.title, o.body, k.urgent, k.channel, k.lasts) from private.push_outbox o join private.notice_kinds k on k.kind = o.kind where o.user_id = pg_temp.uid(10) and o.kind = 'friend_hangout' order by o.id desc limit 1), 'Person1 started a hangout | Coffee and a chat, now at Paper Lantern | t | events | 00:30:00', 'the push says the same, at once, and for no longer than half an hour');
-- It stands while the place is theirs to know
create function pg_temp.reads(n integer) returns text language sql as $$
  select pg_temp.act(n, 'select count(*) || '' '' || (select (public.my_data() -> ''notifications'')::text like ''%started a hangout%'') from public.notifications where kind = ''friend_hangout''')
$$;
select is(pg_temp.reads(10), '1 true', 'it is in their list and their export');
select is(private.badge_count(pg_temp.uid(10)) > 0, true, 'and counts on the icon');
create temporary table badge as select private.badge_count(pg_temp.uid(10)) as n;
select pg_temp.act(10, format('select public.hide_person(%L)', pg_temp.uid(1)));
select is(pg_temp.reads(10) || ' ' || (private.badge_count(pg_temp.uid(10)) - (select n from badge)), '0 false -1', 'hidden: it is gone from all three');
select pg_temp.act(10, format('select public.unhide_person(%L)', pg_temp.uid(1)));
select is(pg_temp.reads(10), '1 true', 'and back when that is taken back while it is on');
select pg_temp.act(11, format('select public.remove_friend(%L)', pg_temp.uid(1)));
select is(pg_temp.reads(11), '0 false', 'friends no more: gone');
select pg_temp.act(31, format('select public.block_person(%L)', pg_temp.uid(1)));
select is(pg_temp.reads(31), '0 false', 'blocked: gone');
-- What waits to be sent
update private.push_outbox set status = 'dropped', error = 'test' where kind <> 'friend_hangout';
create temporary table sent as select * from public.claim_pushes();
select is((select string_agg(pg_temp.n(o.user_id) || ' ' || coalesce(o.error, o.status::text), ', ' order by o.user_id) from private.push_outbox o where o.kind = 'friend_hangout' and o.user_id in (pg_temp.uid(11), pg_temp.uid(31)) and o.notification_id in (select n.id from public.notifications n where n.source_key = 'friend_hangout:' || pg_temp.h(1))),
  '11 taken back, 31 taken back', 'a push that waits does not go to who may not know any more');
-- The end
select pg_temp.later(interval '119 minutes');
select is(pg_temp.reads(10), '1 true', 'a minute before the end');
select pg_temp.later(interval '1 minute');
select is(pg_temp.reads(10), '0 false', 'at the end it is gone, before any job ran');
select private.quarter_hour_job();
select is((select count(*)::integer from public.notifications n where n.kind = 'friend_hangout'), 0, 'and the job takes the rows away');
select is(pg_temp.starts(), 'ok ok', 'another');
select pg_temp.act(1, 'select public.leave_cafe()');
select is((select count(*)::integer from public.notifications n where n.kind = 'friend_hangout'), 0, 'ended by her: the rows go at once');

-- At most three a day
select pg_temp.fresh();
select pg_temp.told(n) from unnest(array[2, 10]) n;
select is((select string_agg(pg_temp.starts(title) || ': ' || pg_temp.told(2, 'friend_hangout') || ' / ' || pg_temp.told(10, 'friend_hangout'), E'\n') from (values ('One'), ('Two'), ('Three'), ('Four')) x(title)),
'ok ok: Person1 started a hangout: One, now at Paper Lantern / Person1 started a hangout: One, now at Paper Lantern
ok ok: Person1 started a hangout: Two, now at Paper Lantern / Person1 started a hangout: Two, now at Paper Lantern
ok ok: Person1 started a hangout: Three, now at Paper Lantern / Person1 started a hangout: Three, now at Paper Lantern
ok ok: nothing / nothing', 'a fourth in a day starts, and tells nobody');
select pg_temp.later(interval '25 hours');
select is(pg_temp.starts() || ' ' || pg_temp.told(10), 'ok ok Person1 started a hangout: Coffee and a chat, now at Paper Lantern', 'a day later they hear again');
-- Women-only
select pg_temp.fresh();
select pg_temp.told(n) from unnest(array[2, 10]) n;
select is((select string_agg(pg_temp.starts(title, w) || ': ' || pg_temp.told(2, 'friend_hangout') || ' / ' || pg_temp.told(10, 'friend_hangout'), E'\n') from (values ('W one', true), ('W two', true), ('M one', false), ('M two', false), ('M three', false)) x(title, w)),
'ok ok: Person1 started a hangout: W one, now at Paper Lantern / nothing
ok ok: Person1 started a hangout: W two, now at Paper Lantern / nothing
ok ok: Person1 started a hangout: M one, now at Paper Lantern / Person1 started a hangout: M one, now at Paper Lantern
ok ok: nothing / Person1 started a hangout: M two, now at Paper Lantern
ok ok: nothing / Person1 started a hangout: M three, now at Paper Lantern', 'women-only: only to a friend who is a verified woman, and a man misses no notice because of one');
select is((select count(*)::integer from public.notifications n where n.user_id = pg_temp.uid(10) and n.title || n.body like '%W %'), 0, 'he has no trace of one');

-- The two switches -------------------------------------------------------------------------------------
select is((select string_agg(k.kind || ' ' || k.switch, ', ' order by k.kind) from private.notice_kinds k where k.kind ~ 'hangout'), 'friend_hangout friend_hangouts, hangout hangouts, hangout_message hangouts, hangout_soon hangouts', 'which switch is for what');
create function pg_temp.pushes(n integer) returns text language sql as $$
  select coalesce(string_agg(o.kind || ' ' || o.status, ', ' order by o.id), 'none') from private.push_outbox o where o.user_id = pg_temp.uid(n) and o.status = 'waiting'
$$;
select pg_temp.fresh();
update private.push_outbox set status = 'dropped', error = 'test';
select pg_temp.act(10, $$select public.set_notice_switch('friend_hangouts', false)$$);
select pg_temp.act(3, $$select public.set_notice_switch('hangouts', false)$$);
select is(pg_temp.starts(), 'ok ok', 'she starts one again');
select is(pg_temp.pushes(10) || ' | ' || pg_temp.pushes(2), 'none | friend_hangout waiting', 'no push to the friend who switched them off');
select is(pg_temp.reads(10), '1 true', 'who still has it in the list, as with every switch');
select is(pg_temp.let_in(1, pg_temp.h(1), 3, 14), 'ok', 'two are in');
select is(pg_temp.pushes(3) || ' | ' || pg_temp.pushes(14), 'none | hangout waiting', 'the other switch is for the answers');
select is(pg_temp.short(pg_temp.act(1, format('select public.send_chat_message(%L, %L, ''Hello'')', (select c.id from private.chats c where c.hangout_id = pg_temp.h(1)), gen_random_uuid()))), 'ok', 'she writes in the chat');
select is(pg_temp.pushes(3) || ' | ' || pg_temp.pushes(14), 'none | hangout waiting, hangout_message waiting', 'and for its messages');

-- "Your hangout is in 2 hours" ---------------------------------------------------------------------------
create function pg_temp.soon(n integer) returns text language plpgsql as $$
begin
  perform private.quarter_hour_job();
  return pg_temp.told(n, 'hangout_soon');
end $$;
select is(pg_temp.plan(15, 1, now() + interval '4 hours', 'Board games') || pg_temp.let_in(15, pg_temp.p(15), 16) || pg_temp.do_(17, 'ask_hangout', pg_temp.p(15)), 'okokok', 'one is planned in four hours');
select is(pg_temp.soon(15), 'nothing', 'not yet');
select pg_temp.later(interval '1 hour 45 minutes');
select is(pg_temp.soon(15), 'nothing', 'nor two and a quarter hours before');
select pg_temp.later(interval '15 minutes');
select is(pg_temp.soon(15) || E'\n' || pg_temp.told(16, 'hangout_soon') || E'\n' || pg_temp.told(17, 'hangout_soon'), (select format(E'Your hangout is in 2 hours: Board games, %s.\nYour hangout is in 2 hours: Board games, %1$s.\nnothing', private.when_text(h.starts_at)) from private.hangouts h where h.id = pg_temp.p(15)), 'two hours before, to the starter and who is going, not to who waits');
select is((select count(*)::integer from public.notifications n where n.kind = 'hangout_soon' and (n.title || n.body || n.target) ~* 'paper|lantern|old town|street'), 0, 'without the place');
select pg_temp.later(interval '15 minutes');
select is(pg_temp.soon(15) || ', ' || pg_temp.told(16, 'hangout_soon'), 'nothing, nothing', 'and not twice');
-- Planned, moved or answered less than two hours before
select is(pg_temp.plan(18, 1, now() + interval '119 minutes') || pg_temp.let_in(18, pg_temp.p(18), 19), 'okok', 'one that starts in less than two hours');
select is(pg_temp.soon(18) || ', ' || pg_temp.told(19, 'hangout_soon'), 'nothing, nothing', 'is not announced: they know');
select is(pg_temp.plan(24, 1, now() + interval '3 hours') || pg_temp.let_in(24, pg_temp.p(24), 25), 'okok', 'one in three hours');
select pg_temp.later(interval '1 hour 5 minutes');
select is(pg_temp.let_in(24, pg_temp.p(24), 26), 'ok', 'somebody is let in five minutes too late');
select private.quarter_hour_job();
select is((select string_agg(pg_temp.n(n.user_id), ' ' order by n.user_id) from public.notifications n where n.kind = 'hangout_soon' and n.target ->> 'hangoutId' = pg_temp.p(24)::text), '24 25', 'the two others hear, and who was let in does not');
-- Run too late, cancelled, and on now
select is(pg_temp.plan(27, 1, now() + interval '3 hours'), 'ok', 'one more');
select pg_temp.later(interval '1 hour 31 minutes');
select is(pg_temp.soon(27), 'nothing', 'the job was away for half an hour: it says nothing that is not true');
select is((select count(*)::integer from public.notifications n where n.kind = 'hangout_soon' and n.target ->> 'hangoutId' in (select h.id::text from private.hangouts h where h.ends_at is not null)), 0, 'and nothing about one that is on now');
-- Moved to another day
select is((select count(*)::integer from public.notifications n where n.user_id = pg_temp.uid(15) and n.kind = 'hangout_soon'), 1, '15 heard once');
update private.hangouts h set starts_at = h.starts_at + interval '1 day' where h.id = pg_temp.p(15);
update private.hangouts h set starts_at = now() + interval '1 hour 55 minutes', time_set_at = now() - interval '1 day' where h.id = pg_temp.p(15);
select is((select h.time_set_at = now() from private.hangouts h where h.id = pg_temp.p(15)), true, 'moving it writes down when that was');

-- The numbers on a page, and what is kept ------------------------------------------------------------------
create function pg_temp.counted(n integer, p_viewer integer default 28) returns text language sql as $$
  select concat_ws(' ', count(*), count(*) filter (where c.hosted)) from private.page_hangouts(pg_temp.uid(p_viewer), pg_temp.uid(n)) c
$$;
select is(pg_temp.go(28, 1, 28) || pg_temp.short(pg_temp.start(28, 28, 28)), 'okok', '28 starts one that nobody comes to');
select pg_temp.later(interval '1 day');
select is(pg_temp.counted(28), '0 0', 'which does not count on their page');
select is(pg_temp.go(28, 1, 29) || pg_temp.short(pg_temp.start(28, 29, 29)) || pg_temp.let_in(28, pg_temp.h(28), 29), 'okokok', 'and one with somebody in it');
select is(pg_temp.counted(28, 3), '0 0', 'which nobody else sees counted while it is on');
select pg_temp.later(interval '8 days');
select is(pg_temp.counted(28) || ', ' || pg_temp.counted(29) || ', ' || pg_temp.counted(28, 3), '1 1, 1 0, 1 1', 'which counts for both, started by one of them, and for others from the next week on');
select is((select concat_ws(' | ', jsonb_array_length(d -> 'started'), d #>> '{started,0,title}', d #>> '{started,0,place}', (d #>> '{started,0,ends_at}') is not null) from (select private.my_hangouts_data(pg_temp.uid(28)) as d) x), '2 | Coffee and a chat | Paper Lantern | t', 'their export has them, with the end');
select unalike(private.my_hangouts_data(pg_temp.uid(29))::text, '%Paper Lantern%', 'and that of who came does not say where');
select is(pg_temp.short(pg_temp.act(29, format('select public.report_hangout(%L, ''Something else'')', pg_temp.h(28)))), 'ok', 'who came reports it');
select unalike(coalesce((select string_agg(r.snapshot::text, ' ') from private.people_reports r), 'none'), '%Paper Lantern%', 'nor does the copy a report keeps');
select isnt((select count(*)::integer from private.people_reports r where r.reporter_id = pg_temp.uid(29)), 0, 'which there is');
select pg_temp.later(interval '22 days');
select private.clean_hangouts();
select is((select count(*)::integer from private.hangout_places p where p.hangout_id = pg_temp.h(28)), 0, 'the place goes 30 days after');
select is(pg_temp.counted(28), '1 1', 'and the number stays');

-- A women-only one is in no number for somebody who may not know of it.
select pg_temp.fresh();
select is(pg_temp.scene(true), 'ok ok ok', 'one for women, with 2 in it');
select pg_temp.later(interval '8 days');
select is(pg_temp.counted(1, 1) || ', ' || pg_temp.counted(1, 2) || ', ' || pg_temp.counted(1, 3) || ', ' || pg_temp.counted(1, 31), '1 1, 1 1, 0 0, 0 0', 'counted for her and for a woman, and not for a man or somebody who is not verified');

select * from finish();
rollback;
