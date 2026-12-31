-- What happens around a posting (20270126100000, 20270126110000): a café that gets its card meanwhile, a request that runs
-- out, a host who is removed, a community that is hidden, and an account or a verification that goes.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
\ir posting_world.inc
create function pg_temp.answer(n integer, p uuid, yes boolean) returns text language sql as $$
  select pg_temp.act(n, format('select public.owner_answer_event(%L, %L) ->> ''state''', p, yes))
$$;

-- A café that gets its card ------------------------------------------------------------------------------------
select is(pg_temp.short(pg_temp.post(1, 1, 2, 'Garden read', 3, 18)) || ', ' || pg_temp.short(pg_temp.post(1, 2, 2, 'Weekly garden', 4, 18, $$p_repeat => 'weekly'$$)), 'live, live', 'an event and a run at a café without a card');
select is(pg_temp.go(pg_temp.e(1), 8), 'going', 'somebody goes');
select is(pg_temp.act(20, format('select public.owner_set_event_perk(%L, ''double_punch'')', pg_temp.e(1))), '42501', 'nobody there gives a perk');
select pg_temp.quiet();
select is(left(pg_temp.act(30, format('select public.team_give_card(array[%L::uuid], %L)', pg_temp.uid(202), pg_temp.uid(101))), 1), '{', 'it gets its card');
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values (pg_temp.uid(302), pg_temp.uid(202), 'New Owner', 'owner', pg_temp.uid(21));
select is(pg_temp.how(pg_temp.e(1)) || ', ' || pg_temp.requests(pg_temp.e(1)) || ', ' || pg_temp.who('request') || ', ' || pg_temp.who('moved'), 'confirmed, posted at 2 on 3 18:00, none, nobody, nobody', 'the event stays as it is, and nobody is asked or told');
select is(pg_temp.listed(1, pg_temp.e(1), 'state', 'asked') || ', ' || pg_temp.act(1, format('select x -> ''cafe'' ->> ''has_card'' from jsonb_array_elements(public.organiser_events(%L)) x where x ->> ''id'' = %L', pg_temp.uid(401), pg_temp.e(1))),
  'confirmed | false, true', 'the hosts still see it as posted, at a café with a card');
select is(pg_temp.act(21, format('select public.owner_event_requests(%L)', pg_temp.uid(202))) || ' ' || coalesce(pg_temp.act(21, format('select public.owner_event_request(%L)', pg_temp.e(1))), 'none'), '[] none', 'its owner has nothing to answer');
select is(pg_temp.act(21, format('select (p ->> ''staff'') || '' '' || (p ->> ''title'') from public.event_page(%L) p', pg_temp.e(1))), 'true Garden read', 'and sees the event as their own café''s');
select is(pg_temp.act(21, format('select string_agg(e ->> ''title'', '', '' order by e ->> ''starts_at'') from public.explore_cafes(''Postville'') c, jsonb_array_elements(c.events) e where c.id = %L', pg_temp.uid(202))), 'Garden read, Weekly garden', 'also on the café''s page');
select is(pg_temp.act(21, format('select public.owner_set_event_perk(%L, ''double_punch'')', pg_temp.e(1))) || ' ' || pg_temp.act(21, format('select public.owner_event_perk(%L)', pg_temp.e(1))) || ' ' || pg_temp.act(8, format('select public.event_page(%L) ->> ''perk''', pg_temp.e(1))),
  'double_punch double_punch double_punch', 'the owner gives a perk');
select is(pg_temp.act(21, format('select cardinality(public.owner_event_run(%L))', pg_temp.e(2))), '4', 'and finds the whole run');
select is(pg_temp.changed(pg_temp.change(1, 1, pg_temp.at_time(4, 12))) || ', ' || pg_temp.how(pg_temp.e(1)) || ', ' || pg_temp.who('request'), 'asked, confirmed, posted at 2 on 3 18:00, 21', 'a new time asks it');
select is(pg_temp.answer(21, pg_temp.e(1), false) || ', ' || pg_temp.how(pg_temp.e(1)) || ', ' || pg_temp.listed(1, pg_temp.e(1), 'asked'), 'confirmed, confirmed, posted at 2 on 3 18:00, false', 'its no leaves the event, still posted');
select is(pg_temp.changed(pg_temp.change(1, 1, pg_temp.at_time(4, 12))) || ', ' || pg_temp.answer(21, pg_temp.e(1), true) || ', ' || pg_temp.how(pg_temp.e(1)) || ', ' || pg_temp.act(8, format('select public.event_page(%L) ->> ''perk''', pg_temp.e(1))),
  'asked, confirmed, confirmed, asked at 2 on 4 12:00, double_punch', 'its yes makes it accepted, and the perk stays');
