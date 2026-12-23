-- Deleting an account archives it (D114). Nothing the app shows changes: the person is signed out on
-- every phone, gone from boards, reviews and communities, and their number is free for a new account,
-- exactly as in 20261223200000_delete_account.sql. What is new is that every row that goes, or loses
-- the person, is written down first, and that the team can put it all back.
--
--   private.archived_accounts   one row per deletion, readable from the SQL editor only
--   private.account_rows        what a deletion takes, found from the foreign keys, not from a list
--   private.restore_account     puts one archive back: select private.restore_account('<archive id>');
--
-- A new table needs nothing here as long as its foreign key to a person says "on delete cascade" or
-- "on delete set null". supabase/tests/46_archive_account.test.sql names any table that does not.
--
-- How long an archive is kept is an open question for the owner. Nothing removes one, on purpose:
-- there is no clean-up job here, and none should be added before that question is answered.

create table private.archived_accounts (
  id uuid primary key default gen_random_uuid(),
  -- No foreign keys to users: the account is gone, and the archive must not go with any account.
  user_id uuid not null,
  phone text,
  archived_at timestamptz not null default now(),
  restored_at timestamptz,
  -- The empty account that holds the visits, rewards, punches and attendance meanwhile.
  stand_in uuid,
  -- {"public.visits": [row, ...], ...}: whole rows, as they were before anything changed.
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  -- Rows of others that only point at the person: [{table, key, column, value}, ...].
  links jsonb not null check (jsonb_typeof(links) = 'array'),
  check (restored_at is null or restored_at >= archived_at)
);
create index archived_accounts_user_id_idx on private.archived_accounts (user_id);
create index archived_accounts_stand_in_idx on private.archived_accounts (stand_in);
alter table private.archived_accounts enable row level security;
revoke all on table private.archived_accounts from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The ledgers. As in 20261223200000_delete_account.sql, and a row may also move, whole, from the
-- account that stands in back to the person it stands in for.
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
                where a.id = new.user_id and a.raw_app_meta_data ? 'stands_in')
       or exists (select 1 from private.archived_accounts a
                   where a.stand_in = old.user_id and a.user_id = new.user_id and a.restored_at is null) then
      return new;
    end if;
  end if;
  raise exception '% is append-only', tg_table_name using errcode = '55000';
end;
$$;

-- ---------------------------------------------------------------------------
-- What a deletion takes
-- ---------------------------------------------------------------------------
create function private.key_columns(p_table regclass)
returns text[]
language sql
stable
set search_path = ''
as $$
  select array_agg(a.attname::text order by a.attnum)
    from pg_catalog.pg_index i
    join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
   where i.indrelid = p_table and i.indisprimary
$$;

-- Starts at the sign-in and follows every foreign key that cascades, to the end; a key that is set to
-- null instead gives a link. Rows that delete_my_account moves or rewrites, and does not delete, are
-- reached the same way, because their keys cascade too.
create function private.account_rows(p_user_id uuid, out data jsonb, out links jsonb)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_queue jsonb;
  v_table text;
  v_from jsonb;
  v_rows jsonb;
  k record;
