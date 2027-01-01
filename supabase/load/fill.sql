-- Fills an empty local database with a good first year, all invented: the load test (supabase/README.md).
-- Never for a hosted database. agree.sql then checks that what the server caches is what the ledgers say.
\set cafes 60
\set map_cafes 300
\set brands 45
\set people 20000
\set days 365
\set visits 400000
\set reviews 10000
\set communities 30
\set members 8000
\set followers 4000
\set past_events 600
\set coming_events 60
\set friendships 5000
\set messages 200000
\set hangouts 300
\set check_ins 20000
\set crowd 4000
\set crowd_friendships 16000

\set ON_ERROR_STOP on
\timing on
begin;
do $$ begin
  if (select count(*) from public.users) > 50 then raise exception 'this database has people in it'; end if;
end $$;

create schema load;
create function load.id(kind text, n bigint) returns uuid language sql immutable as $$
  select overlay(overlay(md5(kind || n) placing '4' from 13) placing '8' from 17)::uuid
$$;
-- The first moment of that month in Lahore.
create function load.month(at timestamptz) returns timestamptz language sql stable as $$
  select date_trunc('month', at at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
$$;
-- The last 200 people run cafés and communities. Two in five of the rest are verified.
create function load.verified(n integer, people integer) returns boolean language sql immutable as $$
  select n % 5 < 2 or n > people - 200
$$;

-- No triggers and no foreign keys while the rows go in: agree.sql looks at both afterwards.
set local session_replication_role = replica;
set local max_parallel_workers_per_gather = 0;
select setseed(0.25);

-- Cafés: 60 of 45 brands in 6 neighbourhoods, each with an owner, 3 baristas and 3 counter phones.
insert into public.brands (id, name, card_slots, reward_text)
select load.id('brand', n),
       (array['Amber','Willow','Cedar','Marble','Linden','Harbour','Copper','Juno','Saffron','Birch','Lantern','Meadow','Pepper','Quartz','Robin'])[1 + n % 15]
         || ' ' || (array['Coffee','Roasters','Kitchen'])[1 + n / 15 % 3],
       6 + n % 7, (6 + n % 7) || ' punches = 1 free drink'
  from generate_series(1, :brands) n;

create table load.cafes as
select n, load.id('cafe', n) as id, load.id('brand', 1 + (n - 1) % :brands) as brand_id,
       (array['Gulberg III','DHA Phase 5','Model Town','Johar Town','Bahria Town','Garden Town'])[1 + n % 6] as area
  from generate_series(1, :cafes) n;

insert into public.cafes (has_card, card_since, id, brand_id, name, location, area, address, hours, status, created_at, live_at,
                          building, paint, short_name)
select true, now() - (400 - c.n * 6) * interval '1 day', c.id, c.brand_id, b.name || case when c.n > :brands then ' ' || c.area else '' end,
       extensions.st_point(74.24 + random() * 0.2, 31.42 + random() * 0.15, 4326)::extensions.geography,
       c.area, c.n || ' Example Road, ' || c.area,
       (select jsonb_object_agg(d, '[["08:00", "23:30"]]'::jsonb) from unnest(array['mon','tue','wed','thu','fri','sat','sun']) d),
       'live', now() - interval '400 days', now() - (400 - c.n * 6) * interval '1 day',
       (enum_range(null::public.cafe_building))[1 + c.n % 8], (enum_range(null::public.cafe_paint))[1 + c.n % 6],
       split_part(b.name, ' ', 1)
  from load.cafes c join public.brands b on b.id = c.brand_id;

-- The other cafés of the city, up to 300: on the map and with no punch card, a third with known hours, in 12 neighbourhoods.
create table load.map_cafes as
select n, load.id('cafe', n) as id,
       (array['Gulberg III','DHA Phase 5','Model Town','Johar Town','Bahria Town','Garden Town',
              'Cantt','DHA Phase 6','Gulberg II','Wapda Town','Faisal Town','Askari 10'])[1 + n % 12] as area
  from generate_series(:cafes + 1, :map_cafes) n;
insert into public.cafes (id, name, short_name, location, area, address, hours, status, created_at, live_at, building, paint)
select c.id, w.name || ' House ' || c.n, w.name, extensions.st_point(74.24 + random() * 0.2, 31.42 + random() * 0.15, 4326)::extensions.geography,
       c.area, c.n || ' Example Road, ' || c.area,
       case when c.n % 3 = 0 then (select jsonb_object_agg(d, '[["09:00", "23:30"]]'::jsonb) from unnest(array['mon','tue','wed','thu','fri','sat','sun']) d)
            else '{}'::jsonb end,
       'live', now() - interval '200 days', now() - interval '200 days',
       (enum_range(null::public.cafe_building))[1 + c.n % 8], (enum_range(null::public.cafe_paint))[1 + c.n % 6]
  from load.map_cafes c
 cross join lateral (select (array['Olive','Pine','Slate','Cotton','River','Maple','Honey','Stone','Fig','Clay','Moss','Reed'])[1 + c.n % 12] as name) w;

insert into public.cafe_staff (id, cafe_id, user_id, display_name, role, created_at)
select load.id('staff', c.n * 4 + k), c.id, case k when 0 then load.id('user', :people - 200 + c.n) end,
       (array['Hina','Bilal','Sana','Omar'])[1 + k], (case k when 0 then 'owner' else 'barista' end)::public.staff_role,
       now() - interval '400 days'
  from load.cafes c, generate_series(0, 3) k;
insert into public.counter_devices (id, cafe_id, created_at)
select load.id('counter', c.n * 4 + k), c.id, now() - interval '300 days' from load.cafes c, generate_series(1, 3) k;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, expires_at)
select private.secret_digest('load-' || c.n || '-' || k), load.id('counter', c.n * 4 + k), c.id, load.id('staff', c.n * 4 + k),
       now() + interval '12 hours'
  from load.cafes c, generate_series(1, 3) k;

