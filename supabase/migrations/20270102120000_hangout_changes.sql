-- Hangouts, third part: starting, changing, cancelling, asking, answering, leaving
-- (docs/contracts/hangouts.md).
--
-- Every change locks the hangout's row first, so an answer counts the places as they are and two people
-- accepted at once for one place are taken one after the other.
--
-- No notice says where a hangout is, also not to who is going: a notice stays in the list, and on a locked
-- screen, after somebody was removed. private.tell_hangout is the only place that writes one.

-- One kind and no switch: whoever is in a hangout has to hear that it moved.
insert into private.notice_kinds (kind, switch, channel, urgent, lasts) values ('hangout', null, 'events', true, '12 hours');
insert into private.push_words (key_start, push_title, push_body) values
  ('hangout_ask', 'Someone asks to join your hangout', 'Open the app to answer.'),
  ('hangout_in', 'You are going to a hangout', 'Open the app to see where it is.'),
  ('hangout_no', null, 'There are others in the app.'),
  ('hangout_left', 'Someone left your hangout', 'Their place is open again.'),
  ('hangout_moved', null, 'Open the app to see it.'),
  ('hangout_off', 'A hangout is cancelled', 'Open the app to see which one.'),
  ('hangout_ended', 'A message from the Commotion team', 'Open the app to read it.');

-- What everybody hears about a hangout. p_what is the first part of the key, so the words of the push are the
-- ones above. The rest of the key is the hangout and whatever makes this one happening of its own.
create function private.tell_hangout(p_user uuid, p_what text, h private.hangouts, p_title text, p_body text,
                                     p_more text default '', p_about uuid default null)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  select private.tell(p_user, 'hangout', p_title, p_body,
    jsonb_build_object('screen', case p_what when 'hangout_ask' then 'hangoutRequests' else 'hangout' end, 'hangoutId', h.id),
    p_what || ':' || h.id || p_more, p_about => p_about)
$$;

