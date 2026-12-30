-- Who can find out what about a hangout, from any answer (docs/contracts/hangouts.md): planned, on now and over, for everybody
-- and women-only. Every function and table the app's roles may use is asked before and after, as everybody she may know, the
-- same way as in 222. What may differ is written down here by person and by function; anything else fails. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir who_can_tell.inc

-- More people: a friend who is a verified woman, a friend who is not verified, friends with a hide each way, a verified
-- woman, and two men, of whom one will be let in and one will wait.
delete from who where who = 'her organiser';
insert into who values ('a friend, woman', pg_temp.id('person/9')), ('a friend, not verified', pg_temp.id('person/21')), ('a friend who hid her', pg_temp.id('person/10')),
  ('a friend she hid', pg_temp.id('person/11')), ('a woman', pg_temp.id('person/19')), ('let in', pg_temp.id('person/7')), ('waits', pg_temp.id('person/6'));
insert into private.friends (person_a, person_b)
select least(pg_temp.her(), pg_temp.id('person/' || n)), greatest(pg_temp.her(), pg_temp.id('person/' || n)) from unnest(array[9, 10, 11, 21]) n;
delete from private.verification_tries where user_id = pg_temp.id('person/21');
select pg_temp.act_as(pg_temp.id('person/10'));
select public.hide_person(pg_temp.her());
select pg_temp.act_as(pg_temp.her());
select public.hide_person(pg_temp.id('person/11'));
-- Their chats with her are there: opening one for the first time makes it.
select pg_temp.act_as(pg_temp.id('person/' || n)), public.friend_chat(pg_temp.her()) from unnest(array[9, 10, 11, 21]) n;
create temporary table women as select w.who from who w where private.is_verified_woman(w.id);
select is((select string_agg(w.who, ', ' order by w.who) from women w), 'a friend she hid, a friend who hid her, a friend, woman, a woman, has blocked her, the team', 'the verified women here');

-- Which functions differ, by person: "person: function, function".
create function pg_temp.differs(p_from text, p_to text) returns table (who text, functions text) language sql as $$
  select c.who, string_agg(distinct c.name, ' ' order by c.name) from pg_temp.changes(p_from, p_to) c group by 1
$$;
create function pg_temp.differ(p_from text, p_to text) returns text language sql as $$
  select string_agg(x.whos || ': ' || x.functions, E'\n' order by x.whos)
    from (select string_agg(d.who, ' + ' order by d.who) as whos, d.functions from pg_temp.differs(p_from, p_to) d group by d.functions) x
$$;
-- Who is told her café, by name, by number, or by who else is there.
create function pg_temp.told_where(p_from text, p_to text) returns text language sql as $$
  select string_agg(distinct c.who, ', ' order by c.who) from pg_temp.changes(p_from, p_to) c
   where c.is_new and (c.value ~* 'juniper' or c.value = pg_temp.id('cafe/2')::text or c.value ~ (select left(s.location::text, 30) from public.cafes s where s.id = pg_temp.id('cafe/2')))
$$;
-- Somebody who is not in "who", asked the same.
create function pg_temp.look_as(p_at text, p_who text, p_id uuid) returns void language sql as $$
  insert into answers (at, who, name, variant, answer)
  select p_at, p_who, c.name, c.variant, pg_temp.ask(p_id, c.q) from pg_temp.calls() c
   where c.role = 'authenticated' and c.missing is null and not exists (select 1 from left_out l where l.name = c.name)
$$;
-- Who is told that this person is in it, and so at the café now: by name, by number or by picture.
create function pg_temp.told_who(p_from text, p_to text, p_person uuid) returns text language sql as $$
  select string_agg(distinct c.who, ', ' order by c.who) from pg_temp.changes(p_from, p_to) c
   where c.is_new and (position(p_person::text in c.value) > 0 or c.value ~* (select '\m' || split_part(u.display_name, ' ', 1) || '\M' from public.users u where u.id = p_person))
$$;
create function pg_temp.start(p_id text, women boolean) returns text language sql as $$
  select public.start_hangout_now(pg_temp.id('test/start/' || p_id), pg_temp.id('test/check-in/' || p_id), 'A quiet hour', 3, women) ->> 'status'
$$;
create function pg_temp.at_juniper(p_id text) returns text language plpgsql as $$
begin
  perform public.check_in(pg_temp.id('cafe/2'), pg_temp.id('test/check-in/' || p_id));
  perform public.share_check_in(pg_temp.id('test/check-in/' || p_id), false, 1);
  return public.my_check_in() ->> 'share';
end $$;