delete from public.challenges;
delete from public.seasons;
insert into public.seasons (id, city, starts_at, ends_at)
select gen_random_uuid(), 'Lahore', m at time zone 'Asia/Karachi', (m + interval '1 month') at time zone 'Asia/Karachi'
  from generate_series(date_trunc('month', (now() - (:days + 2) * interval '1 day') at time zone 'Asia/Karachi'),
                       now() at time zone 'Asia/Karachi', interval '1 month') m;

-- Communities, and their events: those of the past year with who was going and who came.
insert into public.communities (id, name, slug, kind, tag, area, often, about, created_at)
select load.id('community', n), (array['Paper','Morning','Quiet','Open','River'])[1 + n % 5] || ' '
         || (array['Readers','Runners','Players','Writers','Verses','Walkers'])[1 + n / 5 % 6],
       'load-' || n, 'Circle', (array['Books','Running','Games','Writing','Poetry'])[1 + n % 5],
       (array['Gulberg III','Model Town','Johar Town'])[1 + n % 3], 'Every Thursday',
       repeat('We meet, we talk, and somebody always brings a friend. ', 5), now() - interval '380 days'
  from generate_series(1, :communities) n;
insert into public.community_roles (community_id, user_id, role, display_name)
select load.id('community', n), load.id('user', :people - 140 + n * 2 + k), 'organiser', 'Organiser ' || k
  from generate_series(1, :communities) n, generate_series(0, 1) k;
insert into public.community_members (community_id, user_id, created_at)
select load.id('community', 1 + floor(random() * :communities)::int), load.id('user', 1 + floor(random() * (:people - 200))::int),
       now() - random() * 300 * interval '1 day'
  from generate_series(1, :members) on conflict do nothing;
insert into public.community_followers (community_id, user_id, created_at)
select c, u, now() - random() * 300 * interval '1 day' from (
  select load.id('community', 1 + floor(random() * :communities)::int) as c, load.id('user', 1 + floor(random() * (:people - 200))::int) as u
    from generate_series(1, :followers)) f
 where not exists (select 1 from public.community_members m where m.community_id = f.c and m.user_id = f.u)
