-- The review database: everything the people at Apple and Google see (docs/PRODUCTION.md step 9).
-- Run the whole file in the SQL editor of the project commotion-review, never anywhere else. Run it
-- again to put everything back as it was, with fresh dates: before each submission, and every ten
-- days while a review is open. Everybody and every café in it is invented.
--
-- Before the first run, on that project only:
--   1. Every migration is on it (`npx supabase db push`), and `supabase/seed.sql` was NOT run.
--   2. insert into private.test_database default values;
--   3. Under Authentication, Users, "Add user", make the two accounts below, confirmed, with passwords
--      you keep. This file never holds a password.
--
-- It refuses a database that is not marked, that holds the sample world (real names, D105), or that
-- has any account it did not make except the two below.

-- Settings.
select set_config('review.reviewer', 'reviewer@example.com', false),  -- verified; the one in the notes
       set_config('review.second', 'second@example.com', false);      -- not verified

-- Acts as a person, so that the server's own functions apply their own rules.
create or replace function pg_temp.act_as(p_user uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims',
                    case when p_user is null then ''
                         else jsonb_build_object('sub', p_user, 'role', 'authenticated')::text end, true);
$$;

create or replace function pg_temp.id(p_key text)
returns uuid
language sql
as $$ select private.sample_uuid('review/' || p_key) $$;

-- An invented account: nobody can sign in to it.
create or replace function pg_temp.invented(p_id uuid)
returns void
language sql
as $$
  insert into auth.users (
    instance_id, id, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    phone_change, phone_change_token, email_change_token_current, reauthentication_token)
  values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated',
    now() - interval '100 days', now(), '{"provider": "invented", "providers": []}', '{}',
    '', '', '', '', '', '', '', '');
$$;

-- A Lahore time, so many days from today.
create or replace function pg_temp.at_day(p_days integer, p_time time)
returns timestamptz
language sql
as $$
  select ((now() at time zone 'Asia/Karachi')::date + p_days + p_time) at time zone 'Asia/Karachi'
$$;

-- A visit some days ago, or with 0 days a few minutes ago, always inside this month.
create or replace function pg_temp.visit(p_user uuid, p_cafe integer, p_drinks integer, p_days integer,
                                         p_minutes integer default 0)
returns void
language plpgsql
as $$
declare
  v_cafe public.cafes;
  v_brand public.brands;
  v_at timestamptz;
