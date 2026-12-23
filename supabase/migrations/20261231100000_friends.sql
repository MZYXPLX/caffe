-- Friends (owner's direction of 23 Dec 2026, section 6). One person shows a code that changes every few
-- minutes, the other scans it, and they are friends. docs/contracts/friends.md has every answer.
--
--   my_friend_code, add_friend, my_friends, remove_friend   for the app
--   private.are_friends                                     for shared punches and the chat
--
-- Nobody but the two can read a friendship, and removing one tells nobody.
--
-- Replaced: private.hangout_tie, which now ties two friends, so that they can open each other's page
-- and report each other. The hangouts job replaces it again and keeps that line.

-- One row for a pair, the smaller id first. Gone when either removes the other, blocks them or deletes
-- the account: a trigger after delete here sees every end of a friendship.
create table private.friends (
  person_a uuid not null references public.users (id) on delete cascade,
  person_b uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (person_a, person_b),
  constraint friends_in_order check (person_a < person_b)
);
create index friends_person_b_idx on private.friends (person_b);

-- 128 random bits, for 5 minutes. A person has one or two at a time.
create table private.friend_codes (
  code text primary key check (code ~ '^[0-9a-f]{32}$'),
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 minutes'
);
create index friend_codes_user_idx on private.friend_codes (user_id);

-- For the two limits. Rows older than a day go when the person scans again.
create table private.friend_tries (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  -- wrong: a code that did not work. added: a new friend, a row for each of the two.
  kind text not null check (kind in ('wrong', 'added')),
  tried_at timestamptz not null default now()
);
create index friend_tries_user_idx on private.friend_tries (user_id, kind, tried_at);

do $$
declare
  t text;
begin
  foreach t in array array['friends', 'friend_codes', 'friend_tries'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on table private.%I from public, anon, authenticated', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who is friends with whom
-- ---------------------------------------------------------------------------

create function private.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.friends f
                  where f.person_a = least(a, b) and f.person_b = greatest(a, b))
     and not private.blocked_between(a, b)
$$;

-- As in 20261225200000_people_tables.sql, with friends.
create or replace function private.hangout_tie(p_viewer uuid, p_person uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.are_friends(p_viewer, p_person) then 'together' end
$$;

-- A block ends a friendship (D117), and unblocking does not bring it back.
create function private.block_ends_friendship()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.friends f
   where f.person_a = least(new.user_id, new.blocked_user_id)
     and f.person_b = greatest(new.user_id, new.blocked_user_id);
  return null;
end;
$$;

create trigger person_blocks_end_friendship
  after insert on private.person_blocks
  for each row execute function private.block_ends_friendship();

-- ---------------------------------------------------------------------------
-- The code
-- ---------------------------------------------------------------------------

-- The code to show now. In its last minute it makes way for a new one and still works, so the code on
-- a screen that asks again in time never fails.
create function public.my_friend_code()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_link constant text := 'https://thecommotion.app/f/';
  c_last constant interval := interval '1 minute';
  v_user uuid := private.lock_me();
  v_code private.friend_codes;
begin
  select k.* into v_code from private.friend_codes k
   where k.user_id = v_user and k.expires_at > now() + c_last
   order by k.expires_at desc limit 1;
  if not found then
    delete from private.friend_codes k where k.user_id = v_user and k.expires_at <= now();
    insert into private.friend_codes (code, user_id)
    values (encode(extensions.gen_random_bytes(16), 'hex'), v_user)
    returning * into v_code;
  end if;
  return jsonb_build_object('code', v_code.code, 'link', c_link || v_code.code,
    'expires_at', v_code.expires_at, 'refresh_at', v_code.expires_at - c_last);
end;
$$;

-- What the scanner calls. It answers and does not raise, because a refusal that raises would also undo
-- the count of wrong tries. The status wrong_code covers a code that ran out, one that never was and a
-- person who blocked the caller, so that nobody finds out they are blocked.
create function public.add_friend(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_wrong_max constant integer := 10;
  c_wrong_in constant interval := interval '15 minutes';
  c_added_max constant integer := 20;
  c_added_in constant interval := interval '24 hours';
  v_user uuid := private.require_signed_in();
  v_code text := (regexp_match(lower(btrim(coalesce(p_code, ''))),
                               '^(?:https://thecommotion\.app/f/)?([0-9a-f]{32})/?$'))[1];
  v_friend uuid;
  v_person uuid;
  v_again timestamptz;
begin
  if not private.is_person(v_user) then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  -- One scan at a time for each person, so that the limits hold for scans at the same moment.
  perform pg_advisory_xact_lock(hashtext('commotion.friend_tries'), hashtext(v_user::text));
  delete from private.friend_tries t where t.user_id = v_user and t.tried_at <= now() - c_added_in;

  -- Before the code is looked at: whoever is guessing learns nothing more.
  select t.tried_at + c_wrong_in into v_again from private.friend_tries t
   where t.user_id = v_user and t.kind = 'wrong' and t.tried_at > now() - c_wrong_in
   order by t.tried_at desc, t.id desc offset c_wrong_max - 1 limit 1;
  if found then
    return jsonb_build_object('status', 'wait', 'try_again_at', v_again);
  end if;

  -- The row is locked, so that the limit of the person who shows it holds for many scans at once too.
  select k.user_id into v_friend from private.friend_codes k
   where k.code = v_code and k.expires_at > now() for update;
  if v_friend = v_user then
    return jsonb_build_object('status', 'yourself');
  end if;
  if exists (select 1 from private.person_blocks b where b.user_id = v_user and b.blocked_user_id = v_friend) then
    return jsonb_build_object('status', 'you_blocked', 'person', private.person_tag(v_user, v_friend));
  end if;
  if v_friend is null or private.blocked_between(v_user, v_friend) then
    insert into private.friend_tries (user_id, kind) values (v_user, 'wrong');
    return jsonb_build_object('status', 'wrong_code');
  end if;
  if private.are_friends(v_user, v_friend) then
    return jsonb_build_object('status', 'already', 'friend', private.person_tag(v_user, v_friend));
  end if;

  -- The day's limit is for both, or one code on a poster would collect friends without end.
  foreach v_person in array array[v_user, v_friend] loop
    select t.tried_at + c_added_in into v_again from private.friend_tries t
     where t.user_id = v_person and t.kind = 'added' and t.tried_at > now() - c_added_in
     order by t.tried_at desc, t.id desc offset c_added_max - 1 limit 1;
    if found then
      return jsonb_build_object('status', 'day_limit',
        'whose', case when v_person = v_user then 'yours' else 'theirs' end, 'try_again_at', v_again);
    end if;
  end loop;

  insert into private.friends (person_a, person_b)
  values (least(v_user, v_friend), greatest(v_user, v_friend))
  on conflict do nothing;
  if found then
    insert into private.friend_tries (user_id, kind) values (v_user, 'added'), (v_friend, 'added');
  end if;
  return jsonb_build_object('status', 'added', 'friend', private.person_tag(v_user, v_friend));
end;
$$;

-- ---------------------------------------------------------------------------
-- The list
-- ---------------------------------------------------------------------------

create function private.friends_of(p_user uuid)
returns table (friend_id uuid, since timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select f.friend_id, f.created_at
    from (select case when x.person_a = p_user then x.person_b else x.person_a end as friend_id, x.created_at
            from private.friends x where p_user in (x.person_a, x.person_b)) f
   where private.is_person(f.friend_id) and not private.blocked_between(p_user, f.friend_id)
$$;

create function public.my_friends()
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
    select jsonb_build_object('count', count(*), 'friends', coalesce(jsonb_agg(
             t.person || jsonb_build_object('since', t.since)
             order by lower(t.person ->> 'name'), t.since, t.person ->> 'id'), '[]'::jsonb))
      from (select private.person_tag(v_user, f.friend_id) as person, f.since
              from private.friends_of(v_user) f) t);
end;
$$;

-- Quiet, also towards the caller: it says nothing about whether the other had removed them already.
create function public.remove_friend(p_person_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  delete from private.friends f
   where f.person_a = least(v_user, p_person_id) and f.person_b = greatest(v_user, p_person_id);
end;
$$;

revoke all on function
  private.are_friends(uuid, uuid), private.block_ends_friendship(), private.friends_of(uuid)
  from public, anon, authenticated;
revoke all on function
  public.my_friend_code(), public.add_friend(text), public.my_friends(), public.remove_friend(uuid)
  from public, anon, authenticated;
grant execute on function
  public.my_friend_code(), public.add_friend(text), public.my_friends(), public.remove_friend(uuid)
  to authenticated, service_role;