on conflict do nothing;
insert into public.announcements (community_id, author_id, text, created_at)
select load.id('community', n), load.id('user', :people - 140 + n * 2), 'See you on Thursday. Bring what you are reading.',
       now() - k * interval '9 days'
  from generate_series(1, :communities) n, generate_series(1, 20) k;

create table load.events as
select n, load.id('event', n) as id, load.id('community', 1 + n % :communities) as community_id, 1 + floor(random() * :cafes)::int as cafe,
       ((now() at time zone 'Asia/Karachi')::date - 1 - floor(random() * (:days - 2))::int + time '18:00') at time zone 'Asia/Karachi' as starts_at,
       25 + floor(random() * 36)::int as capacity, 0 as going, 0 as waiting, false as approval, false as walk_ins
  from generate_series(1, :past_events) n
union all
-- To come, over two weeks: 20 with one place left, 10 where the organiser says yes, 15 full with a waitlist, 15 with room.
select 10000 + n, load.id('event', 10000 + n), load.id('community', 1 + n % :communities), 1 + floor(random() * :cafes)::int,
       ((now() at time zone 'Asia/Karachi')::date + 2 + n % 12 + time '19:00') at time zone 'Asia/Karachi',
       case when n <= 20 then 4 else 30 end, case when n <= 20 then 3 when n <= 30 then 10 when n <= 45 then 30 else 12 end,
       case when n between 31 and 45 then 5 else 0 end, n between 21 and 30, n % 2 = 0
  from generate_series(1, :coming_events) n
union all
-- Tonight, at cafés 1 and 2: 40 places, all taken, and 8 on the waitlist. The third is for the races. tonight.sql sets the time.
select 20000 + n, load.id('event', 20000 + n), load.id('community', n), n, now() + interval '1 day', 40, 40, 8, false, true
  from generate_series(1, 3) n;
insert into public.events (id, community_id, cafe_id, title, description, starts_at, ends_at, capacity, status, created_at,
                           audience, approval, walk_ins)
select e.id, e.community_id, load.id('cafe', e.cafe), 'An evening together', repeat('Come as you are. ', 10), e.starts_at,
       e.starts_at + interval '2 hours', e.capacity, 'confirmed', e.starts_at - interval '20 days',
       case when e.n between 1 and 9999 and e.n % 7 = 0 then 'women' else 'open' end, e.approval, e.walk_ins
  from load.events e;
insert into private.event_perks (event_id, cafe_id, perk)
select load.id('event', 20002), load.id('cafe', 2), 'double_punch';

-- 25 people going to each past event. For those to come, verified people in a row: person 5k and 5k + 1.
insert into public.event_rsvps (event_id, user_id, status, created_at, updated_at)
select e.id, load.id('user', 5 * (1 + floor(random() * (:people / 5 - 42))::int) + (k % 2)), 'going',
       e.starts_at - interval '3 days', e.starts_at - interval '3 days'
  from load.events e, generate_series(1, 25) k where e.n < 10000
on conflict do nothing;
create table load.answers as
select e.n as event, k, 5 * (300 + (e.n % 10000) * 40 + (e.n / 20000) * 3000 + k / 2) + k % 2 as person,
       case when k <= e.going then 'going' when e.approval then 'pending' when k <= e.going + e.waiting then 'waitlist' else 'none' end as status
  from load.events e, lateral generate_series(1, case when e.n > 20000 then 58 else 40 end) k where e.n > 10000;
insert into public.event_rsvps (event_id, user_id, status, created_at, updated_at, queued_at)
select load.id('event', a.event), load.id('user', a.person), a.status::public.rsvp_status, now() - interval '2 days',
       now() - interval '2 days', case a.status when 'waitlist' then now() - interval '2 days' + a.k * interval '1 minute' end
  from load.answers a where a.status in ('going', 'waitlist') or (a.status = 'pending' and a.k = 11);

