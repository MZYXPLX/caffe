-- The review of the whole server before launch. Each part has its checks in test 170.

-- 1. Who reads what ----------------------------------------------------------------------------------

-- A person's visits are their own. The café's people see what the counter and the owner pages give them, and
-- those are functions: neither the app nor the admin reads the table for a café.
drop policy "visits: staff read their café's" on public.visits;

-- Organisers are shown with their community, so not while the team has hidden it. Your own role stays readable.
drop policy "community_roles: signed-in people read" on public.community_roles;
create policy "community_roles: signed-in people read"
  on public.community_roles for select to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from public.communities c where c.id = community_id));

-- 2. The hidden test login ---------------------------------------------------------------------------

-- As before, and never a reviewer either: a reviewer sees people's videos.
create or replace function private.no_role_for_test_login()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is not null and private.is_test_login(new.user_id)
     and (tg_table_name in ('admins', 'verification_reviewers') or private.test_logins() <> 'staff') then
    perform private.refuse_event('CF101', 'test_login', 'a test login may not have this role');
  end if;
  return new;
end;
$$;
create trigger no_role_for_test_login before insert or update of user_id on private.verification_reviewers
  for each row execute function private.no_role_for_test_login();

-- 3. Signing in is with Google or Apple only (D120) --------------------------------------------------

-- An account made with Google or Apple keeps the address one of them gave, and never gets a password. The
-- hosted settings say the same; this holds whatever they are set to. Test logins have an address of their own.
create function private.keep_sign_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_test_login(new.id) or not exists (
       select 1 from auth.identities i where i.user_id = new.id and i.provider in ('google', 'apple')) then
    return new;
  end if;
  if coalesce(new.email, '') <> '' and lower(new.email) is distinct from lower(old.email) and not exists (
       select 1 from auth.identities i
        where i.user_id = new.id and i.provider in ('google', 'apple')
          and lower(i.identity_data ->> 'email') = lower(new.email)) then
    perform private.refuse_event('42501', 'address', 'the address comes from Google or Apple');
  end if;
  if coalesce(new.encrypted_password, '') <> '' and new.encrypted_password is distinct from old.encrypted_password then
    perform private.refuse_event('42501', 'password', 'this account has no password');
  end if;
  return new;
end;
$$;
create trigger keep_sign_in before update of email, encrypted_password on auth.users
  for each row
  when (old.email is distinct from new.email or old.encrypted_password is distinct from new.encrypted_password)
  execute function private.keep_sign_in();

-- 4. How often in a day ------------------------------------------------------------------------------

-- Counts what somebody sends themselves, and refuses past the limit: CF122, with the time from which it works
-- again. The arguments: the name to count under, how many, and the column with who sent it. What the server
-- or the team writes for somebody is not counted.
create function private.limit_per_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is not null and to_jsonb(new) ->> tg_argv[2] = v_user::text then
    perform private.chat_limit(v_user, tg_argv[0], tg_argv[1]::integer, interval '24 hours', 'day');
  end if;
  return new;
end;
$$;

create trigger limit_per_day before insert on private.community_requests
  for each row execute function private.limit_per_day('community_requests_day', '5', 'user_id');
-- A repeating proposal writes up to four.
create trigger limit_per_day before insert on public.event_requests
  for each row execute function private.limit_per_day('event_requests_day', '60', 'requested_by');
create trigger limit_per_day before insert on private.people_reports
  for each row execute function private.limit_per_day('reports_day', '50', 'reporter_id');
create trigger limit_per_day before insert on public.review_reports
  for each row execute function private.limit_per_day('review_reports_day', '50', 'reporter_id');
create trigger limit_per_day before insert on private.person_blocks
  for each row execute function private.limit_per_day('blocks_day', '100', 'user_id');
create trigger limit_per_day before insert on public.hidden_people
  for each row execute function private.limit_per_day('hides_day', '100', 'user_id');

-- As in 20270105150000_payment_proofs.sql, with a limit: each start allows one more picture.
create or replace function public.start_payment_proof(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  p private.payments;
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in first');
  end if;
  perform 1 from public.events e where e.id = p_event_id for update;
  p := private.open_payment(p_event_id, v_user);
  if p.id is null or p.place <> 'held' or p.state not in ('holding', 'again') or p.until <= clock_timestamp()
     or not private.is_verified(v_user) then
    perform private.refuse_event('CF195', 'no_hold', 'no place is held for you to pay for');
  end if;
  perform private.chat_limit(v_user, 'proofs_day', 30, interval '24 hours', 'day');
  -- What began in time is not lost on a slow connection.
  if not p.extended then
    p.until := greatest(p.until, clock_timestamp() + interval '2 minutes');
    p.extended := true;
  end if;
  p.next_proof := v_user || '/' || p.id || '-' || left(gen_random_uuid()::text, 8) || '.jpg';
  perform private.save_payment(p);
  return jsonb_build_object('id', p.id, 'path', p.next_proof);
end;
$$;

revoke all on function private.keep_sign_in(), private.limit_per_day() from public, anon, authenticated;
