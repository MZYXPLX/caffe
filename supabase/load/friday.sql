-- Friday, 8 pm, as many times over as :times. 40 hangouts are on, five people in each, begun over the last hour and
-- writing in their group chat. Another 120 people are at a café; half of them let their friends see it.
begin;
set local session_replication_role = replica;
create temporary table h on commit drop as
select c.hangout as n, c.id as starter, 1 + (c.hangout * 7) % 300 as cafe, now() - (5 + (c.hangout % 40) * 1.4) * interval '1 minute' as at
  from load.crowd c where c.seat = 0 and c.part < :times;
insert into private.hangouts (id, starter_id, title, starts_at, ends_at, people, women_only, area, city, created_at)
select load.id('friday', h.n), h.starter, 'Coffee, the long table', h.at, h.at + interval '2 hours', 6, false, c.area, c.city, h.at
  from h join public.cafes c on c.id = load.id('cafe', h.cafe);
insert into private.hangout_places (hangout_id, cafe_id) select load.id('friday', h.n), load.id('cafe', h.cafe) from h;
insert into private.hangout_people (hangout_id, user_id, state, asked_at, accepted_at)
select load.id('friday', h.n), c.id, 'accepted', h.at + interval '1 minute', h.at + interval '2 minutes'
  from h join load.crowd c on c.hangout = h.n and c.seat > 0;
insert into private.chats (id, kind, hangout_id, title, closes_at, rev, active_at)
select load.id('friday-chat', h.n), 'group', load.id('friday', h.n), 'Coffee, the long table', h.at + interval '24 hours', 12, now() from h;
insert into private.chat_members (id, chat_id, user_id, joined_at, delivered, read)
select load.id('friday-member', h.n * 5 + c.seat), load.id('friday-chat', h.n), c.id, h.at, 12, 12 from h join load.crowd c on c.hangout = h.n;
insert into private.chat_messages (chat_id, member_id, client_id, seq, rev, text, created_at)
select load.id('friday-chat', h.n), load.id('friday-member', h.n * 5 + k % 5), gen_random_uuid(), k, k, 'By the window, two chairs left', h.at + k * interval '10 seconds'
  from h, generate_series(1, 12) k;
update private.check_ins k set left_at = least(now(), k.ends_at) where k.left_at is null;
insert into private.check_ins (user_id, id, cafe_id, created_at, ends_at, share, answer, counted)
select c.id, load.id('friday-at', c.n), load.id('cafe', h.cafe), h.at, h.at + interval '2 hours', c.seat <> 0, 1, false
  from h join load.crowd c on c.hangout = h.n
union all
select c.id, load.id('friday-at', c.n), load.id('cafe', 1 + (c.v * 11)::int % 300), now() - (c.v % 80) * interval '1 minute',
       now() - (c.v % 80) * interval '1 minute' + interval '2 hours', c.v % 2 = 0, 1, false
  from load.crowd c where c.v between 600 and 719 and c.part < :times;
commit;
analyze private.hangouts, private.hangout_people, private.check_ins, private.chats, private.chat_members, private.chat_messages;