-- Visits: a few people come often, and most of them to the same four cafés. More now than a year ago.
create table load.visits as
with ordinary as (
  select 1 + floor((:people - 200) * power(random(), 2))::int as person, random() as r1, random() as r2, random() as r3,
         random() as r4, random() as r5
    from generate_series(1, :visits - :past_events * 15)
), placed as (
  select person, 1 + case when r1 < 0.85 then (person * 7 + floor(r2 * 4)::int * 13) % :cafes else floor(r2 * :cafes)::int end as cafe,
         case when r5 < 0.7 then 1 when r5 < 0.9 then 2 when r5 < 0.97 then 3 when r5 < 0.999 then 5 else 12 end as drinks,
         ((now() at time zone 'Asia/Karachi')::date - floor(:days * power(r3, 1.5))::int + time '08:00' + r4 * interval '15 hours')
           at time zone 'Asia/Karachi' as at, null::uuid as event_id, null::uuid as user_id
    from ordinary
), came as (
  select null::int, e.cafe, 1, e.starts_at + random() * interval '90 minutes', e.id, r.user_id
    from load.events e
    cross join lateral (select r.user_id from public.event_rsvps r where r.event_id = e.id order by r.user_id limit 15) r
   where e.n < 10000
), all_of_them as (
  select coalesce(p.user_id, load.id('user', p.person)) as user_id, p.cafe, p.drinks,
         case when p.at > now() - interval '1 minute' then p.at - interval '1 day' else p.at end as at, p.event_id
    from (select * from placed union all select * from came) p
)
select distinct on (user_id, private.code_window(at)) gen_random_uuid() as id, v.*, c.id as cafe_id, c.brand_id,
       load.id('staff', c.n * 4 + 1 + floor(random() * 3)::int) as staff_id,
       (v.at at time zone 'Asia/Karachi')::date as day
  from all_of_them v join load.cafes c on c.n = v.cafe
 order by user_id, private.code_window(at), event_id nulls last;
-- What came before each visit: on that card, at that café, and there that day.
create table load.counted as
select v.*, b.card_slots as slots,
       sum(v.drinks) over (partition by v.user_id, v.brand_id order by v.at, v.id) as total,
       row_number() over (partition by v.user_id, v.cafe_id order by v.at, v.id) as nth_here,
       row_number() over (partition by v.user_id, v.cafe_id, v.day order by v.at, v.id) as nth_today,
       coalesce(sum(v.drinks) over (partition by v.user_id, v.cafe_id, v.day order by v.at, v.id
                                    rows between unbounded preceding and 1 preceding), 0) as before_today
  from load.visits v join public.brands b on b.id = v.brand_id
 order by v.at, v.id;
create index on load.counted (user_id);
analyze load.counted;

-- People, with one phone each. They signed up before their first visit.
create table load.people as
select n, load.id('user', n) as id, load.verified(n, :people) as verified, n % 2 = 0 as woman,
       (array['Ayesha','Hamza','Zara','Bilal','Mina','Omar','Sana','Ali','Noor','Usman','Hira','Danish','Iqra','Saad','Maha','Tariq','Rabia','Kamran','Amna','Fahad'])[1 + n % 20]
         || ' ' || (array['Khan','Malik','Ahmed','Raza','Butt','Sheikh','Iqbal','Chaudhry','Mirza','Qureshi','Dar','Baig','Shah'])[1 + n / 20 % 13] as name,
       least(coalesce((select min(v.at) from load.counted v where v.user_id = load.id('user', n)), now() - random() * 200 * interval '1 day'),
             now() - interval '3 days') - interval '2 hours' as since
  from generate_series(1, :people) n;
insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
                        confirmation_token, recovery_token, email_change_token_new, email_change, phone_change, phone_change_token,
                        email_change_token_current, reauthentication_token)
select '00000000-0000-0000-0000-000000000000', p.id, 'authenticated', 'authenticated', 'load' || p.n || '@example.com', p.since, p.since,
       p.since, '{"provider": "google", "providers": ["google"]}', '{}', '', '', '', '', '', '', '', ''
  from load.people p;
insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
select 'load-' || p.n, p.id, jsonb_build_object('sub', 'load-' || p.n, 'email', 'load' || p.n || '@example.com'), 'google', p.since, p.since
  from load.people p;
