-- C8: what deleting an account takes (7.5), deleting it (7.6, 7.7), and the person's own data (7.3).
--
--   account_losses     the numbers on 7.5, and what stands in the way
--   delete_my_account  deletes it, in one transaction, after a fresh code
--   my_data            everything held about the caller
--
-- What goes with the person, as their foreign keys already say: name, number and sign-in, phones,
-- settings, notifications, cards, XP, season places, challenge progress, reviews (the cafés' scores
-- are worked out again), memberships, roles, announcements they wrote, places at events (the
-- waitlist moves up), people they hid, and messages to their number.
--
-- What stays, with nobody's name: a café's numbers (14.1) and a community's place on the board rest on
-- visits, punches, rewards and attendance, and those rows would go with the account too. They move to
-- a new empty account that nobody can sign in to: no name, no number, a random id, and nothing says
-- whose it was. A staff row that recorded punches stays for the same reason, as "Former staff".
--
-- Deleting the auth user by hand (dashboard, admin API) is unchanged: everything cascades, the
-- café's history of that person included.
--
-- Errors, the reason in DETAIL where the app needs it:
--   42501  not signed in
--   CF050  code: the session was not opened with a code in the last 5 minutes
--   CF051  only_owner or only_organiser

-- ---------------------------------------------------------------------------
-- The ledgers. As in 20261213150000_loyalty_visits.sql, with one change that is allowed: a row may
-- move, whole, to an account that stands in for a deleted one.
-- ---------------------------------------------------------------------------
create or replace function private.ledger_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  if tg_op = 'UPDATE' and new.user_id <> old.user_id
     and to_jsonb(new) - 'user_id' = to_jsonb(old) - 'user_id' then
    if exists (select 1 from auth.users a
                where a.id = new.user_id and a.raw_app_meta_data ? 'stands_in') then
      return new;
    end if;
  end if;
  raise exception '% is append-only', tg_table_name using errcode = '55000';
end;
$$;

-- An empty account for the rows that stay. No phone and no email, so no way to sign in.
create function private.new_stand_in()
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (
    instance_id, id, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    phone_change, phone_change_token, email_change_token_current, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', now(), now(),
    '{"stands_in": true}', '{}', '', '', '', '', '', '', '', ''
  );
  update public.users u set hidden_from_boards = true where u.id = v_id;
  return v_id;
end;
$$;

