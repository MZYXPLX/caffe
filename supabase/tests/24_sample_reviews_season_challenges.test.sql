-- The last parts of the sample world: a finished season, challenges, reviews and PINs. Each is called
-- on a world that was loaded without them and where a test account already has a history, then
-- called again; then a history given and taken away afterwards; then unload. Every name is invented.
-- It compares every table with what it was. The scheduled jobs run in this database too and log what they did:
-- with one snapshot for the whole test it sees its own changes only, all of them, at any time of day.
begin isolation level repeatable read;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
-- The leaderboard is hidden and its board is closed (20270124110000). Opened here, so that the kept code stays tested.
grant execute on function public.season_board(text, text) to authenticated;

-- As in test 20.
create function pg_temp.snap() returns table (tbl text, line jsonb) language plpgsql as $$
declare
  t record;
begin
  for t in
    select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'r' and (n.nspname in ('public', 'private') or (n.nspname, c.relname) = ('auth', 'users'))
  loop
    return query execute format('select %L::text, to_jsonb(x) - %L::text from %I.%I x', t.nspname || '.' || t.relname,
      case when t.relname in ('punch_ledger', 'xp_ledger', 'cafe_month_check_ins', 'cafe_day_visits') then 'id' when t.relname = 'staff_pins' then 'pin_hash' else '' end,
      t.nspname, t.relname);
  end loop;
end $$;
create function pg_temp.changed(p_table text) returns table (tbl text, line jsonb) language plpgsql as $$
begin
  return query execute format('(select * from %1$I except all select * from pg_temp.snap()) union all (select * from pg_temp.snap() except all select * from %1$I)', p_table);
end $$;

-- The 26 cafés of test 23.
create function pg_temp.cafes() returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('osm_type', 'node', 'osm_id', i, 'name', name, 'lat', 31.40 + i * 0.005, 'lon', 74.25 + i * 0.005,
      'area', area, 'brand', brand, 'opening_hours', hours) order by i)
    from (select * from (values (1, 'Grove Coffee', 'Gulberg', null, null), (2, 'Oakline', 'DHA', 'Oakline', 'Mo-Su 08:00-00:00'),
             (3, 'Oakline Model Town', 'Model Town', 'Oakline', null), (4, 'Juniper', 'Gulberg', null, 'Mo-Su 16:00-02:00'),
             (5, 'Maple''s Corner', 'Johar Town', null, 'Mo-Fr 08:00-22:00; Sa-Su 10:00-23:00'), (6, 'Lantern', 'Anarkali', null, null),
             (7, 'Copper Kettle', 'Gulberg', null, null), (8, 'Fig and Fennel', 'DHA', null, 'Mo-Su 09:00-23:00'),
             (9, 'Paper Boat', 'Johar Town', null, null)) a(i, name, area, brand, hours)
           union all
           select n, 'Test Room ' || n, case when n <= 19 then 'Gulberg' else 'DHA' end, null, null from generate_series(10, 26) n) t
$$;
create function pg_temp.communities() returns jsonb language sql as $$
  select '[{"name": "Dog Ear Readers", "kind": "book club"}, {"name": "Slow Mile Crew", "kind": "run club"},
    {"name": "Table Eight", "kind": "social meetup"}, {"name": "Second Draft", "kind": "writing group"},
    {"name": "Rook and Pawn", "kind": "board games"}]'::jsonb
$$;
create function pg_temp.sample(p_kind text) returns setof uuid language sql as $$
  select id from private.sample_rows where kind = p_kind
$$;
create function pg_temp.month_start() returns timestamptz language sql as $$
  select date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
$$;
-- Early in a month few visits are possible, so what needs many is checked from the tenth on.
create function pg_temp.late() returns boolean language sql as $$
  select extract(day from now() at time zone 'Asia/Karachi') >= 10
$$;

-- Three test accounts.
insert into auth.users (id, phone)
select ('96000000-0000-4000-8000-00000000000' || n)::uuid, '92300000060' || n from generate_series(1, 3) n;
create temp view people as
  select id from private.sample_rows where kind = 'user' union select user_id from private.sample_adoptions;
