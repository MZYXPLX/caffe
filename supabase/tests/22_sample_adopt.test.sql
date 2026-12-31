-- C1c: a history in the sample world for an account that already exists. Every refusal; the wallet, XP,
-- communities and events it writes; that nobody else's rows change; and that taking it away leaves
-- everything as it was. Every name here is invented.
-- One snapshot for the whole test, as in test 24: the scheduled jobs run in this database too.
begin isolation level repeatable read;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- As in test 20, without the seasons: a season made for a visit stays until unload. The check-ins per
-- café and month and the visits per day change with every visit, so they are compared with the visits instead.
create function pg_temp.snap() returns table (tbl text, line jsonb) language plpgsql as $$
declare
  t record;
begin
  for t in
    select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'r' and (n.nspname in ('public', 'private') or (n.nspname, c.relname) = ('auth', 'users'))
       and c.relname not in ('seasons', 'cafe_month_check_ins', 'cafe_day_visits')
  loop
    return query execute format('select %L::text, to_jsonb(x) - %L::text from %I.%I x where to_jsonb(x) ->> ''kind'' is distinct from ''season''',
      t.nspname || '.' || t.relname, case when t.relname in ('punch_ledger', 'xp_ledger') then 'id' else '' end,
      t.nspname, t.relname);
  end loop;
end $$;

-- Every café and month, and every café and day of the last 30, whose count is not that of its visits.
create function pg_temp.miscounted() returns bigint language sql as $$
  select (select count(*)
    from (select v.cafe_id, date_trunc('month', v.created_at at time zone 'Asia/Karachi')::date as month, count(*) as n
            from public.visits v where v.undone_at is null group by 1, 2) a
    full join (select k.cafe_id, k.month, sum(k.check_ins) as n from private.cafe_month_check_ins k group by 1, 2) b using (cafe_id, month)
   where coalesce(a.n, 0) <> coalesce(b.n, 0))
  + (select count(*)
    from (select v.cafe_id, private.lahore_date(v.created_at) as day, count(*) as n
            from public.visits v where v.undone_at is null and v.drinks > 0 group by 1, 2) a
    full join (select k.cafe_id, k.day, sum(k.visits) as n from private.cafe_day_visits k where k.scanned group by 1, 2) b using (cafe_id, day)
   where day >= private.lahore_date(now()) - 30 and coalesce(a.n, 0) <> coalesce(b.n, 0))
$$;

create function pg_temp.load(p_cafes integer default 9) returns jsonb language sql as $$
  select private.sample_load(
    (select jsonb_agg(jsonb_build_object('osm_type', 'node', 'osm_id', i, 'name', name, 'lat', 31.45 + i * 0.01, 'lon', 74.3 + i * 0.01,
        'area', area, 'brand', brand, 'opening_hours', hours) order by i)
       from (values (1, 'Grove Coffee', 'Gulberg', null, null), (2, 'Oakline', 'DHA', 'Oakline', 'Mo-Su 08:00-00:00'),
         (3, 'Oakline Model Town', 'Model Town', 'Oakline', null), (4, 'Juniper', 'Gulberg', null, 'Mo-Su 16:00-02:00'),
         (5, 'Maple''s Corner', 'Johar Town', null, 'Mo-Fr 08:00-22:00; Sa-Su 10:00-23:00'), (6, 'Lantern', 'Anarkali', null, null),
         (7, 'Copper Kettle', 'Gulberg', null, null), (8, 'Fig and Fennel', 'DHA', null, 'Mo-Su 09:00-23:00'),
         (9, 'Paper Boat', 'Johar Town', null, null)) t(i, name, area, brand, hours)
      where i <= p_cafes),
    '[{"name": "Dog Ear Readers", "kind": "book club"}, {"name": "Slow Mile Crew", "kind": "run club"},
      {"name": "Table Eight", "kind": "social meetup"}, {"name": "Second Draft", "kind": "writing group"},
      {"name": "Rook and Pawn", "kind": "board games"}]', 1)
$$;

-- Three accounts. The first has a visit of its own, at a seeded café.
insert into auth.users (id, phone)
select ('94000000-0000-4000-8000-00000000000' || n)::uuid, '92300000040' || n from generate_series(1, 3) n;
select private.sample_visit(gen_random_uuid(), c, b, 'f0000000-0000-4000-8000-000000000002', '94000000-0000-4000-8000-000000000001', 2, now())
  from public.cafes c join public.brands b on b.id = c.brand_id where c.id = 'c0000000-0000-4000-8000-000000000001';