-- The café or community that would be left with nobody to run it, {kind, name}, or null.
create function private.only_one_running(p_user_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select o.found from (
    select 1 as n, c.name, jsonb_build_object('kind', 'cafe', 'name', c.name) as found
      from public.cafe_staff f
      join public.cafes c on c.id = f.cafe_id
     where f.user_id = p_user_id and f.role = 'owner' and f.removed_at is null
       and not exists (select 1 from public.cafe_staff x
                        where x.cafe_id = f.cafe_id and x.role = 'owner' and x.removed_at is null
                          and x.user_id <> p_user_id)
    union all
    select 2, c.name, jsonb_build_object('kind', 'community', 'name', c.name)
      from public.community_roles r
      join public.communities c on c.id = r.community_id
     where r.user_id = p_user_id
       and not exists (select 1 from public.community_roles x
                        where x.community_id = r.community_id and x.user_id <> p_user_id)
  ) o
  order by o.n, o.name
  limit 1
$$;

-- ---------------------------------------------------------------------------
-- 7.5: {cards, punches, rewards: {count, cafe}, xp, ranked, communities, reviews, events, blocked_by}
--   rewards.cafe  the café, when every ready reward is from the same one
--   xp            this season's; ranked: whether it holds a place others see
--   events        places at events ahead
-- ---------------------------------------------------------------------------
create function public.account_losses()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_xp integer;
begin
  select coalesce(sum(t.xp), 0) into v_xp
    from public.season_totals t join public.seasons s on s.id = t.season_id
   where t.user_id = v_user and s.starts_at <= now() and s.ends_at > now();
  return jsonb_build_object(
    'cards', (select count(*) from public.cards c where c.user_id = v_user),
    'punches', (select coalesce(sum(c.punches), 0) from public.cards c where c.user_id = v_user),
    'rewards', (select jsonb_build_object('count', count(*),
                         'cafe', case when count(distinct r.cafe_id) = 1 then min(c.name) end)
                  from public.rewards r join public.cafes c on c.id = r.cafe_id
                 where r.user_id = v_user and r.redeemed_at is null and r.voided_at is null
                   and r.expires_at > now()),
    'xp', v_xp,
    'ranked', v_xp > 0 and exists (
      select 1 from public.users u where u.id = v_user and not u.hidden_from_boards),
    'communities', (select count(*) from public.community_members m where m.user_id = v_user),
    'reviews', (select count(*) from public.reviews r where r.user_id = v_user and r.removed_at is null),
    'events', (select count(*) from public.event_rsvps r join public.events e on e.id = r.event_id
                where r.user_id = v_user and r.status = 'going' and e.status = 'confirmed'
                  and e.starts_at > now()),
    'blocked_by', private.only_one_running(v_user));
end;
$$;

-- ---------------------------------------------------------------------------
-- 7.6. The code goes to the person's own number and is checked by sign-in (verifyOtp), which opens a
-- session; the token of that session says when, in "amr". A session opened earlier is refused here,
-- also when it has been refreshed since, so an unlocked phone is not enough.
-- ---------------------------------------------------------------------------
create function public.delete_my_account()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_code_counts constant interval := interval '5 minutes';
  v_user uuid := private.require_signed_in();
  v_amr jsonb := (select auth.jwt()) -> 'amr';
  v_phone text;
  v_blocked jsonb;
  v_stand_in uuid;
begin
  if not exists (
    select 1
      from jsonb_array_elements(case jsonb_typeof(v_amr) when 'array' then v_amr else '[]'::jsonb end) m
     where m ->> 'method' = 'otp'
       and to_timestamp((m ->> 'timestamp')::double precision) > now() - c_code_counts
  ) then
    perform private.refuse_event('CF050', 'code', 'a fresh code is needed to delete an account');
  end if;

  -- The cafés and communities they run, so that two people who run one cannot both go at once.
  perform 1 from public.cafes c
    where c.id in (select f.cafe_id from public.cafe_staff f where f.user_id = v_user)
    order by c.id for update;
  perform 1 from public.communities c
    where c.id in (select r.community_id from public.community_roles r where r.user_id = v_user)
    order by c.id for update;
  v_blocked := private.only_one_running(v_user);
  if v_blocked is not null then
    perform private.refuse_event('CF051', 'only_' || case v_blocked ->> 'kind' when 'cafe' then 'owner' else 'organiser' end,
      'somebody else has to run ' || (v_blocked ->> 'name') || ' first');
  end if;

  -- The per-customer lock of visits, then their events, in the order everything else locks them.
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(v_user::text));
  select u.phone into v_phone from public.users u where u.id = v_user for update;
  if not found then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  perform 1 from public.events e
    where e.id in (select r.event_id from public.event_rsvps r where r.user_id = v_user)
    order by e.id for update;

  -- A test account's sample history was never a café's (20261222250000_sample_adopt.sql).
  delete from private.sample_adoptions a where a.user_id = v_user;

  -- Reviews in one go, so that the scores are worked out once; the places, which move the waitlists up.
  delete from public.reviews r where r.user_id = v_user;
  delete from public.event_rsvps r where r.user_id = v_user;

  -- The cafés' and communities' figures, without the person.
  if exists (select 1 from public.visits v where v.user_id = v_user) then
    v_stand_in := private.new_stand_in();
    -- What the counter was answered has the customer's name in it.
    delete from private.visit_results s
     where s.visit_id in (select v.id from public.visits v where v.user_id = v_user);
    update public.visits v set user_id = v_stand_in, device_id = null where v.user_id = v_user;
    update public.rewards r set user_id = v_stand_in where r.user_id = v_user;
    update public.punch_ledger p set user_id = v_stand_in where p.user_id = v_user;
    update public.event_attendance a set user_id = v_stand_in where a.user_id = v_user;
  end if;

  -- Where they worked. A barista needs no account, an owner does.
  delete from private.staff_pins x
   where x.cafe_staff_id in (select f.id from public.cafe_staff f where f.user_id = v_user);
  delete from private.staff_pin_failures x
   where x.cafe_staff_id in (select f.id from public.cafe_staff f where f.user_id = v_user);
  delete from private.staff_shifts x
   where x.cafe_staff_id in (select f.id from public.cafe_staff f where f.user_id = v_user);
  update public.cafe_staff f
     set user_id = null, role = 'barista', display_name = 'Former staff',
         removed_at = coalesce(f.removed_at, greatest(now(), f.created_at))
   where f.user_id = v_user;

  -- These are kept by number, not by account.
  delete from private.card_invites i where i.phone = v_phone;

  -- The sign-in, which signs every phone out, and with it everything else.
  delete from auth.users a where a.id = v_user;