insert into public.users (id, display_name, show_name, show_name_asked, hidden_from_boards, created_at)
select p.id, p.name, p.n % 4 = 0, p.n % 4 < 2, p.n % 20 = 0, p.since from load.people p;
insert into public.devices (id, user_id, platform, push_token, created_at, last_seen_at)
select load.id('device', p.n), p.id, (case when p.n % 4 = 0 then 'ios' else 'android' end)::public.device_platform,
       case when p.n % 10 < 7 then 'ExponentPushToken[load' || p.n || ']' end, p.since, now() from load.people p;
insert into private.device_secrets (device_id, totp_secret)
select load.id('device', p.n), extensions.gen_random_bytes(20) from load.people p;
insert into private.person_settings (user_id, asked_at) select p.id, p.since from load.people p where p.n % 2 = 0;
insert into private.verification_tries (user_id, turns, started_at, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select p.id, array['straight', 'left', 'right'], p.since, p.since + interval '1 hour', 'approved', p.woman, 8, p.since, p.since + interval '1 hour', p.woman
  from load.people p where p.verified;
insert into private.meeting_terms_acceptances (user_id, version, adult)
select p.id, private.meeting_terms_version(), true from load.people p where p.verified or p.n % 3 = 0;
-- The file behind each profile picture: a phone asks the storage service for a link to it.
insert into storage.objects (bucket_id, name) select 'verification-pictures', t.picture_path from private.verification_tries t;

-- The crowd of a Friday evening (friday.sql), by thousands who know each other: two in five verified. The first 200 verified of
-- each thousand sit in its 40 hangouts, five together; the other 800 come in any order.
create table load.crowd as
select c.n, c.id, c.verified, c.part, c.v, case when c.v < 200 then c.part * 40 + c.v / 5 end as hangout, case when c.v < 200 then c.v % 5 end as seat
  from (select p.*, row_number() over (partition by p.part order by p.first desc, random()) - 1 as v
          from (select q.*, q.verified and row_number() over (partition by q.part, q.verified order by q.n) <= 200 as first
                  from (select n, id, verified, (row_number() over (order by n) - 1) / 1000 as part from load.people
                         where n > 1000 and id not in (select load.id('user', n * :people / 20 + 11) from generate_series(0, 19) n)
                         order by n limit :crowd) q) p) c;

-- Everything a scan at the counter writes.
insert into public.visits (id, user_id, cafe_id, staff_id, device_id, drinks, code_window, created_at)
select v.id, v.user_id, v.cafe_id, v.staff_id, d.id, v.drinks, private.code_window(v.at), v.at
  from load.counted v join public.devices d on d.user_id = v.user_id order by v.at, v.id;
-- Who came to an event had a coffee there too. One of its two hosts scanned the ticket, one in ten was marked by hand.
insert into public.event_attendance (event_id, user_id, how, set_by, created_at)
select v.event_id, v.user_id, case when v.nth % 10 = 0 then 'hand' else 'scan' end,
       (select r.user_id from public.community_roles r where r.community_id = e.community_id order by r.user_id offset v.nth % 2 limit 1), v.at
  from (select c.*, row_number() over (partition by c.event_id order by c.at, c.id) as nth from load.counted c where c.event_id is not null) v
  join load.events e on e.id = v.event_id order by v.at;
create table load.rewards as
select gen_random_uuid() as id, v.id as visit_id, v.user_id, v.brand_id, v.cafe_id, v.staff_id, v.at, v.slots,
       random() < 0.75 and v.at < now() - interval '3 days' as used
  from load.counted v, generate_series((v.total - v.drinks) / v.slots + 1, v.total / v.slots) k;
insert into public.rewards (id, user_id, brand_id, cafe_id, visit_id, reward_text, created_at, expires_at, redeemed_at, redeemed_cafe_id, redeemed_staff_id)
select r.id, r.user_id, r.brand_id, r.cafe_id, r.visit_id, b.reward_text, r.at, r.at + interval '90 days',
       case when r.used then r.at + interval '2 days' end, case when r.used then r.cafe_id end, case when r.used then r.staff_id end
  from load.rewards r join public.brands b on b.id = r.brand_id order by r.at;
insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, reward_id, staff_id, created_at)
select l.user_id, l.brand_id, l.cafe_id, l.delta, l.reason, l.visit_id, l.reward_id, l.staff_id, l.at
  from (select user_id, brand_id, cafe_id, drinks as delta, 'visit' as reason, id as visit_id, null::uuid as reward_id, staff_id, at from load.counted
        union all
        select user_id, brand_id, cafe_id, -slots, 'card_full', visit_id, id, staff_id, at from load.rewards) l
 order by l.at, l.visit_id, l.reason desc;
