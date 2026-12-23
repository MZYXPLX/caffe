-- Deleting an account needs a fresh sign-in with Google or Apple, no longer a code by phone.
--
-- What Supabase Auth writes in the token: amr, a list of {method, timestamp}, one for each way the
-- session was opened. Google and Apple are 'oauth', from the phone's own sheet and from the browser
-- alike. Refreshing a token keeps the time, so it is the time of the sign-in.
--
-- Adding a sign-in to an account opens a session with a new 'oauth' too. Whoever holds a stolen session
-- could add their own Google account and delete with that. So the sign-in that was used last, which
-- Supabase marks by its updated_at, must be a day old, unless the account itself began with it.
--
-- Errors, the reason in DETAIL:
--   CF050  sign_in, new_sign_in, or code for an account with a phone number while codes are on
--   CF051  as before
--
-- Replaced, from 20261224160000_archive_account.sql: public.delete_my_account. Only its first check
-- changed. Whoever replaces it next keeps private.require_fresh_sign_in().

create function private.require_fresh_sign_in()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_counts constant interval := interval '5 minutes';
  c_settled constant interval := interval '24 hours';
  v_user uuid := private.require_signed_in();
  v_amr jsonb := (select auth.jwt()) -> 'amr';
  v_by_phone boolean;
  v_method text;
begin
  select u.phone is not null and private.phone_codes_on() into v_by_phone from public.users u where u.id = v_user;
  if not found then
    raise exception 'Sign in first' using errcode = '42501';
  end if;

  select m ->> 'method' into v_method
    from jsonb_array_elements(case jsonb_typeof(v_amr) when 'array' then v_amr else '[]'::jsonb end) m
   where to_timestamp((m ->> 'timestamp')::double precision) > now() - c_counts
     and (m ->> 'method' = 'oauth'
          or (m ->> 'method' = 'otp' and v_by_phone)
          or (m ->> 'method' = 'password' and private.test_logins() <> 'none' and private.is_test_login(v_user)))
   order by m ->> 'method' = 'oauth'
   limit 1;
  if v_method is null then
    perform private.refuse_event('CF050', case when v_by_phone then 'code' else 'sign_in' end,
      'a fresh sign-in is needed to delete an account');
  end if;

  if v_method = 'oauth' and exists (
    select 1
      from (select i.created_at from auth.identities i where i.user_id = v_user
             order by i.updated_at desc nulls last, i.created_at desc limit 1) last
      join auth.users a on a.id = v_user
     where last.created_at > now() - c_settled and last.created_at > a.created_at + interval '1 minute'
  ) then
    perform private.refuse_event('CF050', 'new_sign_in', 'this sign-in was added to the account less than a day ago');
  end if;
end;
$$;
revoke all on function private.require_fresh_sign_in() from public, anon, authenticated;

create or replace function public.delete_my_account()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_phone text;
  v_blocked jsonb;
  v_archive uuid;
  v_stand_in uuid;
begin
  perform private.require_fresh_sign_in();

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

  -- The per-customer lock of visits, then their events, in the order everything else locks them. The
  -- lock on the person also keeps out new rows that point at them, so the archive misses none.
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(v_user::text));
  select u.phone into v_phone from public.users u where u.id = v_user for update;
  if not found then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  perform 1 from public.events e
    where e.id in (select r.event_id from public.event_rsvps r where r.user_id = v_user)
    order by e.id for update;

  insert into private.archived_accounts (user_id, phone, data, links)
  select v_user, v_phone, r.data, r.links from private.account_rows(v_user) r
  returning id into v_archive;

  -- A test account's sample history was never a café's (20261222250000_sample_adopt.sql).
  delete from private.sample_adoptions a where a.user_id = v_user;

  -- Reviews in one go, so that the scores are worked out once; the places, which move the waitlists up.
  delete from public.reviews r where r.user_id = v_user;
  delete from public.event_rsvps r where r.user_id = v_user;

  -- The cafés' and communities' figures, without the person.
  if exists (select 1 from public.visits v where v.user_id = v_user) then
    v_stand_in := private.new_stand_in();
    update private.archived_accounts a set stand_in = v_stand_in where a.id = v_archive;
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
