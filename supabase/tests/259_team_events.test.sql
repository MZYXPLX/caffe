-- The team reads the events and cancels one, or all that are left of a run (docs/contracts/events-access.md, "Events, for the
-- team"). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir events_world.inc
create function pg_temp.cancel(n integer, e integer, reason text default 'The café asked us not to.', run boolean default false) returns text language sql as $$
  select pg_temp.as_person(n, format('select jsonb_array_length(public.team_cancel_event(%L, %L, %L) -> ''cancelled'')::text', pg_temp.id('e', e), reason, run))
$$;
create function pg_temp.list(more text default '') returns text language sql as $$
  select pg_temp.as_person(9, format('select (r ->> ''total'') || '': '' || coalesce((select string_agg(x ->> ''title'', '', '' order by o) from jsonb_array_elements(r -> ''events'') with ordinality t(x, o)), '''') from public.team_events(%s) r', more))
$$;
create function pg_temp.told(n integer) returns text language sql as $$
  select string_agg(x.title || ' / ' || x.body || ' > ' || (x.target ->> 'screen'), ' + ' order by x.id) from public.notifications x where x.user_id = pg_temp.uid(n)
$$;
create function pg_temp.reads(n integer, e integer, path text) returns text language sql as $$
  select pg_temp.as_person(n, format('select public.event_page(%L) #>> %L', pg_temp.id('e', e), path))
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- 1 at a café with a card, 2 without; 3, 4 and 5 are a run at a café without one, 6 was yesterday, 7 waits for the café, 8 was
-- taken back while it did, 9 has a price, 10 is for women and 11 is on.
select pg_temp.event(1, 1, 1, 'Grove read', now() + interval '1 day', now() + interval '1 day 2 hours');
select pg_temp.event(2, 1, 2, 'Sorrel and Rye sketch', now() + interval '2 days', now() + interval '2 days 2 hours');
select pg_temp.event(n, 3, 3, 'Run ' || n, now() + n * interval '7 days', now() + n * interval '7 days' + interval '2 hours') from generate_series(3, 5) n;
update public.events set series_id = pg_temp.id('d', 1), repeats = 'weekly' where id in (select pg_temp.id('e', n) from generate_series(3, 5) n);
select pg_temp.event(6, 1, 2, 'Yesterday', now() - interval '26 hours', now() - interval '24 hours');
select pg_temp.event(7, 1, 1, 'Asked for', now() + interval '3 days', now() + interval '3 days 2 hours', p_status => 'requested');
select pg_temp.event(8, 1, 1, 'Taken back', now() + interval '3 days', now() + interval '3 days 2 hours', p_status => 'requested');
select pg_temp.event(9, 1, 2, 'With a price', now() + interval '4 days', now() + interval '4 days 2 hours');
select pg_temp.event(10, 1, 2, 'Women only', now() + interval '5 days', now() + interval '5 days 2 hours', 'women');
select pg_temp.event(11, 2, 5, 'On now', now() - interval '1 hour', now() + interval '1 hour');
update public.events set status = 'cancelled', withdrawn = true where id = pg_temp.id('e', 8);
insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, requested_by, answer_by)
select e.id, 'new', e.cafe_id, e.starts_at, e.ends_at, pg_temp.uid(4), now() + interval '1 day' from public.events e where e.id = pg_temp.id('e', 7);

-- Only for the team --------------------------------------------------------------------------------------------------------
select is(left(pg_temp.as_person(n, q), 5), '42501', who || ': ' || q)
  from (values (0, 'signed out'), (2, 'a guest'), (4, 'the host'), (8, 'the café''s owner')) w(n, who),
       (values ('select public.team_events()::text'), ('select public.team_event(pg_temp.id(''e'', 1))::text'), ('select public.team_cancel_event(pg_temp.id(''e'', 1), ''Because'')::text')) x(q);

-- The list --------------------------------------------------------------------------------------------------------------------
select is(pg_temp.list(), '10: On now, Grove read, Sorrel and Rye sketch, Asked for, With a price, Women only, Run 3, Run 4, Run 5, Yesterday', 'what is on and to come, the soonest first, then what was; without a request that was taken back');
select is(pg_temp.list('p_without_card => true'), '8: On now, Sorrel and Rye sketch, With a price, Women only, Run 3, Run 4, Run 5, Yesterday', 'only at cafés without a card');
select is(pg_temp.list(format('p_query => %L', w.q)), w.got, 'search: ' || w.q) from (values
  ('grove', '1: Grove read'), ('ALLEY', '3: Run 3, Run 4, Run 5'), ('Sorrel & Rye', '4: Sorrel and Rye sketch, With a price, Women only, Yesterday'), ('nothing like it', '0: ')) w(q, got);
select is(pg_temp.list('p_query => ''  '''), pg_temp.list(), 'only spaces is no search');
select is(pg_temp.list('p_offset => 8'), '10: Run 5, Yesterday', 'from the ninth on');
select is(pg_temp.list('p_offset => -3, p_query => ''grove'''), '1: Grove read', 'a page before the first is the first');

-- One event -------------------------------------------------------------------------------------------------------------------
insert into public.event_rsvps (event_id, user_id, status, queued_at) values
  (pg_temp.id('e', 2), pg_temp.uid(1), 'going', null), (pg_temp.id('e', 2), pg_temp.uid(2), 'going', null), (pg_temp.id('e', 2), pg_temp.uid(3), 'waitlist', now()), (pg_temp.id('e', 2), pg_temp.uid(13), 'pending', null), (pg_temp.id('e', 2), pg_temp.uid(14), 'cancelled', null);
select is(pg_temp.as_person(9, $$select public.team_event(pg_temp.id('e', 2))::text$$)::jsonb, jsonb_build_object('id', pg_temp.id('e', 2), 'title', 'Sorrel and Rye sketch', 'state', 'confirmed',
  'community', jsonb_build_object('id', pg_temp.id('a', 1), 'name', 'Page Turners'), 'cafe', jsonb_build_object('id', pg_temp.id('c', 2), 'name', 'Sorrel & Rye', 'area', 'Model Town', 'city', 'Lahore', 'has_card', false),
  'starts_at', now() + interval '2 days', 'ends_at', now() + interval '2 days 2 hours', 'going', 2, 'capacity', 10, 'price', null, 'run_left', null, 'by_team', false, 'came', 0, 'by_hand', 0, 'marked_by', '[]'::jsonb,
  'hosts', jsonb_build_array(jsonb_build_object('id', pg_temp.uid(4), 'name', 'Omer H', 'role', 'organiser'), jsonb_build_object('id', pg_temp.uid(5), 'name', 'Sara K', 'role', 'co-host')),
  'description', 'Bring a mug.', 'audience', 'open', 'approval', false, 'walk_ins', false, 'address', '9 Rowan Lane, Model Town', 'waitlist', 1, 'asking', 1, 'paying', 0, 'run', '[]'::jsonb, 'cancelled', null), 'all of one');
select is(pg_temp.as_person(9, $$select concat_ws(' ', x ->> 'run_left', x -> 'cafe' ->> 'has_card', (select string_agg(r ->> 'state', ' ') from jsonb_array_elements(x -> 'run') r)) from public.team_event(pg_temp.id('e', 4)) x$$), '3 false confirmed confirmed confirmed', 'one of a run');
select is(pg_temp.as_person(9, $$select public.team_event(pg_temp.id('e', 99))::text$$), 'P0002 not_found', 'none');

-- Cancelling one -----------------------------------------------------------------------------------------------------------------
select is(pg_temp.cancel(9, 2, r), '22023 reason', 'a reason is needed, up to 300 characters') from unnest(array['', E' \n ', repeat('x', 301)]) r;
select is(pg_temp.as_person(9, $$select public.team_cancel_event(pg_temp.id('e', 2), null)::text$$), '22023 reason', 'nor none');
select is((select e.status::text from public.events e where e.id = pg_temp.id('e', 2)), 'confirmed', 'and nothing happened');
delete from public.notifications;
select is(pg_temp.cancel(9, 2, '  The owner of Sorrel asked us not to.  '), '1', 'cancelled');
select is((select t.reason || ' ' || (t.cancelled_by = pg_temp.uid(9)) from private.team_cancellations t where t.event_id = pg_temp.id('e', 2)), 'The owner of Sorrel asked us not to. true', 'who did it and why is kept');
select is(pg_temp.reads(n, 2, '{status}') || ' ' || pg_temp.reads(n, 2, '{button,kind}'), 'cancelled cancelled', who || ' reads that it is cancelled') from (values (1, 'who is not verified'), (2, 'a guest'), (3, 'who waited')) w(n, who);
select is(pg_temp.reads(2, 2, '{cancelled,by}') || ' ' || coalesce(pg_temp.reads(2, 2, '{cancelled,reason}'), 'no reason'), 'Commotion no reason', 'a guest reads who, not why');
select is(pg_temp.reads(4, 2, '{cancelled,by}') || ' ' || pg_temp.reads(4, 2, '{cancelled,reason}'), 'Commotion The owner of Sorrel asked us not to.', 'the host reads why');
select is(pg_temp.reads(1, 2, '{cancelled}'), null, 'and who is not verified neither');
select is(pg_temp.told(4), 'Sorrel and Rye sketch is cancelled / The Commotion team cancelled this event: The owner of Sorrel asked us not to. > organiser', 'the host is told, with the reason');
select is(pg_temp.told(5), 'An event by Page Turners is cancelled / The Commotion team cancelled this event. Verify to read why. > organiser', 'a host who is not verified, without what would name the café');
select ok(pg_temp.told(n) ~* 'cancelled' and pg_temp.told(n) !~ 'asked us not to' and pg_temp.told(n) not like '% + %', 'told once, and not why: ' || n) from unnest(array[1, 2, 3, 13]) n;
select is(pg_temp.told(14), null, 'who gave the place back is not told');
select ok(not exists (select 1 from private.push_outbox o where o::text ~ 'asked us not to' or o::text ~ 'Sorrel asked'), 'no push has the reason');
select is(pg_temp.cancel(9, 2), '55000 no_change', 'a second time');
select is((select count(*) from public.notifications n where n.user_id = pg_temp.uid(4)), 1::bigint, 'and nobody is told again');
select is(pg_temp.as_person(9, $$select (x -> 'cancelled' ->> 'by_team') || ' ' || (x -> 'cancelled' ->> 'by') || ' ' || (x -> 'cancelled' ->> 'reason') || ' ' || (x ->> 'going') from public.team_event(pg_temp.id('e', 2)) x$$), 'true Person09 Example The owner of Sorrel asked us not to. 2', 'the team reads who and why');
select is(pg_temp.as_person(4, format('select x ->> ''cancel_reason'' from jsonb_array_elements(public.organiser_events(%L)) x where x ->> ''id'' = %L', pg_temp.id('a', 1), pg_temp.id('e', 2))), 'The owner of Sorrel asked us not to.', 'and so does the hosts'' list');

-- What a host cancelled stays the host's.
select pg_temp.as_person(4, $$select public.cancel_event(pg_temp.id('e', 1), 'I am ill.')::text$$);
select is(pg_temp.reads(2, 1, '{cancelled,by}') || ' ' || pg_temp.reads(2, 1, '{cancelled,reason}'), 'Omer H I am ill.', 'a host cancelled it');
select is(pg_temp.cancel(9, 1), '55000 no_change', 'the team cannot do it over');
select is(pg_temp.cancel(9, 6), 'CF011 not_open', 'nor what was');
select is(pg_temp.cancel(9, 8), '55000 no_change', 'nor a request that was taken back');
select is(pg_temp.cancel(9, 99), 'P0002 not_found', 'nor what never was');

-- One that waits for the café, and one that is on ---------------------------------------------------------------------------------
select is(pg_temp.cancel(9, 7), '1', 'one that waits for the café');
select is((select e.withdrawn || ' ' || (select string_agg(q.status::text, ',') from public.event_requests q where q.event_id = e.id) from public.events e where e.id = pg_temp.id('e', 7)), 'true withdrawn', 'the café is not asked any more');
select ok(pg_temp.list('p_query => ''Asked for''') = '1: Asked for', 'and the team still finds it');
select is(pg_temp.cancel(9, 11), '1', 'one that is on');

-- A run ----------------------------------------------------------------------------------------------------------------------------
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', e), pg_temp.uid(15), 'going' from generate_series(3, 5) e;
insert into public.event_rsvps (event_id, user_id, status) values (pg_temp.id('e', 5), pg_temp.uid(16), 'going');
update public.events set starts_at = now() - interval '7 days', ends_at = now() - interval '7 days' + interval '2 hours' where id = pg_temp.id('e', 3);
delete from public.notifications;
select is(pg_temp.cancel(9, 4), '1', 'only this one of a run');
select is(pg_temp.cancel(9, 5, 'The café asked.', true), '1', 'the rest of it, which is one');
select is((select string_agg(private.event_state(e)::text, ' ' order by e.starts_at) from public.events e where e.series_id = pg_temp.id('d', 1)), 'done cancelled cancelled', 'what was stays');
select pg_temp.event(n, 3, 3, 'Walk ' || n, now() + (n - 10) * interval '7 days', now() + (n - 10) * interval '7 days' + interval '2 hours') from generate_series(21, 23) n;
update public.events set series_id = pg_temp.id('d', 2), repeats = 'weekly' where id in (select pg_temp.id('e', n) from generate_series(21, 23) n);
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.id('e', e), pg_temp.uid(15), 'going' from generate_series(21, 23) e;
delete from public.notifications;
select is(pg_temp.cancel(9, 22, 'The café asked.', true), '3', 'all that are left, also the one before');
select is(pg_temp.told(12), 'Walk 21 is cancelled, with 2 more / The Commotion team cancelled these events: The café asked. > organiser', 'the host is told once');
select ok((select count(*) from public.notifications n where n.user_id = pg_temp.uid(15)) between 1 and 3, 'a guest of all three is told');

-- With a price ------------------------------------------------------------------------------------------------------------------------
insert into private.paid_organiser_changes (user_id, allowed, note) values (pg_temp.uid(4), true, 'Example');
select is(pg_temp.as_person(4, format('select public.set_event_price(%L, 1500, ''until_24h'', ''Half back later.'', ''jazzcash'', ''Example'', ''0300 1234567'') ->> ''events''', pg_temp.id('e', 9))), '1', 'a price');
select is(pg_temp.as_person(n, format('select public.rsvp_going(%L) ->> ''status''', pg_temp.id('e', 9))), 'held', 'about to pay') from unnest(array[17, 18]) n;
update private.payments p set state = 'received', place = 'going', until = null, proof_at = now() where p.user_id = pg_temp.uid(17);
update public.event_rsvps r set status = 'going' where r.event_id = pg_temp.id('e', 9) and r.user_id = pg_temp.uid(17);
select is(pg_temp.as_person(9, $$select concat_ws(' ', x ->> 'price', x ->> 'going', x ->> 'paying') from public.team_event(pg_temp.id('e', 9)) x$$), '1500 1 1', 'the team reads the price and who is paying');
select is(pg_temp.cancel(9, 9), '1', 'cancelled while somebody is paying');
select is((select string_agg(concat_ws(' ', p.state, p.place, p.ended, p.refund, p.refund_why), ', ' order by p.user_id) from private.payments p where p.event_id = pg_temp.id('e', 9)),
  'received gone event_cancelled owed event_cancelled, released gone event_cancelled', 'who paid is owed the money, and the place that was held is let go');
select is(left(pg_temp.as_person(18, format('select public.start_payment_proof(%L)::text', pg_temp.id('e', 9))), 5), 'CF195', 'a proof after that is refused');
select is(pg_temp.as_person(4, format('select concat_ws('' '', x -> ''counts'' ->> ''refunds_owed'', x -> ''payments'' -> 0 -> ''refund'' ->> ''state'', jsonb_array_length(x -> ''payments'')) from public.event_payments(%L) x', pg_temp.id('e', 9))), '1 owed 1', 'and the host has the list of who paid');

-- A community that the team hides cancels its events the same way ------------------------------------------------------------------------
select pg_temp.event(31, 2, 5, 'Last one', now() + interval '3 days', now() + interval '3 days 2 hours');
select pg_temp.as_person(9, format('select public.team_hide_community(%L)::text', pg_temp.id('a', 2)));
select is((select e.status || ' ' || (t.event_id is not null) from public.events e left join private.team_cancellations t on t.event_id = e.id where e.id = pg_temp.id('e', 31)), 'cancelled true', 'and they read as cancelled by Commotion');

select * from finish();
rollback;
