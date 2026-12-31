-- The private list of refused words, wherever a person writes what strangers read: names, reviews, replies,
-- communities, announcements, events and what a paid event says. Names and texts are invented, and the only
-- word on the list is the stand-in of the repository.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('16000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '1600000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- One value as person n, or "code word" of the refusal; -1 is the server.
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare v text; v_role text := case n when -1 then 'service_role' else 'authenticated' end;
begin
  perform set_config('request.jwt.claims', (jsonb_build_object('role', v_role)
    || case when n > 0 then jsonb_build_object('sub', pg_temp.uid(n)) else '{}' end)::text, true);
  perform set_config('role', v_role, true);
  begin
    execute q into v;
  exception when others then
    get stacked diagnostics v = pg_exception_detail;
    v := sqlstate || ' ' || coalesce(nullif(v, ''), sqlerrm);
  end;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return v;
end $$;

-- The list ------------------------------------------------------------------------------------------------
select results_eq($$ select word from private.blocked_words $$, array['blockedwordexample'], 'only the stand-in is in the repository');
select is(private.has_blocked_word(t), got, 'the list and ' || coalesce('"' || t || '"', 'no text'))
  from (values ('blockedwordexample', true), ('BlockedWordExample', true), ('Such a (blockedwordexample), really', true),
               (E'Two lines\nblockedwordexample', true), ('blockedwordexample''s', true),
               ('blockedwordexamples', false), ('unblockedwordexample', false), ('blockedwordexampleabad', false),
               ('blocked word example', false), ('', false), (null, false)) x(t, got);

-- Ordinary names, cafés and Urdu in Latin letters. Alone, and grown together with the word, they pass; with the
-- word beside them they do not.
create table pg_temp.ordinary (t text);
insert into pg_temp.ordinary values
  ('Abdullah'), ('Bismah Example'), ('Hamza Example Butt'), ('Dost Muhammad Example'), ('Zarmina D''Example'), ('Assad'), ('Fakhar'),
  ('Shahid-ur-Rehman'), ('Syeda Fizza Example'), ('Kashif'), ('Nashit'), ('Ghazanfar'), ('Mushtaq'), ('Zill-e-Huma'), ('Butool'),
  ('Lantern Coffee House'), ('Quince Café'), ('Dhoop Chaon'), ('Karak Kona'), ('Khoya Khoya Chai'), ('Cocktail of Teas'), ('Bramble & Bun'),
  ('Gulberg III'), ('Mozang'), ('Ichhra'), ('Shadman'), ('Garhi Shahu'), ('Bhati Gate'),
  ('Bohat acha mahol, chai lajawab'), ('Yaar, doodh patti zabardast'), ('Dil khush ho gaya'), ('Kitabon ki mehfil'),
  ('Shaam ki sair'), ('Suno, kal milte hain'), ('Gup shup aur ghazal'), ('Classic assessment of the grapes'), ('چائے اور کتاب');
select is((select string_agg(t, ', ') from pg_temp.ordinary where private.has_blocked_word(t)), null, 'ordinary names and words pass');
select is((select string_agg(t, ', ') from pg_temp.ordinary where private.has_blocked_word('blockedwordexample' || t)), null, 'also when the word is the start of a longer one');
select is((select string_agg(t, ', ') from pg_temp.ordinary where private.has_blocked_word(t || 'blockedwordexample')), null, 'or its end');
select is((select string_agg(t, ', ') from pg_temp.ordinary where not private.has_blocked_word(t || ' blockedwordexample')), null, 'the word beside them does not');
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot call ' || f)
  from unnest(array['anon', 'authenticated']) r, unnest(array['private.has_blocked_word(text)', 'private.check_words(text)', 'private.check_own_name()']) f;

-- Fixtures: 1 and 5 are customers, 2 organises community 1, 3 owns café 1, 4 goes to a paid event, 9 is on the
-- team, 11 to 15 have just signed in.
insert into auth.users (id, phone) select pg_temp.uid(n), '923001600' || lpad(n::text, 3, '0') from generate_series(1, 9) n;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select pg_temp.uid(n), n || 'at160@example.test', jsonb_build_object('provider', p), d::jsonb from (values
  (11, 'google', '{"full_name": "Blockedwordexample Person"}'), (12, 'apple', '{}'),
  (13, 'google', '{"full_name": "Blockedwordexample Person", "name": "Zara M"}'), (14, 'apple', '{}'),
  (15, 'google', '{"full_name": "Blockedwordexampleabad Person"}')) x(n, p, d);
update public.users set display_name = 'Person' || right(id::text, 2) || ' Example' where id in (select pg_temp.uid(n) from generate_series(1, 9) n);
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', false, 8, now(), now(), false from generate_series(1, 5) n;
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b', 1), 'Lantern Roasters', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, status, hours)
values (true, pg_temp.id('c', 1), pg_temp.id('b', 1), 'Lantern Coffee House', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Gulberg III', 'live', '{}');
insert into public.cafe_staff (id, cafe_id, display_name, role, user_id) values (pg_temp.id('f', 1), pg_temp.id('c', 1), 'Omar', 'owner', pg_temp.uid(3));
insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window) values (pg_temp.uid(1), pg_temp.id('c', 1), pg_temp.id('f', 1), 1, 1600);
insert into public.review_terms_acceptances (user_id, version) values (pg_temp.uid(1), private.review_terms_version());
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.id('a', 1), 'Page Turners', 'page-turners-160', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday');
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('a', 1), pg_temp.uid(2), 'organiser', 'Sana');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience, approval)
values (pg_temp.id('e', 1), pg_temp.id('a', 1), pg_temp.id('c', 1), 'Paid evening', now() + interval '5 days', now() + interval '5 days 2 hours', 4, 'confirmed', 'open', false);