insert into public.cards (user_id, brand_id, punches, slots, created_at, updated_at)
select v.user_id, v.brand_id, sum(v.drinks) % v.slots, case when sum(v.drinks) % v.slots > 0 then v.slots end, min(v.at), max(v.at)
  from load.counted v group by v.user_id, v.brand_id, v.slots;
insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id, created_at)
select v.user_id, s.id, 'Lahore', x.delta, x.source, x.source_id, v.cafe_id, v.id, v.at
  from load.counted v
  join public.seasons s on s.city = 'Lahore' and s.starts_at = load.month(v.at)
  cross join lateral (values
    ('visit', v.id::text, case when v.nth_today <= 2 then 10 * greatest(0, least(v.drinks, 3 - least(v.before_today, 3))) else 0 end),
    ('first_visit', v.id::text, case when v.nth_here = 1 then 40 else 0 end)) x(source, source_id, delta)
 where x.delta > 0 order by v.at, v.id;
insert into private.visit_results (visit_id, result)
select v.id, jsonb_build_object('status', 'recorded', 'repeat', false, 'visit_id', v.id, 'customer', jsonb_build_object('display_name', p.name),
         'drinks', v.drinks, 'punches_added', v.drinks, 'rewards_created', '[]'::jsonb, 'xp_added', 10,
         'xp', jsonb_build_object('drinks', 10, 'first_visit', 0),
         'card', jsonb_build_object('brand_id', v.brand_id, 'brand_name', 'A café', 'slots', v.slots, 'reward_text', v.slots || ' punches = 1 free drink',
                                    'punches', v.total % v.slots, 'rewards_ready', 0, 'rewards', '[]'::jsonb))
  from load.counted v join load.people p on p.id = v.user_id order by v.at, v.id;
-- "I'm at this café": 30 days of it, all over by now. The first of a day at a café with no card counts as a visit there.
insert into private.check_ins (user_id, id, cafe_id, created_at, ends_at, left_at, share, answer, counted)
select k.user_id, gen_random_uuid(), c.id, k.at, k.at + interval '2 hours', k.at + k.stay * interval '2 hours', k.n % 3 = 0, k.n % 2,
       not c.has_card and k.nth = 1 and k.at > now() - interval '29 days'
  from (select x.*, row_number() over (partition by x.user_id, x.cafe, (x.at at time zone 'Asia/Karachi')::date order by x.at) as nth
          from (select n, load.id('user', 1 + floor((:people - 200) * power(random(), 2))::int) as user_id, 1 + floor(random() * :map_cafes)::int as cafe,
                       now() - interval '3 hours' - random() * interval '31 days' as at, random() as stay from generate_series(1, :check_ins) n) x) k
  join public.cafes c on c.id = load.id('cafe', k.cafe);
insert into private.cafe_month_check_ins (cafe_id, month, check_ins)
select v.cafe_id, date_trunc('month', v.day)::date, count(*) from load.counted v group by 1, 2;
insert into private.cafe_day_visits (cafe_id, day, scanned, visits)
select x.cafe_id, private.lahore_date(x.created_at), x.scanned, count(*) from (
  select v.cafe_id, v.created_at, true as scanned from public.visits v where v.drinks > 0 and v.undone_at is null
  union all
  select k.cafe_id, k.created_at, false from private.check_ins k where k.counted) x
 where x.created_at > now() - interval '40 days' group by 1, 2, 3;
insert into public.flags (kind, cafe_id, user_id, staff_id, visit_id, detail, created_at)
select 'large_order', v.cafe_id, v.user_id, v.staff_id, v.id, jsonb_build_object('drinks', v.drinks), v.at from load.counted v where v.drinks > 10;

