-- "Check in" and friends at a café (docs/LAUNCH-FLOWS.md, flow 7). docs/contracts/check-in.md has every answer.
--
--   check_in, share_check_in, leave_cafe, my_check_in   the person's own
--   friends_at_cafes                                    the friends who let this person see where they are
--
-- The phone checks the 150 m. The server is told which café and nothing else: no function here takes a place.
-- A check-in gives no punch and no XP and tells nobody. Who is where is said by friends_at_cafes alone.
--
-- Errors, the reason in DETAIL:
--   42501  not signed in
--   CF071  suspended   the team suspended this person from hangouts, photos and messages
--   P0002  not_found   no such café that people can see, or no such check-in of this person
--   CF220  day_limit   five other cafés today already
--   CF220  too_often   twenty check-ins today already, however few the cafés
--   55000  over        the check-in is over, so there is nothing to show
--   22023  id, share, answer   something is missing, or this id was another café's

-- ---------------------------------------------------------------------------
-- 1. The check-ins, for 30 days (20270123120000_check_in_keeping.sql deletes them).
-- ---------------------------------------------------------------------------
create table private.check_ins (
  number bigint generated always as identity primary key,
  -- Null once the account is gone: the café keeps its count, without a name.
  user_id uuid references public.users (id) on delete set null,
  -- Made on the phone before it asks, so that asking again gives the same check-in.
  id uuid not null,
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- The visit is over then, and so is showing it, without any job.
  ends_at timestamptz not null default now() + interval '2 hours',
  -- "I've left", or a check-in elsewhere.
  left_at timestamptz,
  -- "Allow friends to see you're here": null until they answered.
  share boolean,
  -- Which answer that is: the phone counts them, so that one that comes late does not undo a newer one.
  answer integer not null default 0 check (answer >= 0),
  -- One of the café's visits (private.cafe_visits): the person's first of that day, at a café without a card, and
  -- not where they work.
  counted boolean not null,
  constraint check_ins_two_hours check (ends_at > created_at and ends_at <= created_at + interval '2 hours'),
  constraint check_ins_left_after check (left_at >= created_at)
);
create unique index check_ins_id_key on private.check_ins (user_id, id);
-- One at a time, and how friends_at_cafes finds it.
create unique index check_ins_now_key on private.check_ins (user_id) where left_at is null;
create index check_ins_counted_idx on private.check_ins (cafe_id, created_at) where counted;
create index check_ins_created_idx on private.check_ins (created_at);

alter table private.check_ins enable row level security;
revoke all on table private.check_ins from public, anon, authenticated, service_role;

-- What the person is told of their own: {id, cafe {id, name, area}, at, until, share, answer, on}. share is null until
-- they answered, so the app asks once a visit. answer: how many answers there were. on: not left, and not over.
create function private.check_in_item(p_check_in private.check_ins)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_check_in.id,
    'cafe', (select jsonb_build_object('id', c.id, 'name', c.name, 'area', c.area)
               from public.cafes c where c.id = p_check_in.cafe_id),
    'at', p_check_in.created_at,
    'until', p_check_in.ends_at,
    'share', p_check_in.share,
    'answer', p_check_in.answer,
    'on', p_check_in.left_at is null and p_check_in.ends_at > now())
$$;

-- ---------------------------------------------------------------------------
-- 2. The person's own
-- ---------------------------------------------------------------------------
create function public.my_check_in()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.require_signed_in();
begin
  return (select private.check_in_item(k) from private.check_ins k
           where k.user_id = v_user and k.left_at is null and k.ends_at > now());
end;
$$;