-- Refusals ---------------------------------------------------------------------
select throws_ok($$ select private.sample_adopt('+923000000401') $$, '42501', 'this database is not marked as a test database', 'adopt refuses without the mark');
select throws_ok($$ select private.sample_unadopt('+923000000401') $$, '42501', 'this database is not marked as a test database', 'unadopt refuses without the mark');
insert into private.test_database default values;
select throws_ok($$ select private.sample_adopt('+923000000401') $$, '55000', 'the sample world is not loaded', 'adopt refuses before the world is loaded');
select is_empty($$
  select r.role from (values ('anon'), ('authenticated')) r(role)
   where has_table_privilege(r.role, 'private.sample_adoptions', 'select, insert, update, delete')
      or has_function_privilege(r.role, 'private.sample_adopt(text, integer)', 'execute')
      or has_function_privilege(r.role, 'private.sample_unadopt(text)', 'execute')
$$, 'no app role can use any of it');

select private.refresh_cafe_scores();
create temp table unloaded as select * from pg_temp.snap();
select pg_temp.load();

select throws_ok($$ select private.sample_adopt('+923000000499') $$, 'P0002', 'no account has this phone number; sign in with it once first', 'adopt refuses a number nobody signed in with');
select throws_ok($$ select private.sample_adopt(null) $$, 'P0002', null, 'and no number at all');
select throws_ok($$ select private.sample_adopt('+923990000001') $$, '55000', 'this is one of the sample people', 'and a sample person');
select throws_ok($$ select private.sample_adopt('+923000000401', null) $$, '22023', null, 'and no seed number');
select throws_ok($$ select private.sample_unadopt('+923000000401') $$, 'P0002', 'this account has no sample history', 'unadopt refuses an account without a history');

-- The first account works at a sample café that hosts nothing.
insert into public.cafe_staff (cafe_id, user_id, display_name, role)
select c.id, '94000000-0000-4000-8000-000000000001', 'Test barista', 'barista'
  from public.cafes c join private.sample_rows s on s.kind = 'cafe' and s.id = c.id
 where c.created_at < now() - interval '43 days' and not exists (select 1 from public.events e where e.cafe_id = c.id)
 order by s.n desc limit 1;
select is((select count(*) from public.cafe_staff where user_id = '94000000-0000-4000-8000-000000000001'), 1::bigint, 'the first account works at a sample café');

-- What a history must look like. Gives a line for each thing that is wrong ---------------------------
create function pg_temp.wrong(p_user uuid) returns setof text language plpgsql as $$
declare
  v_today date := (now() at time zone 'Asia/Karachi')::date;
  a private.sample_adoptions;