insert into public.reviews (cafe_id, user_id, visit_id, visited_at, stars, coffee, atmosphere, service, tags, body, created_at, edited_at)
select v.cafe_id, v.user_id, v.id, v.at, 2 + floor(random() * 4)::int, 2 + floor(random() * 4)::int, 2 + floor(random() * 4)::int,
       2 + floor(random() * 4)::int, (private.review_tags())[1:2], repeat('The flat white was good and nobody hurried us. ', 3), v.at, v.at
  from (select * from load.counted where nth_here = 1 order by random() limit :reviews) v;

insert into public.notifications (user_id, kind, title, body, target, source_key, created_at, read_at)
select l.user_id, l.kind, l.title, l.body, jsonb_build_object('screen', 'card', 'cafeId', l.cafe_id), l.key, l.at,
       case when random() < 0.6 then l.at + interval '1 hour' end
  from (select user_id, 'punches' as kind, drinks || ' punches added at a café' as title, slots - total % slots || ' more for your reward.' as body,
               cafe_id, 'visit:' || id as key, at from load.counted
        union all
        select user_id, 'reward_ready', 'Reward ready at a café', '1 free drink. Redeem at the counter.', cafe_id, 'reward:' || id, at from load.rewards) l
 where l.at > now() - interval '31 days' order by l.at;
insert into private.push_outbox (user_id, notification_id, kind, title, body, target, collapse, urgent, status, created_at, next_at, ends_at, sent_at)
select n.user_id, n.id, n.kind, n.title, n.body, n.target, 'n' || n.id, false, 'accepted', n.created_at, n.created_at, n.created_at + interval '1 hour', n.created_at
  from public.notifications n where n.created_at > now() - interval '3 days';

-- Friends, each pair with a chat. A few pairs write most of the messages.
create table load.friends as
select row_number() over () as n, a, b from (
  select distinct on (least(a, b), greatest(a, b)) least(a, b) as a, greatest(a, b) as b
    from (select load.id('user', 1 + floor(random() * (:people - 200))::int) as a, load.id('user', 1 + floor(random() * (:people - 200))::int) as b
            from generate_series(1, :friendships * 11 / 10)) p
   where a <> b limit :friendships) f
union
-- The crowd: eight friends each, on average, in their own thousand.
select :friendships + row_number() over (), a, b from (
  select distinct least(a.id, b.id) as a, greatest(a.id, b.id) as b
    from (select x.part * 1000 + 1 + floor(random() * 1000)::int as a, x.part * 1000 + 1 + floor(random() * 1000)::int as b
            from (select n % (:crowd / 1000) as part from generate_series(1, :crowd_friendships) n) x) p
    join (select id, row_number() over (order by n) as k from load.crowd) a on a.k = p.a
    join (select id, row_number() over (order by n) as k from load.crowd) b on b.k = p.b
   where p.a <> p.b) f;
delete from load.friends f using load.friends o where o.a = f.a and o.b = f.b and o.n < f.n;
insert into private.friends (person_a, person_b, created_at) select a, b, now() - interval '200 days' from load.friends;
insert into private.meeting_terms_acceptances (user_id, version, adult)
select u, private.meeting_terms_version(), true from load.friends f, unnest(array[f.a, f.b]) u on conflict do nothing;
create table load.messages as
select chat, row_number() over (partition by chat order by at) as seq, side, at
  from (select 1 + floor((:friendships + :crowd_friendships) * power(random(), 2))::int as chat, floor(random() * 2)::int as side, now() - power(random(), 1.5) * 200 * interval '1 day' as at
          from generate_series(1, :messages)) m
 where m.chat in (select n from load.friends);
insert into private.chats (id, kind, rev, created_at, active_at)
select load.id('chat', f.n), 'friends', coalesce(m.last, 0), now() - interval '200 days', coalesce(m.at, now() - interval '200 days')
  from load.friends f left join (select chat, max(seq) as last, max(at) as at from load.messages group by chat) m on m.chat = f.n;
