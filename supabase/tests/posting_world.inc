-- The world of the tests about posting and moving events (250 to 253), each in its own transaction. Names are invented.
-- A database made with supabase/seed.sql, as on GitHub, has an event of its own: out of the way, so that every count here is of
-- what follows.
delete from public.events;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('25f00000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.n(p uuid) returns text language sql immutable as $$ select ltrim(right(p::text, 4), '0') $$;
-- As person n in the app; 0 is signed out. What it answers, or "code word" of the refusal.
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
  perform set_config('request.jwt.claims', '', true);
  return r;
end $$;
-- Day d from today at hour h, in Lahore.
create function pg_temp.t(d integer, h numeric) returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Karachi') + d * interval '1 day' + h * interval '1 hour') at time zone 'Asia/Karachi'
$$;

-- 1 and 2 (a co-host) run community 1, 3 runs community 2. 4 and 5 are members of community 1, 6 follows it, 7 is a member who
-- is not verified. 8 to 12 are people who go. 20 owns café 1, 21 will own café 2, 22 owns café 5. 30 is the team.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300250' || lpad(n::text, 4, '0') from generate_series(1, 30) n;
update public.users set display_name = 'Person' || pg_temp.n(id) || ' Example' where id::text like '25f00000%';
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, woman, decided_at)
select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', false, 5, now(), false, now() from generate_series(1, 30) n where n <> 7;
insert into public.admins (user_id) values (pg_temp.uid(30));

-- 1 and 5 have a card, 2 to 4 have none, and 6 is not on the map yet. Hours: 2 has none, 3 was saved with seven empty days,
-- and those of 4 and 5 are known.
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(101), 'Posting Brand', 6, 'One free drink');
insert into public.cafes (id, has_card, brand_id, name, location, area, city, address, status, hours)
select pg_temp.uid(200 + c.n), c.n in (1, 5), case when c.n in (1, 5) then pg_temp.uid(101) end, c.name,
       extensions.st_point(41, 41 + c.n * 0.001, 4326)::extensions.geography, 'Post Area', 'Postville', 'Shop ' || c.n || ', Secret Street',
       case c.n when 6 then 'draft' else 'live' end::public.cafe_status,
       case c.n when 3 then (select jsonb_object_agg(d, '[]'::jsonb) from unnest(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) d)
                when 4 then (select jsonb_object_agg(d, '[["09:00", "17:00"]]'::jsonb) from unnest(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) d)
                when 5 then (select jsonb_object_agg(d, '[["09:00", "23:00"]]'::jsonb) from unnest(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) d)
                else '{}' end
  from (values (1, 'Copper Pot'), (2, 'Paper Lantern'), (3, 'Fern Shed'), (4, 'Early Bench'), (5, 'Second Pot'), (6, 'Hidden Door')) c(n, name);
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values
  (pg_temp.uid(301), pg_temp.uid(201), 'Owner of the Pot', 'owner', pg_temp.uid(20)),
  (pg_temp.uid(305), pg_temp.uid(205), 'Owner of the Second', 'owner', pg_temp.uid(22));

insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.uid(401), 'Margin Example', 'margin-example', 'Book circle', 'Books', 'Post Area', 'Every Thursday'),
  (pg_temp.uid(402), 'Running Example', 'running-example', 'Run crew', 'Running', 'Post Area', 'Every Sunday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.uid(401), pg_temp.uid(1), 'organiser', 'Host One'), (pg_temp.uid(401), pg_temp.uid(2), 'co-host', 'Host Two'),
  (pg_temp.uid(402), pg_temp.uid(3), 'organiser', 'Host Three');
insert into public.community_members (community_id, user_id) select pg_temp.uid(401), pg_temp.uid(n) from unnest(array[1, 4, 5, 7]) n;
insert into public.community_followers (community_id, user_id) values (pg_temp.uid(401), pg_temp.uid(6));
insert into public.devices (id, user_id, platform, push_token, created_at)
select pg_temp.uid(500 + n), pg_temp.uid(n), 'ios', 'ExponentPushToken[p' || n || ']', now() - interval '1 hour' from generate_series(1, 30) n;
delete from public.notifications;
delete from private.push_outbox;

-- Host n posts from form f, at café c on day d at hour h, for two hours. What a test says more goes in p_more.
create function pg_temp.post(n integer, f integer, c integer, title text, d integer, h numeric, p_more text default '', com integer default 1) returns text
language sql as $$
  select pg_temp.act(n, format('select public.post_event(%L, %L, %L, %L, %L, %L, 10%s)', pg_temp.uid(5000 + f), pg_temp.uid(400 + com),
    pg_temp.uid(200 + c), title, pg_temp.t(d, h), pg_temp.t(d, h + 2), case when p_more <> '' then ', ' || p_more else '' end))
$$;
-- "live", or how long the café has, or the refusal.
create function pg_temp.short(r text) returns text language sql stable as $$
  select case when r not like '{%' then r when (r::jsonb ->> 'live')::boolean and r::jsonb -> 'answer_by' = 'null' then 'live'
              when not (r::jsonb ->> 'live')::boolean then 'asked, ' || round(extract(epoch from (r::jsonb ->> 'answer_by')::timestamptz - now()) / 3600) || ' hours' else 'odd: ' || r end
$$;
create function pg_temp.e(f integer) returns uuid language sql immutable as $$ select pg_temp.uid(5000 + f) $$;
-- Host n changes what form f made.
create function pg_temp.change(n integer, f integer, what text) returns text language sql as $$
  select pg_temp.act(n, format('select public.change_event(%L, %s)', pg_temp.e(f), what))
$$;
create function pg_temp.at_cafe(c integer) returns text language sql immutable as $$ select format('p_cafe_id => %L', pg_temp.uid(200 + c)) $$;
create function pg_temp.at_time(d integer, h numeric) returns text language sql stable as $$
  select format('p_starts_at => %L, p_ends_at => %L', pg_temp.t(d, h), pg_temp.t(d, h + 2))
$$;
create function pg_temp.changed(r text) returns text language sql stable as $$
  select case when r not like '{%' then r when (r::jsonb ->> 'requested')::boolean then 'asked' when r::jsonb -> 'answer_by' = 'null' then 'done' else 'odd: ' || r end
$$;
-- "confirmed, posted at 2 on 3 18:00": how an event stands, and whether its café was asked.
create function pg_temp.how(p uuid) returns text language sql as $$
  select format('%s, %s at %s on %s %s', private.event_state(e), case when e.asked then 'asked' else 'posted' end, right(e.cafe_id::text, 1),
                (e.starts_at at time zone 'Asia/Karachi')::date - (now() at time zone 'Asia/Karachi')::date,
                to_char(e.starts_at at time zone 'Asia/Karachi', 'HH24:MI'))
    from public.events e where e.id = p
$$;
create function pg_temp.requests(p uuid) returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', q.kind, right(q.cafe_id::text, 1), q.status), ', ' order by q.id), 'none') from public.event_requests q where q.event_id = p
$$;
-- What host n reads of it in their list.
create function pg_temp.listed(n integer, p uuid, variadic keys text[]) returns text language sql as $$
  select string_agg(coalesce(x.item ->> k, 'null'), ' | ' order by k.o)
    from jsonb_array_elements(pg_temp.act(n, format('select public.organiser_events(%L)', pg_temp.uid(401)))::jsonb) x(item),
         unnest(keys) with ordinality k(k, o)
   where x.item ->> 'id' = p::text
$$;
-- "4: title / body, ..." of the notices whose key starts so, by person; then the pushes; then neither is there any more.
create function pg_temp.told(k text, clear boolean default false) returns text language plpgsql as $$
declare
  r text;
begin
  select string_agg(pg_temp.n(x.user_id) || ': ' || x.title || ' / ' || x.body, ' + ' order by x.user_id, x.id) into r
    from public.notifications x where split_part(x.source_key, ':', 1) = k;
  if clear then
    delete from public.notifications;
    delete from private.push_outbox;
  end if;
  return coalesce(r, 'nobody');
end $$;
create function pg_temp.who(k text) returns text language sql as $$
  select coalesce(string_agg(pg_temp.n(x.user_id), ' ' order by x.user_id, x.id), 'nobody') from public.notifications x where split_part(x.source_key, ':', 1) = k
$$;
create function pg_temp.pushed(n integer, k text) returns text language sql as $$
  select string_agg(o.title || ' / ' || o.body, ' + ' order by o.id) from private.push_outbox o join public.notifications x on x.id = o.notification_id
   where x.user_id = pg_temp.uid(n) and split_part(x.source_key, ':', 1) = k
$$;
create function pg_temp.quiet() returns void language sql as $$ delete from public.notifications; delete from private.push_outbox $$;
create function pg_temp.go(p uuid, variadic people integer[]) returns text language sql as $$
  select string_agg(coalesce(r::jsonb ->> 'status', r), ' ' order by o)
    from (select o, pg_temp.act(n, format('select public.rsvp_going(%L)', p)) r from unnest(people) with ordinality x(n, o)) x
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;
