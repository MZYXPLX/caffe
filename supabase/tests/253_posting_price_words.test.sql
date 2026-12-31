-- An event posted with its price, one with a price that moves, and what people read about events at a café without a card.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir posting_world.inc
create function pg_temp.price(more jsonb default '{}') returns text language sql as $$
  select format('p_price => %L', '{"price": 1500, "refund_rule": "until_24h", "refund_text": "Money back", "method": "jazzcash", "account_name": "Host Example", "account_number": "0300 1234567"}'::jsonb || more)
$$;

-- The price is part of the posting ------------------------------------------------------------------------------
select is(pg_temp.short(pg_temp.post(1, 1, 2, 'Paid read', 6, 18, pg_temp.price())), 'CF190 not_approved', 'not without the team''s yes');
insert into private.paid_organiser_changes (user_id, allowed, note) values (pg_temp.uid(1), true, 'Example');
select is(pg_temp.short(pg_temp.post(1, 1, 2, 'Paid read', 6, 18, pg_temp.price(x.more))), x.got, x.more::text)
  from (values ('{"price": 99}'::jsonb, '22023 price'), ('{"price": 25001}', '22023 price'), ('{"price": 500.5}', '22023 price'), ('{"price": "free"}', '22023 price'), ('{"price": 99999999999}', '22023 price'), ('{"price": null}', '22023 price'),
               ('{"refund_rule": "never"}', '22023 refund_rule'), ('{"refund_rule": null}', '22023 refund_rule'), (jsonb_build_object('refund_text', repeat('a', 201)), '22023 refund_text'), ('{"method": "cash"}', '22023 method'),
               ('{"account_name": "A"}', '22023 account_name'), ('{"account_number": "123"}', '22023 account_number'), ('{"method": "bank"}', '22023 bank'), ('{"method": "bank", "bank": "Example Bank", "account_number": "12"}', '22023 account_number')) x(more, got);
select is(pg_temp.short(pg_temp.post(1, 1, 2, 'Paid read', 6, 18, 'p_price => ''500''')), '22023 price', 'a price is an object');
select is(pg_temp.short(pg_temp.post(1, 1, 2, 'Paid read', 6, 18, pg_temp.price('{"refund_text": "Ask the blockedwordexample"}'))) || ', ' || pg_temp.short(pg_temp.post(1, 1, 2, 'A blockedwordexample', 6, 18)), 'CF073 words, CF073 words', 'the words about refunds are read, as the title is');
select is((select count(*) from public.events) || ' ' || (select count(*) from public.notifications) || ' ' || (select count(*) from private.event_terms), '0 0 0', 'a price that is refused: nothing is posted, and nobody hears anything');
select is(pg_temp.short(pg_temp.post(1, 1, 2, 'Paid read', 6, 18, pg_temp.price() || $$, p_repeat => 'weekly'$$)), 'live', 'the same form with a good one');
select is((select count(*) || ' ' || string_agg(distinct concat_ws(' ', t.rs, t.refund_rule, t.refund_text, t.method, t.account_name, t.account_number, pg_temp.n(t.set_by), t.current), '; ') from private.event_terms t),
  '4 1500 until_24h Money back jazzcash Host Example 03001234567 1 t', 'the whole run has it');
select is(pg_temp.act(8, format('select public.event_page(%L) -> ''price'' ->> ''rs''', pg_temp.e(1))), '1500', 'and people read it on the page');
select is(pg_temp.who('new_event') || ', ' || pg_temp.who('team_event'), '2 4 5 6 7, 30', 'they are told once');
select is(pg_temp.told('pay_details'), '1: Paid read has a price / Person1 set where people pay. If that is not right, tell us at once. + 2: Paid read has a price / Person1 set where people pay. If that is not right, tell us at once.', 'the hosts hear who set where people pay');
select is(pg_temp.pushed(2, 'pay_details'), 'About one of your events / Open the app to read it.', 'on a locked screen not a word of it');
select is((select count(*) from public.notifications x where x::text ~ '03001234567|Host Example'), 0::bigint, 'the number is in no notice');
select is(pg_temp.act(1, format('select public.set_event_price(%L, 1500, ''until_24h'', ''Money back'', ''jazzcash'', ''Host Example'', ''03001234567'', p_whole_run => true) ->> ''events''', pg_temp.e(1))), '0', 'set_event_price with the same finds nothing to change');
select is(pg_temp.act(1, format('select public.set_event_price(%L, 1200, ''none'', '''', ''bank'', ''Host Example'', ''PK00 EXAM 0000 0000 0001'', ''Example Bank'') ->> ''events''', pg_temp.e(1))), '1', 'and changes one as before');
select is(pg_temp.short(pg_temp.post(1, 2, 1, 'Paid and asked', 5, 18, pg_temp.price() || ', p_audience => ''women''')), 'asked, 48 hours', 'at a café with a card it waits with its price');
select is(pg_temp.act(20, format('select public.owner_answer_event(%L, true) ->> ''state''', pg_temp.e(2))) || ' ' || (select t.rs from private.event_terms t where t.event_id = pg_temp.e(2) and t.current), 'confirmed 1500', 'and has it after the yes');
select is(pg_temp.short(pg_temp.post(1, 3, 2, 'Free read', 5, 18, 'p_price => ''null''')) || ' ' || (select count(*) from private.event_terms t where t.event_id = pg_temp.e(3)), 'live 0', 'no price is a free event');

