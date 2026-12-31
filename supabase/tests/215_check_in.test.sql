-- "Check in": who may, once however often it is asked, one café at a time, five a day, showing friends or not, and
-- leaving (20270123100000). Who sees it is in test 216, two phones at once in 217. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('21500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- What person n gets for a call, or "code reason" of the refusal. 0: nobody signed in.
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
-- In short: "3 at 05, not asked, on". The number of the id, the café, the answer, whether it is on.
create function pg_temp.short(p text) returns text language plpgsql as $$
declare
  j jsonb;
begin
  if p !~ '^\{' then
    return p;
  end if;
  j := p::jsonb;
  return concat(right(j ->> 'id', 3)::integer, ' at ', right(j -> 'cafe' ->> 'name', 2), ', ',
    case j ->> 'share' when 'true' then 'shown' when 'false' then 'not shown' else 'not asked' end,
    ', ', case when (j ->> 'on')::boolean then 'on' else 'over' end);
end $$;
create function pg_temp.go(n integer, p_cafe integer, p_id integer) returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, format('select public.check_in(%L, %L)', pg_temp.uid(200 + p_cafe), pg_temp.uid(1000 + p_id))))
$$;
-- The answer after the last one, or the one with this number.
create function pg_temp.show(n integer, p_id integer, p_share text, p_answer integer default null) returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, format('select public.share_check_in(%L, %s, %s)', pg_temp.uid(1000 + p_id), p_share,
    coalesce(p_answer, (select k.answer + 1 from private.check_ins k where k.user_id = pg_temp.uid(n) and k.id = pg_temp.uid(1000 + p_id)), 1))))
$$;
create function pg_temp.leave(n integer, p_id integer) returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, format('select public.leave_cafe(%L)', pg_temp.uid(1000 + p_id))))
$$;
create function pg_temp.mine(n integer) returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, 'select public.my_check_in()'))
$$;
-- As if everything of this person had happened so much earlier.
create function pg_temp.later(n integer, p_by interval) returns void language sql as $$
  update private.check_ins k set created_at = k.created_at - p_by, ends_at = k.ends_at - p_by, left_at = k.left_at - p_by
   where k.user_id = pg_temp.uid(n)
$$;

insert into auth.users (id, phone) select pg_temp.uid(n), '92300215' || lpad(n::text, 4, '0') from generate_series(1, 12) n;
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(100), 'Here Brand', 8, 'A free drink');
-- 1 to 7 have no card, 8 has one, 9 is not open to people yet, 10 is paused. Everywhere the hours say closed all week.
insert into public.cafes (id, brand_id, name, location, area, city, status, has_card, hours)
select pg_temp.uid(200 + n), case when n = 8 then pg_temp.uid(100) end, 'Here Café ' || lpad(n::text, 2, '0'),
       extensions.st_point(31, 31, 4326)::extensions.geography, 'Here Area', 'Hereville',
       (case n when 9 then 'draft' when 10 then 'paused' else 'live' end)::public.cafe_status, n = 8,
       '{"mon": [], "tue": [], "wed": [], "thu": [], "fri": [], "sat": [], "sun": []}'
  from generate_series(1, 10) n;
create temporary table before as
  select (select count(*) from public.punch_ledger) as punches, (select count(*) from public.xp_ledger) as xp,
         (select count(*) from public.notifications) as notices, (select count(*) from public.visits) as visits,
         (select count(*) from public.cards) as cards;

-- ---------------------------------------------------------------------------
-- Who, and where
-- ---------------------------------------------------------------------------
select is(pg_temp.go(0, 1, 1), '42501', 'signed out: refused');
select is(pg_temp.go(99, 1, 1), '42501', 'an account that is gone: refused');
select is(pg_temp.go(1, 9, 1), 'P0002 not_found', 'a café nobody can see: refused');
select is(pg_temp.go(1, 10, 1), 'P0002 not_found', 'a paused café: refused');
select is(pg_temp.go(1, 77, 1), 'P0002 not_found', 'no such café: refused');
select is(pg_temp.act(1, format('select public.check_in(%L, null)', pg_temp.uid(201))), '22023 id', 'without an id: refused');
select is(pg_temp.mine(1), 'null', 'nobody is anywhere before they checked in');
select is(pg_temp.go(1, 1, 1), '1 at 01, not asked, on', 'at a café without a card, while its hours say closed');
select is(pg_temp.go(2, 8, 1), '1 at 08, not asked, on', 'and at one with a card; two phones may have made the same id');