-- A name never keeps anybody from signing in ------------------------------------------------------------------
create function pg_temp.finish(n integer, name text default null) returns text language sql as $$
  select pg_temp.act(n, format('select concat_ws('' '', x ->> ''finished'', coalesce(x ->> ''name'', ''and no name'')) from public.finish_sign_up(%L, true, %L) x',
    private.app_terms_version(), name))
$$;
select is(pg_temp.finish(11), 'true and no name', 'Google''s name is refused: they are in, and the app asks for one');
select is(pg_temp.finish(12, 'Blockedwordexample Person'), 'true and no name', 'the same for Apple''s, which the app sends');
select is(pg_temp.finish(13, 'Blockedwordexample Person'), 'true Zara M', 'the next name there is goes in');
select is(pg_temp.finish(14, rpad('Long', 41, 'x') || ' blockedwordexampleabad'), 'true and no name', 'also when only the cut makes it the word');
select is(pg_temp.finish(15), 'true Blockedwordexampleabad Person', 'a name that only holds the word is a name');

create function pg_temp.rename(n integer, name text) returns text language sql as $$
  select pg_temp.act(n, format('update public.users set display_name = %L where id = %L returning coalesce(display_name, ''none'')', name, pg_temp.uid(n)))
$$;
select is(pg_temp.rename(11, 'Blockedwordexample Person'), 'CF073 words', 'the name they then type is refused in words');
select is(pg_temp.rename(11, 'Zoya Example'), 'Zoya Example', 'another one is saved');
select is(pg_temp.rename(1, 'Such a blockedwordexample'), 'CF073 words', 'and in Profile');
select is((select display_name from public.users where id = pg_temp.uid(1)), 'Person01 Example', 'where the old one stays');
update public.users set display_name = 'Old blockedwordexample' where id = pg_temp.uid(1);
select is((select display_name from public.users where id = pg_temp.uid(1)), 'Old blockedwordexample', 'the server''s own changes are not looked at');
select is(pg_temp.rename(1, 'Old blockedwordexample'), 'Old blockedwordexample', 'a name from before stays');
select is(pg_temp.act(1, format('update public.users set show_name = true where id = %L returning show_name', pg_temp.uid(1))), 'true', 'and the switches still work');
select is(pg_temp.rename(1, 'Person One'), 'Person One', 'until they change it');

-- Reviews and replies ------------------------------------------------------------------------------------------
create function pg_temp.review(stars integer, words text) returns text language sql as $$
  select pg_temp.act(1, format('select public.post_review(%L, %s, p_text => %L) ->> ''edited''', pg_temp.id('c', 1), stars, words))
$$;
create function pg_temp.reply(words text) returns text language sql as $$
  select pg_temp.act(3, format('select public.owner_reply_review(%L, %L) ->> ''text''', (select r.id from public.reviews r where r.user_id = pg_temp.uid(1)), words))