begin
  select c.* into v_cafe from public.cafes c where c.id = pg_temp.id('cafe/' || p_cafe);
  select b.* into v_brand from public.brands b where b.id = v_cafe.brand_id;
  if p_days = 0 then
    v_at := greatest(now() - make_interval(mins => p_minutes + 5),
      date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi');
  else
    v_at := pg_temp.at_day(-p_days, time '10:00') + make_interval(mins => p_minutes);
  end if;
  perform private.sample_visit(pg_temp.id(concat_ws('/', 'visit', p_user, p_cafe, p_days)), v_cafe, v_brand,
    pg_temp.id('barista/' || p_cafe), p_user, p_drinks, v_at);
end;
$$;

-- An organiser proposes, and the café accepts, a whole run at once. Answers the first event.
create or replace function pg_temp.event(
  p_organiser uuid, p_community text, p_cafe integer, p_title text, p_about text, p_starts timestamptz,
  p_capacity integer default 16, p_audience text default 'open', p_repeat text default 'none',
  p_approval boolean default false, p_walk_ins boolean default false
)
returns uuid
language plpgsql
as $$
declare
  v_cafe uuid := pg_temp.id('cafe/' || p_cafe);
  v_event uuid;
begin
  perform pg_temp.act_as(p_organiser);
  v_event := (public.propose_event(pg_temp.id('community/' || p_community), v_cafe, p_title, p_starts,
    p_starts + interval '2 hours', p_capacity, p_about, p_audience, p_repeat, '', p_approval, p_walk_ins)
    -> 'event_ids' ->> 0)::uuid;
  perform private.answer_event_request(v_event, v_cafe, pg_temp.id('owner/' || p_cafe), true, '');
  return v_event;
end;
$$;

create or replace function pg_temp.load_review()
returns void
language plpgsql
as $$
declare
  c_reviewer_email constant text := lower(current_setting('review.reviewer'));
  c_second_email constant text := lower(current_setting('review.second'));
  -- What the migrations fill in, and the mark itself. Everything else is emptied.
  c_keep constant text[] := array['app_terms', 'app_versions', 'blocked_words', 'meeting_terms', 'notice_kinds',
    'notice_switches', 'page_prompt_choices', 'push_words', 'review_terms', 'sign_in_settings', 'test_database',
    'verification_reasons'];
  c_names constant text[] := array['Hira Javed', 'Omar Farooq', 'Sana Malik', 'Zainab Qureshi', 'Bilal Ahmed',
    'Usman Tariq', 'Saad Khan', 'Rabia Anwar', 'Nida Shah', 'Mehwish Iqbal', 'Maryam Aslam', 'Maham Iqbal',
    'Daniyal Sheikh', 'Faraz Khan', 'Ahmed Raza', 'Mina Farooqi', 'Zara Malik', 'Hamza Tariq', 'Laiba Anwar',
    'Danish Rizvi', 'Ayesha Rana', 'Nadia Karim', 'Rehan Qadir', 'Hina Saleem'];
  c_women constant integer[] := array[1, 3, 4, 8, 9, 10, 11, 12, 16, 17, 19, 21, 22, 24];
  c_bodies constant text[] := array[
    'Quiet until about midday. Good place to work.',
    'Good pour-over and fair prices.',
    'Friendly at the counter and quick, even when busy.',
    'The flat white was very good. Seats fill up after six.',
    'Plug sockets by the windows and nobody rushes you.',
    'Coffee was fine but we waited a while on Saturday.',
    'Small and calm. I would come back.',
    'Lovely evening spot, the music is not too loud.',
    ''];
  v_reviewer uuid;
  v_second uuid;
  v_person uuid[] := '{}';
  v_tables text;
  v_id uuid;
  v_event uuid;
  v_code text;
  v_chat uuid;
  v_hangout uuid;
  v_season uuid;
  v_changes jsonb;
  r record;
  i integer;
  j integer;
  n integer;
begin
  -- 1. Refusals -------------------------------------------------------------------------------------
  perform private.sample_guard();
  if exists (select 1 from private.sample_rows) then
    raise exception 'this database holds the sample world; the review data belongs in its own project'
      using errcode = '42501';
  end if;
  if exists (select 1 from auth.users a
              where coalesce(a.raw_app_meta_data ->> 'provider', '') not in ('invented')
                and lower(coalesce(a.email, '')) not in (c_reviewer_email, c_second_email)
                and not coalesce(a.raw_app_meta_data ? 'stands_in', false)) then
    raise exception 'this database has accounts of other people; this is not the review project'
      using errcode = '42501';
  end if;
  select a.id into v_reviewer from auth.users a
   where lower(a.email) = c_reviewer_email and a.raw_app_meta_data ->> 'provider' = 'email';
  select a.id into v_second from auth.users a
   where lower(a.email) = c_second_email and a.raw_app_meta_data ->> 'provider' = 'email';
  if v_reviewer is null or v_second is null then
    raise exception 'add % and % under Authentication, Users, Add user, then run this again',
      c_reviewer_email, c_second_email using errcode = 'P0002';
  end if;

  -- 2. Empty ----------------------------------------------------------------------------------------
  select string_agg(format('%I.%I', t.schemaname, t.tablename), ', ') into v_tables
    from pg_catalog.pg_tables t
   where t.schemaname in ('public', 'private') and t.tablename <> all (c_keep);
  execute 'truncate table ' || v_tables || ' restart identity';
  delete from auth.users a where a.id <> v_reviewer and a.id <> v_second;
  -- The test login may be an organiser only while the data is written. Closed again at the end.
  update private.sign_in_settings set phone_codes = false, test_logins = 'staff';

  -- 3. Cafés: six in each of two neighbourhoods, open 8 am to 2 am ----------------------------------
  for r in
    select * from (values
      (1, 'Grove Coffee', 'Gulberg III', 31.5117, 74.3436, 'cottage', 'bottle', 8),
      (2, 'Juniper', 'Gulberg III', 31.5142, 74.3489, 'gardenCafe', 'olive', 6),
      (3, 'Lantern', 'Gulberg III', 31.5095, 74.3512, 'kiosk', 'mustard', 8),
      (4, 'Nightjar', 'Gulberg III', 31.5160, 74.3405, 'roofTerrace', 'denim', 10),
      (5, 'Ferrow', 'Gulberg III', 31.5071, 74.3461, 'cornerShop', 'brick', 8),
      (6, 'Fernhouse', 'Gulberg III', 31.5183, 74.3527, 'pavementCafe', 'cream', 6),
      (7, 'Oakline', 'DHA Phase 5', 31.4627, 74.4071, 'cornerShop', 'denim', 10),
      (8, 'Sable', 'DHA Phase 5', 31.4651, 74.4109, 'roundCafe', 'brick', 8),
      (9, 'Saltbox', 'DHA Phase 5', 31.4598, 74.4032, 'coffeeVan', 'mustard', 6),
      (10, 'Tiller', 'DHA Phase 5', 31.4672, 74.4058, 'kiosk', 'bottle', 8),
      (11, 'Marigold', 'DHA Phase 5', 31.4610, 74.4134, 'pavementCafe', 'olive', 9),
      (12, 'Roastery', 'DHA Phase 5', 31.4575, 74.4090, 'roofTerrace', 'cream', 8)
    ) c(n, name, area, lat, lon, building, paint, slots)
  loop
    insert into public.brands (id, name, card_slots, reward_text, created_at)
    values (pg_temp.id('brand/' || r.n), r.name, r.slots, r.slots || ' punches = 1 free drink',
            now() - interval '120 days');
    insert into public.cafes (id, brand_id, name, location, area, city, address, hours, status, building, paint,
                              description, created_at)
    values (pg_temp.id('cafe/' || r.n), pg_temp.id('brand/' || r.n), r.name,
            extensions.st_point(r.lon, r.lat, 4326)::extensions.geography, r.area, 'Lahore',
            'Example address, ' || r.area,
            (select jsonb_object_agg(d, '[["08:00", "02:00"]]'::jsonb)
               from unnest(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) d),
            'live', r.building::public.cafe_building, r.paint::public.cafe_paint,
            'An invented café, here so that you can try the app.', now() - interval '120 days');
    -- An owner always has an account. Each café's is one of its own, apart from the customers below.
    perform pg_temp.invented(pg_temp.id('owner-account/' || r.n));
    update public.users set display_name = 'Kamran Ali' where id = pg_temp.id('owner-account/' || r.n);
    insert into public.cafe_staff (id, cafe_id, user_id, display_name, role, created_at)
    values (pg_temp.id('owner/' || r.n), pg_temp.id('cafe/' || r.n), pg_temp.id('owner-account/' || r.n),
            'Kamran Ali', 'owner', now() - interval '120 days'),
           (pg_temp.id('barista/' || r.n), pg_temp.id('cafe/' || r.n), null,
            'Iqra Nasir', 'barista', now() - interval '120 days');
  end loop;

  -- 4. People ---------------------------------------------------------------------------------------
  for i in 1 .. cardinality(c_names) loop
    v_id := pg_temp.id('person/' || i);
    perform pg_temp.invented(v_id);
    v_person := v_person || v_id;
  end loop;
  insert into public.users (id) values (v_reviewer), (v_second) on conflict (id) do nothing;
  for i in 1 .. cardinality(c_names) + 2 loop
    v_id := case i when cardinality(c_names) + 1 then v_reviewer
                   when cardinality(c_names) + 2 then v_second else v_person[i] end;
    perform pg_temp.act_as(v_id);
    perform public.finish_sign_up(private.app_terms_version(), true,
      case i when cardinality(c_names) + 1 then 'Sam Reviewer'
             when cardinality(c_names) + 2 then 'Robin Reviewer' else c_names[i] end);
  end loop;
  for i in 1 .. cardinality(v_person) loop
    perform private.sample_set_verification(v_person[i], 'approved', i = any (c_women));
    perform pg_temp.act_as(v_person[i]);
    perform public.accept_meeting_terms(private.meeting_terms_version(), true);
    perform public.accept_review_terms(private.review_terms_version());
  end loop;
  perform private.sample_set_verification(v_reviewer, 'approved', false);
  perform pg_temp.act_as(v_reviewer);
  perform public.accept_meeting_terms(private.meeting_terms_version(), true);

  -- 5. Visits, then reviews resting on them. Nine cafés are ranked, three show "New" ----------------
  for n in 1 .. 12 loop
    for j in 0 .. case when n <= 9 then 5 else 1 end loop
      i := ((n - 1) * 5 + j) % cardinality(v_person) + 1;
      perform pg_temp.visit(v_person[i], n, 1 + (n + j) % 2, (n * 3 + j * 4) % 27 + 2, i * 7 + n * 3);
    end loop;
  end loop;
  for i in 1 .. cardinality(v_person) loop
    perform pg_temp.visit(v_person[i], i % 12 + 1, 1 + i % 3, 0, i * 4);
  end loop;
  -- The reviewer: Grove 6 of 8, Juniper a reward and 1 of 6, and two more cafés.
  perform pg_temp.visit(v_reviewer, 1, 2, 16, 60);
  perform pg_temp.visit(v_reviewer, 1, 2, 9, 90);
  perform pg_temp.visit(v_reviewer, 1, 2, 2, 30);
  perform pg_temp.visit(v_reviewer, 2, 3, 20, 45);
  perform pg_temp.visit(v_reviewer, 2, 2, 12, 120);
  perform pg_temp.visit(v_reviewer, 2, 2, 5, 200);
  perform pg_temp.visit(v_reviewer, 7, 2, 24, 75);
  perform pg_temp.visit(v_reviewer, 3, 1, 0, 40);
  perform pg_temp.visit(v_second, 1, 2, 3, 80);

  for n in 1 .. 12 loop
    for j in 0 .. case when n <= 9 then 5 else 1 end loop
      i := ((n - 1) * 5 + j) % cardinality(v_person) + 1;
      perform pg_temp.act_as(v_person[i]);
      perform public.post_review(pg_temp.id('cafe/' || n), 5 - (n + j * j) % 3, 5 - (n + j) % 2, 4, 5 - j % 2,
        case (n + j) % 4 when 0 then array['Quiet'] when 1 then array['Friendly staff']
                         when 2 then array['Good value'] else array[]::text[] end,
        c_bodies[(n * 2 + j) % cardinality(c_bodies) + 1]);
    end loop;
  end loop;
  -- Written on the day of the visit, not all at once.
  update public.reviews x
     set created_at = least(x.visited_at + interval '1 hour', now()),
         edited_at = least(x.visited_at + interval '1 hour', now());
  insert into public.review_replies (review_id, body, replied_by)
  select x.id, 'Thank you for coming. We have added a second person on Saturdays.', v_person[1]
    from public.reviews x where x.cafe_id = pg_temp.id('cafe/1') order by x.created_at, x.id limit 1;

  -- 6. This month's challenges, and next month's ----------------------------------------------------
  for i in 0 .. 1 loop
    v_season := private.season_for('Lahore', now() + make_interval(months => i));
    insert into public.challenges (id, season_id, kind, params, title, short_title, xp, starts_at, ends_at)
    select pg_temp.id('challenge/' || v_season || '/' || v.k), s.id, v.kind, v.params::jsonb, v.title, v.title,
           v.xp, s.starts_at, s.ends_at
      from public.seasons s
      cross join (values
        (1, 'neighbourhoods', '{"goal": 2}', 'Visit cafés in 2 neighbourhoods this month', 30),
        (2, 'new_cafes', '{"goal": 8}', 'Try 8 partner cafés you have not visited', 150),
        (3, 'early', '{"goal": 4, "before_minutes": 720}', 'Check in before noon 4 times', 80)
      ) v(k, kind, params, title, xp)
     where s.id = v_season;
  end loop;
  v_season := private.season_for('Lahore', now());
  for r in select distinct v.user_id from public.visits v order by 1 loop
    v_changes := private.update_challenges(r.user_id, 'Lahore', now());
    if v_changes <> '[]'::jsonb then
      insert into public.season_totals (user_id, season_id, xp, reached_at)
      select r.user_id, v_season, sum((c.c ->> 'xp')::integer), now() from jsonb_array_elements(v_changes) c(c)
      on conflict (user_id, season_id) do update
        set xp = public.season_totals.xp + excluded.xp,
            reached_at = greatest(public.season_totals.reached_at, excluded.reached_at);
    end if;
  end loop;

  update public.season_totals t
     set reached_at = (select max(x.created_at) from public.xp_ledger x
                        where x.user_id = t.user_id and x.season_id = t.season_id);

  -- 7. Communities: one to join, one the reviewer runs, one with a price and a women-only event -----
  insert into public.communities (id, name, slug, kind, tag, area, often, about, created_at) values
    (pg_temp.id('community/books'), 'Dog Ear Readers', 'dog-ear-readers', 'Book circle', 'Books', 'Gulberg III',
     'Every week', 'We read one short book at a time and talk about it over coffee.', now() - interval '90 days'),
    (pg_temp.id('community/games'), 'Tuesday Boards', 'tuesday-boards', 'Game nights', 'Games', 'Gulberg III',
     'Every week', 'Board games on a long table. Beginners are welcome.', now() - interval '90 days'),
    (pg_temp.id('community/run'), 'Night Shift Runners', 'night-shift-runners', 'Run crew', 'Running', 'DHA Phase 5',
     'Every week', 'An easy run after dark, then coffee.', now() - interval '90 days');
  -- A second person runs the reviewer's community, so that the account can still be deleted.
  insert into public.community_roles (community_id, user_id, role, display_name) values
    (pg_temp.id('community/books'), v_person[17], 'organiser', c_names[17]),
    (pg_temp.id('community/books'), v_person[2], 'co-host', c_names[2]),
    (pg_temp.id('community/games'), v_reviewer, 'organiser', 'Sam Reviewer'),
    (pg_temp.id('community/games'), v_person[1], 'co-host', c_names[1]),
    (pg_temp.id('community/run'), v_person[16], 'organiser', c_names[16]);
  insert into public.community_members (community_id, user_id)
  select pg_temp.id('community/' || m.k), v_person[m.i]
    from (values ('books', 17), ('books', 2), ('books', 3), ('books', 4), ('books', 5), ('books', 9),
                 ('games', 1), ('games', 6), ('games', 7), ('games', 8), ('games', 13),
                 ('run', 16), ('run', 10), ('run', 11), ('run', 14), ('run', 15), ('run', 18)) m(k, i);
  insert into public.community_members (community_id, user_id) values (pg_temp.id('community/games'), v_reviewer);
  perform pg_temp.act_as(v_person[17]);
  perform public.post_announcement(pg_temp.id('community/books'),
    'This month we are reading short stories. Bring one you like.');

  -- 8. Events: one every evening for four weeks, two tonight, and the special ones ------------------
  for r in
    select * from (values
      (1, 'books', 17, 2, 'Reading hour', 'Bring the book you are on. We read, then talk.'),
      (2, 'games', 0, 1, 'Cards and coffee', 'Short card games. Come alone or with a friend.'),
      (3, 'run', 16, 7, 'Easy five', 'Five easy kilometres, then coffee.'),
      (4, 'books', 17, 5, 'Writing table', 'An hour of quiet writing.'),
      (5, 'games', 0, 3, 'Chess evening', 'All levels. Boards are on the table.'),
      (6, 'run', 16, 8, 'Recovery walk', 'A slow walk and a long chat.'),
      (7, 'books', 17, 4, 'Poems read aloud', 'Read one, or just listen.')
    ) e(days, community, host, cafe, title, about)
  loop
    v_event := pg_temp.event(case r.host when 0 then v_reviewer else v_person[r.host] end, r.community, r.cafe,
      r.title, r.about, pg_temp.at_day(r.days, time '19:00'), p_repeat => 'weekly', p_walk_ins => true);
    for j in 0 .. 2 loop
      perform pg_temp.act_as(v_person[case r.community when 'books' then 3 when 'games' then 6 else 10 end + j]);
      perform public.rsvp_going(v_event);
    end loop;
  end loop;
  -- Tonight. Late in the evening it starts at the next full hour.
  v_event := pg_temp.event(v_person[17], 'books', 2, 'Tonight at the long table', 'A short story and a coffee.',
    greatest(pg_temp.at_day(0, time '20:00'), date_trunc('hour', now()) + interval '1 hour'), p_walk_ins => true);
  for j in 3 .. 5 loop
    perform pg_temp.act_as(v_person[j]);
    perform public.rsvp_going(v_event);
  end loop;
  v_event := pg_temp.event(v_reviewer, 'games', 1, 'Open table', 'Pick a game from the shelf.',
    greatest(pg_temp.at_day(0, time '20:00'), date_trunc('hour', now()) + interval '1 hour'), p_walk_ins => true);
  perform pg_temp.act_as(v_person[6]);
  perform public.rsvp_going(v_event);
  -- Full, with a waitlist.
  v_event := pg_temp.event(v_person[17], 'books', 1, 'Short stories, small table', 'Four places only.',
    pg_temp.at_day(3, time '16:00'), p_capacity => 4);
  for j in 2 .. 7 loop
    perform pg_temp.act_as(v_person[j]);
    perform public.rsvp_going(v_event);
  end loop;
  -- Needs the organiser's answer, and the organiser is the reviewer.
  v_event := pg_temp.event(v_reviewer, 'games', 4, 'Strategy night', 'A longer game. Ask to join.',
    pg_temp.at_day(6, time '16:00'), p_capacity => 8, p_approval => true);
  perform pg_temp.act_as(v_person[13]);
  perform public.rsvp_going(v_event);
  -- For women only: the reviewer does not see it.
  v_event := pg_temp.event(v_person[16], 'run', 8, 'Women''s evening run', 'An easy pace.',
    pg_temp.at_day(5, time '16:00'), p_audience => 'women');
  perform pg_temp.act_as(v_person[10]);
  perform public.rsvp_going(v_event);
  -- With a price. The account number is made up.
  insert into private.paid_organiser_changes (user_id, allowed, note) values (v_person[16], true, 'Review data');
  v_event := pg_temp.event(v_person[16], 'run', 7, 'Long run and breakfast', 'Breakfast is in the price.',
    pg_temp.at_day(9, time '09:00'), p_capacity => 20);
  perform pg_temp.act_as(v_person[16]);
  perform public.set_event_price(v_event, 500, 'until_24h', 'Money back up to a day before.', 'jazzcash',
    'Example Name', '03000000000');
  perform pg_temp.event(v_person[17], 'books', 3, 'Monthly book swap', 'Bring one, take one.',
    pg_temp.at_day(10, time '16:00'), p_repeat => 'monthly');

  -- 9. A friend and a chat --------------------------------------------------------------------------
  perform pg_temp.act_as(v_person[3]);
  v_code := public.my_friend_code() ->> 'code';
  perform pg_temp.act_as(v_reviewer);
  perform public.add_friend(v_code);
  v_chat := (public.friend_chat(v_person[3]) ->> 'id')::uuid;
  for r in
    select * from (values
      (1, true, 'Are you going to the book table tonight?'),
      (2, false, 'I think so. What are we reading?'),
      (3, true, 'Short stories. Bring any one you like.'),
      (4, false, 'Good. I will see you at Juniper.'),
      (5, true, 'Great, I will save you a seat.')
    ) m(k, theirs, body)
    order by m.k
  loop
    perform pg_temp.act_as(case when r.theirs then v_person[3] else v_reviewer end);
    perform public.send_chat_message(v_chat, pg_temp.id('message/friend/' || r.k), r.body);
  end loop;

  -- 10. Hangouts: one to ask for, the reviewer's own with two requests, one they are in -------------
  perform pg_temp.act_as(v_person[4]);
  perform public.start_hangout('Coffee on a slow afternoon', pg_temp.at_day(12, time '17:00'), 4,
    p_cafe_id => pg_temp.id('cafe/3'));
  perform pg_temp.act_as(v_reviewer);
  v_hangout := (public.start_hangout('Board games and coffee', pg_temp.at_day(13, time '17:00'), 3,
    p_cafe_id => pg_temp.id('cafe/1')) ->> 'id')::uuid;
  foreach i in array array[6, 9] loop
    perform pg_temp.act_as(v_person[i]);
    perform public.ask_hangout(v_hangout);
  end loop;
  perform pg_temp.act_as(v_person[8]);
  v_hangout := (public.start_hangout('Morning walk, then coffee', pg_temp.at_day(11, time '10:00'), 4,
    p_cafe_id => pg_temp.id('cafe/7')) ->> 'id')::uuid;
  perform pg_temp.act_as(v_reviewer);
  perform public.ask_hangout(v_hangout);
  perform pg_temp.act_as(v_person[8]);
  perform public.answer_hangout_request(v_hangout, v_reviewer, true);
  v_chat := private.hangout_chat(v_hangout);
  perform public.send_chat_message(v_chat, pg_temp.id('message/walk/1'), 'We meet at the door at ten.');
  perform pg_temp.act_as(v_reviewer);
  perform public.send_chat_message(v_chat, pg_temp.id('message/walk/2'), 'See you there.');
  perform pg_temp.act_as(null);

  -- 11. Printed cards, switched on -------------------------------------------------------------------
  -- A reviewer has no barista. These cards are used like a real one, with the camera, but work for 60
  -- days: a real card works only on the day it is switched on (D131). The codes are fixed, so the
  -- pictures in the review notes stay good from one run to the next.
  for r in
    select * from (values (1, 1, 1, 2), (2, 1, 2, 1), (3, 3, 1, 1), (4, 2, 1, 1), (5, 5, 1, 1), (6, 8, 1, 1))
      c(k, cafe, number, drinks)
  loop
    insert into private.card_batches (id, cafe_id) values (pg_temp.id('batch/' || r.cafe), pg_temp.id('cafe/' || r.cafe))
    on conflict (id) do nothing;
    insert into private.one_time_cards (batch_id, cafe_id, number, code_hash, drinks, staff_id, switched_on_at,
                                        works_until)
    values (pg_temp.id('batch/' || r.cafe), pg_temp.id('cafe/' || r.cafe), r.number,
            private.secret_digest(md5('commotion review card ' || r.k)), r.drinks,
            pg_temp.id('barista/' || r.cafe), now(), now() + interval '60 days');
  end loop;

  -- 12. No pushes to nobody, no flags for a team that is not there, and the door closed -------------
  truncate private.push_outbox, public.flags;
  update private.sign_in_settings set test_logins = 'customer';
end;
$$;

select pg_temp.load_review();

-- The six printed cards: make each link into a QR picture for the review notes, once.
select c.name as cafe, case when k.k = 1 then 2 else 1 end as drinks,
       'https://thecommotion.app/c/' || md5('commotion review card ' || k.k) as link
  from (values (1, 1), (2, 1), (3, 3), (4, 2), (5, 5), (6, 8)) k(k, cafe)
  join public.cafes c on c.id = pg_temp.id('cafe/' || k.cafe)
 order by k.k;
