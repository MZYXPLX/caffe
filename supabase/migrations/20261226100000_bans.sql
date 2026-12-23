-- Bans (the owner's direction of 23 Dec 2026). The team bans an account with a reason; the person is
-- signed out, cannot sign back in and cannot use the API with what is left of their token. Of a banned
-- person whose account is erased only a keyed hash of the sign-in stays, so that the same sign-in is
-- refused later. The contract is docs/contracts/erase-and-ban.md.
--
--   private.account_bans          who was banned, by whom, why, and whether it was lifted
--   private.banned_identities     the hashes, and nothing else
--   private.is_banned_identity    for the sign-in job, before an account or a sign-in is made
--   public.check_request          runs before every request to the API and refuses a banned caller
--   team_ban_person, team_lift_ban, team_bans      for the admin
--
-- Refusals, the word in DETAIL: CF100 banned; 55000 already_banned, not_banned, on_team; 22023 reason;
-- P0002 not_found.

-- ---------------------------------------------------------------------------
-- The key of the hashes: made here, once per database, and kept in the vault, whose own key is outside
-- the database. Without it a hash says nothing, so a copy of the tables alone tells nobody who it is.
-- It must never change: with another key the hashes that are there match nobody.
-- ---------------------------------------------------------------------------
create extension if not exists supabase_vault with schema vault;

do $$
begin
  if not exists (select 1 from vault.secrets s where s.name = 'banned_identity_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'banned_identity_key',
      'Key of private.banned_identities. Never change or remove it.');
  end if;
end;
$$;

create table private.account_bans (
  id uuid primary key default gen_random_uuid(),
  -- No foreign key: a ban outlasts the account until the archive is erased.
  user_id uuid not null,
  -- For the team only. The person does not read it.
  reason text not null check (char_length(reason) between 1 and 300),
  banned_at timestamptz not null default now(),
  banned_by uuid references public.users (id) on delete set null,
  lifted_at timestamptz,
  lifted_by uuid references public.users (id) on delete set null
);
create unique index account_bans_one_now on private.account_bans (user_id) where lifted_at is null;

create table private.banned_identities (
  hash bytea primary key
);

alter table private.account_bans enable row level security;
alter table private.banned_identities enable row level security;
revoke all on table private.account_bans, private.banned_identities from public, anon, authenticated;

alter table private.people_reports drop constraint people_reports_status_check;
alter table private.people_reports add constraint people_reports_status_check
  check (status in ('open', 'dismissed', 'photo_removed', 'prompt_cleared', 'suspended', 'banned',
    'hangout_removed', 'message_removed'));

-- ---------------------------------------------------------------------------
-- Whose sign-in it is
-- ---------------------------------------------------------------------------

-- A phone counts by its digits, so with and without the plus are the same.
create function private.identity_hash(p_provider text, p_provider_id text)
returns bytea
language sql
stable
security definer
set search_path = ''
as $$
  select extensions.hmac(
           p_provider || ':' || case p_provider when 'phone' then regexp_replace(p_provider_id, '\D', '', 'g') else p_provider_id end,
           k.decrypted_secret, 'sha256')
    from vault.decrypted_secrets k
   where k.name = 'banned_identity_key'
$$;

-- The one check for the sign-in: whether this Google or Apple account, or this phone number, belongs to
-- somebody who was banned.
create function private.is_banned_identity(p_provider text, p_provider_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.banned_identities b
                  where b.hash = private.identity_hash(p_provider, p_provider_id))
$$;

-- Every way into an account, also one that was deleted and is still in the archive. For a phone and an
-- email Supabase keeps the account's own id as provider_id: the number itself is taken, and an email,
-- which a person can change, is left out.
create function private.account_identities(p_user uuid)
returns table (provider text, provider_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.provider, i.provider_id from auth.identities i
   where i.user_id = p_user and i.provider not in ('phone', 'email')
  union
  select 'phone', u.phone from auth.users u where u.id = p_user and u.phone <> ''
  union
  select e.value ->> 'provider', e.value ->> 'provider_id'
    from private.archived_accounts a, jsonb_array_elements(coalesce(a.data -> 'auth.identities', '[]')) e
   where a.user_id = p_user and a.restored_at is null and e.value ->> 'provider' not in ('phone', 'email')
  union
  select 'phone', a.phone from private.archived_accounts a
   where a.user_id = p_user and a.restored_at is null and a.phone <> ''
$$;

create function private.is_banned(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.account_bans b where b.user_id = p_user and b.lifted_at is null)
$$;

revoke all on function private.identity_hash(text, text), private.is_banned_identity(text, text),
  private.account_identities(uuid), private.is_banned(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- What a banned account cannot do. Supabase refuses the sign-in and a new token (banned_until). A token
-- that was given before works up to an hour, so the two services that take it look here.
-- ---------------------------------------------------------------------------

-- PostgREST calls it before every request, inside its transaction. One place for every function and
-- table, also the ones added later. There can be only one such function: add to this one.
create function public.check_request()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.is_banned((select auth.uid())) then
    perform private.refuse_event('CF100', 'banned', 'this account is banned');
  end if;
end;
$$;
revoke all on function public.check_request() from public;
grant execute on function public.check_request() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.check_request';
notify pgrst, 'reload config';

-- The storage service asks its policies. This one narrows every other.
grant execute on function private.is_banned(uuid) to authenticated;
do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'no storage here: the policy for banned accounts is left out';
    return;
  end if;
  execute $sql$
    create policy "banned accounts: nothing" on storage.objects as restrictive for all to authenticated
      using (not private.is_banned((select auth.uid()))) with check (not private.is_banned((select auth.uid())))
  $sql$;
end;
$$;

-- ---------------------------------------------------------------------------
-- The team
-- ---------------------------------------------------------------------------

-- Also somebody who deleted their account to get away from a report, while the archive is there, and the
-- account they made since with the same sign-in. What they wrote stays: the team has other tools for that.
create function public.team_ban_person(p_person_id uuid, p_reason text, p_report_ids uuid[] default '{}')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v_id uuid;
begin
  perform private.require_team();
  v_reason := private.team_reason(p_reason);
  if not private.is_person(p_person_id)
     and not exists (select 1 from private.archived_accounts a where a.user_id = p_person_id and a.restored_at is null) then
    perform private.refuse_event('P0002', 'not_found', 'no such person');
  end if;
  if private.is_banned(p_person_id) then
    perform private.refuse_event('55000', 'already_banned', 'this person is banned already');
  end if;

  insert into private.banned_identities (hash)
  select private.identity_hash(i.provider, i.provider_id) from private.account_identities(p_person_id) i
  on conflict do nothing;

  for v_id in
    select p_person_id
    union
    select x.user_id from auth.identities x
      join private.account_identities(p_person_id) i on i.provider = x.provider and i.provider_id = x.provider_id
    union
    select u.id from auth.users u
      join private.account_identities(p_person_id) i on i.provider = 'phone' and ltrim(i.provider_id, '+') = u.phone
  loop
    if exists (select 1 from public.admins a where a.user_id = v_id) then
      perform private.refuse_event('55000', 'on_team', 'take this person off the team first');
    end if;
    insert into private.account_bans (user_id, reason, banned_by) values (v_id, v_reason, (select auth.uid()))
    on conflict (user_id) where lifted_at is null do nothing;

    -- Nothing below finds a row when the account is gone.
    -- Not "infinity": the sign-in service cannot read that.
    update auth.users u set banned_until = now() + interval '100 years' where u.id = v_id;
    delete from auth.sessions s where s.user_id = v_id;
    -- As revoke_device: the counter refuses their code, and no push reaches them.
    delete from private.device_secrets x using public.devices d where d.id = x.device_id and d.user_id = v_id;
    update public.devices d set revoked_at = coalesce(d.revoked_at, now()), push_token = null where d.user_id = v_id;
    -- Their places at events to come go to whoever waits (event_rsvps_place_freed).
    delete from public.event_rsvps r using public.events e
     where e.id = r.event_id and r.user_id = v_id and e.starts_at > now();
  end loop;

  perform private.answer_people_reports(p_report_ids, null, null, 'banned');
end;
$$;

-- They can sign in again, from the start: places at events stay given up.
create function public.team_lift_ban(p_person_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  update private.account_bans b set lifted_at = now(), lifted_by = (select auth.uid())
   where b.user_id = p_person_id and b.lifted_at is null;
  if not found then
    perform private.refuse_event('55000', 'not_banned', 'this person is not banned');
  end if;
  delete from private.banned_identities b
   where b.hash in (select private.identity_hash(i.provider, i.provider_id) from private.account_identities(p_person_id) i);
  update auth.users u set banned_until = null where u.id = p_person_id;
end;
$$;

-- [{person_id, name, reason, since, by, deleted}], the newest first. A ban whose account was erased is
-- not here: nobody knows whose it was.
create function public.team_bans()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'person_id', b.user_id,
             'name', coalesce(a.name, private.customer_name(b.user_id)),
             'reason', b.reason, 'since', b.banned_at,
             'by', (select u.display_name from public.users u where u.id = b.banned_by),
             'deleted', not private.is_person(b.user_id))
             order by b.banned_at desc, b.id), '[]'::jsonb)
      from private.account_bans b
      left join lateral (
        select x.data -> 'public.users' -> 0 ->> 'display_name' as name
          from private.archived_accounts x
         where x.user_id = b.user_id and x.restored_at is null) a on true
     where b.lifted_at is null);
end;
$$;

revoke all on function public.team_ban_person(uuid, text, uuid[]), public.team_lift_ban(uuid), public.team_bans()
  from public, anon, authenticated;
grant execute on function public.team_ban_person(uuid, text, uuid[]), public.team_lift_ban(uuid), public.team_bans()
  to authenticated, service_role;
