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
-- Replaced, from 20261224160000_archive_account.sql: public.delete_my_account. It is this proof and
-- then private.archive_account (20261226110000_erase_accounts.sql), which does the rest.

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
begin
  perform private.require_fresh_sign_in();
  perform private.archive_account(private.require_signed_in());
end;
$$;