-- Its notices leave the list of somebody who may not know of it any more.
create function private.forget_hangout_notices(p_user uuid, p_hangout_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.notifications n
   where n.user_id = p_user and n.kind = 'hangout' and n.target ->> 'hangoutId' = p_hangout_id::text
$$;

-- The chat of a hangout. A hangout to come always has one: it is made with it, and kept until 30 days after
-- it closed.
create function private.hangout_chat(p_hangout_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from private.chats c where c.hangout_id = p_hangout_id
$$;

-- ---------------------------------------------------------------------------
-- Checks
-- ---------------------------------------------------------------------------

-- Whoever starts, asks or answers.
create function private.hangout_me()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
begin
  perform private.require_verified(v_user);
  perform private.require_meeting(v_user);
  return v_user;
end;
$$;

create function private.lock_hangout(p_hangout_id uuid)
returns private.hangouts
language plpgsql
volatile
set search_path = ''
as $$
declare
  h private.hangouts;
begin
  select x.* into h from private.hangouts x where x.id = p_hangout_id for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such hangout');
  end if;
  return h;
end;
$$;

-- For the starter only. Somebody else hears the same as for one that does not exist.
create function private.lock_my_hangout(p_user uuid, p_hangout_id uuid)
returns private.hangouts
language plpgsql
volatile
set search_path = ''
as $$
declare
  h private.hangouts := private.lock_hangout(p_hangout_id);
begin
  if h.starter_id is distinct from p_user then
    perform private.refuse_event('P0002', 'not_found', 'no such hangout');
  end if;
  return h;
end;
$$;

-- Refuses unless it is to come, or on when that is allowed too.
create function private.require_hangout_open(h private.hangouts, p_also_on boolean default false)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_status text := private.hangout_status(h);
begin
  if v_status = 'coming' or (v_status = 'on' and p_also_on) then
    return;
  end if;
  perform private.refuse_event('CF183', case v_status when 'on' then 'started' else v_status end,
    'too late for this hangout');
end;
$$;

create function private.hangout_title(p_title text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_title text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
begin
  if char_length(v_title) not between 1 and 60 then
    perform private.refuse_event('22023', 'title', 'a title has 1 to 60 characters');
  end if;
  perform private.check_words(v_title);
  perform private.check_contact(v_title);
  return v_title;
end;
$$;

-- Still to come, and at most 14 days ahead, the 14th day whole.
create function private.check_hangout_time(p_starts_at timestamptz)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_starts_at is null or not isfinite(p_starts_at) or p_starts_at <= now()
     or private.lahore_date(p_starts_at) > private.lahore_date(now()) + 14 then
    perform private.refuse_event('22023', 'starts_at', 'a time still to come, at most 14 days ahead');
  end if;
end;
$$;

create function private.check_hangout_people(p_people integer)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_people is null or p_people not between 2 and 8 then
    perform private.refuse_event('22023', 'people', 'a hangout is for 2 to 8 people');
  end if;
end;
$$;

-- The place as it is saved, and what everybody may know of it. The neighbourhood of free text is that of
-- the nearest partner café. No distance leaves this function.
create function private.hangout_where(
  p_cafe_id uuid, p_place text, p_lat double precision, p_lon double precision,
  out place private.hangout_places, out area text, out city text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_near constant double precision := 3000;
  c_far constant double precision := 60000;
  v_name text := btrim(regexp_replace(coalesce(p_place, ''), '\s+', ' ', 'g'));
  v_point extensions.geography;
  v_away double precision;
begin
  if p_cafe_id is not null then
    select c.area, c.city into area, city from public.cafes c where c.id = p_cafe_id and c.status = 'live';
    if not found then
      perform private.refuse_event('22023', 'cafe', 'no such partner café');
    end if;
    place.cafe_id := p_cafe_id;
    return;
  end if;

  if char_length(v_name) not between 1 and 120 then
    perform private.refuse_event('22023', 'place', 'a place has 1 to 120 characters');
  end if;
  perform private.check_words(v_name);
  if p_lat is null or p_lon is null or not (p_lat between -90 and 90 and p_lon between -180 and 180) then
    perform private.refuse_event('22023', 'point', 'a place has a point on the map');
  end if;
  v_point := extensions.st_setsrid(extensions.st_makepoint(p_lon, p_lat), 4326)::extensions.geography;
  select c.area, c.city, extensions.st_distance(c.location, v_point) into area, city, v_away
    from public.cafes c
   where c.status = 'live' and extensions.st_dwithin(c.location, v_point, c_far)
   order by extensions.st_distance(c.location, v_point), c.id
   limit 1;
  if not found then
    perform private.refuse_event('22023', 'point', 'too far from every city with partner cafés');
  end if;
  if v_away > c_near then
    area := null;
  end if;
  place.name := v_name;
  place.lat := p_lat;
  place.lon := p_lon;
end;
$$;

-- Everybody reads the title, so it cannot say where: not the café's name, nor the address or a part of it.
-- A part is what stands between commas, when it has two words or a number. The neighbourhood is no secret.
create function private.check_title_and_place(p_title text, p_place private.hangout_places, p_area text, p_city text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_title constant text := ' ' || private.plain_words(translate(p_title, 'éÉ', 'eE')) || ' ';
begin
  if exists (
    select 1
      from (
        select x.name from public.cafes c join public.brands b on b.id = c.brand_id
         cross join lateral unnest(array[c.name, c.short_name, b.name]) x(name) where c.id = p_place.cafe_id
        union all
        select x.name from public.cafes c cross join lateral regexp_split_to_table(c.address, '[,;\n]') x(name)
         where c.id = p_place.cafe_id and x.name ~ '\S+\s+\S+|\d'
        union all
        select x.name from regexp_split_to_table(p_place.name, '[,;\n]') x(name) where btrim(x.name) ~ '\S+\s+\S+|\d'
        union all
        select p_place.name where p_place.name ~ '\S+\s+\S+|\d'
      ) n
     cross join lateral (select private.plain_words(translate(n.name, 'éÉ', 'eE')) as words) w
     where char_length(w.words) >= 3
       and w.words <> all (array[private.plain_words(coalesce(p_area, '')), private.plain_words(coalesce(p_city, ''))])
       and position(' ' || w.words || ' ' in v_title) > 0
  ) then
    perform private.refuse_event('CF186', 'place_in_title', 'the title says where it is');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- The starter
-- ---------------------------------------------------------------------------

create function public.start_hangout(
  p_title text, p_starts_at timestamptz, p_people integer, p_women_only boolean default false,
  p_cafe_id uuid default null, p_place text default null, p_lat double precision default null, p_lon double precision default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.hangout_me();
  v_open uuid;
  v_title text;
  v_where record;
  h private.hangouts;
  v_chat uuid;
begin
  -- One at a time for each person: a second start waits here, and then finds the first.
  perform private.lock_me();
  select x.id into v_open from private.hangouts x where x.starter_id = v_user and private.hangout_status(x) = 'coming' limit 1;
  if found then
    raise exception using errcode = 'CF180', message = 'one hangout at a time', detail = 'one_open', hint = v_open::text;
  end if;

  v_title := private.hangout_title(p_title);
  perform private.check_hangout_time(p_starts_at);
  perform private.check_hangout_people(p_people);
  if coalesce(p_women_only, false) and not private.is_verified_woman(v_user) then
    perform private.refuse_event('CF184', 'women', 'only a verified woman can make a hangout women-only');
  end if;
  select * into v_where from private.hangout_where(p_cafe_id, p_place, p_lat, p_lon);
  perform private.check_title_and_place(v_title, v_where.place, v_where.area, v_where.city);
  perform private.chat_limit(v_user, 'hangout_start', 5, interval '24 hours', 'day');

  insert into private.hangouts (starter_id, title, starts_at, people, women_only, area, city)
  values (v_user, v_title, p_starts_at, p_people, coalesce(p_women_only, false), v_where.area, v_where.city)
  returning * into h;
  insert into private.hangout_places (hangout_id, cafe_id, name, lat, lon)
  values (h.id, (v_where.place).cafe_id, (v_where.place).name, (v_where.place).lat, (v_where.place).lon);
  v_chat := private.open_group_chat(h.id, h.title, private.hangout_closes_at(h));
  perform private.join_group_chat(v_chat, v_user);
  return private.hangout_page_of(v_user, h.id);
end;
$$;

-- Null keeps what there is.
create function public.change_hangout(
  p_hangout_id uuid, p_title text default null, p_starts_at timestamptz default null, p_people integer default null,
  p_women_only boolean default null, p_cafe_id uuid default null, p_place text default null,
  p_lat double precision default null, p_lon double precision default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.hangout_me();
  o private.hangouts := private.lock_my_hangout(v_user, p_hangout_id);
  h private.hangouts := o;
  v_was private.hangout_places;
  v_place private.hangout_places;
  v_where record;
  v_going integer;
  v_time boolean;
  v_moved boolean := false;
begin
  perform private.require_hangout_open(o);
  v_going := private.hangout_going(o.id);
  select p.* into v_was from private.hangout_places p where p.hangout_id = o.id;
  v_place := v_was;

  if p_title is not null then
    h.title := private.hangout_title(p_title);
  end if;
  v_time := coalesce(p_starts_at <> o.starts_at, false);
  if v_time then
    perform private.check_hangout_time(p_starts_at);
    h.starts_at := p_starts_at;
  end if;
  if p_people is not null then
    perform private.check_hangout_people(p_people);
    if p_people < v_going then
      perform private.refuse_event('CF185', 'going', 'more people are going already');
    end if;
    h.people := p_people;
  end if;
  if coalesce(p_women_only <> o.women_only, false) then
    if v_going > 0 then
      perform private.refuse_event('CF185', 'who', 'who can ask is fixed once somebody is going');
    end if;
    if p_women_only and not private.is_verified_woman(v_user) then
      perform private.refuse_event('CF184', 'women', 'only a verified woman can make a hangout women-only');
    end if;
    h.women_only := p_women_only;
  end if;
  if num_nonnulls(p_cafe_id, p_place, p_lat, p_lon) > 0 then
    select * into v_where from private.hangout_where(p_cafe_id, p_place, p_lat, p_lon);
    v_place := v_where.place;
    v_place.hangout_id := o.id;
    v_moved := v_place is distinct from v_was;
    h.area := v_where.area;
    h.city := v_where.city;
  end if;
  perform private.check_title_and_place(h.title, v_place, h.area, h.city);
  if v_time or v_moved then
    perform private.chat_limit(v_user, 'hangout_move', 10, interval '24 hours', 'day');
  end if;

  update private.hangouts x
     set title = h.title, starts_at = h.starts_at, people = h.people, women_only = h.women_only, area = h.area, city = h.city
   where x.id = h.id;
  if v_moved then
    update private.hangout_places p
       set cafe_id = v_place.cafe_id, name = v_place.name, lat = v_place.lat, lon = v_place.lon
     where p.hangout_id = h.id;
  end if;
  perform private.set_group_chat(private.hangout_chat(h.id), h.title, private.hangout_closes_at(h));

  -- Whoever may not see it any more does not wait for it either.
  if h.women_only and not o.women_only then
    perform private.drop_hangout_requests(h);
  end if;
  if v_time or v_moved then
    perform private.tell_hangout(p.user_id, 'hangout_moved', h,
        case when v_time and v_moved then 'The time and the place have changed'
             when v_time then 'The time has changed' else 'The place has changed' end,
        h.title || ', ' || private.when_text(h.starts_at) || '. You keep your place, and you can leave if it does not suit you.',
        ':' || private.epoch(clock_timestamp()))
      from private.hangout_people p where p.hangout_id = h.id and p.state = 'accepted';
  end if;
  return private.hangout_page_of(v_user, h.id);
end;
$$;

-- Requests of people who cannot see this hangout any more end, and they are told nothing: they get the same
-- as for a hangout that does not exist.
create function private.drop_hangout_requests(h private.hangouts)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  for v_user in
    update private.hangout_people p set state = 'lapsed', ended_at = now()
     where p.hangout_id = h.id and p.state = 'asked' and private.hangout_access(p.user_id, h) = 'none'
    returning p.user_id
  loop
    perform private.forget_hangout_notices(v_user, h.id);
  end loop;
end;
$$;

-- Ends one that is to come or on: by the starter, by the team, or because the starter is gone. Everybody
-- hears the same words. The caller holds the row.
create function private.end_hangout(p_hangout_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  h private.hangouts;
begin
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

create function public.cancel_hangout(p_hangout_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  h private.hangouts := private.lock_my_hangout(v_user, p_hangout_id);
begin
  if h.cancelled_at is null then
    perform private.require_hangout_open(h);
    perform private.end_hangout(h.id);
  end if;
  return private.hangout_page_of(v_user, h.id);
end;
$$;

-- Accepts or declines somebody who waits. Accepting never goes past the number of people: the hangout is
-- locked, and the places are counted after that.
create function public.answer_hangout_request(p_hangout_id uuid, p_person_id uuid, p_accept boolean)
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
  -- People before the hangout, as when an account is deleted, so that the two do not wait for each other.
  perform 1 from public.users u where u.id in (v_user, p_person_id) order by u.id for key share;
  h := private.lock_my_hangout(v_user, p_hangout_id);
  perform private.require_hangout_open(h);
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
    -- Whoever waits and has a block with this person does not see the hangout any more.
    perform private.drop_hangout_requests(h);
    perform private.join_group_chat(private.hangout_chat(h.id), p_person_id);
    perform private.tell_hangout(p_person_id, 'hangout_in', h, 'You are going to ' || h.title,
      private.when_text(h.starts_at) || '. The place is in the app.', ':' || private.epoch(clock_timestamp()));
  else
    update private.hangout_people p set state = 'declined', ended_at = now() where p.id = v_row.id;
    perform private.tell_hangout(p_person_id, 'hangout_no', h, 'There is no place for you in this hangout',
      h.title || ', ' || private.when_text(h.starts_at) || '. There are others in the app.', ':' || private.epoch(clock_timestamp()));
  end if;
  return private.hangout_requests_of(h);
end;
$$;

-- Takes somebody who was accepted out: of the hangout, the place and the chat, in one transaction. p_state is
-- left or removed. The caller holds the row.
create function private.take_out_of_hangout(h private.hangouts, p_person uuid, p_state text)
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
  -- Once it began there is no place to give to somebody else.
  if private.hangout_status(h) <> 'coming' then
    return;
  end if;
  if p_state = 'left' then
    perform private.tell_hangout(h.starter_id, 'hangout_left', h, private.first_name(p_person) || ' left your hangout',
      h.title || ', ' || private.when_text(h.starts_at) || '. Their place is open again.',
      ':' || p_person || ':' || private.epoch(clock_timestamp()));
  else
    perform private.tell_hangout(p_person, 'hangout_no', h, 'There is no place for you in this hangout',
      h.title || ', ' || private.when_text(h.starts_at) || '. There are others in the app.', ':' || private.epoch(clock_timestamp()));
  end if;
end;
$$;

create function public.remove_from_hangout(p_hangout_id uuid, p_person_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  h private.hangouts := private.lock_my_hangout(v_user, p_hangout_id);
  v_state text := private.hangout_state_of(p_person_id, h.id);
begin
  if v_state = 'accepted' then
    perform private.require_hangout_open(h, true);
    perform private.take_out_of_hangout(h, p_person_id, 'removed');
  elsif v_state is null or v_state not in ('removed', 'left') then
    perform private.refuse_event('P0002', 'not_found', 'this person is not going');
  end if;
  return private.hangout_requests_of(h);
end;
$$;

-- ---------------------------------------------------------------------------
-- Everybody else
-- ---------------------------------------------------------------------------

create function public.ask_hangout(p_hangout_id uuid)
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
  elsif v_access not in ('open', 'going') then
    perform private.refuse_event('P0002', 'not_found', 'no such hangout');
  end if;
  perform private.require_hangout_open(h);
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
    perform private.tell_hangout(h.starter_id, 'hangout_ask', h, private.first_name(v_user) || ' asks to join',
      h.title || ', ' || private.when_text(h.starts_at) || '.', ':' || v_user, v_user);
  end if;
  return private.hangout_page_of(v_user, h.id);
end;
$$;

create function public.withdraw_hangout_request(p_hangout_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  h private.hangouts := private.lock_hangout(p_hangout_id);
begin
  if private.hangout_state_of(v_user, h.id) is null then
    perform private.refuse_event('P0002', 'not_found', 'no such hangout');
  end if;
  update private.hangout_people p set state = 'withdrawn', ended_at = now()
   where p.hangout_id = h.id and p.user_id = v_user and p.state = 'asked';
  return private.hangout_page_of(v_user, h.id);
end;
$$;

create function public.leave_hangout(p_hangout_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.chat_me();
  h private.hangouts := private.lock_hangout(p_hangout_id);
  v_state text := private.hangout_state_of(v_user, h.id);
begin
  if v_state = 'accepted' then
    perform private.require_hangout_open(h, true);
    perform private.take_out_of_hangout(h, v_user, 'left');
  elsif v_state is null or v_state not in ('left', 'removed') then
    perform private.refuse_event('P0002', 'not_found', 'no such hangout');
  end if;
  return private.hangout_page_of(v_user, h.id);
end;
$$;

revoke all on function
  private.tell_hangout(uuid, text, private.hangouts, text, text, text, uuid), private.forget_hangout_notices(uuid, uuid),
  private.hangout_chat(uuid),
  private.hangout_me(), private.lock_hangout(uuid), private.lock_my_hangout(uuid, uuid),
  private.require_hangout_open(private.hangouts, boolean), private.hangout_title(text), private.check_hangout_time(timestamptz),
  private.check_hangout_people(integer), private.hangout_where(uuid, text, double precision, double precision),
  private.check_title_and_place(text, private.hangout_places, text, text), private.drop_hangout_requests(private.hangouts),
  private.end_hangout(uuid), private.take_out_of_hangout(private.hangouts, uuid, text)
  from public, anon, authenticated;
revoke all on function
  public.start_hangout(text, timestamptz, integer, boolean, uuid, text, double precision, double precision),
  public.change_hangout(uuid, text, timestamptz, integer, boolean, uuid, text, double precision, double precision),
  public.cancel_hangout(uuid), public.answer_hangout_request(uuid, uuid, boolean), public.remove_from_hangout(uuid, uuid),
  public.ask_hangout(uuid), public.withdraw_hangout_request(uuid), public.leave_hangout(uuid)
  from public, anon, authenticated;
grant execute on function
  public.start_hangout(text, timestamptz, integer, boolean, uuid, text, double precision, double precision),
  public.change_hangout(uuid, text, timestamptz, integer, boolean, uuid, text, double precision, double precision),
  public.cancel_hangout(uuid), public.answer_hangout_request(uuid, uuid, boolean), public.remove_from_hangout(uuid, uuid),
  public.ask_hangout(uuid), public.withdraw_hangout_request(uuid), public.leave_hangout(uuid)
  to authenticated, service_role;
