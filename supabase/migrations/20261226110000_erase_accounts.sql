-- A deleted account is erased for good after 30 days (the owner's direction of 23 Dec 2026, which changes
-- D114). The contract is docs/contracts/erase-and-ban.md.
--
--   private.archive_account    what a deletion does, for delete_my_account and for the team
--   private.restore_account    as before until the erase; after it, says that it cannot
--   private.erase_accounts     a step of the daily job: every archive that is due
--   private.erase_files        another: asks the storage service to delete their files
--
-- What stays of a person: the empty account with their visits, punches, rewards and attendance, which
-- nothing connects to them any more, and for a banned person the hash of the sign-in. XP does not stay:
-- it has always gone with the account, because an empty account with XP would stand on the leaderboard.
--
-- Files are the storage service's: deleting its row in SQL would leave the file behind. So the job asks
-- over HTTP (pg_net) and looks the next night whether they are gone. The vault needs two secrets for it:
-- project_url and service_role_key (supabase/README.md). Until they are there the files wait, and the
-- log of the daily job says so.

create extension if not exists pg_net with schema extensions;

-- An archive that is there already gets its 30 days from the day this runs.
alter table private.archived_accounts
  alter column user_id drop not null,
  add column erase_after timestamptz not null default now() + interval '30 days',
  add column erased_at timestamptz,
  -- The empty row stays, so that restore_account can say what became of it.
  add constraint archived_accounts_erased check (
    erased_at is null or (num_nonnulls(user_id, phone, stand_in) = 0 and data = '{}' and links = '[]'));
create index archived_accounts_erase_idx on private.archived_accounts (erase_after) where erased_at is null;

-- Files to be deleted, until they are.
create table private.files_to_erase (
  bucket_id text not null,
  path text not null,
  since timestamptz not null default now(),
  primary key (bucket_id, path)
);
alter table private.files_to_erase enable row level security;
revoke all on table private.files_to_erase from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The 30 days
-- ---------------------------------------------------------------------------

-- What public.delete_my_account does (20261224160000_archive_account.sql) after it knows that the person
-- is there. It asks for no proof: whoever calls it has to.
create function private.archive_account(p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_phone text;
  v_blocked jsonb;
  v_archive uuid;
  v_stand_in uuid;
begin
  if not private.is_person(p_user_id) then
    perform private.refuse_event('P0002', 'not_found', 'no such person');
  end if;

  -- The cafés and communities they run, so that two people who run one cannot both go at once.
  perform 1 from public.cafes c
    where c.id in (select f.cafe_id from public.cafe_staff f where f.user_id = p_user_id)
    order by c.id for update;
  perform 1 from public.communities c
    where c.id in (select r.community_id from public.community_roles r where r.user_id = p_user_id)
    order by c.id for update;
  v_blocked := private.only_one_running(p_user_id);
  if v_blocked is not null then
    perform private.refuse_event('CF051', 'only_' || case v_blocked ->> 'kind' when 'cafe' then 'owner' else 'organiser' end,
      'somebody else has to run ' || (v_blocked ->> 'name') || ' first');
  end if;

  -- The per-customer lock of visits, then their events, in the order everything else locks them. The
  -- lock on the person also keeps out new rows that point at them, so the archive misses none.
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(p_user_id::text));
  select u.phone into v_phone from public.users u where u.id = p_user_id for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such person');
  end if;
  perform 1 from public.events e
    where e.id in (select r.event_id from public.event_rsvps r where r.user_id = p_user_id)
    order by e.id for update;

  insert into private.archived_accounts (user_id, phone, data, links)
  select p_user_id, v_phone, r.data, r.links from private.account_rows(p_user_id) r
  returning id into v_archive;

  -- A test account's sample history was never a café's (20261222250000_sample_adopt.sql).
  delete from private.sample_adoptions a where a.user_id = p_user_id;

  -- Reviews in one go, so that the scores are worked out once; the places, which move the waitlists up.
  delete from public.reviews r where r.user_id = p_user_id;
  delete from public.event_rsvps r where r.user_id = p_user_id;

  -- The cafés' and communities' figures, without the person.
  if exists (select 1 from public.visits v where v.user_id = p_user_id) then
    v_stand_in := private.new_stand_in();
    update private.archived_accounts a set stand_in = v_stand_in where a.id = v_archive;
    -- What the counter was answered has the customer's name in it.
    delete from private.visit_results s
     where s.visit_id in (select v.id from public.visits v where v.user_id = p_user_id);
    update public.visits v set user_id = v_stand_in, device_id = null where v.user_id = p_user_id;
    update public.rewards r set user_id = v_stand_in where r.user_id = p_user_id;
    update public.punch_ledger p set user_id = v_stand_in where p.user_id = p_user_id;
    update public.event_attendance a set user_id = v_stand_in where a.user_id = p_user_id;
  end if;

  -- Where they worked. A barista needs no account, an owner does.
  delete from private.staff_pins x
   where x.cafe_staff_id in (select f.id from public.cafe_staff f where f.user_id = p_user_id);
  delete from private.staff_pin_failures x
   where x.cafe_staff_id in (select f.id from public.cafe_staff f where f.user_id = p_user_id);
  delete from private.staff_shifts x
   where x.cafe_staff_id in (select f.id from public.cafe_staff f where f.user_id = p_user_id);
  update public.cafe_staff f
     set user_id = null, role = 'barista', display_name = 'Former staff',
         removed_at = coalesce(f.removed_at, greatest(now(), f.created_at))
   where f.user_id = p_user_id;

  -- These are kept by number, not by account.
  delete from private.card_invites i where i.phone = v_phone;

  -- The sign-in, which signs every phone out, and with it everything else.
  delete from auth.users a where a.id = p_user_id;