select is(pg_temp.act(1, 'select public.my_check_in()')::jsonb, jsonb_build_object('id', pg_temp.uid(1001),
    'cafe', jsonb_build_object('id', pg_temp.uid(201), 'name', 'Here Café 01', 'area', 'Here Area'),
    'at', now(), 'until', now() + interval '2 hours', 'share', null, 'answer', 0, 'on', true, 'hangout', null),
  'the answer: the café, since when, until when, and that nobody asked them yet');
select is((select array[(select count(*) from public.punch_ledger), (select count(*) from public.xp_ledger),
    (select count(*) from public.notifications), (select count(*) from public.visits), (select count(*) from public.cards)]),
  (select array[punches, xp, notices, visits, cards] from before), 'no punch, no XP, no card, no visit of the counter, no notification');
select is((select string_agg(a.attname, ', ' order by a.attnum) from pg_attribute a
            where a.attrelid = 'private.check_ins'::regclass and a.attnum > 0 and not a.attisdropped),
  'number, user_id, id, cafe_id, created_at, ends_at, left_at, share, answer, counted', 'nothing says where the phone was');
select is((select string_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ', ' order by p.proname)
             from pg_proc p where p.pronamespace = 'public'::regnamespace
              and p.proname in ('check_in', 'share_check_in', 'leave_cafe', 'my_check_in', 'friends_at_cafes')),
  'check_in(p_cafe_id uuid, p_id uuid, p_end_hangout boolean), friends_at_cafes(), leave_cafe(p_id uuid), my_check_in(), share_check_in(p_id uuid, p_share boolean, p_answer integer)',
  'and no call takes it');

-- ---------------------------------------------------------------------------
-- The same call again, and the same café again
-- ---------------------------------------------------------------------------
select pg_temp.later(1, interval '30 minutes');
create temporary table first_answer as select pg_temp.act(1, 'select public.my_check_in()') as a;
select is(pg_temp.act(1, format('select public.check_in(%L, %L)', pg_temp.uid(201), pg_temp.uid(1001))), (select a from first_answer),
  'the same call gives the first answer');
select is(pg_temp.act(1, format('select public.check_in(%L, %L)', pg_temp.uid(201), pg_temp.uid(1002))), (select a from first_answer),
  'another tap while still there is the same check-in, with its own end');
select is(pg_temp.go(1, 2, 1), '22023 id', 'an id is for one café');
select is((select count(*) from private.check_ins k where k.user_id = pg_temp.uid(1)), 1::bigint, 'one check-in in all');

-- ---------------------------------------------------------------------------
-- Showing friends
-- ---------------------------------------------------------------------------
select is(pg_temp.show(1, 1, 'null'), '22023 share', 'an answer is yes or no');
select is(pg_temp.show(1, 1, 'true'), '1 at 01, shown, on', 'yes');
select is(pg_temp.show(1, 1, 'false'), '1 at 01, not shown, on', 'and no after all');
select is(pg_temp.show(1, 1, 'true'), '1 at 01, shown, on', 'and yes again');
select is(pg_temp.go(1, 1, 1), '1 at 01, shown, on', 'the answer is kept, so nobody is asked twice in a visit');
-- A connection that hangs brings them in another order. The number says which answer is the newest.
select is(pg_temp.show(1, 1, 'false', 5), '1 at 01, not shown, on', 'the fifth answer is there before the fourth');
select is(pg_temp.show(1, 1, 'true', 4), '1 at 01, not shown, on', 'a yes from before that no comes late: the no stands, and the answer says so');
select is(pg_temp.show(1, 1, 'true', 5), '1 at 01, not shown, on', 'two phones gave the same number: the no stands');
select is(pg_temp.show(1, 1, 'true', 6), '1 at 01, shown, on', 'a newer yes is taken');
select is(pg_temp.show(1, 1, 'false', 6), '1 at 01, not shown, on', 'and of the same number the no, whichever comes last');
select is(pg_temp.show(1, 1, 'true', 7), '1 at 01, shown, on', 'yes in the end');
select is(pg_temp.show(1, 1, 'false', 3), '1 at 01, shown, on', 'an old no is old too');
select is(pg_temp.act(1, 'select public.my_check_in() ->> ''answer'''), '7', 'the phone is told the number of the last one');
select is(pg_temp.show(1, 1, 'true', 0), '22023 answer', 'they are counted from 1');
select is(pg_temp.act(1, format('select public.share_check_in(%L, true, null)', pg_temp.uid(1001))), '22023 answer', 'and always counted');
select is(pg_temp.show(3, 1, 'true'), 'P0002 not_found', 'somebody else''s check-in: no such');
select is(pg_temp.show(0, 1, 'true'), '42501', 'signed out: refused');
select is((select k.share from private.check_ins k where k.user_id = pg_temp.uid(2)), null, 'the same id of another person is another check-in');