begin
  select * into a from private.sample_adoptions where user_id = p_user;
  create temp table w_visits on commit drop as
    select v.*, c.brand_id, c.created_at as cafe_since, b.card_slots, (v.created_at at time zone 'Asia/Karachi')::date as day
      from public.visits v join public.cafes c on c.id = v.cafe_id join public.brands b on b.id = c.brand_id where v.id = any (a.visits);
  create temp table w_cards on commit drop as
    select k.*, b.card_slots from public.cards k join public.brands b on b.id = k.brand_id
     where k.user_id = p_user and k.brand_id in (select brand_id from w_visits);

  return query select t.what from (values
    ('six cafés of six brands', (select count(distinct cafe_id) = 6 and count(distinct brand_id) = 6 from w_visits)),
    ('visits in the last six weeks', (select bool_and(created_at <= now() - interval '20 minutes' and day >= v_today - 41 and created_at >= cafe_since) from w_visits)),
    ('no visit where the person works', (select not bool_or(private.is_brand_staff(p_user, brand_id)) from w_visits)),
    ('recorded by a barista of the café', (select bool_and(s.cafe_id = v.cafe_id and s.role = 'barista') from w_visits v join public.cafe_staff s on s.id = v.staff_id)),
    ('20 minutes between visits', (select not exists (select 1 from w_visits v join public.visits o on o.user_id = v.user_id and o.id <> v.id
       and abs(extract(epoch from o.created_at - v.created_at)) < 1200))),
    ('one reward ready, not near its end', (select count(*) = 1 and bool_and(redeemed_at is null and expires_at > now() + interval '45 days')
       from public.rewards where user_id = p_user and visit_id = any (a.visits))),
    ('one card two short', (select count(*) = 1 from w_cards where punches = card_slots - 2)),
    ('one card with a single punch', (select count(*) = 1 from w_cards where punches = 1)),
    ('three cards in between', (select count(*) = 3 from w_cards where punches between 2 and card_slots - 3)),
    ('the newest card has the single punch', (select punches = 1 from w_cards order by created_at desc limit 1)),
    ('and was visited today or yesterday', (select max(v.day) >= v_today - 1 from w_visits v
       where v.brand_id = (select brand_id from w_cards order by created_at desc limit 1))),
    ('cards equal the ledger', (select bool_and(k.punches = (select sum(p.delta) from public.punch_ledger p where p.user_id = p_user and p.brand_id = k.brand_id)) from w_cards k)),
    ('XP by the rules: 10 a drink up to 3, 40 a first visit, 30 for the event',
      (select sum(x.delta) from public.xp_ledger x where x.visit_id = any (a.visits) and x.source <> 'challenge')
        = (select sum(10 * least(drinks, 3)) + 40 * count(distinct cafe_id) + 30 from w_visits)),
    ('at most 30 XP for drinks and 2 check-ins a day at a café', (select not exists (
       select 1 from w_visits v left join public.xp_ledger x on x.visit_id = v.id and x.source = 'visit'
        group by v.cafe_id, v.day having count(distinct v.id) > 2 or sum(x.delta) > 30))),
    ('season totals equal the ledger', (select not exists (
       select 1 from (select season_id, xp::bigint from public.season_totals where user_id = p_user) t
         full join (select season_id, sum(delta) as xp from public.xp_ledger where user_id = p_user group by 1) l using (season_id, xp)
        where t.season_id is null or l.season_id is null or t.* is null or l.* is null))),
    ('member of two sample communities', (select count(*) = 2 from public.community_members m join private.sample_rows s on s.kind = 'community' and s.id = m.community_id where m.user_id = p_user)),
    ('going to one event to come, with room for it', (select count(*) = 1 and bool_and(public.going_count(e) <= e.capacity)
       from public.event_rsvps r join public.events e on e.id = r.event_id where r.user_id = p_user and r.status = 'going' and e.starts_at > now())),
    ('attended one event of the other community', (select count(*) = 1 and bool_and(v.event_id = e.id and v.cafe_id = e.cafe_id and e.ends_at < now()
         and v.created_at between e.starts_at - interval '30 minutes' and e.ends_at and r.status = 'going' and r.created_at <= e.starts_at
         and public.going_count(e) <= e.capacity and x.delta = 30
         and e.community_id not in (select n.community_id from public.event_rsvps q join public.events n on n.id = q.event_id where q.user_id = p_user and n.starts_at > now()))
       from public.event_attendance t join w_visits v on v.id = t.visit_id join public.events e on e.id = t.event_id
       join public.event_rsvps r on r.event_id = e.id and r.user_id = t.user_id
       join public.xp_ledger x on x.visit_id = v.id and x.source = 'event' where t.user_id = p_user)),
    ('still to be asked about showing the name', (select not show_name and not show_name_asked from public.users where id = p_user))
  ) t(what, good) where t.good is not true;

  drop table w_visits, w_cards;
end $$;

-- Adopt --------------------------------------------------------------------------
create temp table loaded as select * from pg_temp.snap();
create temp table made as select private.sample_adopt('+923000000401') as made;
select diag('made: ' || made::text) from made;
select is_empty($$ select pg_temp.wrong('94000000-0000-4000-8000-000000000001') $$, 'the history is as it should be');
select is(made - '{visits,drinks,xp,rank,rank_of,rank_in_middle}'::text[],
  '{"cafes": 6, "cards": 6, "rewards_ready": 1, "communities": 2, "going": 1, "attended": 1}', 'and the counts say so') from made;

-- The place on the board, worked out again. Early in a month there may be no way to the middle; the
-- counts must then say so.
select is(jsonb_build_array(made -> 'rank', made -> 'rank_of'), (
  select jsonb_build_array(count(*) filter (where (t.xp, me.reached_at) > (me.xp, t.reached_at)) + 1, count(*) + 1)
    from public.season_totals me
    join public.seasons s on s.id = me.season_id and s.city = 'Lahore' and now() >= s.starts_at and now() < s.ends_at
    join public.season_totals t on t.season_id = s.id and t.user_id <> me.user_id and t.xp > 0
   where me.user_id = '94000000-0000-4000-8000-000000000001'), 'the rank is the place on this season''s board') from made;
select is((made ->> 'rank_in_middle')::boolean,
  (made ->> 'rank')::numeric / (made ->> 'rank_of')::numeric between 0.3 and 0.7, 'and the counts say whether that is the middle') from made;

-- Nobody else.
-- The account takes its place in last season's results, so those below it move one down.
select is_empty($$ select * from loaded where tbl <> 'public.season_results'
    and not (tbl in ('public.season_totals', 'public.challenge_progress') and line ->> 'user_id' = '94000000-0000-4000-8000-000000000001')
  except all select * from pg_temp.snap() $$, 'every row from before is unchanged, the account itself included');
