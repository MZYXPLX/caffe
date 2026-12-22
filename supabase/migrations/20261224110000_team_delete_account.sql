-- D8: the team deletes a person's account on request, for someone who asks without the app. It is the
-- person's own deletion (20261223200000_delete_account.sql) without their code: the same function
-- does both, so what goes, what stays without a name and who is refused are the same.
--
--   private.account_losses_of   what account_losses said, for a given person
--   private.delete_account      what delete_my_account did after the code, for a given person
--   team_find_account           a person by +92 number, and what deleting takes
--   team_delete_account         deletes, and records that the team did
--   team_account_deletions      the last 50 of those
--
-- The record never says whose account it was. Because of that, a number whose account is gone reads
-- the same as a number that never had one.
--
-- Refusals raise. DETAIL holds the word the admin turns into copy. By SQLSTATE:
--   42501  not the Commotion team
--   P0002  not_found      no such account, or it is already deleted
--   CF051  only_owner or only_organiser
--   22023  bad_source     the request came by WhatsApp or by email
--          note_too_long  more than 200 characters
--          note_names     the note holds the person's number or name

-- ---------------------------------------------------------------------------
-- The shared parts, moved as they were.
-- ---------------------------------------------------------------------------
create function private.account_losses_of(p_user_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_xp integer;
begin
  select coalesce(sum(t.xp), 0) into v_xp
    from public.season_totals t join public.seasons s on s.id = t.season_id
   where t.user_id = p_user_id and s.starts_at <= now() and s.ends_at > now();
  return jsonb_build_object(
    'cards', (select count(*) from public.cards c where c.user_id = p_user_id),
    'punches', (select coalesce(sum(c.punches), 0) from public.cards c where c.user_id = p_user_id),
    'rewards', (select jsonb_build_object('count', count(*),
                         'cafe', case when count(distinct r.cafe_id) = 1 then min(c.name) end)
                  from public.rewards r join public.cafes c on c.id = r.cafe_id
                 where r.user_id = p_user_id and r.redeemed_at is null and r.voided_at is null
                   and r.expires_at > now()),
    'xp', v_xp,
    'ranked', v_xp > 0 and exists (
      select 1 from public.users u where u.id = p_user_id and not u.hidden_from_boards),
    'communities', (select count(*) from public.community_members m where m.user_id = p_user_id),
    'reviews', (select count(*) from public.reviews r where r.user_id = p_user_id and r.removed_at is null),
    'events', (select count(*) from public.event_rsvps r join public.events e on e.id = r.event_id
                where r.user_id = p_user_id and r.status = 'going' and e.status = 'confirmed'
                  and e.starts_at > now()),
    'blocked_by', private.only_one_running(p_user_id));
end;
$$;

create or replace function public.account_losses()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return private.account_losses_of(private.require_signed_in());
end;
$$;

-- False when there is no such person.
create function private.delete_account(p_user_id uuid)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_phone text;
  v_blocked jsonb;
  v_stand_in uuid;
begin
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

  -- The per-customer lock of visits, then their events, in the order everything else locks them.
  perform pg_advisory_xact_lock(hashtext('caffe.visit'), hashtext(p_user_id::text));
  select u.phone into v_phone from public.users u where u.id = p_user_id for update;
  if not found then
    return false;
  end if;
  perform 1 from public.events e
    where e.id in (select r.event_id from public.event_rsvps r where r.user_id = p_user_id)
    order by e.id for update;

  -- A test account's sample history was never a café's (20261222250000_sample_adopt.sql).
  delete from private.sample_adoptions a where a.user_id = p_user_id;

  -- Reviews in one go, so that the scores are worked out once; the places, which move the waitlists up.
  delete from public.reviews r where r.user_id = p_user_id;
  delete from public.event_rsvps r where r.user_id = p_user_id;

  -- The cafés' and communities' figures, without the person.
  if exists (select 1 from public.visits v where v.user_id = p_user_id) then
    v_stand_in := private.new_stand_in();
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
  return true;
end;
$$;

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
begin
  if not exists (
    select 1
      from jsonb_array_elements(case jsonb_typeof(v_amr) when 'array' then v_amr else '[]'::jsonb end) m
     where m ->> 'method' = 'otp'
       and to_timestamp((m ->> 'timestamp')::double precision) > now() - c_code_counts
  ) then
    perform private.refuse_event('CF050', 'code', 'a fresh code is needed to delete an account');
  end if;

  if not private.delete_account(v_user) then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- What the team deleted. Nothing here is about the person who left.
-- ---------------------------------------------------------------------------
create table private.account_deletions (
  id uuid primary key default gen_random_uuid(),
  deleted_at timestamptz not null default now(),
  -- Null once the team member has deleted their own account.
  deleted_by uuid references public.users (id) on delete set null,
  source text not null check (source in ('whatsapp', 'email')),
  note text not null default '' check (char_length(note) <= 200)
);
create index account_deletions_deleted_at_idx on private.account_deletions (deleted_at desc);
create index account_deletions_deleted_by_idx on private.account_deletions (deleted_by);
alter table private.account_deletions enable row level security;
revoke all on table private.account_deletions from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- {user_id, name, joined_at, losses} for a +92 number (E.164), or null. name is the first name, null
-- when they never gave one; losses is what account_losses returns.
-- ---------------------------------------------------------------------------
create function public.team_find_account(p_phone text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return (
    select jsonb_build_object(
      'user_id', u.id,
      'name', split_part(btrim(u.display_name), ' ', 1),
      'joined_at', u.created_at,
      'losses', private.account_losses_of(u.id))
      from public.users u where u.phone = p_phone);
end;
$$;

create function public.team_delete_account(p_user_id uuid, p_source text, p_note text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_note text := btrim(coalesce(p_note, ''));
  v_phone text;
  v_name text;
begin
  perform private.require_team();
  if p_source is null or p_source not in ('whatsapp', 'email') then
    raise exception 'the request came by WhatsApp or by email' using errcode = '22023', detail = 'bad_source';
  end if;
  if char_length(v_note) > 200 then
    raise exception 'a note is at most 200 characters' using errcode = '22023', detail = 'note_too_long';
  end if;

  -- An account that stands in for a deleted one is nobody's to delete.
  select u.phone, u.display_name into v_phone, v_name
    from public.users u join auth.users a on a.id = u.id
   where u.id = p_user_id and not coalesce(a.raw_app_meta_data ? 'stands_in', false);
  if not found then
    raise exception 'no such account' using errcode = 'P0002', detail = 'not_found';
  end if;

  -- The number however it is spaced, and any word of the name of three letters or more.
  if position(right(v_phone, 10) in regexp_replace(v_note, '[^0-9]', '', 'g')) > 0
     or regexp_split_to_array(lower(v_note), '\W+')
        && array(select w from regexp_split_to_table(lower(v_name), '\W+') w where char_length(w) >= 3) then
    raise exception 'the note must not say who the person was' using errcode = '22023', detail = 'note_names';
  end if;

  insert into private.account_deletions (deleted_by, source, note)
  values ((select auth.uid()), p_source, v_note);
  if not private.delete_account(p_user_id) then
    raise exception 'no such account' using errcode = 'P0002', detail = 'not_found';
  end if;
end;
$$;

-- [{id, deleted_at, deleted_by, source, note}], newest first. deleted_by is the team member's name.
create function public.team_account_deletions()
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
             'id', d.id, 'deleted_at', d.deleted_at, 'deleted_by', d.name,
             'source', d.source, 'note', d.note) order by d.deleted_at desc, d.id), '[]'::jsonb)
      from (select x.id, x.deleted_at, x.source, x.note, u.display_name as name
              from private.account_deletions x left join public.users u on u.id = x.deleted_by
             order by x.deleted_at desc, x.id
             limit 50) d);
end;
$$;

revoke all on function
  private.account_losses_of(uuid),
  private.delete_account(uuid),
  public.team_find_account(text),
  public.team_delete_account(uuid, text, text),
  public.team_account_deletions()
  from public, anon, authenticated;
-- No server key: the record needs a team member.
grant execute on function
  public.team_find_account(text),
  public.team_delete_account(uuid, text, text),
  public.team_account_deletions()
  to authenticated;