create temp view wrong_totals as
  select coalesce(t.user_id, l.user_id) as user_id
    from (select user_id, season_id, xp::bigint, reached_at from public.season_totals where user_id in (select id from people)) t
    full join (select user_id, season_id, sum(delta) as xp, max(created_at) as reached_at from public.xp_ledger
                where user_id in (select id from people) group by 1, 2) l using (user_id, season_id, xp, reached_at)
   where t.user_id is null or l.user_id is null;

-- Refusals ---------------------------------------------------------------------
select throws_ok(f, '42501', 'this database is not marked as a test database', f || ' refuses without the mark')
  from unnest(array['select private.sample_season()', 'select private.sample_challenges()', 'select private.sample_reviews()',
                    'select private.sample_pins()']) f;
insert into private.test_database default values;
select throws_ok(f, '55000', 'the sample world is not loaded', f || ' refuses before the world is loaded')
  from unnest(array['select private.sample_season()', 'select private.sample_challenges()', 'select private.sample_reviews()',
                    'select private.sample_pins()']) f;
select is_empty($$
  select p.proname, r.role from pg_proc p join pg_namespace n on n.oid = p.pronamespace, (values ('anon'), ('authenticated')) r(role)
   where n.nspname = 'private' and p.proname like 'sample\_%' and has_function_privilege(r.role, p.oid, 'execute')
$$, 'no app role can run any of it');

-- A world as it was loaded before these parts existed, with a test account's history ---------------
select private.refresh_cafe_scores();
create temp table before as select * from pg_temp.snap();
select private.sample_cafes(pg_temp.cafes(), 1);
select private.sample_people(1);
select private.sample_history(1);
select private.sample_communities(pg_temp.communities(), 1);
select private.sample_attendance(1);
select private.sample_dress_cafes(1);
select ok(private.sample_adopt('+923000000601') is not null, 'a test account has a history');
select throws_ok(f, '22023', 'give a seed number', f || ' refuses without a seed number')
  from unnest(array['select private.sample_season(null)', 'select private.sample_challenges(null)', 'select private.sample_reviews(null)']) f;
create temp table old as select * from pg_temp.snap();
-- What the account had. Its season totals and challenges may grow, nothing else may change.
create temp table history as select * from old
 where '96000000-0000-4000-8000-000000000001' in (line ->> 'user_id', line ->> 'id')
   and tbl not in ('public.season_totals', 'public.challenge_progress');
select ok((select count(*) > 30 from history), 'with rows in many tables');

-- The season -------------------------------------------------------------------
create temp table made_season as select private.sample_season() as made;
select diag('season: ' || made::text) from made_season;
create temp table after_season as select * from pg_temp.snap();

select is_empty($$ select id from public.seasons where ends_at <= now() - interval '10 minutes' and closed_at is null $$, 'every month that is over is closed');
select ok((made ->> 'closed')::integer >= 2, 'and so are the months before') from made_season;
create temp view last_season as select * from public.seasons where city = 'Lahore' and ends_at = pg_temp.month_start();
select ok((select people >= 100 from last_season), '100 people or more on last month''s board');
select ok((made ->> 'this_season_people')::integer >= 100, 'and on this month''s') from made_season where pg_temp.late();
select is_empty($$
  select * from (select user_id, season_id, xp from public.season_results) r
    full join (select t.user_id, t.season_id, t.xp from public.season_totals t join public.seasons s on s.id = t.season_id where s.closed_at is not null and t.xp > 0) t
      using (user_id, season_id, xp)
   where r.user_id is null or t.user_id is null
$$, 'the results are the totals of the closed seasons');
select is_empty('select user_id from wrong_totals', 'and every total still equals its ledger and dates from its last XP');
select is_empty($$ select r.season_id from public.season_results r group by r.season_id having max(r.rank) <> count(*) or min(r.rank) <> 1 $$, 'places run from 1 without a gap');
select is_empty('select * from history except all select * from pg_temp.snap()', 'the test account keeps its history');
select is_empty($$ select * from old where tbl not in ('auth.users', 'public.users', 'public.seasons', 'public.season_totals', 'public.challenge_progress',
    'private.cafe_month_check_ins', 'private.cafe_day_visits')
  except all select * from after_season $$, 'nothing that was there has changed, but totals and when an account began');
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
select is(pg_temp.miscounted(), 0::bigint, 'and the check-ins per café and month, and the visits per day, are those of the visits');

