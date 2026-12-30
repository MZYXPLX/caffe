-- Somebody checks in and says "Not now" (docs/contracts/check-in.md): nobody else can tell, from any answer. Every function
-- and every table that the app's roles may use is taken from the catalogue and asked before and after, as everybody the
-- person may know. A new function is asked by itself when its arguments have a value in pg_temp.given(); when they have
-- not, this test fails until they get one, or until the function is left out below with a reason.
-- The world is that of the store review (supabase/review/load.sql, copied beside the tests as for 178). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

truncate public.users, public.brands, public.communities, public.seasons cascade;
delete from auth.users;
insert into private.test_database default values on conflict do nothing;
insert into auth.users (instance_id, id, aud, role, email, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change, phone_change, phone_change_token,
  email_change_token_current, reauthentication_token)
select '00000000-0000-0000-0000-000000000000', a.id::uuid, 'authenticated', 'authenticated', a.email, now(), now(),
       '{"provider": "email"}', '{}', '', '', '', '', '', '', '', ''
  from (values ('22200000-0000-0000-0000-000000000001', 'reviewer@example.com'), ('22200000-0000-0000-0000-000000000002', 'second@example.com')) a(id, email);
\o /dev/null
\ir review_load.inc
\o

-- ---------------------------------------------------------------------------
-- The person, and who might notice
-- ---------------------------------------------------------------------------
create function pg_temp.her() returns uuid language sql as $$ select pg_temp.id('person/3') $$;
create temporary table who (who text primary key, id uuid);
insert into who values ('signed out', null), ('a stranger', pg_temp.id('person/20')), ('not verified', '22200000-0000-0000-0000-000000000002'),
  ('a friend', '22200000-0000-0000-0000-000000000001'), ('blocked by her', pg_temp.id('person/5')), ('has blocked her', pg_temp.id('person/12')),
  ('works there', pg_temp.id('person/18')), ('owns the café', pg_temp.id('owner-account/1')), ('her organiser', pg_temp.id('person/17')),
  ('the team', pg_temp.id('person/24'));
insert into public.admins (user_id) values (pg_temp.id('person/24'));
insert into private.verification_reviewers (user_id) values (pg_temp.id('person/24'));

-- Two cafés without a card, of the same brand as Grove, which has one: only so has a café without a card an owner who can
-- see anything. At Juniper is tonight's event, where she goes. Both have guests: Juniper is busy and shows its visits, the
-- other is one short of showing them. She once wrote a review of Grove.
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role)
values (pg_temp.id('test/1'), pg_temp.id('cafe/1'), pg_temp.id('person/18'), 'Works there', 'barista'),
       (pg_temp.id('test/2'), pg_temp.id('cafe/2'), pg_temp.id('person/18'), 'Works there', 'barista'),
       (pg_temp.id('test/3'), pg_temp.id('cafe/2'), pg_temp.id('owner-account/1'), 'Owns it', 'owner');
insert into public.counter_devices (id, cafe_id) select pg_temp.id('test/counter/' || n), pg_temp.id('cafe/' || n) from generate_series(1, 2) n;
insert into private.staff_shifts (token_hash, counter_device_id, cafe_id, cafe_staff_id, started_at, expires_at)
select private.secret_digest('tells-' || n), pg_temp.id('test/counter/' || n), pg_temp.id('cafe/' || n), pg_temp.id('owner/' || n), now(), now() + interval '12 hours'
  from generate_series(1, 2) n;
update public.cafes set has_card = false, brand_id = pg_temp.id('brand/1') where id in (pg_temp.id('cafe/2'), pg_temp.id('cafe/5'));
insert into private.check_ins (user_id, id, cafe_id, created_at, ends_at, left_at, counted)
select pg_temp.id('person/' || p), gen_random_uuid(), pg_temp.id('cafe/' || v.cafe), now() - v.ago, now() - v.ago + interval '2 hours', now() - v.ago, true
  from (values (2, 8, 19, interval '1 day 1 minute'), (2, 8, 17, interval '1 second'), (5, 8, 16, interval '1 day 1 minute'), (5, 18, 20, interval '1 second')) v(cafe, a, b, ago),
       generate_series(v.a, v.b) p;