end;
$$;

-- ---------------------------------------------------------------------------
-- Export my data (7.3): {name, phone, joined_at, show_name, hidden_from_boards, home_area, cards,
-- visits, rewards, seasons, challenges, reviews, communities, events, notifications}. The app writes
-- it as text. Nothing in it is about anyone else.
-- ---------------------------------------------------------------------------
create function public.my_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  return (
    select jsonb_build_object(
      'name', u.display_name,
      'phone', u.phone,
      'joined_at', u.created_at,
      'show_name', u.show_name,
      'hidden_from_boards', u.hidden_from_boards,
      'home_area', (select s.home_area from private.person_settings s where s.user_id = v_user),
      'cards', (select coalesce(jsonb_agg(jsonb_build_object(
                    'brand', b.name, 'punches', c.punches, 'since', c.created_at) order by c.created_at, b.name), '[]')
                  from public.cards c join public.brands b on b.id = c.brand_id where c.user_id = v_user),
      'visits', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', v.created_at, 'cafe', c.name, 'drinks', v.drinks, 'undone', v.undone_at is not null)
                    order by v.created_at, v.id), '[]')
                   from public.visits v join public.cafes c on c.id = v.cafe_id where v.user_id = v_user),
      'rewards', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', r.created_at, 'cafe', c.name, 'reward', private.reward_item(r.reward_text),
                    'expires_at', r.expires_at, 'used_at', r.redeemed_at) order by r.created_at, r.id), '[]')
                    from public.rewards r join public.cafes c on c.id = r.cafe_id
                   where r.user_id = v_user and r.voided_at is null),
      'seasons', (select coalesce(jsonb_agg(jsonb_build_object(
                    'season', private.season_month(s.starts_at), 'city', s.city, 'xp', t.xp,
                    'rank', (select o.rank from public.season_results o
                              where o.season_id = s.id and o.user_id = v_user)) order by s.starts_at, s.city), '[]')
                    from public.season_totals t join public.seasons s on s.id = t.season_id
                   where t.user_id = v_user),
      'challenges', (select coalesce(jsonb_agg(jsonb_build_object(
                    'title', h.title, 'done', p.done, 'goal', h.goal) order by h.starts_at, h.title), '[]')
                       from public.challenge_progress p join public.challenges h on h.id = p.challenge_id
                      where p.user_id = v_user),
      'reviews', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', r.edited_at, 'cafe', c.name, 'stars', r.stars, 'coffee', r.coffee,
                    'atmosphere', r.atmosphere, 'service', r.service, 'tags', r.tags, 'text', r.body)
                    order by r.edited_at, r.id), '[]')
                    from public.reviews r join public.cafes c on c.id = r.cafe_id
                   where r.user_id = v_user and r.removed_at is null),
      'communities', (select coalesce(jsonb_agg(jsonb_build_object(
                    'name', c.name, 'since', m.created_at) order by m.created_at, c.name), '[]')
                        from public.community_members m join public.communities c on c.id = m.community_id
                       where m.user_id = v_user),
      'events', (select coalesce(jsonb_agg(jsonb_build_object(
                    'title', e.title, 'starts_at', e.starts_at, 'answer', r.status,
                    'attended', exists (select 1 from public.event_attendance a
                                         where a.event_id = e.id and a.user_id = v_user))
                    order by e.starts_at, e.id), '[]')
                   from public.event_rsvps r join public.events e on e.id = r.event_id where r.user_id = v_user),
      'notifications', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', n.created_at, 'title', n.title, 'body', n.body) order by n.created_at, n.id), '[]')
                          from public.notifications n
                         where n.user_id = v_user and n.created_at > now() - interval '30 days'))
      from public.users u where u.id = v_user);
end;
$$;

revoke all on function private.new_stand_in() from public, anon, authenticated;
revoke all on function private.only_one_running(uuid) from public, anon, authenticated;
revoke all on function public.account_losses() from public, anon, authenticated;
revoke all on function public.delete_my_account() from public, anon, authenticated;
revoke all on function public.my_data() from public, anon, authenticated;
grant execute on function public.account_losses() to authenticated, service_role;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.my_data() to authenticated, service_role;