begin
  links := '[]';

  -- The sign-in, without password, codes and tokens. Sessions are not kept either: a restored person
  -- signs in again.
  select jsonb_build_object('auth.users', jsonb_agg(t.line)) into data
    from (select jsonb_object_agg(e.key, e.value) as line
            from auth.users a cross join lateral jsonb_each(to_jsonb(a)) e
           where a.id = p_user_id and e.value <> 'null'
             and e.key = any (array['id', 'instance_id', 'aud', 'role', 'email', 'email_confirmed_at', 'phone',
               'phone_confirmed_at', 'raw_app_meta_data', 'raw_user_meta_data', 'invited_at', 'last_sign_in_at',
               'created_at', 'updated_at', 'banned_until', 'is_sso_user', 'is_anonymous'])) t;
  data := data || jsonb_build_object('auth.identities', (
    select coalesce(jsonb_agg(to_jsonb(i)), '[]') from auth.identities i where i.user_id = p_user_id));
  v_queue := jsonb_build_array(jsonb_build_object('table', 'auth.users', 'rows', data -> 'auth.users'));

  while jsonb_array_length(v_queue) > 0 loop
    v_table := v_queue -> 0 ->> 'table';
    v_from := v_queue -> 0 -> 'rows';
    v_queue := v_queue - 0;
    for k in
      select c.conrelid::regclass::text as child, c.confdeltype as on_delete, a.attname as col, p.attname as ref,
             private.key_columns(c.conrelid) as key
        from pg_catalog.pg_constraint c
        join pg_catalog.pg_class r on r.oid = c.conrelid
        join pg_catalog.pg_namespace n on n.oid = r.relnamespace
        join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
        join pg_catalog.pg_attribute p on p.attrelid = c.confrelid and p.attnum = c.confkey[1]
       where c.contype = 'f' and c.confrelid = v_table::regclass and cardinality(c.conkey) = 1
         and c.confdeltype in ('c', 'n') and n.nspname <> 'auth'
       order by 1, 3
    loop
      execute format(
        'select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from %s x
          where x.%I in (select p.%I from jsonb_populate_recordset(null::%s, $1) p)',
        k.child, k.col, k.ref, v_table) into v_rows using v_from;
      if k.on_delete = 'c' then
        select coalesce(jsonb_agg(t.value), '[]') into v_rows
          from (select e.value from jsonb_array_elements(v_rows) e
                except select o.value from jsonb_array_elements(coalesce(data -> k.child, '[]')) o) t;
        if v_rows <> '[]' then
          data := data || jsonb_build_object(k.child, coalesce(data -> k.child, '[]') || v_rows);
          v_queue := v_queue || jsonb_build_array(jsonb_build_object('table', k.child, 'rows', v_rows));
        end if;
      else
        links := links || (
          select coalesce(jsonb_agg(jsonb_build_object('table', k.child, 'column', k.col, 'value', e.value -> k.col::text,
                   'key', (select jsonb_object_agg(c.c, e.value -> c.c) from unnest(k.key) c(c)))), '[]')
            from jsonb_array_elements(v_rows) e);
      end if;
    end loop;
  end loop;

  -- Two kinds no foreign key finds: invites, kept by number, and what the person's announcements told
  -- other people, which goes with the announcement (private.tell_announcement).
  select coalesce(jsonb_agg(to_jsonb(i)), '[]') into v_rows
    from private.card_invites i join public.users u on u.phone = i.phone where u.id = p_user_id;
  data := data || jsonb_build_object('private.card_invites', v_rows);
  select coalesce(jsonb_agg(to_jsonb(n)), '[]') into v_rows
    from public.notifications n
   where n.user_id <> p_user_id
     and n.source_key in (select 'announcement:' || (e.value ->> 'id')
                            from jsonb_array_elements(coalesce(data -> 'public.announcements', '[]')) e);
  data := data || jsonb_build_object('public.notifications', coalesce(data -> 'public.notifications', '[]') || v_rows);

  -- A row that is kept whole needs no link as well.
  select coalesce(jsonb_agg(l.value), '[]') into links
    from jsonb_array_elements(links) l
   where not coalesce((data -> (l.value ->> 'table')) @> jsonb_build_array(l.value -> 'key'), false);
end;
$$;

-- ---------------------------------------------------------------------------
-- 7.6. As in 20261223200000_delete_account.sql, with the archive written before anything changes.
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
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
  v_archive uuid;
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

-- ---------------------------------------------------------------------------
-- Putting an archive back
-- ---------------------------------------------------------------------------

-- Archived rows into their table. A row that is there already stays as it is. Gives the rows that could
-- not go back, [{table, key, why}, ...]; one that cannot does not stop the others.
create function private.put_back(p_table text, p_rows jsonb)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_table constant regclass := to_regclass(p_table);
  v_key text[];
  v_cols text;
  v_insert text;
  v_new jsonb;
  v_skipped jsonb;
  v_why text;
  r jsonb;