select is(pg_temp.miscounted(), 0::bigint, 'the check-ins per café and month have its visits');
select is_empty($$ select * from (select * from pg_temp.snap() except all select * from loaded) t
  where tbl <> 'public.season_results' and line ->> 'user_id' is distinct from '94000000-0000-4000-8000-000000000001' $$, 'and every new row belongs to the account');
select throws_ok($$ select private.sample_adopt('923000000401', 2) $$, '55000',
  'this account already has a sample history; run private.sample_unadopt first', 'adopting twice is refused');

-- Unadopt ------------------------------------------------------------------------
create temp table adopted as select * from pg_temp.snap();
select is(private.sample_unadopt('+923000000401') -> 'visits_removed', (select made -> 'visits' from made), 'unadopt says how many visits it removed');
select is_empty('(select * from loaded except all select * from pg_temp.snap()) union all (select * from pg_temp.snap() except all select * from loaded)',
  'unadopt leaves every table as it was, the account''s own visit and XP included');
select is(private.sample_adopt('+923000000401'), (select made from made), 'adopt works again');
select is_empty('(select * from adopted except all select * from pg_temp.snap()) union all (select * from pg_temp.snap() except all select * from adopted)',
  'and the same seed number gives the same history');

-- Other seed numbers, on the second account while the first keeps its history.
create function pg_temp.try_seeds() returns setof text language plpgsql as $$
begin
  for s in 2..9 loop
    raise notice 'seed %: %', s, private.sample_adopt('+923000000402', s);
    return query select 'seed ' || s || ': ' || w from pg_temp.wrong('94000000-0000-4000-8000-000000000002') w;
    perform private.sample_unadopt('+923000000402');
  end loop;
end $$;
select is_empty('select pg_temp.try_seeds()', 'eight other seed numbers give a history as it should be');
select is_empty('select * from adopted except all select * from pg_temp.snap()', 'and the first account keeps its own');

-- What the person did themselves stays -----------------------------------------------
select private.sample_adopt('+923000000402', 2);
create temp table real_visit as
  select gen_random_uuid() as id, k.brand_id from public.cards k join public.brands b on b.id = k.brand_id
   where k.user_id = '94000000-0000-4000-8000-000000000002' and k.punches = b.card_slots - 2;
select private.sample_visit(r.id, c, b, s.id, '94000000-0000-4000-8000-000000000002', 3, now())
  from real_visit r join public.brands b on b.id = r.brand_id
  join lateral (select * from public.cafes x where x.brand_id = b.id order by x.id limit 1) c on true
  join lateral (select * from public.cafe_staff x where x.cafe_id = c.id and x.role = 'barista' order by x.id limit 1) s on true;
select private.sample_unadopt('+923000000402');
select results_eq($$ select (select count(*) from public.visits where user_id = u.id), (select count(*) from public.rewards where user_id = u.id),
    (select sum(punches) from public.cards where user_id = u.id), (select count(*) from public.cards where user_id = u.id),
    (select sum(xp) from public.season_totals where user_id = u.id) = (select sum(delta) from public.xp_ledger where user_id = u.id)
  from public.users u where u.id = '94000000-0000-4000-8000-000000000002' $$,
  $$ values (1::bigint, 1::bigint, 0::bigint, 1::bigint, true) $$, 'a real visit, its reward and its XP stay when the history goes');
delete from auth.users where id = '94000000-0000-4000-8000-000000000002';

-- An account that is deleted takes its history along.
select private.sample_adopt('+923000000403', 3);
delete from auth.users where id = '94000000-0000-4000-8000-000000000003';
select is_empty($$ select * from pg_temp.snap() where line ->> 'user_id' = '94000000-0000-4000-8000-000000000003' $$, 'deleting the account deletes its history');

-- Unload ---------------------------------------------------------------------------
delete from public.cafe_staff where user_id = '94000000-0000-4000-8000-000000000001';
select is(private.sample_unload(), '{"kept": {}}', 'unload keeps nothing because of a history');
select is_empty($$ (select * from unloaded where line ->> 'id' is null or line ->> 'id' not in ('94000000-0000-4000-8000-000000000002', '94000000-0000-4000-8000-000000000003')
    except all select * from pg_temp.snap()) union all (select * from pg_temp.snap() except all select * from unloaded) $$,
  'and leaves the account and its own visit, and nothing else');
select is(pg_temp.miscounted(), 0::bigint, 'the check-ins per café and month went with the visits');

select pg_temp.load(3);
select throws_ok($$ select private.sample_adopt('+923000000401') $$, '55000', null, 'a world too small for six brands is refused');

select * from finish();
rollback;
