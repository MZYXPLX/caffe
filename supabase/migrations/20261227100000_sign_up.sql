-- Signing in with Google and Apple instead of phone codes (the owner's direction of 23 Dec 2026).
-- The contract is docs/contracts/sign-in.md. Here:
--   private.sign_in_settings      the switches: phone codes, and what a test login may be
--   private.app_terms             the versions of the terms, and who accepted which, and when
--   sign_in_options               what the sign-in screen has to know
--   finish_sign_up                right after signing in: 18 or over, the terms, and Apple's name
--   my_sign_up, leave_sign_up     what is still open; undo an account that was only just made
--   private.before_user_created   Supabase Auth asks it before it makes any account
--   refuse_banned_identity        a trigger: the same for a sign-in that is added to an account
--
-- An address stays in auth.users and auth.identities, which no client can read but through Supabase
-- Auth, for themselves. Nothing here copies it, and nothing should.
--
-- Errors by SQLSTATE, the reason in DETAIL:
--   42501  not signed in
--   22023  version, adult
--   CF104  phone_off   phone numbers and codes are switched off

-- ---------------------------------------------------------------------------
-- The switches. Changed by the team in the SQL editor only (supabase/README.md). A new database
-- starts closed; one that is marked as the test database already keeps what its tests use.
-- ---------------------------------------------------------------------------
create table private.sign_in_settings (
  only_row boolean primary key default true check (only_row),
  -- Sign-in codes by phone, and adding a customer by number at the counter.
  phone_codes boolean not null default false,
  -- What an account with an address and a password may be. none: such accounts are not meant to be
  -- here. customer: no role of any kind (the review database). staff: owner, barista, organiser and
  -- co-host, for our own tests. Never the team.
  test_logins text not null default 'none' check (test_logins in ('none', 'customer', 'staff'))
);
insert into private.sign_in_settings (phone_codes, test_logins)
select t.yes, case when t.yes then 'staff' else 'none' end
  from (select exists (select 1 from private.test_database) as yes) t;

create function private.phone_codes_on()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.phone_codes from private.sign_in_settings s), false)
$$;

create function private.require_phone_codes()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.phone_codes_on() then
    perform private.refuse_event('CF104', 'phone_off', 'phone numbers are switched off');
  end if;
end;
$$;

create function private.test_logins()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.test_logins from private.sign_in_settings s), 'none')
$$;

-- An account that began with an address and a password. Only Supabase Auth writes app_metadata, so
-- nobody can make theirs look like something else.
create function private.is_test_login(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.users a where a.id = p_user and a.raw_app_meta_data ->> 'provider' = 'email')
$$;

-- ---------------------------------------------------------------------------
-- The terms. To bring in a new version: insert into private.app_terms (version) values ('2027-03-01');
-- Everybody is then asked again when the app starts.
-- ---------------------------------------------------------------------------
create table private.app_terms (
  version text primary key check (btrim(version) <> ''),
  -- The version that started last is the current one.
  starts_at timestamptz not null default now()
);
insert into private.app_terms (version) values ('2026-12-23');

create table private.app_terms_acceptances (
  user_id uuid not null references public.users (id) on delete cascade,
  version text not null,
  -- They said they are 18 or over in the same step.
  adult boolean not null check (adult),
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);

create function private.app_terms_version()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select t.version from private.app_terms t
   where t.starts_at <= now()
   order by t.starts_at desc, t.version desc
   limit 1
$$;

create function private.accepted_app_terms(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.app_terms_acceptances a
                  where a.user_id = p_user and a.version = private.app_terms_version())
$$;

-- ---------------------------------------------------------------------------
-- What the app calls
-- ---------------------------------------------------------------------------

-- {terms, phone, email}. For anybody, before signing in.
create function public.sign_in_options()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'terms', private.app_terms_version(),
    'phone', private.phone_codes_on(),
    'email', private.test_logins() <> 'none')
$$;

-- {terms, name, finished, test_login}. terms: the version to accept, null when there is none.
create function public.my_sign_up()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_mine jsonb;
begin
  select jsonb_build_object(
           'terms', case when not private.accepted_app_terms(u.id) then private.app_terms_version() end,
           'name', u.display_name,
           'finished', exists (select 1 from private.app_terms_acceptances a where a.user_id = u.id),
           'test_login', private.is_test_login(u.id))
    into v_mine
    from public.users u
   where u.id = v_user;
  if v_mine is null then
    -- A token outlives its account by up to an hour.
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return v_mine;
end;
$$;

