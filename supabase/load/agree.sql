-- Does what the server caches agree with its ledgers? After the fill and after every scene. One row for each check;
-- it stops with an error when one finds something wrong.
\set ON_ERROR_STOP on
create temporary table wrong (what text, n bigint);
-- Who deleted the account: the visits and punches stay for the café under a stand-in, the card and the XP go.
create temporary table gone as select id as user_id from auth.users where raw_app_meta_data ? 'stands_in';

insert into wrong select 'cards and punch ledger', count(*)
  from (select user_id, brand_id, sum(delta) as n from public.punch_ledger group by 1, 2) l
  full join public.cards c using (user_id, brand_id)
 where coalesce(c.punches, 0) <> coalesce(l.n, 0) and user_id not in (select user_id from gone);
insert into wrong select 'season totals and XP ledger', count(*)
  from (select user_id, season_id, sum(delta) as n from public.xp_ledger group by 1, 2) l
  full join public.season_totals t using (user_id, season_id) where coalesce(t.xp, 0) <> coalesce(l.n, 0);
insert into wrong select 'rewards and full cards', count(*)
  from public.rewards r full join (select * from public.punch_ledger where reason = 'card_full') l on l.reward_id = r.id
 where r.id is null or l.id is null;
insert into wrong select 'punches and drinks of a visit', count(*)
  from public.visits v
  left join (select visit_id, sum(delta) as n from public.punch_ledger where reason in ('visit', 'event_perk') group by 1) l on l.visit_id = v.id
 where coalesce(l.n, 0) <> v.drinks * case when exists (
         select 1 from public.event_attendance a join private.event_perks p on p.event_id = a.event_id and p.perk = 'double_punch'
          where a.visit_id = v.id) then 2 else 1 end
   and v.undone_at is null;
insert into wrong select 'XP of a challenge', count(*)
  from public.challenge_progress p
 where p.xp_paid <> coalesce((select sum(x.delta) from public.xp_ledger x
                               where x.user_id = p.user_id and x.source = 'challenge' and x.source_id like p.challenge_id || ':%'
                                 and not exists (select 1 from public.xp_ledger u where u.source = 'undo' and u.source_id = x.id::text)), 0);
insert into wrong select 'check-ins of a month', count(*)
  from (select cafe_id, date_trunc('month', created_at at time zone 'Asia/Karachi')::date as month, count(*) as n
          from (select cafe_id, created_at from public.visits where undone_at is null
                union all select cafe_id, created_at from private.check_ins where counted) x group by 1, 2) v
  full join (select cafe_id, month, sum(check_ins) as n from private.cafe_month_check_ins group by 1, 2) k using (cafe_id, month)
 where coalesce(v.n, 0) <> coalesce(k.n, 0);
insert into wrong select 'visits of a day', count(*)
  from (select cafe_id, private.lahore_date(created_at) as day, scanned, count(*) as n
          from (select cafe_id, created_at, true as scanned from public.visits where drinks > 0 and undone_at is null
                union all select cafe_id, created_at, false from private.check_ins where counted) x group by 1, 2, 3) v
  full join (select cafe_id, day, scanned, sum(visits) as n from private.cafe_day_visits group by 1, 2, 3) k using (cafe_id, day, scanned)
 where day > private.lahore_date(now()) - 35 and coalesce(v.n, 0) <> coalesce(k.n, 0);
insert into wrong select 'reviews and scores', count(*)
  from (select cafe_id, count(*) as n from public.reviews where removed_at is null group by 1) r
  full join public.cafe_scores s using (cafe_id) where r.n is distinct from s.reviews;
-- A place is somebody going, or somebody scanned who was not.
insert into wrong select 'more people than places', count(*)
  from public.events e
 where e.status = 'confirmed' and e.capacity < (select count(*) from (
         select r.user_id from public.event_rsvps r where r.event_id = e.id and r.status = 'going'
         union select a.user_id from public.event_attendance a where a.event_id = e.id) p);
insert into wrong select 'attendance without its scan', count(*)
  from public.event_attendance a join public.visits v on v.id = a.visit_id
 where v.undone_at is not null or v.event_id is distinct from a.event_id or v.user_id <> a.user_id;
-- Once for each event and person, two a day at most, and never for its organisers.
insert into wrong select 'XP of an event', count(*)
  from (select x.*, row_number() over (partition by x.user_id, x.organiser, (x.created_at at time zone 'Asia/Karachi')::date
                                       order by x.created_at, x.visit_id) as nth
          from (select a.*, exists (select 1 from public.community_roles r
                                     where r.community_id = e.community_id and r.user_id = a.user_id) as organiser
                  from public.event_attendance a join public.events e on e.id = a.event_id) x) a
  left join (select visit_id, sum(delta) as n from public.xp_ledger where source = 'event' group by 1) x on x.visit_id = a.visit_id
 where coalesce(x.n, 0) <> case when a.organiser or a.nth > 2 then 0 else 30 end and a.user_id not in (select user_id from gone);
-- What the community board shows, of this month and of the closed ones, against the scans themselves.
insert into wrong select 'who came to a community', count(*)
  from (select s.id as season, t.community_id, t.attended
          from public.seasons s cross join lateral private.community_totals(s.city, s.starts_at, s.ends_at) t where s.closed_at is null
        union all select r.season_id, r.community_id, r.attended from public.community_season_results r) t
  full join (select s.id as season, e.community_id, count(*) as n
               from public.visits v
               join public.events e on e.id = v.event_id
               join public.cafes c on c.id = v.cafe_id
               join public.seasons s on s.city = c.city and v.created_at >= s.starts_at and v.created_at < s.ends_at
              where v.undone_at is null group by 1, 2) n using (season, community_id)
 where t.attended is distinct from n.n;
insert into wrong select 'chats and their messages', count(*)
  from private.chats c left join (select chat_id, max(rev) as rev, count(*) as n, max(seq) as seq from private.chat_messages group by 1) m on m.chat_id = c.id
 where c.rev < coalesce(m.rev, 0) or m.seq < m.n;

-- Every foreign key: the fill switched them off.
do $$
declare
  k record;
  v_n bigint;
begin
  for k in
    select c.conname, c.conrelid::regclass as child, c.confrelid::regclass as parent,
           (select string_agg(format('c.%I = p.%I', a.attname, f.attname), ' and ')
              from unnest(c.conkey, c.confkey) x(a, f)
              join pg_attribute a on a.attrelid = c.conrelid and a.attnum = x.a
              join pg_attribute f on f.attrelid = c.confrelid and f.attnum = x.f) as same,
           (select string_agg(format('c.%I is not null', a.attname), ' and ')
              from unnest(c.conkey) x(a) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = x.a) as filled
      from pg_constraint c
     where c.contype = 'f' and c.connamespace in ('public'::regnamespace, 'private'::regnamespace)
  loop
    execute format('select count(*) from %s c where %s and not exists (select 1 from %s p where %s)', k.child, k.filled, k.parent, k.same) into v_n;
    if v_n > 0 then insert into wrong values (k.child || ': ' || k.conname, v_n); end if;
  end loop;
end $$;

select what, n as wrong from wrong;
do $$ begin
  if exists (select 1 from wrong where n > 0) then raise exception 'the numbers do not agree'; end if;
end $$;