begin
  if coalesce(p_rows, '[]') = '[]' then
    return '[]';
  end if;
  if v_table is null then
    return jsonb_build_array(jsonb_build_object('table', p_table, 'key', null, 'why', 'this table no longer exists'));
  end if;
  v_key := private.key_columns(v_table);

  execute format($q$
    select coalesce(jsonb_agg(e.r) filter (where t.%2$I is null), '[]'),
           coalesce(jsonb_agg(jsonb_build_object('table', $2, 'why', 'another version is there now', 'key', (
             select jsonb_object_agg(c.c, e.r -> c.c) from unnest($3) c(c))))
             filter (where t.%2$I is not null and not to_jsonb(t) @> e.r), '[]')
      from jsonb_array_elements($1) e(r)
      cross join lateral jsonb_populate_record(null::%1$s, e.r) p
      left join %1$s t on %3$s
  $q$, v_table, v_key[1], (select string_agg(format('t.%1$I = p.%1$I', c.c), ' and ') from unnest(v_key) c(c)))
  into v_new, v_skipped using p_rows, p_table, v_key;
  if v_new = '[]' then
    return v_skipped;
  end if;

  -- The columns the rows have, so that a column added since gets its default.
  select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_cols
    from pg_catalog.pg_attribute a
   where a.attrelid = v_table and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
     and v_new -> 0 ? a.attname::text;
  v_insert := format('insert into %1$s (%2$s) overriding system value select %2$s from jsonb_populate_recordset(null::%1$s, $1)',
    v_table, v_cols);

  begin
    execute v_insert using v_new;
    return v_skipped;
  exception when integrity_constraint_violation or data_exception or raise_exception then
    null;
  end;
  -- By age where the key is a number, because a ledger row can reverse an earlier one.
  for r in select e.value from jsonb_array_elements(v_new) e order by length(e.value ->> 'id'), e.value ->> 'id' loop
    begin
      execute v_insert using jsonb_build_array(r);
    exception when integrity_constraint_violation or data_exception or raise_exception then
      get stacked diagnostics v_why = message_text;
      v_skipped := v_skipped || jsonb_build_array(jsonb_build_object('table', p_table, 'why', v_why, 'key', (
        select jsonb_object_agg(c.c, r -> c.c) from unnest(v_key) c(c))));
    end;
  end loop;
  return v_skipped;
end;
$$;

-- Run by hand in the SQL editor: select private.restore_account('<archived_accounts.id>');
-- Tells nobody and pays no XP: the ledgers come back as they were. The person signs in again with a
-- code. Their old phones stay signed out, and a shift that was open at a counter stays ended. Gives
-- what could not go back, [{table, key, why}, ...], [] when everything did. All or nothing otherwise.
--
-- Errors, the reason in DETAIL:
--   P0002  no archive has this id
--   CF052  restored: it was put back before
--   CF053  phone_in_use: the number has a new account
create function private.restore_account(p_archive_id uuid)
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
  if exists (select 1 from public.users u where u.phone = a.phone)
     or exists (select 1 from auth.users u where u.phone = a.data -> 'auth.users' -> 0 ->> 'phone') then
    perform private.refuse_event('CF053', 'phone_in_use', 'the phone number of this archive has a new account');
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
  -- profile that a new sign-in is given makes way for their own.
  v_some := private.put_back('auth.users', jsonb_build_array((d -> 'auth.users' -> 0) || jsonb_build_object(
    'confirmation_token', '', 'recovery_token', '', 'email_change_token_new', '', 'email_change', '', 'phone_change', '',
    'phone_change_token', '', 'email_change_token_current', '', 'reauthentication_token', '')));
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

revoke all on function private.key_columns(regclass) from public, anon, authenticated;
revoke all on function private.account_rows(uuid) from public, anon, authenticated;
revoke all on function private.put_back(text, jsonb) from public, anon, authenticated;
revoke all on function private.restore_account(uuid) from public, anon, authenticated;