insert into private.chat_members (id, chat_id, user_id, joined_at, delivered, read)
select load.id('member', f.n * 2 + side), load.id('chat', f.n), case side when 0 then f.a else f.b end, now() - interval '200 days',
       greatest(c.rev - side * 3, 0), greatest(c.rev - side * 3, 0)
  from load.friends f join private.chats c on c.id = load.id('chat', f.n), generate_series(0, 1) side;
insert into private.chat_messages (chat_id, member_id, client_id, seq, rev, text, created_at)
select load.id('chat', m.chat), load.id('member', m.chat * 2 + m.side), gen_random_uuid(), m.seq, m.seq,
       (array['On my way','See you at six?','That flat white was worth it','Running late, order for me','Ok'])[1 + m.seq % 5], m.at
  from load.messages m order by m.at;

-- Hangouts: 40 to come, the others over.
create table load.hangouts as
select n, 5 * (100 + n * 9) as starter, case when n <= 40 then now() + (0.1 + n / 4.0) * interval '1 day' else now() - (n - 39) * interval '1 day' end as at
  from generate_series(1, :hangouts) n;
insert into private.hangouts (id, starter_id, title, starts_at, people, women_only, area, city, created_at)
select load.id('hangout', h.n), load.id('user', h.starter), 'Coffee and a walk', h.at, 4, h.n % 8 = 0, 'Gulberg III', 'Lahore', h.at - interval '10 days'
  from load.hangouts h;
insert into private.hangout_places (hangout_id, cafe_id) select load.id('hangout', h.n), load.id('cafe', 1 + h.n % :cafes) from load.hangouts h;
insert into private.hangout_people (hangout_id, user_id, state, asked_at, accepted_at, ended_at)
select load.id('hangout', h.n), load.id('user', h.starter + k * 10), case when k < 3 then 'accepted' when h.n <= 40 then 'asked' else 'lapsed' end,
       h.at - interval '9 days', case when k < 3 then h.at - interval '8 days' end, case when k = 3 and h.n > 40 then h.at end
  from load.hangouts h, generate_series(1, 3) k;
insert into private.chats (id, kind, hangout_id, title, closes_at, active_at)
select load.id('group', h.n), 'group', load.id('hangout', h.n), 'Coffee and a walk', h.at + interval '24 hours', h.at - interval '8 days' from load.hangouts h where h.n < 60;
insert into private.chat_members (chat_id, user_id) select load.id('group', h.n), load.id('user', h.starter + k * 10) from load.hangouts h, generate_series(0, 2) k where h.n < 60;

-- 20 people who delete their account in the jobs scene. They are in no other scene.
create table load.leaving as select load.id('user', n * :people / 20 + 11) as id from generate_series(0, 19) n;

insert into public.challenges (id, season_id, kind, params, title, short_title, xp, starts_at, ends_at)
select load.id('challenge', k.n), s.id, k.kind, k.params, k.title || ' this month', k.title, 100, s.starts_at, s.ends_at
  from public.seasons s, (values (1, 'neighbourhoods', '{"goal": 5}'::jsonb, 'Visit cafés in 5 neighbourhoods'),
         (2, 'new_cafes', '{"goal": 3}', 'Try 3 new cafés'), (3, 'early', '{"goal": 6, "before_minutes": 600}', '6 coffees before 10')) k(n, kind, params, title)
 where s.starts_at = load.month(now());
commit;
vacuum analyze;

-- From here the server's own functions, with their triggers, telling nobody.
set commotion.tell_nobody = 'on';
do $$ begin
  perform private.update_challenges(u.user_id, 'Lahore', now()) from (select distinct user_id from load.counted where at >= load.month(now())) u;
end $$;
insert into public.season_totals (user_id, season_id, xp, reached_at)
select user_id, season_id, sum(delta), max(created_at) from public.xp_ledger group by 1, 2;
-- Last month stays open: closing it is one of the scenes.
select private.close_seasons(load.month(load.month(now()) - interval '1 day') + interval '1 hour');
select private.refresh_cafe_scores();
reset commotion.tell_nobody;
vacuum analyze;
select pg_size_pretty(pg_database_size(current_database())) as size;