-- They send the version they were shown. Accepting again keeps the first time. The name is what Apple
-- gave the app, which it does once; without it, what Google or Apple gave Supabase. It only ever fills
-- an empty one, and never with an address.
create function public.finish_sign_up(p_version text, p_adult boolean, p_name text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  if p_version is distinct from private.app_terms_version() then
    perform private.refuse_event('22023', 'version', 'these are not the current terms');
  end if;
  if p_adult is distinct from true then
    perform private.refuse_event('22023', 'adult', 'only for people of 18 or over');
  end if;
  if not exists (select 1 from public.users u where u.id = v_user) then
    raise exception 'sign in first' using errcode = '42501';
  end if;

  insert into private.app_terms_acceptances (user_id, version, adult) values (v_user, p_version, true)
  on conflict do nothing;

  update public.users u
     set display_name = n.name
    from (
      select nullif(btrim(left(btrim(regexp_replace(t.name, '\s+', ' ', 'g')), 60)), '') as name
        from (values (1, p_name),
                     (2, (select a.raw_user_meta_data ->> 'full_name' from auth.users a where a.id = v_user)),
                     (3, (select a.raw_user_meta_data ->> 'name' from auth.users a where a.id = v_user))) t(n, name)
       where btrim(t.name) <> '' and t.name !~ '@'
       order by t.n
       limit 1) n
   where u.id = v_user and u.display_name is null and n.name is not null;

  return public.my_sign_up();
end;
$$;

-- True when the account went. Only one that nobody has begun to use: made in the last day with Google
-- or Apple, the terms never accepted, no visit and no role.
create function public.leave_sign_up()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  delete from auth.users a
   where a.id = v_user
     and a.created_at > now() - interval '1 day'
     and coalesce(a.phone, '') = ''
     and a.raw_app_meta_data ->> 'provider' in ('google', 'apple')
     and not exists (select 1 from private.app_terms_acceptances t where t.user_id = a.id)
     and not exists (select 1 from public.visits v where v.user_id = a.id)
     and not exists (select 1 from public.cafe_staff s where s.user_id = a.id)
     and not exists (select 1 from public.community_roles r where r.user_id = a.id)
     and not exists (select 1 from public.admins m where m.user_id = a.id);
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- Before an account is made
-- ---------------------------------------------------------------------------

-- Supabase's "before user created" hook, set in the dashboard and in config.toml. It runs for a first
-- sign-in of any kind, not for one that comes back, and not for an account the team adds in the
-- dashboard: that is how the test logins are made. The app reads the message. Who was banned is
-- private.is_banned_identity's answer (20261226100000_bans.sql).
create function private.before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_provider constant text := event #>> '{user,app_metadata,provider}';
  -- What auth.identities.provider_id will hold.
  v_provider_id constant text := event #>> '{user,user_metadata,sub}';
  v_why text;
begin
  if v_provider in ('google', 'apple') and v_provider_id <> '' then
    if private.is_banned_identity(v_provider, v_provider_id) then
      v_why := 'sign_up_banned';
    end if;
  elsif v_provider = 'phone' then
    if not private.phone_codes_on() then
      v_why := 'sign_up_phone_off';
    elsif private.is_banned_identity(v_provider, event #>> '{user,phone}') then
      v_why := 'sign_up_banned';
    end if;
  else
    v_why := 'sign_up_closed';
  end if;
  if v_why is null then
    return '{}';
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', v_why));
end;
$$;

-- Supabase has no hook for a sign-in that is added to an account ("Add another sign-in", or the same
-- address used with Google and Apple), so the table asks. Supabase Auth answers a PT code with that
-- HTTP status and the message. The account that was banned itself may have its own sign-ins: the team
-- can put it back from the archive, and Supabase refuses it by banned_until.
create function private.refuse_banned_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_banned_identity(new.provider, new.provider_id) and not private.is_banned(new.user_id) then
    raise exception 'sign_up_banned' using errcode = 'PT403', detail = 'banned';
  end if;
  return new;
end;
$$;
revoke all on function private.refuse_banned_identity() from public, anon, authenticated;
create trigger refuse_banned_identity before insert on auth.identities
  for each row when (new.provider not in ('phone', 'email')) execute function private.refuse_banned_identity();

-- ---------------------------------------------------------------------------
-- Who may do what
-- ---------------------------------------------------------------------------
alter table private.sign_in_settings enable row level security;
alter table private.app_terms enable row level security;
alter table private.app_terms_acceptances enable row level security;
revoke all on table private.sign_in_settings, private.app_terms, private.app_terms_acceptances
  from public, anon, authenticated;

revoke all on function
  private.phone_codes_on(),
  private.require_phone_codes(),
  private.test_logins(),
  private.is_test_login(uuid),
  private.app_terms_version(),
  private.accepted_app_terms(uuid),
  private.before_user_created(jsonb),
  public.sign_in_options(),
  public.my_sign_up(),
  public.finish_sign_up(text, boolean, text),
  public.leave_sign_up()
  from public, anon, authenticated;

grant usage on schema private to supabase_auth_admin;
grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;

grant execute on function public.sign_in_options() to anon, authenticated, service_role;
grant execute on function
  public.my_sign_up(),
  public.finish_sign_up(text, boolean, text),
  public.leave_sign_up()
  to authenticated;