-- One with a price moves ----------------------------------------------------------------------------------------------
select is(pg_temp.short(pg_temp.post(1, 4, 1, 'Paid talk', 6, 18, pg_temp.price())) || ', ' || pg_temp.act(20, format('select public.owner_answer_event(%L, true) ->> ''state''', pg_temp.e(4))), 'asked, 48 hours, confirmed', 'one at a café with a card');
select is(pg_temp.go(pg_temp.e(4), 8), 'held', 'somebody takes a place');
create temporary table paid as select p.id, p.rs, p.state, p.place, p.until, p.terms_id from private.payments p where p.event_id = pg_temp.e(4);
select pg_temp.quiet();
select is(pg_temp.changed(pg_temp.change(1, 4, pg_temp.at_cafe(2))) || ', ' || pg_temp.how(pg_temp.e(4)), 'done, confirmed, posted at 2 on 6 18:00', 'it moves to a café without one');
select ok((select (p.rs, p.state, p.place, p.until, p.terms_id) = (w.rs, w.state, w.place, w.until, w.terms_id) and p.changed from private.payments p join paid w on w.id = p.id), 'the payment is as it was, and may be asked back');
select is(pg_temp.told('pay_changed'), '8: Paid talk has moved / If you paid and cannot come any more, cancel before the start and the host owes you a refund.', 'who pays is told so');
select is((select t.rs from private.event_terms t where t.event_id = pg_temp.e(4) and t.current), 1500, 'the price goes along');

-- The words at a café without a card ----------------------------------------------------------------------------------------
create temporary table read (title text, body text);
insert into read select x.title, x.body from public.notifications x;
select pg_temp.quiet();
select is(pg_temp.short(pg_temp.post(1, 5, 2, 'Small talk', 4, 18, 'p_approval => true')), 'live', 'one where the hosts answer');
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.e(5), pg_temp.uid(8), 'pending'), (pg_temp.e(5), pg_temp.uid(9), 'going');
insert into public.event_rsvps (event_id, user_id, status, queued_at) values (pg_temp.e(5), pg_temp.uid(10), 'waitlist', now());
update public.event_rsvps set status = 'going' where event_id = pg_temp.e(5) and user_id = pg_temp.uid(8);
update public.event_rsvps set status = 'going', queued_at = null where event_id = pg_temp.e(5) and user_id = pg_temp.uid(10);
select is(pg_temp.told('answer'), format('8: You are going to Small talk / %s at Paper Lantern.', private.when_text(pg_temp.t(4, 18))), 'the hosts said yes');
select is(pg_temp.told('place'), '10: You have a place at Small talk / A place opened. You are going.', 'a place from the waitlist');
select is(pg_temp.changed(pg_temp.change(1, 5, pg_temp.at_time(4, 19))), 'done', 'it moves');
select is(pg_temp.pushed(9, 'moved'), format('Small talk has moved / It is now %s. You keep your place.', private.when_text(pg_temp.t(4, 19))), 'on a locked screen: when, not where');
insert into read select x.title, x.body from public.notifications x;
select pg_temp.quiet();
alter table public.events disable trigger user;
update public.events set starts_at = now() + interval '2 hours', ends_at = now() + interval '4 hours' where id = pg_temp.e(5);
alter table public.events enable trigger user;
alter table public.event_rsvps disable trigger user;
update public.event_rsvps set updated_at = now() - interval '2 days' where event_id = pg_temp.e(5);
alter table public.event_rsvps enable trigger user;
select private.tell_events_soon();
select is(split_part(pg_temp.told('event_soon'), ' + ', 1), format('8: Margin Example at Paper Lantern, %s / You have a place at Small talk.', split_part(private.when_text(now() + interval '2 hours'), ', ', 2)), 'it starts soon: no counter, no code, no ticket');
select is(pg_temp.pushed(9, 'event_soon'), format('Margin Example at Paper Lantern, %s / You have a place at Small talk.', split_part(private.when_text(now() + interval '2 hours'), ', ', 2)),
  'on a locked screen too, to who is on the way there (docs/contracts/pushes.md)');
insert into read select x.title, x.body from public.notifications x;
select pg_temp.quiet();
select is(pg_temp.act(1, format('select jsonb_array_length(public.cancel_event(%L) -> ''cancelled'')', pg_temp.e(5))), '1', 'it is cancelled');
select is(pg_temp.told('cancelled'), '8: Small talk is cancelled / The organisers cancelled this event. + 9: Small talk is cancelled / The organisers cancelled this event. + 10: Small talk is cancelled / The organisers cancelled this event.', 'who had a place hears it');
insert into read select x.title, x.body from public.notifications x;
select ok(count(*) > 10 and count(*) filter (where concat(title, body) ~* 'partner|counter|show your code|ticket|scan|accepted|said yes') = 0, 'in all of these no partner café, no counter, no ticket and no café that said yes')
  from read;

select * from finish();
rollback;