-- Her friend's hangout, with a chat; a block each way; a place at an event with a price; a photo; somebody who reported her.
select pg_temp.act_as(pg_temp.her());
select public.ask_hangout(h.id), public.block_person(pg_temp.id('person/5')) from private.hangouts h where h.title = 'Board games and coffee';
select public.rsvp_going(e.id) from public.events e where e.title = 'Long run and breakfast';
create temporary table codes as select public.my_friend_code() ->> 'code' as friend, null::text as counter, null::jsonb as role;
select pg_temp.act_as('22200000-0000-0000-0000-000000000001');
select public.answer_hangout_request(h.id, pg_temp.her(), true) from private.hangouts h where h.title = 'Board games and coffee';
select pg_temp.act_as(pg_temp.her());
select public.send_chat_message(private.hangout_chat(h.id), pg_temp.id('test/message'), 'Looking forward to it.') from private.hangouts h where h.title = 'Board games and coffee';
select pg_temp.act_as(pg_temp.id('person/12'));
select public.block_person(pg_temp.her());
select pg_temp.act_as(pg_temp.id('person/22'));
select public.report_person(pg_temp.her(), 'Something else', 'A note'), public.tell_missing_cafe('Example Café', 'Gulberg III'),
       public.submit_community_request('Example', 'Books', 'We meet and talk.', 'instagram.com/example', '10 to 20', 'Every week');
select pg_temp.act_as('22200000-0000-0000-0000-000000000001');
select public.report_chat_message(m.id, 'Something else') from private.chat_messages m where m.client_id = pg_temp.id('test/message');
insert into private.page_photos (id, user_id, path, position) values (pg_temp.id('test/photo'), pg_temp.her(), pg_temp.her() || '/test.jpg', 1);
insert into public.community_roles (community_id, user_id, role, display_name) values (pg_temp.id('community/run'), pg_temp.id('person/17'), 'co-host', 'Her organiser');
insert into private.paid_organiser_changes (user_id, allowed, note) values (pg_temp.id('person/17'), true, 'Example');
select pg_temp.act_as(pg_temp.id('person/24'));
update codes set role = public.team_make_role_link('organiser', 'Somebody new', p_community_id => pg_temp.id('community/books'));
-- Her phone, and the secret of one more counter phone.
insert into public.devices (id, user_id, platform) values (pg_temp.id('test/phone'), pg_temp.her(), 'android');
insert into private.device_secrets (device_id, totp_secret) values (pg_temp.id('test/phone'), extensions.gen_random_bytes(20));
select pg_temp.act_as(pg_temp.id('owner-account/1'));
update codes set counter = (select r.counter_secret from public.register_counter_device(pg_temp.id('cafe/1')) r);
select pg_temp.act_as(null);