create function public.check_in(p_cafe_id uuid, p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_cafes_a_day constant integer := 5;
  -- Leaving and checking in again at the same few cafés has an end too.
  c_times_a_day constant integer := 20;
  v_day constant timestamptz := date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi';
  -- One at a time for each person: everything below sees what the call before it did.
  v_user constant uuid := private.lock_me();
  v_check_in private.check_ins;
  v_cafe public.cafes;
  v_works_here boolean;
  v_cafes integer;
  v_times integer;
  v_counted boolean;
begin
  if p_id is null then
    perform private.refuse_event('22023', 'id', 'a check-in has an id made on the phone');
  end if;

  -- The same call again: the answer of the first time, also once they have left.
  select * into v_check_in from private.check_ins k where k.user_id = v_user and k.id = p_id;
  if found then
    if v_check_in.cafe_id is distinct from p_cafe_id then
      perform private.refuse_event('22023', 'id', 'this id was the check-in at another café');
    end if;
    return private.check_in_item(v_check_in);
  end if;

  perform private.require_not_suspended(v_user);
  select * into v_cafe from public.cafes c where c.id = p_cafe_id and c.status = 'live';
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such café');
  end if;

  -- Still here: the same visit, with its own id and end.
  select * into v_check_in from private.check_ins k
   where k.user_id = v_user and k.cafe_id = p_cafe_id and k.left_at is null and k.ends_at > now();
  if found then
    return private.check_in_item(v_check_in);
  end if;

  select count(distinct k.cafe_id) filter (where k.cafe_id <> p_cafe_id), count(*),
         coalesce(bool_or(k.counted and k.cafe_id = p_cafe_id), false)
    into v_cafes, v_times, v_counted
    from private.check_ins k
   where k.user_id = v_user and k.created_at >= v_day;
  if v_cafes >= c_cafes_a_day then
    perform private.refuse_event('CF220', 'day_limit', 'at most 5 cafés a day');
  elsif v_times >= c_times_a_day then
    perform private.refuse_event('CF220', 'too_often', 'at most 20 check-ins a day');
  end if;

  -- The one before ends, wherever it was.
  update private.check_ins k set left_at = greatest(k.created_at, least(now(), k.ends_at))
   where k.user_id = v_user and k.left_at is null;
  -- Who works here checks in like anybody else, and is no visit: they get no punches and write no review here either.
  v_works_here := private.is_brand_staff(v_user, v_cafe.brand_id)
    or exists (select 1 from public.cafe_staff s where s.cafe_id = p_cafe_id and s.user_id = v_user and s.removed_at is null);
  insert into private.check_ins (user_id, id, cafe_id, counted)
  values (v_user, p_id, p_cafe_id, not v_cafe.has_card and not v_counted and not v_works_here)
  returning * into v_check_in;
  if v_check_in.counted then
    perform private.add_cafe_visit(p_cafe_id, v_check_in.created_at);
  end if;
  return private.check_in_item(v_check_in);
end;
$$;

-- "Allow friends to see you're here" or "Not now", and changing it later. p_answer counts the answers to this check-in,
-- one more each time. One that comes after a newer one changes nothing, and gets what stands: a yes that hung on a bad
-- connection does not undo the no given since. Two phones can give the same number: then the no stands.
create function public.share_check_in(p_id uuid, p_share boolean, p_answer integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.require_signed_in();
  v_check_in private.check_ins;
begin
  if p_share is null then
    perform private.refuse_event('22023', 'share', 'an answer is yes or no');
  elsif p_answer is null or p_answer < 1 then
    perform private.refuse_event('22023', 'answer', 'the answers to a check-in are counted from 1');
  end if;
  select * into v_check_in from private.check_ins k where k.user_id = v_user and k.id = p_id for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such check-in');
  end if;
  if v_check_in.left_at is not null or v_check_in.ends_at <= now() then
    if p_share then
      perform private.refuse_event('55000', 'over', 'this check-in is over');
    end if;
    return private.check_in_item(v_check_in);
  end if;
  if p_answer < v_check_in.answer or (p_answer = v_check_in.answer and p_share) then
    return private.check_in_item(v_check_in);
  end if;
  if p_share then
    perform private.require_not_suspended(v_user);
  end if;
  update private.check_ins k set share = p_share, answer = p_answer where k.number = v_check_in.number returning * into v_check_in;
  return private.check_in_item(v_check_in);
end;
$$;

-- "I've left". Answers as my_check_in: null, or the check-in at another café that another phone made since. An id
-- that is not there changes nothing, and the answer then says that they are still checked in. Without an id it ends the
-- one that is on, whichever that is: before signing out.
create function public.leave_cafe(p_id uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.require_signed_in();
begin
  update private.check_ins k set left_at = greatest(k.created_at, least(now(), k.ends_at))
   where k.user_id = v_user and (p_id is null or k.id = p_id) and k.left_at is null;
  return public.my_check_in();
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Friends at a café, for the map, the café's page, Friends and Home: {friends [{person {id, name, initials, photo},
--    cafe {id, name, area}, until}]}, by name. Only who said yes, is there now and is a friend now. Whoever asks for
--    one café or one friend picks it from this: there is no second place where this is decided.
-- ---------------------------------------------------------------------------
create function public.friends_at_cafes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.require_signed_in();
begin
  if private.is_suspended(v_user) or private.is_banned(v_user) then
    return jsonb_build_object('friends', '[]'::jsonb);
  end if;
  return (
    -- First who is anywhere, along the index, so that the questions about a person are asked for those few.
    with here as materialized (
      select k.user_id, k.cafe_id, k.ends_at
        from (select case when x.person_a = v_user then x.person_b else x.person_a end as friend_id
                from private.friends x where v_user in (x.person_a, x.person_b)) f
        join private.check_ins k on k.user_id = f.friend_id and k.left_at is null
       where k.share and k.ends_at > now()
    ), seen as materialized (
      select h.cafe_id, h.ends_at, private.person_tag(v_user, h.user_id) as person
        from here h
       where private.are_friends(v_user, h.user_id)
         and private.is_person(h.user_id)
         and not private.is_suspended(h.user_id)
         and not private.is_banned(h.user_id)
    )
    select jsonb_build_object('friends', coalesce(jsonb_agg(jsonb_build_object(
             'person', s.person,
             'cafe', jsonb_build_object('id', c.id, 'name', c.name, 'area', c.area),
             'until', s.ends_at)
             order by lower(s.person ->> 'name'), s.person ->> 'id'), '[]'::jsonb))
      from seen s
      join public.cafes c on c.id = s.cafe_id and c.status = 'live');
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. A café's visits (20270121110000_cafe_visits.sql), now with the check-ins of a café without a card: one a person
--    and day. The day a café gets its card none of them count any more, so its count starts again; and none from before
--    that day ever does, also when the card is taken away.
-- ---------------------------------------------------------------------------
create or replace view private.cafe_visits as
  select v.cafe_id, v.created_at as at
    from public.cafes c
    join public.visits v on v.cafe_id = c.id and v.created_at >= c.card_since
   where c.has_card and v.drinks > 0 and v.undone_at is null
  union all
  select k.cafe_id, k.created_at
    from public.cafes c
    join private.check_ins k on k.cafe_id = c.id
   where not c.has_card and k.counted and k.created_at >= coalesce(c.card_since, '-infinity');

