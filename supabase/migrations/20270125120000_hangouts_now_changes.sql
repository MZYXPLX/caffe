-- "Start a hangout", third part: starting one now, how it ends, and what changes for asking and answering
-- (docs/contracts/hangouts.md, docs/contracts/check-in.md).
--
-- Who waits for whom. Everything here takes its locks in this order, so that starting, ending, accepting, asking and
-- leaving the café never wait for each other in a circle:
--   1. the people, by id: whoever checks in, leaves or starts one, for themselves, with private.lock_person; and everybody
--      a hangout is about with a key share lock, in private.lock_hangout
--   2. the check-in and the hangout. Only the starter's own calls and what ends a hangout for them touch both, and those
--      hold the starter's row from step 1
--   3. the people in it, the chat, the notices
-- lock_person takes "no key update": a notice to a person, or a row about them, needs a key share lock of their row, and the
-- two go together. private.lock_me's "for update" does not: two friends who each started a hangout at the same moment
-- would wait to tell each other for ever.
--
-- Replaced: private.lock_hangout, require_hangout_open, check_title_and_place, take_out_of_hangout,
-- forget_hangout_notices, public.answer_hangout_request, public.ask_hangout (20270102120000_hangout_changes.sql),
-- private.leave_hangouts, hangouts_verification_changed, hangouts_blocked, clean_hangouts, public.report_hangout,
-- public.team_end_hangout (20270102130000_hangout_safety.sql), public.leave_cafe (20270123100000_check_ins.sql). Gone:
-- public.check_in(uuid, uuid), which is public.check_in(uuid, uuid, boolean) now, and private.end_hangout(uuid), which is
-- private.end_hangout(uuid, boolean).

-- A check-in lasts two hours, or until the hangout that was started in it ends.
alter table private.check_ins drop constraint check_ins_two_hours;
alter table private.check_ins add constraint check_ins_four_hours
  check (ends_at > created_at and ends_at <= created_at + interval '4 hours');

-- ---------------------------------------------------------------------------
-- Locks
-- ---------------------------------------------------------------------------

-- One call at a time for each person. False when there is no such person any more.
create function private.lock_person(p_user uuid)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
begin
  perform 1 from public.users u where u.id = p_user for no key update;
  return found;
end;
$$;

-- The starter, whoever is going or waits, and the caller: everybody that a change of these hangouts can write a row about.
create function private.lock_hangout_people(p_hangouts uuid[])
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  perform 1 from public.users u
    where u.id in (select x.starter_id from private.hangouts x where x.id = any (p_hangouts)
                   union
                   select p.user_id from private.hangout_people p
                    where p.hangout_id = any (p_hangouts) and p.state in ('asked', 'accepted')
                   union
                   select (select auth.uid()))
    order by u.id for key share;
end;
$$;

create or replace function private.lock_hangout(p_hangout_id uuid)
returns private.hangouts
language plpgsql
volatile
set search_path = ''
as $$
declare
  h private.hangouts;
begin
  perform private.lock_hangout_people(array[p_hangout_id]);
  select x.* into h from private.hangouts x where x.id = p_hangout_id for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such hangout');
  end if;
  return h;
end;
$$;

-- ---------------------------------------------------------------------------
-- Checks
-- ---------------------------------------------------------------------------

-- Refuses unless it is to come. p_also_on: or until its chat closes, for leaving and removing.
create or replace function private.require_hangout_open(h private.hangouts, p_also_on boolean default false)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_status text := private.hangout_status(h);
begin
  if v_status = 'coming' or (p_also_on and v_status <> 'cancelled' and private.hangout_closes_at(h) > now()) then
    return;
  end if;
  perform private.refuse_event('CF183', case v_status when 'on' then 'started' else v_status end,
    'too late for this hangout');
end;
$$;

-- For asking and answering: to come, or on now.
create function private.require_hangout_joinable(h private.hangouts)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.hangout_joinable(h) then
    perform private.require_hangout_open(h);
  end if;