end;
$$;

-- As in 20261224160000_archive_account.sql, and:
--   CF053  sign_in_in_use: the Google or Apple account has a new account
--   CF054  erased: the 30 days are over
create or replace function private.restore_account(p_archive_id uuid)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  -- After everything else: these two work things out from the rest, and a notice is about something.
  c_last constant text[] := array['private.sample_adoptions', 'public.season_results', 'public.notifications'];
  v_quiet constant text := current_setting('commotion.tell_nobody', true);
  a private.archived_accounts;
  d jsonb;
  v_skipped jsonb := '[]';
  v_some jsonb;
  v_left text[];
  v_table text;
  v_count integer;
  v_why text;
  r record;
begin
  select x.* into a from private.archived_accounts x where x.id = p_archive_id for update;
  if not found then
    raise exception 'no archived account has this id' using errcode = 'P0002';
  end if;
  if a.restored_at is not null then
    perform private.refuse_event('CF052', 'restored', 'this account was put back on ' || a.restored_at);
  end if;
  if a.erased_at is not null then
    perform private.refuse_event('CF054', 'erased',
      'this account was erased for good on ' || a.erased_at || ' and cannot be put back');
  end if;
  if exists (select 1 from public.users u where u.phone = a.phone)
     or exists (select 1 from auth.users u where u.phone = a.data -> 'auth.users' -> 0 ->> 'phone') then
    perform private.refuse_event('CF053', 'phone_in_use', 'the phone number of this archive has a new account');
  end if;
  if exists (select 1 from auth.identities i join jsonb_array_elements(coalesce(a.data -> 'auth.identities', '[]')) e
               on i.provider = e.value ->> 'provider' and i.provider_id = e.value ->> 'provider_id') then
    perform private.refuse_event('CF053', 'sign_in_in_use', 'the Google or Apple account of this archive has a new account');
  end if;
  perform set_config('commotion.tell_nobody', 'on', true);
  d := a.data;

  -- The locks of delete_my_account, in its order.
  perform 1 from public.cafes c
    where c.id::text in (select e.value ->> 'cafe_id' from jsonb_array_elements(coalesce(d -> 'public.cafe_staff', '[]')) e)
    order by c.id for update;
  perform 1 from public.communities c
    where c.id::text in (select e.value ->> 'community_id' from jsonb_array_elements(coalesce(d -> 'public.community_roles', '[]')) e)
    order by c.id for update;
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(a.user_id::text));
  perform 1 from public.events e
    where e.id::text in (select x.value ->> 'event_id' from jsonb_array_elements(coalesce(d -> 'public.event_rsvps', '[]')) x
                         union select l.value -> 'key' ->> 'id' from jsonb_array_elements(a.links) l where l.value ->> 'table' = 'public.events')
    order by e.id for update;

  -- The sign-in and the person. The empty strings are what sign-in expects where there is no code. The
  -- profile that a new sign-in is given makes way for their own. A ban counts as it is now: it can have
  -- been set or lifted while the account was away.
  v_some := private.put_back('auth.users', jsonb_build_array((d -> 'auth.users' -> 0) || jsonb_build_object(
    'confirmation_token', '', 'recovery_token', '', 'email_change_token_new', '', 'email_change', '', 'phone_change', '',
    'phone_change_token', '', 'email_change_token_current', '', 'reauthentication_token', '',
    'banned_until', case when private.is_banned(a.user_id) then now() + interval '100 years' end)));
  if v_some <> '[]' then
    perform private.refuse_event('CF053', 'phone_in_use', 'the sign-in could not be put back: ' || (v_some -> 0 ->> 'why'));
  end if;
  v_skipped := v_skipped || private.put_back('auth.identities', d -> 'auth.identities');
  delete from public.users u where u.id = a.user_id;
  v_some := private.put_back('public.users', d -> 'public.users');
  if v_some <> '[]' then
    raise exception 'the profile could not be put back: %', v_some -> 0 ->> 'why';
  end if;

  -- Phones come back signed out, with no address for pushes; a new sign-in gives both again.
  v_skipped := v_skipped || private.put_back('public.devices', (
    select jsonb_agg(e.value || jsonb_build_object('push_token', null,
             'revoked_at', coalesce(e.value ->> 'revoked_at', a.archived_at::text)))
      from jsonb_array_elements(d -> 'public.devices') e));

  -- What stood on the empty account, which then goes.
  if a.stand_in is not null then
    update public.visits v set user_id = a.user_id, device_id = p.device_id
      from jsonb_populate_recordset(null::public.visits, d -> 'public.visits') p
     where v.id = p.id and v.user_id = a.stand_in;
    update public.visits v set user_id = a.user_id where v.user_id = a.stand_in;
    update public.rewards w set user_id = a.user_id where w.user_id = a.stand_in;
    update public.punch_ledger p set user_id = a.user_id where p.user_id = a.stand_in;
    update public.event_attendance t set user_id = a.user_id where t.user_id = a.stand_in;
    delete from auth.users u where u.id = a.stand_in;
  end if;

  -- Where they worked. Somebody else may have the name at the counter by now: the row then stays
  -- "Former staff", and private.put_back reports it.
  for r in select p.* from jsonb_populate_recordset(null::public.cafe_staff, d -> 'public.cafe_staff') p loop
    begin
      update public.cafe_staff f
         set user_id = r.user_id, role = r.role, display_name = r.display_name, removed_at = r.removed_at
       where f.id = r.id and f.user_id is null;
    exception when unique_violation then
      null;
    end;
  end loop;
  d := d || jsonb_build_object('private.staff_shifts', (
    select coalesce(jsonb_agg(e.value || jsonb_build_object('ended_at', coalesce(e.value ->> 'ended_at',
             least(a.archived_at, (e.value ->> 'expires_at')::timestamptz)::text))), '[]')
      from jsonb_array_elements(coalesce(d -> 'private.staff_shifts', '[]')) e));

  -- A place at an event to come, if there is still one. Who came already has theirs.
  v_some := '[]';
  for r in select p.*, to_jsonb(p) as line
             from jsonb_populate_recordset(null::public.event_rsvps, d -> 'public.event_rsvps') p loop
    if r.status = 'going'
       and exists (select 1 from public.events e where e.id = r.event_id and e.status = 'confirmed'
                      and e.starts_at > now() and public.places_left(e) = 0)
       and not exists (select 1 from public.event_attendance t where t.event_id = r.event_id and t.user_id = a.user_id) then
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('table', 'public.event_rsvps',
        'why', 'the event is full', 'key', jsonb_build_object('event_id', r.event_id, 'user_id', r.user_id)));
    else
      v_some := v_some || jsonb_build_array(r.line);
    end if;
  end loop;
  d := d || jsonb_build_object('public.event_rsvps', v_some);

  -- What an announcement told other people comes back read, so that nobody sees something new.
  d := d || jsonb_build_object('public.notifications', (
    select coalesce(jsonb_agg(case when e.value ->> 'user_id' = a.user_id::text then e.value
                              else e.value || jsonb_build_object('read_at', coalesce(e.value ->> 'read_at', now()::text)) end), '[]')
      from jsonb_array_elements(d -> 'public.notifications') e));

  -- Every other table, each after the tables it points at.
  select array_agg(k.k order by k.k) into v_left
    from jsonb_object_keys(d) k(k)
   where k.k <> all (c_last || array['auth.users', 'auth.identities', 'public.users', 'public.devices']);
  while cardinality(v_left) > 0 loop
    select t.t into v_table
      from unnest(v_left) t(t)
     order by exists (select 1 from pg_catalog.pg_constraint c
                       where c.contype = 'f' and c.conrelid = to_regclass(t.t) and c.confrelid <> c.conrelid
                         and c.confrelid in (select to_regclass(o.o) from unnest(v_left) o(o))), t.t
     limit 1;
    v_skipped := v_skipped || private.put_back(v_table, d -> v_table);
    v_left := array_remove(v_left, v_table);
  end loop;
  delete from private.staff_pins x using public.cafe_staff f
   where f.id = x.cafe_staff_id and f.user_id is null
     and f.id::text in (select e.value ->> 'id' from jsonb_array_elements(coalesce(d -> 'public.cafe_staff', '[]')) e);

  -- Totals follow the ledgers, also when a ledger row could not come back.
  if v_skipped @> '[{"table": "public.punch_ledger"}]' then
    update public.cards c
       set punches = greatest(0, l.punches), slots = case when l.punches > 0 then c.slots end
      from (select k.brand_id, coalesce(sum(p.delta), 0)::integer as punches
              from public.cards k left join public.punch_ledger p on p.user_id = k.user_id and p.brand_id = k.brand_id
             where k.user_id = a.user_id group by k.brand_id) l
     where c.user_id = a.user_id and c.brand_id = l.brand_id;
  end if;
  if v_skipped @> '[{"table": "public.xp_ledger"}]' then
    update public.season_totals t set xp = greatest(0, l.xp)
      from (select s.season_id, coalesce(sum(x.delta), 0)::integer as xp
              from public.season_totals s left join public.xp_ledger x on x.user_id = s.user_id and x.season_id = s.season_id
             where s.user_id = a.user_id group by s.season_id) l
     where t.user_id = a.user_id and t.season_id = l.season_id;
  end if;

  -- A sample history closes its past seasons again (private.sample_adoption_added), which gives the
  -- person their places but not whether they saw them.
  v_skipped := v_skipped || private.put_back('private.sample_adoptions', d -> 'private.sample_adoptions');
  update public.season_results o set seen_at = p.seen_at
    from jsonb_populate_recordset(null::public.season_results, d -> 'public.season_results') p
   where o.season_id = p.season_id and o.user_id = p.user_id and o.seen_at is null and p.seen_at is not null;
  v_skipped := v_skipped || private.put_back('public.season_results', d -> 'public.season_results');
  v_skipped := v_skipped || private.put_back('public.notifications', d -> 'public.notifications');

  -- Rows of others that pointed at them.
  for r in select l.value ->> 'table' as tab, l.value ->> 'column' as col, l.value -> 'key' as key, l.value -> 'value' as val
             from jsonb_array_elements(a.links) l loop
    v_why := 'this row is gone, or points at somebody else';
    v_count := 0;
    if to_regclass(r.tab) is not null then
      begin
        execute format('update %1$s t set %2$I = p.%2$I from jsonb_populate_record(null::%1$s, $1) p
                         where %3$s and (t.%2$I is null or t.%2$I = p.%2$I)', r.tab, r.col,
          (select string_agg(format('t.%1$I = p.%1$I', k.k), ' and ') from jsonb_object_keys(r.key) k(k)))
          using r.key || jsonb_build_object(r.col, r.val);
        get diagnostics v_count = row_count;
      exception when integrity_constraint_violation or data_exception or raise_exception then
        get stacked diagnostics v_why = message_text;
      end;
    end if;
    if v_count = 0 then
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('table', r.tab, 'column', r.col, 'key', r.key, 'why', v_why));
    end if;
  end loop;

  -- Somebody who was waiting may find room now.
  for r in select p.event_id from jsonb_populate_recordset(null::public.event_rsvps, d -> 'public.event_rsvps') p
            where p.status = 'waitlist' order by p.event_id loop
    perform private.move_up_waitlist(r.event_id);
  end loop;

  update private.archived_accounts x set restored_at = now() where x.id = a.id;
  perform set_config('commotion.tell_nobody', coalesce(v_quiet, ''), true);
  return v_skipped;