$$;
select is(pg_temp.review(2, 'What a blockedwordexample.'), 'CF073 words', 'a review');
select is((select count(*) from public.reviews where user_id = pg_temp.uid(1)), 0::bigint, 'is not kept');
select is(pg_temp.review(4, 'Bohat acha mahol, chai lajawab'), 'false', 'an ordinary one is');
select is(pg_temp.review(4, ''), 'true', 'and one without words');
update public.reviews set body = 'An old blockedwordexample' where user_id = pg_temp.uid(1);
select is(pg_temp.review(5, 'An old blockedwordexample'), 'true', 'new stars on a text from before');
select is(pg_temp.review(5, 'A new blockedwordexample'), 'CF073 words', 'but not a new text');
select is(pg_temp.reply('You blockedwordexample'), 'CF073 words', 'the café''s reply');
select is(pg_temp.reply('Shukriya, see you soon'), 'Shukriya, see you soon', 'an ordinary one');
select is(pg_temp.act(5, format('select public.report_review(%L, ''Fake or spam'', ''It says blockedwordexample'') is not null', (select r.id from public.reviews r where r.user_id = pg_temp.uid(1)))),
  'true', 'the note with a report is for the team');

-- Communities ----------------------------------------------------------------------------------------------------
create function pg_temp.ask(name text default 'Test Sair Circle', about text default 'Shaam ki sair.', people text default '10 to 30', often text default 'Every week')
returns text language sql as $$
  select pg_temp.act(1, format('select public.submit_community_request(%L, ''Running'', %L, ''instagram.com/example'', %L, %L) ->> ''status''', name, about, people, often))
$$;
select is(pg_temp.ask(name => 'Blockedwordexample Circle'), 'CF073 words', 'a request for a community: its name');
select is(pg_temp.ask(about => 'For every blockedwordexample.'), 'CF073 words', 'its About');
select is(pg_temp.ask(people => '10 blockedwordexample'), 'CF073 words', 'how many people');
select is(pg_temp.ask(often => 'Every blockedwordexample'), 'CF073 words', 'and how often');
select is(pg_temp.ask(), 'waiting', 'an ordinary one is sent');

create function pg_temp.edit(args text) returns text language sql as $$
  select pg_temp.act(2, format('select public.edit_community_page(%L, %s) ->> ''kind''', pg_temp.id('a', 1), args))
$$;
create function pg_temp.post(words text) returns text language sql as $$
  select pg_temp.act(2, format('select (public.post_announcement(%L, %L) ->> ''id'') is not null', pg_temp.id('a', 1), words))
$$;
select is(pg_temp.edit('p_kind => ''Blockedwordexample circle'''), 'CF073 words', 'a community''s page: what it is');
select is(pg_temp.edit('p_about => ''We read blockedwordexample.'''), 'CF073 words', 'and its About');
select is(pg_temp.edit('p_about => ''Kitabon ki mehfil.'''), 'Book circle', 'an ordinary one is saved');
update public.communities set about = 'An old blockedwordexample' where id = pg_temp.id('a', 1);
select is(pg_temp.edit('p_kind => ''Reading circle'', p_about => ''An old blockedwordexample'', p_whatsapp => ''https://chat.whatsapp.com/ExampleExample160'''),
  'Reading circle', 'what was there before does not keep them from changing the rest');
select is(pg_temp.post('Bring a blockedwordexample'), 'CF073 words', 'an announcement');
select is((select count(*) from public.announcements where community_id = pg_temp.id('a', 1)), 0::bigint, 'is not posted, and does not count for the day');
select is(pg_temp.post('Bring a book'), 'true', 'so an ordinary one still can be');

-- Events ---------------------------------------------------------------------------------------------------------
create function pg_temp.propose(title text default 'Reading night', about text default 'A quiet evening', note text default 'We sit upstairs') returns text language sql as $$
  select pg_temp.act(2, format('select public.propose_event(%L, %L, %L, %L, %L, 8, %L, p_note => %L) -> ''event_ids'' ->> 0', pg_temp.id('a', 1), pg_temp.id('c', 1), title,
    d + interval '18 hours', d + interval '20 hours', about, note))
    from (select (date_trunc('day', now() at time zone 'Asia/Karachi') + interval '3 days') at time zone 'Asia/Karachi') t(d)
$$;
create function pg_temp.ev() returns uuid language sql as $$ select e.id from public.events e where e.title = 'Reading night' and e.community_id = pg_temp.id('a', 1) $$;
create function pg_temp.change(args text) returns text language sql as $$
  select pg_temp.act(2, format('select public.change_event(%L, %s) ->> ''requested''', pg_temp.ev(), args))