-- What the test account sees.
select set_config('request.jwt.claims', '{"sub": "96000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is(public.season_result_to_open('Lahore'), (select private.season_month(starts_at) from last_season), 'last month''s result opens for the test account');
select is((select jsonb_build_object('people', b.b -> 'people', 'closed', b.b -> 'closed', 'top', jsonb_array_length(b.b -> 'top'))
             from (select public.season_board('Lahore', (select private.season_month(starts_at) from last_season)) as b) b),
  (select jsonb_build_object('people', people, 'closed', true, 'top', 3) from last_season), 'and its board can be opened');
select ok((select jsonb_array_length(public.season_board('Lahore') -> 'list') >= 50), 'this month''s list is long enough to scroll') where pg_temp.late();

-- Again.
select is(private.sample_season() - 'last_season_people' - 'this_season_people', '{"visits_added": 0, "closed": 0}', 'a second call has nothing to do');
select is_empty($$ select * from pg_temp.changed('after_season') $$, 'and changes nothing');

-- Challenges ---------------------------------------------------------------------
create temp table made_challenges as select private.sample_challenges() as made;
select diag('challenges: ' || made::text) from made_challenges;
create temp table after_challenges as select * from pg_temp.snap();
create temp view mine as select h.* from public.challenges h where h.id in (select pg_temp.sample('challenge'));

select is(made - 'finished' - 'part_way' - 'xp', '{"challenges": 4, "added": 4}', 'four challenges') from made_challenges;
select is_empty($$ select h.id from mine h join public.seasons s on s.id = h.season_id
  where not h.active or s.city <> 'Lahore' or now() not between h.starts_at and h.ends_at or (h.starts_at, h.ends_at) <> (s.starts_at, s.ends_at) $$,
  'on now, for the whole month');
select is((select count(distinct kind) from mine), 3::bigint, 'of all three kinds');

-- Everyone's progress, worked out again from the visits alone.
create temp view due as
  select v.user_id, h.id as challenge_id, least(h.goal, case h.kind
           when 'neighbourhoods' then count(distinct c.area)
           when 'new_cafes' then count(distinct c.id) filter (where not exists (
             select 1 from public.visits o where o.user_id = v.user_id and o.cafe_id = c.id and o.created_at < h.starts_at))
           else count(distinct (v.created_at at time zone 'Asia/Karachi')::date)
             filter (where (v.created_at at time zone 'Asia/Karachi')::time < '12:00') end)::integer as done, h.goal, h.xp
    from public.visits v join public.cafes c on c.id = v.cafe_id
    cross join mine h
   where v.user_id in (select id from people) and v.created_at >= h.starts_at and v.undone_at is null
   group by v.user_id, h.id, h.kind, h.goal, h.xp;
create temp view wrong_progress as
  select coalesce(d.user_id, p.user_id) as user_id, coalesce(d.challenge_id, p.challenge_id) as challenge_id
    from (select * from due where done > 0) d
    full join (select * from public.challenge_progress where user_id in (select id from people) and challenge_id in (select id from mine)) p
      using (user_id, challenge_id)
   where d.done is distinct from p.done or (d.done = d.goal) is distinct from (p.completed_at is not null)
      or p.xp_paid is distinct from (case when d.done = d.goal then d.xp else 0 end)
      or p.xp_paid is distinct from coalesce((select sum(x.delta) from public.xp_ledger x where x.user_id = p.user_id and x.source = 'challenge'
           and x.source_id = p.challenge_id || ':' || p.user_id || ':0' and x.created_at = p.completed_at), 0);
select is_empty('select * from wrong_progress', 'progress follows from the visits, and each finished challenge is paid once');
select ok((made ->> 'finished')::integer >= 10 and (made ->> 'part_way')::integer >= 10, 'some people have finished, others are part way')
  from made_challenges where pg_temp.late();
select is_empty($$ select h.id from mine h where not exists (select 1 from public.challenge_progress p where p.challenge_id = h.id) $$, 'each challenge has people in it') where pg_temp.late();
select is_empty('select user_id from wrong_totals', 'totals still equal the ledger');
select ok(exists (select 1 from public.challenge_progress where user_id = '96000000-0000-4000-8000-000000000001' and challenge_id in (select id from mine)),
  'the test account has progress from its own visits') where pg_temp.late();
select diag('the test account: ' || (select jsonb_agg(jsonb_build_array(c ->> 'title', c -> 'done', c -> 'goal', c -> 'xp_paid')) from jsonb_array_elements(public.my_challenges('Lahore') -> 'challenges') c)::text);
select diag('and its place on the board: ' || (select jsonb_build_array(b.b #> '{you,rank}', b.b -> 'people') from (select public.season_board('Lahore') as b) b)::text);
select is_empty('select * from history except all select * from pg_temp.snap()', 'and keeps its history');
select is_empty($$ select * from after_season where tbl <> 'public.season_totals' except all select * from after_challenges $$, 'nothing else has changed');
select is(private.sample_challenges(), (select made || '{"added": 0}' from made_challenges), 'a second call adds nothing');
select is_empty($$ select * from pg_temp.changed('after_challenges') $$, 'and changes nothing');

-- Reviews ------------------------------------------------------------------------
create temp table made_reviews as select private.sample_reviews() as made;
select diag('reviews: ' || made::text) from made_reviews;
create temp table after_reviews as select * from pg_temp.snap();
create temp view written as
  select r.*, c.brand_id, c.name as cafe_name from public.reviews r join public.cafes c on c.id = r.cafe_id where r.cafe_id in (select pg_temp.sample('cafe'));

select is(made -> 'visits_added', '0', 'the season had already added the visits') from made_reviews;
select is_empty($$ select id from written where user_id not in (select pg_temp.sample('user')) $$, 'only sample people write, never the test account');
select is_empty($$ select w.id from written w left join public.visits v on v.id = w.visit_id
  where (v.user_id, v.cafe_id, v.created_at) is distinct from (w.user_id, w.cafe_id, w.visited_at) or v.undone_at is not null
     or w.created_at not between v.created_at and v.created_at + interval '30 days' or w.created_at > now() or w.edited_at <> w.created_at
     or exists (select 1 from public.visits o where o.user_id = w.user_id and o.cafe_id = w.cafe_id and o.created_at > v.created_at and o.created_at <= w.created_at) $$,
  'each rests on the writer''s latest visit at that café, in the 30 days before');
select is_empty($$ select id from written where private.is_brand_staff(user_id, brand_id) or user_id in (select user_id from public.cafe_staff s where s.cafe_id = written.cafe_id) $$,
  'nobody reviews where they work');
select ok(count(*) filter (where n >= 5) > count(*) / 2 and count(*) filter (where n < 5) >= 3, 'most cafés have 5 reviews or more, several fewer')
  from (select s.id, count(w.id) as n from private.sample_rows s left join written w on w.cafe_id = s.id where s.kind = 'cafe' group by s.id) t;
select results_eq($$ select c.reviews >= 5, count(*) from public.cafe_scores c where c.cafe_id in (select pg_temp.sample('cafe')) and (c.score is not null) = (c.reviews >= 5) group by 1 order by 1 $$,
  $$ select n >= 5, count(*) from (select count(*) as n from written group by cafe_id) t group by 1 order by 1 $$, 'and the scores follow: ranked from 5');
select ok(count(distinct score) = count(*) and max(rating) - min(rating) >= 0.7, 'cafés differ in score') from public.cafe_scores
 where cafe_id in (select pg_temp.sample('cafe')) and score is not null;
select is_empty($$ select c.cafe_id from public.cafe_scores c where c.cafe_id in (select pg_temp.sample('cafe')) and c.reviews >= 5
  and (public.cafe_reviews(c.cafe_id) #>> '{rank,in_city}')::integer is distinct from c.rank_in_city $$, 'the reviews page shows each one''s rank');
select ok(count(*) filter (where body = '') > 0 and count(*) filter (where body <> '') > count(*) / 3 and count(*) filter (where cardinality(tags) > 0) > count(*) / 3
    and count(*) filter (where coffee is null) > 0 and count(coffee) > count(*) / 2 and count(distinct stars) >= 4, 'some with text, some without; tags, parts and stars vary') from written;
select is_empty($$ select id, body from written where body ~ '[!–—]' or body ~ '[^\x01-\x7F]' or char_length(body) > 200 or body ~* 'club|points'
  or exists (select 1 from public.cafes c where position(lower(c.name) in lower(body)) > 0) $$, 'plain words that name no café');
select is_empty($$ select cafe_id, body from written where body <> '' group by 1, 2 having count(*) > 1 $$, 'and no two alike at one café');
select ok(count(*) >= 5, 'a few replies') from public.review_replies y join written w on w.id = y.review_id;
select is_empty($$ select w.id from public.review_replies y join written w on w.id = y.review_id
  where not exists (select 1 from public.cafe_staff s where s.cafe_id = w.cafe_id and s.role = 'owner' and s.user_id = y.replied_by)
     or y.created_at <= w.created_at or y.created_at > now() or y.body ~ '[!–—]' $$, 'by the café''s owner, after the review');
select ok(jsonb_array_length(public.cafe_reviews((select cafe_id from written group by cafe_id order by count(*) desc limit 1)) -> 'reviews') >= 5, 'the café page can list them');
select is_empty('select * from history except all select * from pg_temp.snap()', 'the test account keeps its history');
select is_empty($$ select * from after_challenges where tbl <> 'public.cafe_scores' except all select * from after_reviews $$, 'and nothing else has changed');
select is(private.sample_reviews() - 'added', (select made - 'added' from made_reviews), 'a second call finds them there');
select is_empty($$ select * from pg_temp.changed('after_reviews') $$, 'and changes nothing');

-- The added visits obey the rules, and the opening dates stand.
select is_empty($$ select c.user_id, c.brand_id from public.cards c join public.brands b on b.id = c.brand_id
  where c.user_id in (select id from people) and (c.punches, b.card_slots > c.punches) is distinct from
    ((select sum(p.delta) from public.punch_ledger p where p.user_id = c.user_id and p.brand_id = c.brand_id), true) $$, 'every card equals its ledger');
select is_empty($$
  select v.id from (select v.id, v.created_at, row_number() over (partition by v.user_id, v.cafe_id order by v.created_at) = 1 as first
                      from public.visits v where v.user_id in (select id from people)) v
    left join public.xp_ledger x on x.visit_id = v.id and x.source = 'first_visit' where coalesce(x.delta, 0) <> case when v.first then 40 else 0 end
$$, '40 XP for the first visit to a café and only then');
select is_empty($$ select v.id from public.visits v join public.users u on u.id = v.user_id join public.cafes c on c.id = v.cafe_id
  where u.id in (select pg_temp.sample('user')) and (v.created_at < u.created_at or v.created_at < c.live_at or private.is_brand_staff(u.id, c.brand_id)) $$, 'nobody visits before they or the café joined, or where they work');
select is(private.sample_dress_cafes() -> 'changed', '0', 'no café needs another opening date');

-- PINs ---------------------------------------------------------------------------
select ok(private.sample_pins() > 50, 'the PINs are changed');
select is_empty($$ select s.id from pg_temp.sample('staff') s(id) left join private.staff_pins p on p.cafe_staff_id = s.id
  where p.pin_hash is distinct from extensions.crypt('0000', p.pin_hash) $$, 'to 0000, for every sample staff member');
select is(private.sample_pins(), 0, 'once');

-- A history given and taken away afterwards ------------------------------------------
create temp table whole as select * from pg_temp.snap();
select private.sample_adopt('+923000000602', 2);
select is_empty('select * from wrong_progress', 'a new history moves the challenges');
select is_empty('select user_id from wrong_totals', 'and the totals');
select is((select count(*) from public.season_results r join public.seasons s on s.id = r.season_id
            where r.user_id = '96000000-0000-4000-8000-000000000002' and s.closed_at is not null),
  (select count(*) from public.season_totals t join public.seasons s on s.id = t.season_id
    where t.user_id = '96000000-0000-4000-8000-000000000002' and s.closed_at is not null and t.xp > 0), 'and the account has its place in the closed seasons');
select is_empty($$ select r.season_id from public.season_results r group by r.season_id having max(r.rank) <> count(*)
  or count(*) <> (select s.people from public.seasons s where s.id = r.season_id) $$, 'with nobody else''s place lost');
select private.sample_unadopt('+923000000602');
select is_empty($$ select * from pg_temp.changed('whole') $$, 'taking it away leaves every table as it was');

-- A real visit after the challenges were made keeps its step when the history goes.
update public.challenges set created_at = created_at - interval '1 hour' where id in (select pg_temp.sample('challenge'));
select private.sample_adopt('+923000000602', 3);
select private.sample_visit('96000000-0000-4000-8000-0000000000aa', t.cafe, t.brand, t.staff_id, '96000000-0000-4000-8000-000000000002', 1, now())
  from (select c as cafe, b as brand, s.id as staff_id
  from public.cafes c join public.brands b on b.id = c.brand_id
  join public.cafe_staff s on s.cafe_id = c.id and s.role = 'barista'
 where c.id in (select pg_temp.sample('cafe')) and not exists (select 1 from public.cards k where k.user_id = '96000000-0000-4000-8000-000000000002' and k.brand_id = b.id)
 order by c.id, s.id limit 1) t;
select private.sample_unadopt('+923000000602');
select results_eq($$ select h.kind, p.done, p.xp_paid from public.challenge_progress p join mine h on h.id = p.challenge_id
    where p.user_id = '96000000-0000-4000-8000-000000000002' and h.kind <> 'early' order by h.kind, h.goal $$,
  $$ values ('neighbourhoods', 1, 0), ('neighbourhoods', 1, 0), ('new_cafes', 1, 0) $$, 'a real visit still counts when the history goes');
select results_eq($$ select sum(t.xp)::bigint, (select sum(x.delta) from public.xp_ledger x where x.user_id = '96000000-0000-4000-8000-000000000002')
    from public.season_totals t where t.user_id = '96000000-0000-4000-8000-000000000002' $$, 'values (50::bigint, 50::bigint)', 'with its XP');

-- Unload ---------------------------------------------------------------------------
-- A burst of reviews is flagged for the café and names nobody.
insert into public.flags (kind, cafe_id, detail) select 'review_burst', id, '{"reviews": 5, "minutes": 60}' from pg_temp.sample('cafe') id limit 1;
select is((private.sample_unload() #>> '{kept,challenge}')::integer >= 3, true, 'unload keeps the challenges a real account moved in');
select is((select count(*) from public.challenge_progress where user_id = '96000000-0000-4000-8000-000000000002') >= 3, true, 'and its progress');
delete from auth.users where id = '96000000-0000-4000-8000-000000000002';
select is(private.sample_unload(), '{"kept": {}}', 'without that account it keeps nothing');
select is_empty($$ select * from pg_temp.changed('before') where line ->> 'id' is distinct from '96000000-0000-4000-8000-000000000002' $$, 'and every table is as before, flags and closed seasons included');

-- One call does it all ----------------------------------------------------------------
create temp table made as select private.sample_load(pg_temp.cafes(), pg_temp.communities(), 1) as made;
select diag('load: ' || made::text) from made;
select is(made -> 'challenge', '4', 'a load has the challenges') from made;
select ok((made ->> 'reviews')::integer >= 80 and (made ->> 'challenges_finished')::integer >= 0, 'and reviews') from made;
select is_empty('select user_id from wrong_totals', 'right totals');
select is_empty('select * from wrong_progress', 'right progress');
select is_empty($$ select id from public.seasons where ends_at <= now() - interval '10 minutes' and closed_at is null $$, 'and the finished seasons');
select private.sample_unload();
select is_empty($$ select * from pg_temp.changed('before') where line ->> 'id' is distinct from '96000000-0000-4000-8000-000000000002' $$, 'and unload takes it all away again');

select * from finish();
rollback;