-- ---------------------------------------------------------------------------
-- What is asked
-- ---------------------------------------------------------------------------
-- A value for each argument by its name, with its type where a name has two. The second and third go into calls of their own.
create function pg_temp.given() returns table (name text, n integer, v text) language sql as $$
  select * from (values
    ('p_cafe_id', 1, pg_temp.id('cafe/2')::text), ('p_cafe_id', 2, pg_temp.id('cafe/5')::text), ('p_cafe_id', 3, pg_temp.id('cafe/1')::text), ('p_brand_id', 1, pg_temp.id('brand/1')::text),
    ('p_cafe_ids', 1, array[pg_temp.id('cafe/2'), pg_temp.id('cafe/5')]::text), ('p_ids:uuid[]', 1, array[pg_temp.id('cafe/2'), pg_temp.id('cafe/5')]::text),
    ('p_person_id', 1, pg_temp.her()::text), ('p_user_id', 1, pg_temp.her()::text),
    ('p_event_id', 1, (select e.id::text from public.events e where e.title = 'Tonight at the long table')),
    ('p_event_id', 2, (select e.id::text from public.events e where e.title = 'Long run and breakfast')),
    ('p_event_id', 3, (select e.id::text from public.events e where e.title = 'Short stories, small table')),
    ('p_community_id', 1, pg_temp.id('community/books')::text), ('p_community_id', 2, pg_temp.id('community/run')::text),
    ('p_hangout_id', 1, (select h.id::text from private.hangouts h where h.title = 'Board games and coffee')),
    ('p_hangout_id', 2, (select h.id::text from private.hangouts h where h.title = 'Coffee on a slow afternoon')),
    ('p_chat_id', 1, (select m.chat_id::text from private.chat_messages m where m.client_id = pg_temp.id('message/friend/1'))),
    ('p_chat_id', 2, (select m.chat_id::text from private.chat_messages m where m.client_id = pg_temp.id('test/message'))),
    ('p_message_id', 1, (select m.id::text from private.chat_messages m where m.client_id = pg_temp.id('message/friend/5'))),
    ('p_message_id', 2, (select m.id::text from private.chat_messages m where m.client_id = pg_temp.id('test/message'))),
    ('p_review_id', 1, (select r.id::text from public.reviews r where r.user_id = pg_temp.her() and r.cafe_id = pg_temp.id('cafe/1'))),
    ('p_review_id', 2, (select r.id::text from public.reviews r where r.user_id = pg_temp.her() and r.cafe_id = pg_temp.id('cafe/2'))),
    ('p_payment_id', 1, (select p.id::text from private.payments p where p.user_id = pg_temp.her())),
    ('p_photo_id', 1, pg_temp.id('test/photo')::text), ('p_photo_id', 2, null), ('p_photo_ids', 1, array[pg_temp.id('test/photo')]::text), ('p_pile', 1, 'coffee'), ('p_coffee', 1, '{}'), ('p_activities', 1, '{}'),
    ('p_report_id', 1, (select r.id::text from private.people_reports r where r.kind = 'message')), ('p_report_ids', 1, (select array_agg(r.id)::text from private.people_reports r)),
    ('p_visit_id', 1, (select v.id::text from public.visits v where v.user_id = pg_temp.her() order by v.created_at desc limit 1)),
    ('p_payload', 1, (select 'caffe1:' || s.device_id || ':' || private.totp_code(s.totp_secret, private.code_window(now()))
                        from private.device_secrets s where s.device_id = pg_temp.id('test/phone'))),
    ('p_shift_token', 1, 'tells-1'), ('p_shift_token', 2, 'tells-2'), ('p_shift_token', 3, 'tells-1'), ('p_counter_secret', 1, (select c.counter from codes c)),
    ('p_code', 1, (select c.friend from codes c)), ('p_code', 2, 'dog-ear-readers'), ('p_code', 3, (select c.role ->> 'code' from codes c)),
    ('p_challenge_id', 1, (select c.id::text from public.challenges c order by c.starts_at, c.id limit 1)),
    ('p_season', 1, to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM')), ('p_city', 1, 'Lahore'), ('p_area', 1, 'Gulberg III'), ('p_query', 1, 'Juniper'), ('p_query', 2, 'Sana'),
    ('p_search', 1, 'Sana'), ('p_limit', 1, '50'), ('p_id:uuid', 1, pg_temp.id('test/check-in')::text), ('p_id:bigint', 1, '1'), ('p_ids:bigint[]', 1, '{1}'),
    -- The rest is for the functions that write. Each of them is asked too, and what it did is taken back.
    ('p_request_id', 1, (select r.id::text from private.community_requests r limit 1)), ('p_client_id', 1, pg_temp.id('test/client')::text), ('p_device_id', 1, pg_temp.id('test/phone')::text),
    ('p_counter_device_id', 1, pg_temp.id('test/counter/2')::text), ('p_staff_id', 1, pg_temp.id('barista/1')::text), ('p_cafe_staff_id', 1, pg_temp.id('barista/2')::text),
    ('p_reward_id', 1, pg_temp.id('test/none')::text), ('p_flag_id', 1, pg_temp.id('test/none')::text), ('p_link_id', 1, (select l.id::text from private.role_links l limit 1)),
    ('p_try_id', 1, pg_temp.id('test/none')::text), ('p_announcement_id', 1, (select a.id::text from public.announcements a limit 1)),
    ('p_accept', 1, 'true'), ('p_active', 1, 'true'), ('p_adult', 1, 'true'), ('p_allowed', 1, 'true'), ('p_approve', 1, 'true'), ('p_everyone', 1, 'true'),
    ('p_hidden', 1, 'true'), ('p_last_ok', 1, 'true'), ('p_muted', 1, 'true'), ('p_on', 1, 'true'), ('p_open', 1, 'true'), ('p_received', 1, 'true'),
    ('p_sent', 1, 'true'), ('p_share', 1, 'true'), ('p_woman', 1, 'true'),
    ('p_answer:integer', 1, '1'), ('p_answer:text', 1, 'not_a_cafe'), ('p_answer:text', 2, 'approve'), ('p_answer:text', 3, 'dismissed'), ('p_capacity', 1, '10'), ('p_drinks', 1, '1'), ('p_height', 1, '100'), ('p_width', 1, '100'),
    ('p_people:integer', 1, '4'), ('p_people:text', 1, '10 to 20'), ('p_price', 1, '500'), ('p_seconds', 1, '6'), ('p_seq', 1, '1'), ('p_since', 1, '0'), ('p_stars', 1, '4'), ('p_xp', 1, '30'),
    ('p_about', 1, 'We meet and talk.'), ('p_account_name', 1, 'Example Name'), ('p_account_number', 1, '03000000000'), ('p_channel', 1, 'sms'),
    ('p_display_name', 1, 'Example'), ('p_group', 1, 'Example'), ('p_key', 1, (select a.key from private.missing_cafe_asks a limit 1)), ('p_kind', 1, 'early'), ('p_kind', 2, 'Books'), ('p_kind', 3, 'photo'), ('p_link', 1, 'instagram.com/example'), ('p_method', 1, 'jazzcash'),
    ('p_name', 1, 'Example'), ('p_note', 1, 'A note'), ('p_often', 1, 'Every week'), ('p_perk', 1, 'double_punch'), ('p_phone', 1, '+923000000222'), ('p_pin', 1, '4826'),
    ('p_problem', 1, 'no_refund'), ('p_problem', 2, 'Something else'), ('p_prompt', 1, 'talk_about'), ('p_reaction', 1, 'heart'), ('p_reason', 1, 'Something else'), ('p_refund_rule', 1, 'until_24h'),
    ('p_refund_text', 1, 'Money back.'), ('p_short_title', 1, 'Example'), ('p_slug', 1, 'example'), ('p_state', 1, 'approved'), ('p_step', 1, 'seen'), ('p_switch', 1, 'events'),
    ('p_tag', 1, 'Books'), ('p_text', 1, 'Good beans'), ('p_title', 1, 'Example'), ('p_token', 1, 'ExponentPushToken[example]'), ('p_version', 1, private.app_terms_version()),
    ('p_visibility', 1, 'private'), ('p_whatsapp', 1, ''), ('p_path', 1, 'example.jpg'), ('p_role', 1, 'organiser'), ('p_role', 2, 'co-host'), ('p_platform', 1, 'android'), ('p_building', 1, 'kiosk'),
    ('p_paint', 1, 'brick'), ('p_params', 1, '{"goal": 4, "before_minutes": 720}'),
    ('p_hours', 1, (select jsonb_object_agg(d, '[["12:00", "00:00"]]'::jsonb)::text from unnest(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) d)), ('p_shares', 1, '[]'), ('p_loses', 1, '{}'),
    ('p_starts_at', 1, pg_temp.at_day(3, time '19:00')::text), ('p_ends_at', 1, pg_temp.at_day(3, time '21:00')::text)
  ) x(name, n, v)
$$;
-- Not asked, and why. Nothing needs it today.
create temporary table left_out (name text primary key, why text not null);
-- Asked, and refused everybody in this world.
create temporary table only_refused (name text primary key, why text not null);
insert into only_refused
select n, r.why from (values
  ('it is about something of the caller''s own that nobody has here: an order, a photo, a prompt, a phone, a check-in, a message, a request or a place to pay for',
   array['add_page_photo', 'delete_chat_message', 'leave_hangout', 'order_page_photos', 'remove_page_photo', 'remove_page_prompt', 'revoke_device', 'set_push_token',
         'share_check_in', 'share_options', 'share_preview', 'share_punches', 'start_payment_proof', 'withdraw_hangout_request']),
  ('no proof, refund or complaint about a payment waits for it', array['answer_payment', 'confirm_refund', 'mark_refunded', 'report_payment', 'team_lift_paid_stop', 'team_payment']),
  ('nobody waits to be verified', array['correct_verified_woman', 'decide_verification', 'open_verification_video', 'send_verification', 'verification_request']),
  ('there is no such reply, report, flag, ban, picture or role to take away', array['owner_delete_reply', 'team_answer_community_reports', 'team_answer_flag', 'team_clear_page_prompt',
         'team_close_report', 'team_dismiss_reports', 'team_lift_ban', 'team_lift_suspension', 'team_remove_community_picture', 'team_remove_member', 'team_remove_organiser', 'team_remove_reviewer']),
  ('it works by phone number, which is switched off', array['team_add_organiser', 'team_approve_community_request']),
  ('a role goes with one place, and here it is given two', array['team_make_role_link'])
) r(why, names), unnest(r.names) n;
-- What differs each time it is asked, with nothing having happened. All of it is the caller's own, just made.
create temporary table by_chance (place text primary key);
insert into by_chance
select p from unnest(array['create_challenge', 'make_counter_code.code', 'owner_report_review.id', 'propose_event.event_ids', 'register_counter_device.counter_device_id',
  'register_counter_device.counter_secret', 'send_chat_message.at', 'send_chat_message.id', 'start_community_picture.path', 'submit_community_request.id',
  'team_open_chat_report.opened.at', 'my_friend_code.code', 'my_friend_code.link', 'post_announcement.id', 'post_review.id', 'register_device.device_id', 'register_device.totp_secret',
  'register_device_on_sign_in.device_id', 'register_device_on_sign_in.totp_secret', 'report_chat_message.id', 'report_community.id', 'report_event.id', 'report_from_hangout.id',
  'report_hangout.id', 'report_page_photo.id', 'report_person.id', 'report_review.id', 'rsvp_going.payment.id', 'rsvp_going.payment.now', 'rsvp_going.payment.until',
  'staff_record_visit.visit_id', 'start_chat_photo.id', 'start_chat_photo.path', 'start_hangout.chat_id', 'start_hangout.id', 'start_verification.id',
  'start_verification.picture.path', 'start_verification.video.path']) p;

-- Every question a role may ask: the functions with up to three sets of values, and the tables with what the role may read.
create function pg_temp.calls() returns table (role text, name text, variant integer, q text, missing text) language plpgsql as $$
declare
  v_given jsonb := (select jsonb_object_agg(g.name, g.vs) from (select g.name, jsonb_agg(g.v order by g.n) vs from pg_temp.given() g group by 1) g);
  f record;
  v_values jsonb;
  v_args text;
  v_first text;
  a integer;
begin
  for f in
    select p.oid, p.proname::text as fn, p.pronargs, p.pronargs - p.pronargdefaults as required, p.prorettype = 'void'::regtype as says_nothing,
           row_number() over (partition by p.proname order by p.oid)::integer as overload,
           (select array_agg(n.name order by n.o) from unnest(p.proargnames) with ordinality n(name, o)
             where coalesce(p.proargmodes[n.o]::text, 'i') in ('i', 'b', 'v')) as names,
           (select array_agg(format_type(t.type, null) order by t.o) from unnest(p.proargtypes) with ordinality t(type, o)) as types,
           (select t.typrelid::regclass::text from pg_catalog.pg_type t where t.oid = p.proargtypes[0] and t.typtype = 'c') as row_of
      from pg_catalog.pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
       and not exists (select 1 from pg_catalog.pg_depend d where d.classid = 'pg_catalog.pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop
    name := f.fn;
    v_first := null;
    for k in 1 .. 3 loop
      v_args := '';
      missing := null;
      for a in 1 .. f.pronargs loop
        v_values := coalesce(v_given -> (f.names[a] || ':' || f.types[a]), v_given -> f.names[a]);
        continue when f.row_of is not null or a > f.required and (k = 1 or v_values is null);
        if v_values is null then
          missing := concat_ws(', ', missing, coalesce(f.names[a], 'no name') || ' ' || f.types[a]);
        else
          v_args := v_args || case when v_args = '' then '' else ', ' end
            || format('%I => %L::%s', f.names[a], v_values ->> (least(k, jsonb_array_length(v_values)) - 1), f.types[a]);
        end if;
      end loop;
      continue when v_args = v_first;
      v_first := v_args;
      variant := f.overload * 10 + k;
      q := case when f.row_of is not null
          then format('select coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)), ''[]'')::text from %s t cross join lateral public.%I(t) r', f.row_of, f.fn)
        when f.says_nothing then format('select to_jsonb((public.%I(%s))::text)::text', f.fn, v_args)
        else format('select coalesce(jsonb_agg(to_jsonb(r)), ''[]'')::text from public.%I(%s) r', f.fn, v_args) end;
      foreach role in array array['anon', 'authenticated'] loop
        if has_function_privilege(role, f.oid, 'execute') then return next; end if;
      end loop;
    end loop;
  end loop;
  missing := null;
  variant := 1;
  foreach role in array array['anon', 'authenticated'] loop
    for name, q in
      select 'table ' || c.relname, format('select coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)), ''[]'')::text from (select %s from public.%I) r',
             string_agg(quote_ident(t.attname), ', ' order by t.attnum), c.relname)
        from pg_catalog.pg_class c join pg_catalog.pg_attribute t on t.attrelid = c.oid and t.attnum > 0 and not t.attisdropped
       where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm') and has_column_privilege(role, c.oid, t.attnum, 'select')
       group by c.relname
    loop
      return next;
    end loop;
  end loop;
end $$;

-- The answer somebody gets. Whatever the question did is taken back, so each is asked in the same world.
create function pg_temp.ask(p_id uuid, q text) returns text language plpgsql as $$
declare
  v text;
  v_state text;
  v_message text;
  v_detail text;
begin
  begin
    perform set_config('request.jwt.claims', case when p_id is null then '{"role": "anon"}' else jsonb_build_object('sub', p_id, 'role', 'authenticated',
      'amr', jsonb_build_array(jsonb_build_object('method', 'oauth', 'timestamp', extract(epoch from now())::bigint)))::text end, true);
    perform set_config('role', case when p_id is null then 'anon' else 'authenticated' end, true);
    execute q into v;
    raise exception using errcode = 'RBACK';
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_message = message_text, v_detail = pg_exception_detail;
  end;
  return case when v_state = 'RBACK' then coalesce(v, 'null') else 'refused ' || concat_ws(' ', v_state, v_message, v_detail) end;
end $$;
create temporary table answers (at text, who text, name text, variant integer, answer text, primary key (at, who, name, variant));
create function pg_temp.look(p_at text) returns void language sql as $$
  insert into answers (at, who, name, variant, answer)
  select p_at, w.who, c.name, c.variant, pg_temp.ask(w.id, c.q)
    from who w join pg_temp.calls() c on c.role = case when w.id is null then 'anon' else 'authenticated' end
   where c.missing is null and not exists (select 1 from left_out l where l.name = c.name)
$$;

-- What is in one answer and not in the other: where it stands, without the number in a list, and what it says.
create function pg_temp.leaves(p_answer text) returns table (path text, value text) language sql as $$
  with recursive t(path, j) as (
    select '', case when p_answer like 'refused %' then to_jsonb(p_answer) else p_answer::jsonb end
    union all
    select t.path || x.step, x.j
      from t cross join lateral (
        select '.' || e.key, e.value from jsonb_each(case jsonb_typeof(t.j) when 'object' then t.j else '{}' end) e
        union all
        select '', a from jsonb_array_elements(case jsonb_typeof(t.j) when 'array' then t.j else '[]' end) a) x(step, j)
  )
  select t.path, t.j #>> '{}' from t where jsonb_typeof(t.j) not in ('object', 'array')
$$;
create function pg_temp.changes(p_from text, p_to text) returns table (who text, name text, path text, value text, is_new boolean) language sql as $$
  with d as (
    select coalesce(f.who, t.who) as who, coalesce(f.name, t.name) as name, coalesce(f.answer, 'null') as before, coalesce(t.answer, 'null') as after
      from (select * from answers a where a.at = p_from) f full join (select * from answers a where a.at = p_to) t using (who, name, variant)
     where f.answer is distinct from t.answer
  ), x as (
    select d.who, d.name, l.path, l.value, true as is_new from d cross join lateral (select * from pg_temp.leaves(d.after) except all select * from pg_temp.leaves(d.before)) l
    union all
    select d.who, d.name, l.path, l.value, false from d cross join lateral (select * from pg_temp.leaves(d.before) except all select * from pg_temp.leaves(d.after)) l
  )
  select * from x where not exists (select 1 from by_chance b where b.place = x.name || x.path)
  union all
  select d.who, d.name, ', the order', '', true from d where not exists (select 1 from x where x.who = d.who and x.name = d.name)
$$;
create function pg_temp.told(p_from text, p_to text) returns text language sql as $$
  select left(string_agg(format('%s, %s%s: %s %s', c.who, c.name, c.path, case when c.is_new then 'now' else 'was' end, c.value), E'\n' order by c.name, c.who, c.path, c.is_new), 6000)
    from pg_temp.changes(p_from, p_to) c
$$;
-- The places where an hour is told that was not there before. The team has the real times, and who reports a review is told
-- when that will be answered.
create function pg_temp.hours(p_from text, p_to text) returns text language sql as $$
  select string_agg(distinct c.name || c.path, ', ') from pg_temp.changes(p_from, p_to) c
   where c.is_new and c.who <> 'the team' and c.name <> 'report_review' and c.value ~ '^\d{4}-\d\d-\d\d[T ]\d\d:'
     and (c.value::timestamptz at time zone 'Asia/Karachi')::time <> time '12:00'
$$;
-- The tables themselves, also those of notices, pushes and live messages.
create function pg_temp.tables() returns jsonb language plpgsql as $$
declare
  t record;
  v text;
  v_all jsonb := '{}';
begin
  for t in select c.oid::regclass::text as name from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
            where c.relkind = 'r' and n.nspname in ('public', 'private', 'auth', 'storage', 'realtime', 'net') and has_table_privilege(c.oid, 'select') loop
    execute format('select md5(string_agg(x::text, '' '' order by x::text)) from %s x', t.name) into v;
    v_all := v_all || jsonb_build_object(t.name, v);
  end loop;
  return v_all;
end $$;

-- ---------------------------------------------------------------------------
-- Nothing is forgotten
-- ---------------------------------------------------------------------------
select is((select string_agg(distinct c.name || ': ' || c.missing, E'\n') from pg_temp.calls() c where c.missing is not null and not exists (select 1 from left_out l where l.name = c.name)),
  null, 'every function people may call can be asked: a new argument needs a value in pg_temp.given(), or the function a reason in left_out');
select pg_temp.look('before');
select pg_temp.look('again');
select is(pg_temp.told('before', 'again'), null, 'the same question gets the same answer when nothing happened');
select is((select string_agg(x.name || ': ' || x.answer, E'\n' order by x.name)
             from (select a.name, (array_agg(a.answer order by a.answer like 'refused 42501%', a.answer))[1] as answer from answers a where a.at = 'before' group by 1 having bool_and(a.answer like 'refused %')) x
            where not exists (select 1 from only_refused o where o.name = x.name)),
  null, 'every function answers somebody here, or has a reason in only_refused');
select is((select string_agg(o.name, ', ') from (select name from left_out union all select name from only_refused) o where not exists (select 1 from pg_temp.calls() c where c.name = o.name)),
  null, 'and no reason is left for a function that is gone');
-- What there is to notice: without these the rest would prove nothing.
select results_eq($$ select c.name, c.visits_30_days, c.check_ins_last_hour from public.explore_cafes(p_ids => array[pg_temp.id('cafe/2'), pg_temp.id('cafe/5')]) c order by 1 $$,
  $$ values ('Ferrow', null::integer, 0), ('Juniper', 12, 10) $$, 'one more visit would show at both cafés, if a visit of today counted');
select diag((select count(*) || ' questions, ' || count(distinct a.name) || ' functions and tables' from answers a where a.at = 'before'));

-- ---------------------------------------------------------------------------
-- She is there
-- ---------------------------------------------------------------------------
create temporary table was as select pg_temp.tables() as tables;
select pg_temp.act_as(pg_temp.her());
select is(public.check_in(pg_temp.id('cafe/5'), pg_temp.id('test/check-in')) ->> 'on', 'true', 'she checks in at a quiet café, and has not answered yet');
select pg_temp.act_as(null);
select pg_temp.look('there');
select is(pg_temp.told('before', 'there'), null, 'nobody can tell');
select pg_temp.act_as(pg_temp.her());
select is(public.check_in(pg_temp.id('cafe/2'), pg_temp.id('test/check-in/2')) ->> 'on', 'true', 'she goes on to Juniper, where her event is tonight');
select is(public.share_check_in(pg_temp.id('test/check-in/2'), false, 1) ->> 'share', 'false', 'and says "Not now"');
select pg_temp.act_as(null);
select pg_temp.look('not now');
select is(pg_temp.told('before', 'not now'), null, 'nobody can tell');
select is((select string_agg(n.key, ', ' order by n.key) from was w, jsonb_each(pg_temp.tables()) n where n.value is distinct from w.tables -> n.key),
  'private.cafe_visit_months, private.check_ins', 'it is written down in two tables that nobody reads: no notice, no push and no live message');
select matches((select a.answer from answers a where a.at = 'not now' and a.who = 'a friend' and a.name = 'person_page' and a.variant = 11), '"visits": \d+', 'her page was among them, with its numbers');
select pg_temp.act_as(pg_temp.her());
select is(public.leave_cafe(), null, 'she leaves');
select pg_temp.act_as(null);
select pg_temp.look('left');
select is(pg_temp.told('before', 'left'), null, 'nobody can tell that either');
select pg_temp.act_as(pg_temp.her());
select is(public.check_in(pg_temp.id('cafe/2'), pg_temp.id('test/check-in/3')) ->> 'on', 'true', 'and is back');
select is(public.share_check_in(pg_temp.id('test/check-in/3'), false, 1) ->> 'share', 'false', 'with "Not now" again');

-- ---------------------------------------------------------------------------
-- She writes a review while she is there
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.her());
select isnt(public.post_review(pg_temp.id('cafe/2'), 4, p_text => 'Good beans') ->> 'id', null, 'she writes a review');
select is((select r.checked_in from public.reviews r where r.user_id = pg_temp.her() and r.cafe_id = pg_temp.id('cafe/2')), true, 'which rests on the check-in');
select pg_temp.act_as(null);
select pg_temp.look('review');
select is((select string_agg(distinct c.name || c.path, ', ') from pg_temp.changes('not now', 'review') c
            where c.name not in ('cafe_reviews', 'review_to_report', 'report_review', 'hide_review_author', 'owner_review', 'owner_reply_review', 'owner_delete_reply', 'owner_report_review',
                                 'team_remove_review', 'table reviews')),
  'community_more.meets_at.rating, community_more.meets_at.reviews, ranked_cafes.cafes.rating, ranked_cafes.cafes.reviews, table cafe_scores.rating, table cafe_scores.reviews, table cafe_scores.score',
  'the review can be read, and answered or reported; and the café''s score follows from it. Nothing else');
select is(pg_temp.hours('not now', 'review'), null, 'with the day alone, wherever a time is told');

-- ---------------------------------------------------------------------------
-- That this test would see it
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.her());
select is(public.share_check_in(pg_temp.id('test/check-in/3'), true, 2) ->> 'share', 'true', 'she changes her mind');
select pg_temp.act_as(null);
select pg_temp.look('yes');
select is((select string_agg(distinct c.who || ', ' || c.name, E'\n') from pg_temp.changes('review', 'yes') c), 'a friend, friends_at_cafes', 'now her friend is told, and nobody else');
-- As it was before the review of this work: the hour in a review. And her visits as ones of last week, which count.
create or replace function private.day_only(p_at timestamptz) returns timestamptz language sql stable set search_path = '' as $$ select p_at $$;
-- Both of hers at Juniper: the second there on one day is no second visit.
update private.check_ins k set created_at = k.created_at - interval '8 days', ends_at = k.ends_at - interval '8 days', left_at = k.left_at - interval '8 days' where k.user_id = pg_temp.her();
select pg_temp.look('it would show');
select matches(pg_temp.hours('review', 'it would show'), 'cafe_reviews.reviews.created_at', 'an hour in a review would fail this test');
select ok(exists (select 1 from pg_temp.changes('review', 'it would show') c where c.who = 'signed out' and c.name = 'explore_map' and c.value = '13'), 'and so would a visit that counts at once');
select ok(exists (select 1 from pg_temp.changes('review', 'it would show') c where c.who = 'a friend' and c.name = 'person_page'), 'also on her page');

-- ---------------------------------------------------------------------------
-- A barista scans her
-- ---------------------------------------------------------------------------
select public.staff_record_visit('tells-1', (select g.v from pg_temp.given() g where g.name = 'p_payload'), 2);
select is((select count(*) from public.visits v where v.user_id = pg_temp.her() and v.cafe_id = pg_temp.id('cafe/1') and v.created_at = now()), 1::bigint, 'two drinks at Grove, with punches and XP');
select pg_temp.look('scanned');
-- What is asked with the counter's own secret (staff_...) is the café too, whoever holds the phone.
select is((select string_agg(distinct format('%s, %s%s: %s', c.who, c.name, c.path, c.value), E'\n') from pg_temp.changes('it would show', 'scanned') c
            where c.who not in ('works there', 'owns the café', 'the team') and c.name not like 'staff\_%'),
  null, 'nobody can tell but the café and the team');
select ok(exists (select 1 from pg_temp.changes('it would show', 'scanned') c where c.who = 'owns the café'), 'who do see it');

select * from finish();
rollback;