end;
$$;

-- The photos of a deleted account: private.may_read_photo refuses everybody, because nobody owns them.
-- The team may still have to judge a report, until the erase.
create function private.may_read_archived_photo(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
     and coalesce(current_setting('storage.operation', true), '') not like '%list%'
     and exists (select 1 from private.archived_accounts a
                  where a.user_id = private.photo_owner(p_path) and a.restored_at is null)
$$;
revoke all on function private.may_read_archived_photo(text) from public, anon, authenticated;
grant execute on function private.may_read_archived_photo(text) to authenticated;

do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'no storage here: the policy for photos in the archive is left out';
    return;
  end if;
  execute $sql$
    create policy "archived photos: the team only" on storage.objects for select to authenticated
      using (bucket_id = 'person-photos' and private.may_read_archived_photo(name))
  $sql$;
end;
$$;

-- ---------------------------------------------------------------------------
-- The erase
-- ---------------------------------------------------------------------------

-- One archive, if it is due. Whether it erased anything.
create function private.erase_archive(p_archive_id uuid)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
declare
  a private.archived_accounts;
begin
  select x.* into a from private.archived_accounts x
   where x.id = p_archive_id and x.erased_at is null and x.erase_after <= now() for update;
  if not found then
    return false;
  end if;

  -- An account that was put back lives: only the old copy of it goes.
  if a.restored_at is null and not exists (select 1 from auth.users u where u.id = a.user_id) then
    -- Again, although the ban wrote them: a sign-in may have been added since.
    if private.is_banned(a.user_id) then
      insert into private.banned_identities (hash)
      select private.identity_hash(i.provider, i.provider_id) from private.account_identities(a.user_id) i
      on conflict do nothing;
    end if;
    delete from private.account_bans b where b.user_id = a.user_id;

    -- Everything in the folder with their id, in every bucket.
    if to_regclass('storage.objects') is not null then
      insert into private.files_to_erase (bucket_id, path)
      select o.bucket_id, o.name from storage.objects o where o.name like a.user_id::text || '/%'
      on conflict do nothing;
    end if;

    -- Reports about them hold their name, photos and answers. What they wrote in a report about somebody
    -- else goes too; the report itself stays. So does what the team wrote about them on a flag.
    delete from private.people_reports r using jsonb_array_elements(a.links) l
     where l.value ->> 'table' = 'private.people_reports' and l.value ->> 'column' = 'person_id'
       and r.id::text = l.value -> 'key' ->> 'id';
    update private.people_reports r set note = '' from jsonb_array_elements(a.links) l
     where l.value ->> 'table' = 'private.people_reports' and l.value ->> 'column' = 'reporter_id'
       and r.id::text = l.value -> 'key' ->> 'id';
    update public.review_reports r set note = '' from jsonb_array_elements(a.links) l
     where l.value ->> 'table' = 'public.review_reports' and l.value ->> 'column' = 'reporter_id'
       and r.id::text = l.value -> 'key' ->> 'id';
    update public.flags f set note = null from jsonb_array_elements(a.links) l
     where l.value ->> 'table' = 'public.flags' and l.value ->> 'column' = 'user_id'
       and f.id::text = l.value -> 'key' ->> 'id';

    -- What the sign-in service keeps without a key to the account: its log, with the number in it, and
    -- sign-ins that were begun.
    if to_regclass('auth.audit_log_entries') is not null then
      delete from auth.audit_log_entries e
       where e.payload ->> 'actor_id' = a.user_id::text or e.payload -> 'traits' ->> 'user_id' = a.user_id::text;
    end if;
    if to_regclass('auth.flow_state') is not null then
      delete from auth.flow_state f where f.user_id = a.user_id;
    end if;
  end if;

  update private.archived_accounts x
     set erased_at = now(), user_id = null, phone = null, stand_in = null, data = '{}', links = '[]'
   where x.id = a.id;
  return true;
end;
$$;

-- Every archive that is due, each on its own: one that fails is as it was, the others go, and the next
-- night tries again. Gives what failed, by the archive's id, or null.
create function private.erase_accounts()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id uuid;
  v_failed text;
begin
  for v_id in select x.id from private.archived_accounts x
               where x.erased_at is null and x.erase_after <= now() order by x.erase_after, x.id loop
    begin
      perform private.erase_archive(v_id);
    exception when others then
      v_failed := concat_ws('; ', v_failed, v_id || ' ' || sqlstate || ' ' || sqlerrm);
    end;
  end loop;
  -- An account that was deleted by hand has no archive, and nothing to wait for.
  delete from private.account_bans b
   where not exists (select 1 from auth.users u where u.id = b.user_id)
     and not exists (select 1 from private.archived_accounts x where x.user_id = b.user_id);
  return 'not erased: ' || v_failed;
end;
$$;

-- Forgets the files that are gone and asks the storage service to delete the others. It hears no answer:
-- the next run looks. Gives why files are still there, or null.
create function private.erase_files()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_url text := (select rtrim(s.decrypted_secret, '/') from vault.decrypted_secrets s where s.name = 'project_url');
  v_key text := (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'service_role_key');
  v_waiting integer;
begin
  if to_regclass('storage.objects') is null then
    return null;
  end if;
  delete from private.files_to_erase f
   where not exists (select 1 from storage.objects o where o.bucket_id = f.bucket_id and o.name = f.path);
  select count(*) into v_waiting from private.files_to_erase;
  if v_waiting = 0 then
    return null;
  end if;
  if v_url is null or v_key is null then
    return v_waiting || ' files wait: the vault needs project_url and service_role_key';
  end if;

  perform net.http_delete(
      url := v_url || '/storage/v1/object/' || f.bucket_id || '/' || f.path,
      headers := jsonb_build_object('apikey', v_key, 'Authorization', 'Bearer ' || v_key),
      timeout_milliseconds := 20000)
    from (select x.bucket_id, x.path from private.files_to_erase x order by x.since, x.path limit 500) f;

  -- Asked last night at the latest, and still there.
  select count(*) into v_waiting from private.files_to_erase f where f.since < now() - interval '12 hours';
  if v_waiting > 0 then
    return v_waiting || ' files are still there a night after the storage service was asked to delete them';
  end if;
  return null;
end;
$$;

revoke all on function private.archive_account(uuid), private.restore_account(uuid), private.erase_archive(uuid),
  private.erase_accounts(), private.erase_files() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The daily job, with the two steps last. As in 20261225100000_flag_queue.sql otherwise.
-- ---------------------------------------------------------------------------
create or replace function private.daily_step(p_step text)
returns setof private.daily_job_log
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_error text;
begin
  begin
    case p_step
      when 'close_seasons' then
        perform public.close_ended_seasons();
      when 'open_month' then
        perform private.open_month();
      when 'cafe_scores' then
        -- A review weighs less with age, so scores move with no new review.
        perform private.refresh_cafe_scores();
      when 'old_notifications' then
        perform public.delete_old_notifications();
      when 'rewards_ending' then
        perform private.tell_rewards_ending();
      when 'season_ending' then
        perform private.tell_season_ending();
      when 'find_flags' then
        perform private.find_flags();
      when 'erase_accounts' then
        -- These two go on past a failure, and give it back for the log.
        v_error := private.erase_accounts();
      when 'erase_files' then
        v_error := private.erase_files();
    end case;
  exception when others then
    v_error := sqlstate || ' ' || sqlerrm;
    raise warning 'daily job, step %: %', p_step, v_error;
  end;
  return query
    insert into private.daily_job_log as l (step, error) values (p_step, v_error) returning l.*;
end;
$$;

create or replace function private.daily_job()
returns setof private.daily_job_log
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_step text;
begin
  foreach v_step in array array['close_seasons', 'open_month', 'cafe_scores', 'old_notifications',
                                'rewards_ending', 'season_ending', 'find_flags',
                                'erase_accounts', 'erase_files'] loop
    return query select * from private.daily_step(v_step);
  end loop;
end;
$$;

select cron.schedule('commotion-daily-erase-accounts', '36 19 * * *', $$select private.daily_step('erase_accounts')$$);
select cron.schedule('commotion-daily-erase-files', '39 19 * * *', $$select private.daily_step('erase_files')$$);