-- ---------------------------------------------------------------------------
-- Elsewhere, leaving, and the end
-- ---------------------------------------------------------------------------
select is(pg_temp.go(1, 2, 3), '3 at 02, not asked, on', 'a check-in elsewhere is asked about anew');
select is(pg_temp.go(1, 1, 1), '1 at 01, shown, over', 'and ends the one before: the old call does not bring it back');
select is(pg_temp.mine(1), '3 at 02, not asked, on', 'they are at the new one');
select is(pg_temp.show(1, 1, 'true'), '55000 over', 'one that is over cannot be shown');
select is(pg_temp.show(1, 1, 'false'), '1 at 01, shown, over', 'a no is always taken');
select is(pg_temp.leave(1, 1), '3 at 02, not asked, on', 'leaving the old one does not end the new one, and the answer says so');
select is(pg_temp.leave(4, 3), 'null', 'leaving with an id of somebody else');
select is(pg_temp.leave(0, 3), '42501', 'leaving signed out: refused');
select is(pg_temp.mine(1), '3 at 02, not asked, on', 'changed nothing');
select is(pg_temp.leave(1, 3), 'null', 'I''ve left');
-- Before signing out the app says it without knowing where they are.
select pg_temp.go(12, 1, 1);
select is(pg_temp.act(12, 'select public.leave_cafe()'), 'null', 'without an id: whichever is on');
select is(pg_temp.mine(12), 'null', 'is over');
select is(pg_temp.act(12, 'select public.leave_cafe()'), 'null', 'and with none on nothing happens');
select is(pg_temp.mine(2), '1 at 08, not asked, on', 'to nobody else either');
select is(pg_temp.leave(1, 3), 'null', 'twice is the same');
select is(pg_temp.mine(1), 'null', 'and they are nowhere');
select is(pg_temp.go(1, 2, 3), '3 at 02, not asked, over', 'a call that comes late does not check them in again');
select is(pg_temp.go(1, 2, 4), '4 at 02, not asked, on', 'a new tap does');
select pg_temp.later(1, interval '1 hour 59 minutes');
select is(pg_temp.mine(1), '4 at 02, not asked, on', 'just before two hours');
select pg_temp.later(1, interval '1 minute');
select is(pg_temp.mine(1), 'null', 'after two hours it is over by itself');
select is(pg_temp.show(1, 4, 'true'), '55000 over', 'and cannot be shown any more');
select throws_ok(format('update private.check_ins set ends_at = created_at + interval ''4 hours 1 second'' where user_id = %L and id = %L',
  pg_temp.uid(1), pg_temp.uid(1004)), '23514', null, 'a hangout can make it longer, by two hours at most');

-- ---------------------------------------------------------------------------
-- Five cafés a day, and the day is Lahore's
-- ---------------------------------------------------------------------------
select is((select string_agg(pg_temp.go(5, n, 10 + n), ' | ' order by n) from generate_series(1, 6) n),
  '11 at 01, not asked, on | 12 at 02, not asked, on | 13 at 03, not asked, on | 14 at 04, not asked, on | 15 at 05, not asked, on | CF220 day_limit',
  'the sixth café of a day: refused');
