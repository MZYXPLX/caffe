-- Who the callers are, as one line of JSON for calls.js.
select json_build_object(
  -- 60 counters, each with 40 people who hold a card there. Nobody is at two.
  'counters', (select json_agg(json_build_object('token', 'load-' || c.n || '-1', 'people', c.people) order by c.n)
     from (select k.n, json_agg(json_build_array(k.user_id, k.device, k.secret, k.cafe_id)) as people
             from (select x.*, row_number() over (partition by x.n order by x.r) as place
                     from (select distinct on (d.user_id) c.n, c.id as cafe_id, d.user_id, d.id as device, encode(s.totp_secret, 'hex') as secret, random() as r
                             from public.cards k
                             join load.cafes c on c.brand_id = k.brand_id
                             join public.devices d on d.user_id = k.user_id
                             join private.device_secrets s on s.device_id = d.id
                            where k.user_id not in (select load.id('user', a.person) from load.answers a where a.event > 20000)
                              and k.user_id not in (select l.id from load.leaving l)
                            order by d.user_id, random()) x) k
            where k.place <= 40 group by k.n) c),
  -- 1,000 people who came in the last 30 days, as they are: two in five verified.
  'people', (select json_agg(json_build_array(u.user_id, d.id)) from (
     select user_id from (select distinct user_id from load.counted where at > now() - interval '30 days' and user_id not in (select l.id from load.leaving l)) x order by random() limit 1000) u
     join public.devices d on d.user_id = u.user_id),
  -- 100 pairs of friends who write a lot. Nobody is in two.
  'chats', (select json_agg(json_build_array(load.id('chat', f.n), f.a, f.b) order by f.n) from (
     select * from load.friends f where (select count(*) from load.friends o where f.a in (o.a, o.b) or f.b in (o.a, o.b)) = 1
      order by f.n limit 100) f),
  -- The two events of tonight, each with its two hosts. Places 1 to 40 are going, 41 to 48 wait, 49 to 58 have none.
  'tonight', (select json_agg(e.j order by e.event) from (
     select a.event, json_build_object('id', load.id('event', a.event), 'cafe', load.id('cafe', a.event - 20000), 'community', load.id('community', a.event - 20000),
              'hosts', (select json_agg(r.user_id order by r.user_id) from public.community_roles r where r.community_id = load.id('community', a.event - 20000)),
              'people', json_agg(json_build_array(u.id, load.id('device', a.person), encode(s.totp_secret, 'hex'), load.id('cafe', a.event - 20000)) order by a.k)) as j
       from load.answers a join public.users u on u.id = load.id('user', a.person)
       join private.device_secrets s on s.device_id = load.id('device', a.person)
      where a.event in (20001, 20002) group by a.event) e),
  -- The third, for the races: its two hosts, and the 40 who go.
  'door', json_build_array(json_build_object('id', load.id('event', 20003),
     'hosts', (select json_agg(r.user_id order by r.user_id) from public.community_roles r where r.community_id = load.id('community', 3)),
     'people', (select json_agg(load.id('user', a.person) order by a.k) from load.answers a where a.event = 20003 and a.k <= 40))),
  -- The crowd of Friday, by thousands: the first 200 of each sit in its 40 hangouts, five together, the starter first.
  'crowd', (select json_agg(t.people order by t.part) from (
     select c.part, json_agg(json_build_array(c.id, load.id('device', c.n), null, c.verified) order by c.v) as people from load.crowd c group by c.part) t),
  'hangouts', (select json_agg(load.id('friday', n) order by n) from generate_series(0, (select max(hangout) from load.crowd)) n),
  'group_chats', (select json_agg(load.id('friday-chat', n) order by n) from generate_series(0, (select max(hangout) from load.crowd)) n),
  'cafes', (select json_agg(c.id order by c.id) from public.cafes c where c.status = 'live'),
  'last_places', (select json_agg(e.j) from (
     select json_build_array(load.id('event', a.event), max(load.id('user', a.person)::text) filter (where a.k = 4),
                             max(load.id('user', a.person)::text) filter (where a.k = 5)) as j
       from load.answers a where a.event between 10001 and 10020 group by a.event) e),
  'requests', (select json_agg(json_build_array(load.id('event', a.event), load.id('user', a.person),
        (select r.user_id from public.community_roles r where r.community_id = e.community_id order by r.user_id limit 1),
        (select r.user_id from public.community_roles r where r.community_id = e.community_id order by r.user_id desc limit 1)))
       from load.answers a join load.events e on e.n = a.event where a.event between 10021 and 10030 and a.k = 11)
);