select is(pg_temp.short(pg_temp.post(1, 3, 2, 'Next read', 5, 18)), 'asked, 48 hours', 'the next one is asked');
select is(pg_temp.short(pg_temp.post(1, 1, 2, 'Garden read', 3, 18)), 'live', 'the form from before keeps its first answer');

-- A request that runs out ----------------------------------------------------------------------------------------
select is(pg_temp.short(pg_temp.post(1, 10, 1, 'Slow read', 6, 18)) || ', ' || pg_temp.changed(pg_temp.change(1, 1, pg_temp.at_cafe(5) || ', ' || pg_temp.at_time(6, 12))), 'asked, 48 hours, asked', 'a new event waits, and a change to one that is on');
update public.event_requests q set answer_by = now() where q.status = 'open' and q.event_id in (pg_temp.e(10), pg_temp.e(1));
select is(pg_temp.changed(pg_temp.change(1, 10, pg_temp.at_cafe(3))), 'CF011 not_open', 'too late to move it to a café without a card: it lapsed, and is posted anew');
select is(pg_temp.changed(pg_temp.change(1, 1, pg_temp.at_cafe(3))) || ', ' || pg_temp.how(pg_temp.e(1)), 'done, confirmed, posted at 3 on 4 12:00', 'the one that is on moves, whatever became of the change');
select is(public.lapse_event_requests(), 1, 'the job writes one down');
select is(pg_temp.how(pg_temp.e(1)) || ', ' || pg_temp.how(pg_temp.e(10)) || ', ' || pg_temp.requests(pg_temp.e(1)), 'confirmed, posted at 3 on 4 12:00, lapsed, asked at 1 on 6 18:00, change 2 declined, change 2 accepted, change 5 withdrawn', 'and leaves the posted one alone');
select is(pg_temp.who('lapsed'), '1 2', 'the hosts hear of the one that lapsed only');
select is(public.lapse_event_requests(), 0, 'events without a request are nothing to it');

-- Cancelling ----------------------------------------------------------------------------------------------------------
select pg_temp.quiet();
select is(pg_temp.act(2, format('select jsonb_array_length(public.cancel_event(%L, ''Rain'', ''rest'') -> ''cancelled'')', pg_temp.e(2))), '4', 'a posted run is cancelled');
select is(pg_temp.act(1, format('select public.cancel_event(%L, ''Rain'') ->> ''cancelled''', pg_temp.e(1))), format('["%s"]', pg_temp.e(1)), 'and one event');
select is(pg_temp.told('cancelled'), '8: Garden read is cancelled / Rain', 'who goes hears why');
select is(pg_temp.short(pg_temp.post(1, 1, 2, 'Garden read', 3, 18)) || ', ' || pg_temp.how(pg_temp.e(1)), 'live, cancelled, posted at 3 on 4 12:00', 'the form sent again brings nothing back');
select is(pg_temp.changed(pg_temp.change(1, 1, pg_temp.at_cafe(2))), 'CF011 not_open', 'nor does a change');

-- A host who is removed, and a community that is hidden ---------------------------------------------------------------------
select is(pg_temp.short(pg_temp.post(2, 20, 3, 'By the co-host', 7, 18)), 'live', 'the co-host posts');
delete from public.community_roles where user_id = pg_temp.uid(2);
select is(pg_temp.short(pg_temp.post(2, 20, 3, 'By the co-host', 7, 18)) || ', ' || pg_temp.short(pg_temp.post(2, 21, 3, 'Another', 7, 18)) || ', ' || pg_temp.changed(pg_temp.change(2, 20, pg_temp.at_cafe(4))),
  '42501 not_organiser, 42501 not_organiser, 42501 not_organiser', 'who is a host no more posts nothing, moves nothing and hears nothing about it');
select is(pg_temp.how(pg_temp.e(20)) || ', ' || pg_temp.listed(1, pg_temp.e(20), 'state', 'asked'), 'confirmed, posted at 3 on 7 18:00, confirmed | false', 'what they posted is still on, for the other host to run');
select is(pg_temp.act(30, format('select public.team_hide_community(%L)', pg_temp.uid(401))), '2', 'the team hides the community: this one and the request are cancelled');
select is(pg_temp.how(pg_temp.e(20)), 'cancelled, posted at 3 on 7 18:00', 'the posted one too');
select is(pg_temp.short(pg_temp.post(1, 20, 3, 'By the co-host', 7, 18)) || ', ' || pg_temp.short(pg_temp.post(1, 22, 3, 'Another', 7, 18)), '42501 not_organiser, 42501 not_organiser', 'its hosts post nothing');
select pg_temp.act(30, format('select public.team_show_community(%L)', pg_temp.uid(401)));
select is(pg_temp.short(pg_temp.post(1, 22, 3, 'Another', 7, 18)), 'live', 'shown again they do');

select * from finish();
rollback;