select is(pg_temp.mine(5), '15 at 05, not asked, on', 'and a refusal ends nothing');
select is(pg_temp.go(5, 8, 17), 'CF220 day_limit', 'a café with a card counts the same');
select is(pg_temp.go(5, 2, 18), '18 at 02, not asked, on', 'back at one of the five');
select is(pg_temp.go(5, 1, 11), '11 at 01, not asked, over', 'an old call still has its answer');
-- Yesterday in Lahore, one second before midnight there.
update private.check_ins k set created_at = d.at, ends_at = d.at + interval '1 second', left_at = d.at
  from (select date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi' - interval '1 second' as at) d
 where k.user_id = pg_temp.uid(5);
select is(pg_temp.go(5, 6, 16), '16 at 06, not asked, on', 'the next day has five of its own');
-- In and out of the same two cafés all day.
select is((select count(*) from generate_series(1, 20) n where pg_temp.go(6, 1 + n % 2, 100 + n) like '% on'), 20::bigint, 'twenty check-ins at two cafés');
select is(pg_temp.go(6, 2, 121), 'CF220 too_often', 'and no more that day');
select is(pg_temp.leave(6, 120), 'null', 'leaving is never refused');

-- ---------------------------------------------------------------------------
-- Suspended and banned
-- ---------------------------------------------------------------------------
select pg_temp.go(7, 1, 1);
insert into private.people_suspensions (user_id, reason) values (pg_temp.uid(7), 'Rude in a hangout'), (pg_temp.uid(8), 'Rude in a hangout');
select is(pg_temp.go(8, 1, 1), 'CF071 suspended', 'suspended: refused');
select is(pg_temp.show(7, 1, 'true'), 'CF071 suspended', 'suspended while there: nobody can be shown it');
select is(pg_temp.show(7, 1, 'false'), '1 at 01, not shown, on', 'a no is taken');
select is(pg_temp.leave(7, 1), 'null', 'and so is leaving');
update private.people_suspensions set lifted_at = now() where user_id = pg_temp.uid(8);
select is(pg_temp.go(8, 1, 1), '1 at 01, not asked, on', 'once it is lifted: in');

-- ---------------------------------------------------------------------------
-- Nobody reads or writes the table, and the calls are for people who are signed in
-- ---------------------------------------------------------------------------
select is((select string_agg(r || ' ' || p, ', ') from unnest(array['anon', 'authenticated', 'service_role']) r
            cross join unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) p
            where has_table_privilege(r, 'private.check_ins', p)), null, 'the table is closed to everybody');
select is(pg_temp.act(1, 'select count(*) from private.check_ins'), '42501', 'also when asked for it');
select ok((select c.relrowsecurity from pg_class c where c.oid = 'private.check_ins'::regclass), 'with row level security, and no rule that opens it');
select is((select string_agg(r || ' ' || p.proname, ', ' order by p.proname, r) from unnest(array['anon', 'service_role']) r cross join pg_proc p
            where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
              and p.proname in ('check_in', 'share_check_in', 'leave_cafe', 'my_check_in', 'friends_at_cafes', 'check_in_item')
              and has_function_privilege(r, p.oid, 'execute')), null, 'signed out nothing can be called, nor with the team''s key');
select is((select string_agg(p.proname, ', ') from pg_proc p
            where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosrc like '%private.check_ins%'
              and not coalesce(p.proconfig @> array['search_path=""'], false)), null, 'every function that touches it has an empty search path');

-- "Export my data" has them, for the person alone.
select is((select string_agg(concat_ws(' ', right(k ->> 'cafe', 2), k ->> 'friends_could_see'), ', ' order by n)
             from jsonb_array_elements(pg_temp.act(1, 'select public.my_data()')::jsonb -> 'check_ins') with ordinality x(k, n)),
  '01 true, 02 false, 02 false', 'my data: where, when, and whether friends could see it');

select * from finish();
rollback;