$$;
create function pg_temp.answer(yes boolean, reason text) returns text language sql as $$
  select pg_temp.act(3, format('select public.owner_answer_event(%L, %L, %L) ->> ''state''', pg_temp.ev(), yes, reason))
$$;
create function pg_temp.cancel(reason text) returns text language sql as $$
  select pg_temp.act(2, format('select (public.cancel_event(%L, %L) -> ''cancelled'') is not null', pg_temp.ev(), reason))
$$;
select is(pg_temp.propose(title => 'Blockedwordexample night'), 'CF073 words', 'an event: its title');
select is(pg_temp.propose(about => 'A blockedwordexample evening'), 'CF073 words', 'its description');
select is(pg_temp.propose(note => 'We sit blockedwordexample'), 'CF073 words', 'and the note to the café');
select is((select count(*) from public.events where community_id = pg_temp.id('a', 1)), 1::bigint, 'none of them is proposed');
select matches(pg_temp.propose(), '^[0-9a-f-]{36}$', 'an ordinary one is');
select is(pg_temp.change('p_description => ''A blockedwordexample evening'''), 'CF073 words', 'a new description');
update public.events set description = 'An old blockedwordexample' where id = pg_temp.ev();
select is(pg_temp.change('p_capacity => 10, p_description => ''An old blockedwordexample'''), 'false', 'more places, with the description from before');
select is(pg_temp.answer(false, 'You blockedwordexample'), 'CF073 words', 'the reason the café declines for');
select is(pg_temp.answer(true, 'You blockedwordexample'), 'confirmed', 'is no reason when it accepts, and still waited for an answer');
select is(pg_temp.cancel('Because blockedwordexample'), 'CF073 words', 'the reason an organiser cancels for');
select is((select status::text from public.events where id = pg_temp.ev()), 'confirmed', 'the event is still on');
select is(pg_temp.cancel('The speaker is ill'), 'true', 'until the reason is an ordinary one');

-- Paid events ----------------------------------------------------------------------------------------------------
create function pg_temp.price(rs integer, words text, account text default 'Sana Example') returns text language sql as $$
  select pg_temp.act(2, format('select public.set_event_price(%L, %s, ''until_24h'', %L, ''jazzcash'', %L, ''0300 1234567'') ->> ''events''', pg_temp.id('e', 1), rs, words, account))
$$;
create function pg_temp.pay() returns uuid language sql as $$
  select p.id from private.payments p where p.event_id = pg_temp.id('e', 1) and p.user_id = pg_temp.uid(4) order by p.held_at desc limit 1
$$;
create function pg_temp.received(yes boolean, note text) returns text language sql as $$
  select pg_temp.act(2, format('select concat_ws('' '', x ->> ''state'', x ->> ''place'') from public.answer_payment(%L, %L, %L, %L) x',
    pg_temp.pay(), yes, case when not yes then 'other' end, note))
$$;
create function pg_temp.proof() returns text language plpgsql as $$
declare v text := pg_temp.act(4, format('select public.start_payment_proof(%L)::text', pg_temp.id('e', 1)));
begin
  if v !~ '^\{' then return v; end if;
  return pg_temp.act(-1, format('select public.finish_payment_proof(%L, %L)::text', v::jsonb ->> 'id', v::jsonb ->> 'path'));
end $$;
select pg_temp.act(9, format('select public.team_allow_paid_events(%L, true, ''Met her'')', pg_temp.uid(2)));
select is(pg_temp.price(1500, 'No blockedwordexample back'), 'CF073 words', 'what a paid event says about refunds');
select is(pg_temp.price(1500, 'Half back later'), '1', 'in ordinary words');
update private.event_terms set refund_text = 'An old blockedwordexample' where event_id = pg_temp.id('e', 1) and current;
select is(pg_temp.price(1200, 'An old blockedwordexample'), '1', 'a new price keeps the words from before');
select is(pg_temp.price(1200, 'Half back later', 'Blockedwordexample Example'), '1', 'the name on the account is what the bank has');
select is(pg_temp.act(4, format('select public.rsvp_going(%L) ->> ''status''', pg_temp.id('e', 1))), 'held', 'somebody takes a place');
select is(pg_temp.proof(), 'true', 'and pays');
select is(pg_temp.received(false, 'You blockedwordexample'), 'CF073 words', 'the host''s note with a Not received');
select is((select count(*) from private.payment_answers where payment_id = pg_temp.pay()), 0::bigint, 'is no answer yet');
select is(pg_temp.received(false, 'Too dark to read'), 'again held', 'an ordinary one is');

select * from finish();
rollback;