end;
$$;

-- "Sun 3 Jan, 4:00 pm", or "now".
create function private.hangout_when(h private.hangouts)
returns text
language plpgsql
stable
set search_path = ''
as $$
begin
  return case when h.ends_at is null then private.when_text(h.starts_at) else 'now' end;
end;
$$;

-- As in 20270102120000_hangout_changes.sql, and one thing more: the neighbourhood is no secret only where it is told
-- (private.hangout_shown_area). A title with "Model Town" would otherwise say what the area leaves out.
create or replace function private.check_title_and_place(p_title text, p_place private.hangout_places, p_area text, p_city text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_title constant text := ' ' || private.plain_words(translate(p_title, 'éÉ', 'eE')) || ' ';
  v_shown constant text := private.hangout_shown_area(p_area, p_city);
begin
  if exists (
    select 1
      from (
        select x.name from public.cafes c left join public.brands b on b.id = c.brand_id
         cross join lateral unnest(array[c.name, c.short_name, b.name]) x(name) where c.id = p_place.cafe_id
        union all
        select x.name from public.cafes c cross join lateral regexp_split_to_table(c.address, '[,;\n]') x(name)
         where c.id = p_place.cafe_id and x.name ~ '\S+\s+\S+|\d'
        union all
        select x.name from regexp_split_to_table(p_place.name, '[,;\n]') x(name) where btrim(x.name) ~ '\S+\s+\S+|\d'
        union all
        select p_place.name where p_place.name ~ '\S+\s+\S+|\d'
        union all
        select p_area where v_shown is distinct from p_area
        union all
        select private.area_group(p_area, p_city) where v_shown is null and p_area is not null
      ) n
     cross join lateral (select private.plain_words(translate(n.name, 'éÉ', 'eE')) as words) w
     where char_length(w.words) >= 3
       and w.words <> all (array[private.plain_words(coalesce(v_shown, '')), private.plain_words(coalesce(p_city, ''))])
       and position(' ' || w.words || ' ' in v_title) > 0
  ) then
    perform private.refuse_event('CF186', 'place_in_title', 'the title says where it is');
  end if;
end;
$$;

-- Its notices leave the list of somebody who may not know of it any more.
create or replace function private.forget_hangout_notices(p_user uuid, p_hangout_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.notifications n
   where n.user_id = p_user and n.kind in ('hangout', 'hangout_soon', 'friend_hangout')
     and n.target ->> 'hangoutId' = p_hangout_id::text
$$;

-- ---------------------------------------------------------------------------
-- Starting one now
-- ---------------------------------------------------------------------------

-- "Start now": at the café where the caller is checked in, for two hours, and the check-in lasts as long. p_id is made on the
-- phone once for each sheet that opens: the same call again gives the same hangout, also when it is over. Answers as
-- hangout_page, with the hangout's own id.
create function public.start_hangout_now(
  p_id uuid, p_check_in_id uuid, p_title text, p_people integer, p_women_only boolean
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_lasts constant interval := interval '2 hours';
  v_user constant uuid := private.chat_me();
  v_id uuid;
  v_title text;
  v_check_in private.check_ins;
  v_where record;
  h private.hangouts;
begin
  if p_id is null then
    perform private.refuse_event('22023', 'id', 'a hangout has an id made on the phone');
  end if;
  -- One at a time for each person, also beside a check-in and leaving the café.
  if not private.lock_person(v_user) then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select x.id into v_id from private.hangouts x where x.starter_id = v_user and x.start_key = p_id;
  if found then
    return private.hangout_page_of(v_user, v_id);
  end if;

  perform private.require_verified(v_user);
  perform private.require_meeting(v_user);
  select x.id into v_id from private.hangouts x where x.starter_id = v_user and private.hangout_is_now(x) limit 1;
  if found then
    raise exception using errcode = 'CF187', message = 'one hangout at a time', detail = 'hangout_on', hint = v_id::text;
  end if;
  select k.* into v_check_in from private.check_ins k
    join public.cafes c on c.id = k.cafe_id and c.status = 'live'
   where k.user_id = v_user and k.id = p_check_in_id and k.left_at is null and k.ends_at > now()
     for update of k;
  if not found then
    perform private.refuse_event('CF188', 'not_here', 'a hangout that starts now needs a check-in that is on');
  end if;

  v_title := private.hangout_title(p_title);
  perform private.check_hangout_people(p_people);
  if coalesce(p_women_only, false) and not private.is_verified_woman(v_user) then
    perform private.refuse_event('CF184', 'women', 'only a verified woman can make a hangout women-only');
  end if;
  select * into v_where from private.hangout_where(v_check_in.cafe_id, null, null, null);
  perform private.check_title_and_place(v_title, v_where.place, v_where.area, v_where.city);
  perform private.chat_limit(v_user, 'hangout_start', 5, interval '24 hours', 'day');

  insert into private.hangouts (starter_id, start_key, title, starts_at, ends_at, people, women_only, area, city)
  values (v_user, p_id, v_title, now(), now() + c_lasts, p_people, coalesce(p_women_only, false), v_where.area, v_where.city)
  returning * into h;
  insert into private.hangout_places (hangout_id, cafe_id) values (h.id, v_check_in.cafe_id);
  update private.check_ins k set ends_at = h.ends_at where k.number = v_check_in.number;
  perform private.join_group_chat(private.open_group_chat(h.id, h.title, private.hangout_closes_at(h)), v_user);
  perform private.tell_friends_of_hangout(h);
  return private.hangout_page_of(v_user, h.id);
end;
$$;

-- ---------------------------------------------------------------------------
-- The end
-- ---------------------------------------------------------------------------

-- Ends one before its time: by the starter, by the team, or because the starter is gone. Everybody hears the same words,
-- without a reason and without the place. The caller holds the row, and for one that is on now the starter's too.
--   planned   cancelled, and its chat closes
--   on now    over. The chat stays until 24 hours after the start, and the check-in is one of two hours again. When the team
--             ends it (p_by_team), its chat closes too
-- One that is on now ends by itself without anybody being told.
drop function private.end_hangout(uuid);
create function private.end_hangout(p_hangout_id uuid, p_by_team boolean default false)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  o private.hangouts;
  h private.hangouts;
begin
  select x.* into o from private.hangouts x where x.id = p_hangout_id;
  if private.hangout_is_now(o) then
    -- now() is when this call began. It can have waited for the start, which began after it.
    update private.hangouts x set ends_at = greatest(x.starts_at, now()) where x.id = o.id returning x.* into h;
    -- The café is in it.
    delete from public.notifications n where n.source_key = 'friend_hangout:' || h.id;
    perform private.tell_hangout(p.user_id, 'hangout_over', h, h.title || ' is over',
        case when p.state <> 'accepted' then 'There are others in the app.'
             when p_by_team then 'The chat is closed.'
             else 'The chat stays open until ' || private.when_text(private.hangout_closes_at(h)) || '.' end)
      from private.hangout_people p
     where p.hangout_id = h.id and p.user_id is not null
       and (p.state = 'accepted' or (p.state = 'asked' and private.hangout_access(p.user_id, h) = 'open'));
    update private.hangout_people p set state = 'lapsed', ended_at = now() where p.hangout_id = h.id and p.state = 'asked';
    update private.check_ins k set ends_at = k.created_at + interval '2 hours'
     where k.user_id = h.starter_id and k.left_at is null and k.ends_at = o.ends_at;
    if p_by_team then
      perform private.set_group_chat(c.id, c.title, now()) from private.chats c where c.hangout_id = h.id and c.closes_at > now();
    end if;
    return;
  elsif o.ends_at is not null then
    return;
  end if;

  update private.hangouts x set cancelled_at = now() where x.id = p_hangout_id and x.cancelled_at is null returning x.* into h;
  if not found then
    return;
  end if;
  perform private.tell_hangout(p.user_id, 'hangout_off', h, h.title || ' is cancelled',
      private.when_text(h.starts_at) || '. The chat is closed.')
    from private.hangout_people p
   where p.hangout_id = h.id and p.user_id is not null
     and (p.state = 'accepted' or (p.state = 'asked' and private.hangout_access(p.user_id, h) = 'open'));
  update private.hangout_people p set state = 'lapsed', ended_at = now() where p.hangout_id = h.id and p.state = 'asked';
  perform private.set_group_chat(c.id, c.title, now()) from private.chats c where c.hangout_id = h.id and c.closes_at > now();
end;
$$;

-- The starter is not at the café any more. The caller holds their row (private.lock_person).
create function private.end_own_hangout_now(p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in select x.id from private.hangouts x where x.starter_id = p_user and private.hangout_is_now(x) loop
    perform private.lock_hangout(v_id);
    perform private.end_hangout(v_id);
  end loop;
end;
$$;

-- As in 20270123100000_check_ins.sql. With a hangout of their own on, checking in elsewhere ends it, so that is refused
-- (CF187 hangout_on) until the person said so: p_end_hangout. Every other reason to refuse comes first.
drop function public.check_in(uuid, uuid);
create function public.check_in(p_cafe_id uuid, p_id uuid, p_end_hangout boolean default false)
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
  v_user constant uuid := private.require_signed_in();
  v_check_in private.check_ins;
  v_cafe public.cafes;
  v_works_here boolean;
  v_cafes integer;
  v_times integer;
  v_counted boolean;
  v_hangout uuid;
begin
  -- One at a time for each person: everything below sees what the call before it did.
  if not private.lock_person(v_user) then
    raise exception 'sign in first' using errcode = '42501';
  end if;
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

  if not coalesce(p_end_hangout, false) then
    select x.id into v_hangout from private.hangouts x where x.starter_id = v_user and private.hangout_is_now(x) limit 1;
    if found then
      raise exception using errcode = 'CF187', message = 'their hangout is on', detail = 'hangout_on', hint = v_hangout::text;
    end if;
  end if;

  -- The one before ends, wherever it was, and with it their hangout there.
  update private.check_ins k set left_at = greatest(k.created_at, least(now(), k.ends_at))
   where k.user_id = v_user and k.left_at is null;
  perform private.end_own_hangout_now(v_user);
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

-- As in 20270123100000_check_ins.sql. Leaving ends their hangout too, and never asks. An id of a check-in that is over
-- already ends nothing.
create or replace function public.leave_cafe(p_id uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.require_signed_in();
begin
  perform private.lock_person(v_user);
  update private.check_ins k set left_at = greatest(k.created_at, least(now(), k.ends_at))
   where k.user_id = v_user and (p_id is null or k.id = p_id) and k.left_at is null;
  if found then
    perform private.end_own_hangout_now(v_user);
  end if;
  return public.my_check_in();
end;
$$;

-- Out of every hangout that is not over, and out of the chat of one that is. Their own ends: a planned one that is to come
-- is cancelled, because there is nobody to answer and nobody to meet, and goes on without them once it began; one that is
-- on now is over. p_women_only: only the women-only ones.
create or replace function private.leave_hangouts(p_user uuid, p_women_only boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  h private.hangouts;
  v_ids uuid[];
begin
  perform private.lock_person(p_user);
  -- Only what the loop below can change: not everybody they ever met, whom somebody else may hold who leaves at this moment.
  v_ids := array(select x.id from private.hangouts_with(p_user) w(id) join private.hangouts x on x.id = w.id
                  where x.cancelled_at is null and private.hangout_closes_at(x) > now());
  perform private.lock_hangout_people(v_ids);
  for h in
    select x.* from private.hangouts x
     where x.id = any (v_ids) and x.cancelled_at is null and private.hangout_closes_at(x) > now()
       and (x.women_only or not p_women_only)
     order by x.id for update
  loop
    if h.starter_id = p_user then
      if private.hangout_joinable(h) then
        perform private.end_hangout(h.id);
      end if;
      perform private.leave_group_chat(c.id, p_user) from private.chats c where c.hangout_id = h.id;
    else
      update private.hangout_people p set state = 'withdrawn', ended_at = now()
       where p.hangout_id = h.id and p.user_id = p_user and p.state = 'asked';
      perform private.take_out_of_hangout(h, p_user, 'left');
    end if;
  end loop;
end;
$$;

-- For the team. The starter reads the reason, everybody else only that it is cancelled, or over. Its chat closes.
create or replace function public.team_end_hangout(p_hangout_id uuid, p_reason text, p_report_ids uuid[] default '{}')
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_reason text;
  h private.hangouts;
begin
  perform private.require_team();
  v_reason := private.team_reason(p_reason);
  perform private.lock_person(x.starter_id) from private.hangouts x where x.id = p_hangout_id;
  h := private.lock_hangout(p_hangout_id);
  if private.hangout_status(h) in ('cancelled', 'over') then
    perform private.refuse_event('55000', private.hangout_status(h), 'this hangout ended already');
  end if;
  perform private.end_hangout(h.id, true);
  update private.hangouts x set ended_by = (select auth.uid()), ended_reason = v_reason where x.id = h.id;
  perform private.answer_people_reports(p_report_ids, 'hangout', h.id::text, 'hangout_removed');
  perform private.tell_hangout(h.starter_id, 'hangout_ended', h, 'The Commotion team ended your hangout', v_reason);
end;
$$;

-- ---------------------------------------------------------------------------
-- Asking and answering, also while one is on now
-- ---------------------------------------------------------------------------

create or replace function public.ask_hangout(p_hangout_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.hangout_me();
  h private.hangouts := private.lock_hangout(p_hangout_id);
  v_access text := private.hangout_access(v_user, h);
  v_state text := private.hangout_state_of(v_user, h.id);
begin
  if v_access = 'starter' then
    perform private.refuse_event('22023', 'yourself', 'this hangout is yours');
  -- One that was on now and is over is not there for who had not asked, as in private.hangout_item.
  elsif v_access not in ('open', 'going') or (h.ends_at is not null and v_state is null and not private.hangout_joinable(h)) then
    perform private.refuse_event('P0002', 'not_found', 'no such hangout');
  end if;
  perform private.require_hangout_joinable(h);
  if v_state in ('declined', 'removed') then
    perform private.refuse_event('CF182', 'declined', 'the starter answered already');
  end if;
  if coalesce(v_state, 'none') not in ('asked', 'accepted') then
    if private.hangout_going(h.id) >= h.people then
      perform private.refuse_event('CF181', 'full', 'every place is taken');
    end if;
    perform private.chat_limit(v_user, 'hangout_ask', 20, interval '24 hours', 'day');
    insert into private.hangout_people as p (hangout_id, user_id) values (h.id, v_user)
    on conflict (hangout_id, user_id) do update
      set state = 'asked', asked_at = excluded.asked_at, accepted_at = null, ended_at = null;
    -- Once for each person and hangout: asking, withdrawing and asking again is no way to send pushes.
    -- Not when the starter does not see that they wait (private.hangout_waiting).
    if exists (select 1 from private.hangout_waiting(h) w where w.user_id = v_user) then
      perform private.tell_hangout(h.starter_id, 'hangout_ask', h, private.first_name(v_user) || ' asks to join',
        h.title || ', ' || private.hangout_when(h) || '.', ':' || v_user, v_user);
    end if;
  end if;
  return private.hangout_page_of(v_user, h.id);
end;
$$;

-- Accepts or declines somebody who waits. Accepting never goes past the number of people: the hangout is
-- locked, and the places are counted after that.
create or replace function public.answer_hangout_request(p_hangout_id uuid, p_person_id uuid, p_accept boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.hangout_me();
  h private.hangouts;
  v_row private.hangout_people;
begin
  if p_accept is null then
    perform private.refuse_event('22023', 'accept', 'accept or decline');
  end if;
  -- People before the hangout, also somebody who asks at this moment.
  perform 1 from public.users u where u.id in (v_user, p_person_id) order by u.id for key share;
  h := private.lock_my_hangout(v_user, p_hangout_id);
  perform private.require_hangout_joinable(h);
  select p.* into v_row from private.hangout_people p where p.hangout_id = h.id and p.user_id = p_person_id;
  -- The same answer again, after a lost connection.
  if v_row.state = (case when p_accept then 'accepted' else 'declined' end) then
    return private.hangout_requests_of(h);
  end if;
  if not exists (select 1 from private.hangout_waiting(h) w where w.user_id = p_person_id) then
    perform private.refuse_event('P0002', 'not_found', 'this person is not waiting any more');
  end if;

  if p_accept then
    if private.hangout_going(h.id) >= h.people then
      perform private.refuse_event('CF181', 'full', 'every place is taken');
    end if;
    update private.hangout_people p set state = 'accepted', accepted_at = now() where p.id = v_row.id;
    -- Whoever waits and has a block with this person does not see a planned one any more.
    perform private.drop_hangout_requests(h);
    perform private.join_group_chat(private.hangout_chat(h.id), p_person_id);
    perform private.tell_hangout(p_person_id, 'hangout_in', h, 'You are going to ' || h.title,
      case when h.ends_at is null then private.when_text(h.starts_at) else 'It is on now' end || '. The place is in the app.',
      ':' || private.epoch(clock_timestamp()));
  else
    update private.hangout_people p set state = 'declined', ended_at = now() where p.id = v_row.id;
    perform private.tell_hangout(p_person_id, 'hangout_no', h, 'There is no place for you in this hangout',
      h.title || ', ' || private.hangout_when(h) || '. There are others in the app.', ':' || private.epoch(clock_timestamp()));
  end if;
  return private.hangout_requests_of(h);
end;
$$;

-- Takes somebody who was accepted out: of the hangout, the place and the chat, in one transaction. p_state is
-- left or removed. The caller holds the row.
create or replace function private.take_out_of_hangout(h private.hangouts, p_person uuid, p_state text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update private.hangout_people p set state = p_state, ended_at = now()
   where p.hangout_id = h.id and p.user_id = p_person and p.state = 'accepted';
  if not found then
    return;
  end if;
  perform private.leave_group_chat(c.id, p_person) from private.chats c where c.hangout_id = h.id;
  -- Once a planned one began, or one that was on now is over, there is no place to give to somebody else.
  if not private.hangout_joinable(h) then
    return;
  end if;
  if p_state = 'left' then
    perform private.tell_hangout(h.starter_id, 'hangout_left', h, private.first_name(p_person) || ' left your hangout',
      h.title || ', ' || private.hangout_when(h) || '. Their place is open again.',
      ':' || p_person || ':' || private.epoch(clock_timestamp()));
  else
    perform private.tell_hangout(p_person, 'hangout_no', h, 'There is no place for you in this hangout',
      h.title || ', ' || private.hangout_when(h) || '. There are others in the app.', ':' || private.epoch(clock_timestamp()));
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- When somebody may not be in one any more. Each as in 20270102130000_hangout_safety.sql otherwise.
-- ---------------------------------------------------------------------------

create or replace function private.hangouts_verification_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.state = 'approved' and new.state = 'declined' then
    perform private.leave_hangouts(new.user_id, false);
  elsif new.state = 'approved' and not new.woman then
    perform private.leave_hangouts(new.user_id, true);
  else
    return null;
  end if;
  -- That there was a women-only one is not for them to read any more.
  delete from public.notifications n
   where n.user_id = new.user_id and n.kind in ('hangout', 'hangout_soon', 'friend_hangout')
     and n.target ->> 'hangoutId' in (select x.id::text from private.hangouts x where x.women_only and x.starter_id is distinct from new.user_id);
  return null;
end;
$$;

-- In a hangout to come, and in one that is on now.
create or replace function private.hangouts_blocked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  h private.hangouts;
  v_other uuid;
  v_ids uuid[];
begin
  v_ids := array(select w.id from private.hangouts_with(new.user_id) w(id)
                 intersect select w.id from private.hangouts_with(new.blocked_user_id) w(id));
  perform private.lock_hangout_people(v_ids);
  for h in
    select x.* from private.hangouts x where x.id = any (v_ids) and private.hangout_joinable(x) order by x.id for update
  loop
    if h.starter_id in (new.user_id, new.blocked_user_id) then
      v_other := case when h.starter_id = new.user_id then new.blocked_user_id else new.user_id end;
      perform private.forget_hangout_notices(v_other, h.id);
      perform private.take_out_of_hangout(h, v_other, case when v_other = new.user_id then 'left' else 'removed' end);
    elsif private.hangout_state_of(new.user_id, h.id) = 'accepted'
          and private.hangout_state_of(new.blocked_user_id, h.id) = 'accepted' then
      perform private.forget_hangout_notices(new.user_id, h.id);
      perform private.take_out_of_hangout(h, new.user_id, 'left');
    end if;
    perform private.drop_hangout_requests(h);
  end loop;
  return null;
end;
$$;

-- The place is not in the copy, nor a neighbourhood that would say which café it is.
create or replace function public.report_hangout(p_hangout_id uuid, p_reason text, p_note text default '')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  h private.hangouts;
begin
  select x.* into h from private.hangouts x where x.id = p_hangout_id;
  if not found or (private.hangout_access(v_user, h) = 'none' and private.hangout_state_of(v_user, h.id) is null) then
    perform private.refuse_event('P0002', 'not_found', 'no such hangout');
  end if;
  return private.write_people_report('hangout', h.id::text, h.starter_id, p_reason, p_note, jsonb_build_object(
    'name', private.customer_name(h.starter_id), 'title', h.title, 'starts_at', h.starts_at, 'now', h.ends_at is not null,
    'area', private.hangout_shown_area(h.area, h.city), 'city', h.city,
    'women_only', h.women_only, 'people', h.people, 'going', private.hangout_going(h.id)));
end;
$$;

create or replace function private.clean_hangouts()
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  -- Nobody answered in time. Every function here says so from the end on; this only writes it down.
  update private.hangout_people p set state = 'lapsed', ended_at = now()
    from private.hangouts h
   where h.id = p.hangout_id and p.state = 'asked' and not private.hangout_joinable(h);
  -- Where people met, 30 days after, together with the chat.
  delete from private.hangout_places p using private.hangouts h
   where h.id = p.hangout_id and least(h.starts_at, h.cancelled_at) <= now() - interval '30 days';
end;
$$;

revoke all on function
  private.lock_person(uuid), private.lock_hangout_people(uuid[]), private.require_hangout_joinable(private.hangouts),
  private.hangout_when(private.hangouts), private.end_own_hangout_now(uuid), private.end_hangout(uuid, boolean)
  from public, anon, authenticated;
revoke all on function
  public.start_hangout_now(uuid, uuid, text, integer, boolean), public.check_in(uuid, uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function
  public.start_hangout_now(uuid, uuid, text, integer, boolean), public.check_in(uuid, uuid, boolean)
  to authenticated;