-- ---------------------------------------------------------------------------
-- On now, for everybody
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.her());
select is(pg_temp.at_juniper('1'), 'false', 'she is at Juniper, and said "Not now"');
update private.check_ins k set created_at = k.created_at - interval '30 minutes', ends_at = k.ends_at - interval '30 minutes' where k.user_id = pg_temp.her();
select pg_temp.act_as(null);
select pg_temp.look('before');
select pg_temp.act_as(pg_temp.her());
select is(pg_temp.start('1', false), 'on', 'and starts one that is on now');
select pg_temp.act_as(null);
select pg_temp.look('on');
select is(pg_temp.differ('before', 'on'),
'a friend + a friend, woman: ask_hangout friends_at_cafes hangout_page hangouts_near my_hangouts report_hangout
a friend, not verified: friends_at_cafes hangout_page hangouts_near my_hangouts report_hangout
a stranger + a woman + let in + waits + works there: ask_hangout hangout_page hangouts_near my_hangouts report_hangout
not verified + owns the café: hangout_page hangouts_near my_hangouts report_hangout
the team: ask_hangout hangout_page hangouts_near my_hangouts report_hangout team_end_hangout', 'who can tell, and from what: nobody with a block or a hide, nobody signed out, and nothing about the café or in its numbers');
select is(pg_temp.told_where('before', 'on'), 'a friend, a friend, not verified, a friend, woman', 'her friends read where, and nobody else');
select is((select string_agg(distinct l.path, ' ' order by l.path) from answers a cross join lateral pg_temp.leaves(a.answer) l where a.at = 'on' and a.name = 'hangout_page' and a.variant = 13 and a.who in ('not verified', 'owns the café') and l.value is not null),
  '.area .button.kind .city .day .id .mine.status .now .status .title .verify', 'not verified: these and no more');
select is((select string_agg(distinct c.name || c.path, ', ') from pg_temp.changes('before', 'on') c where c.who in ('not verified', 'owns the café') and c.is_new and c.value ~ '\d\d:\d\d' and c.name <> 'report_hangout'), null, 'and no hour');

-- Somebody is in it already, and she and they are asked too.
select pg_temp.act_as(pg_temp.id('person/14')), public.ask_hangout(h.id) from private.hangouts h where h.title = 'A quiet hour';
select pg_temp.act_as(pg_temp.her()), public.answer_hangout_request(h.id, pg_temp.id('person/14'), true) from private.hangouts h where h.title = 'A quiet hour';
select pg_temp.act_as(null);
select pg_temp.look_as('on', 'she herself', pg_temp.her()), pg_temp.look_as('on', 'is in it', pg_temp.id('person/14'));
select pg_temp.act_as(w.id), public.ask_hangout(h.id) from who w, private.hangouts h where h.title = 'A quiet hour' and w.who in ('let in', 'waits');
select pg_temp.act_as(pg_temp.her());
select isnt((select public.answer_hangout_request(h.id, pg_temp.id('person/7'), true) from private.hangouts h where h.title = 'A quiet hour'), null, 'one is let in, one waits');
select pg_temp.act_as(null);
select pg_temp.look('joined');
select pg_temp.look_as('joined', 'she herself', pg_temp.her()), pg_temp.look_as('joined', 'is in it', pg_temp.id('person/14'));
select is(pg_temp.told_who('on', 'joined', pg_temp.id('person/7')), 'is in it, let in, she herself', 'who is told where the one who is let in is: she, who is going and they themselves, and nobody else');
delete from answers a where a.who in ('she herself', 'is in it');
select is(pg_temp.differ('on', 'joined'),
'a friend + a friend, woman + a stranger + a woman + the team + works there: ask_hangout hangout_page hangouts_near my_hangouts
a friend, not verified: hangout_page hangouts_near my_hangouts
let in: ask_hangout chat_changes chat_page chat_typing clear_chat hangout_page hangouts_near leave_hangout mark_chat_read mute_chat my_chats my_data my_hangouts report_from_hangout send_chat_message set_chat_open withdraw_hangout_request
waits: ask_hangout hangout_page hangouts_near my_data my_hangouts withdraw_hangout_request', 'who can tell that somebody is in: whoever reads how many places are left, and not who took one');
select is((select string_agg(distinct c.name || c.path, ', ') from pg_temp.changes('on', 'joined') c where c.who = 'a friend, not verified'),
  'hangout_page.places_left, hangouts_near.hangouts.places_left, my_hangouts.on_now.places_left', 'a friend who is not verified reads how many places are left, and nothing else about who is going');
select is(pg_temp.told_where('on', 'joined'), 'let in', 'who is let in reads where');

select pg_temp.act_as(pg_temp.her());
select is(public.leave_cafe(), null, 'she leaves');
select pg_temp.act_as(null);
select pg_temp.look('over');
select is(pg_temp.differ('before', 'over'),
'a friend + a friend, woman + a stranger + a woman + works there: ask_hangout report_hangout
a friend, not verified + not verified + owns the café: report_hangout
let in: ask_hangout chat_changes chat_page chat_typing clear_chat hangout_page leave_hangout mark_chat_read mute_chat my_chats my_data report_from_hangout report_hangout send_chat_message set_chat_open withdraw_hangout_request
the team: ask_hangout report_hangout team_end_hangout
waits: ask_hangout hangout_page my_data report_hangout withdraw_hangout_request', 'over: it is in no list, only who was in it or asked reads that it is over, and its chat stays for who was in it');
select is(pg_temp.told_where('before', 'over'), null, 'and nobody reads where any more');
select is((select count(distinct a.answer)::integer from answers a where a.at = 'over' and a.name = 'hangout_page' and a.variant = 13 and a.who in ('a friend', 'a friend, woman', 'a friend, not verified', 'a friend she hid', 'a friend who hid her', 'blocked by her', 'a stranger', 'a woman', 'works there', 'not verified')), 1, 'a friend reads what a stranger reads, and what somebody with a hide or a block reads');

-- ---------------------------------------------------------------------------
-- On now, women-only
-- ---------------------------------------------------------------------------
update private.hangouts h set title = 'Earlier', created_at = h.created_at - interval '1 hour' where h.title = 'A quiet hour';
select pg_temp.look('no more');
select pg_temp.act_as(pg_temp.her());
select is(pg_temp.at_juniper('2') || ' ' || pg_temp.start('2', true), 'false on', 'she is back, says "Not now" again, and starts one for women');
select pg_temp.act_as(null);
select pg_temp.look('women');
select is(pg_temp.differ('no more', 'women'),
'a friend, woman: ask_hangout friends_at_cafes hangout_page hangouts_near my_hangouts report_hangout
a woman: ask_hangout hangout_page hangouts_near my_hangouts report_hangout
the team: ask_hangout hangout_page hangouts_near my_hangouts report_hangout team_end_hangout', 'only verified women can tell: every answer to everybody else is the same as before');
select is(pg_temp.told_where('no more', 'women'), 'a friend, woman', 'and only her friend reads where');
select pg_temp.act_as(pg_temp.id('person/19'));
select isnt((select public.ask_hangout(h.id) from private.hangouts h where h.title = 'A quiet hour'), null, 'a woman asks');
select pg_temp.act_as(pg_temp.her());
select isnt((select public.answer_hangout_request(h.id, pg_temp.id('person/19'), true) from private.hangouts h where h.title = 'A quiet hour'), null, 'and is let in');
select is(public.leave_cafe(), null, 'she leaves');
select pg_temp.act_as(null);
select pg_temp.look('women over');
select is((select string_agg(d.who, ', ' order by d.who) from pg_temp.differs('no more', 'women over') d), 'a friend, woman, a woman, the team', 'over: nobody else can tell that there was one');

-- ---------------------------------------------------------------------------
-- Planned at the café
-- ---------------------------------------------------------------------------
update private.hangouts h set title = 'Earlier', created_at = h.created_at - interval '1 hour' where h.title = 'A quiet hour';
select pg_temp.look('nothing planned');
select pg_temp.act_as(pg_temp.her());
select is(public.start_hangout('A quiet hour', now() + interval '1 day', 3, true, pg_temp.id('cafe/2')) ->> 'status', 'coming', 'she plans one for women');
select pg_temp.act_as(null);
select pg_temp.look('planned for women');
select is((select string_agg(d.who, ', ' order by d.who) from pg_temp.differs('nothing planned', 'planned for women') d), 'a friend, woman, a woman, the team', 'nobody else can tell');
select is(pg_temp.told_where('nothing planned', 'planned for women'), null, 'and not one of them reads where');
update private.hangouts h set women_only = false where h.title = 'A quiet hour';
select pg_temp.look('planned');
select is(pg_temp.differ('nothing planned', 'planned'),
'a friend + a friend, woman + a stranger + a woman + let in + waits + works there: ask_hangout hangout_page hangouts_near my_hangouts report_hangout
a friend, not verified + not verified + owns the café: hangout_page hangouts_near my_hangouts report_hangout
the team: ask_hangout hangout_page hangouts_near my_hangouts report_hangout team_end_hangout', 'for everybody: a friend is told what a stranger is told');
select is(pg_temp.told_where('nothing planned', 'planned'), null, 'nobody reads where');
select is((select string_agg(distinct c.name || c.path, ', ') from pg_temp.changes('nothing planned', 'planned') c where c.who in ('not verified', 'owns the café', 'a friend, not verified') and c.is_new and c.value ~ '\d\d:\d\d' and c.name <> 'report_hangout'), null, 'nor at what hour, when they are not verified');

-- ---------------------------------------------------------------------------
-- That this test would see it
-- ---------------------------------------------------------------------------
do $$
declare
  v_body text := pg_get_functiondef('private.hangout_place(uuid, private.hangouts)'::regprocedure);
begin
  if position('private.hangout_is_now(h)' in v_body) = 0 then raise exception 'look at private.hangout_place again'; end if;
  execute replace(v_body, 'private.hangout_is_now(h)', 'true');
end $$;
select pg_temp.look('it would show');
select is(pg_temp.told_where('planned', 'it would show'), 'a friend, a friend, woman', 'a planned one that told friends where would fail this test');

select * from finish();
rollback;