-- ---------------------------------------------------------------------------
-- 5. Two functions with one more part each, otherwise as they were. A text that is not there exactly once stops the
--    migration.
-- ---------------------------------------------------------------------------
do $$
declare
  v_body text;
  r record;
begin
  for r in
    select x.f, x.mark, x.adds from (values
      -- Deleting the account. Where they were goes into no archive, and putting the account back does not bring it back.
      ('private.archive_account', '  insert into private.archived_accounts (user_id, phone, data, links)',
        '  -- Friends see them nowhere from now on; each café keeps its count.' || E'\n'
          || '  update private.check_ins k' || E'\n'
          || '     set user_id = null, share = null, left_at = coalesce(k.left_at, greatest(k.created_at, least(now(), k.ends_at)))' || E'\n'
          || '   where k.user_id = p_user_id;' || E'\n\n'),
      -- "Export my data" (7.3).
      ('public.my_data', '''communities'', (select',
        '''check_ins'', (select coalesce(jsonb_agg(jsonb_build_object(''cafe'', c.name, ''at'', k.created_at,'
          || ' ''until'', coalesce(k.left_at, k.ends_at), ''friends_could_see'', coalesce(k.share, false))'
          || ' order by k.created_at, k.number), ''[]'')'
          || E'\n                         from private.check_ins k join public.cafes c on c.id = k.cafe_id where k.user_id = v_user),'
          || E'\n      ')
    ) x(f, mark, adds)
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.mark), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.mark;
    end if;
    execute replace(v_body, r.mark, r.adds || r.mark);
  end loop;
end $$;

revoke all on function private.check_in_item(private.check_ins) from public, anon, authenticated;
revoke all on function
  public.my_check_in(), public.check_in(uuid, uuid), public.share_check_in(uuid, boolean, integer), public.leave_cafe(uuid),
  public.friends_at_cafes()
  from public, anon, authenticated, service_role;
grant execute on function
  public.my_check_in(), public.check_in(uuid, uuid), public.share_check_in(uuid, boolean, integer), public.leave_cafe(uuid),
  public.friends_at_cafes()
  to authenticated;
