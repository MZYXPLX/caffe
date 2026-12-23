-- The private list of refused words looks at everything a stranger can read, not only at chat, hangouts and
-- the answers on a person's page: names, reviews, replies, communities, announcements and events (Apple 1.2).
-- The refusal is the one there was, CF073 words, without saying which word. Whole words only, as before.
--
-- What is saved already stays. The notes with a report and what the team writes are not looked at.
-- Below, each function is its newest version with the check added, and nothing else changed.

-- The list itself is asked here only.
create function private.has_blocked_word(p_text text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from private.blocked_words w
                  where position(' ' || private.plain_words(w.word) || ' ' in ' ' || private.plain_words(p_text) || ' ') > 0)
$$;

create or replace function private.check_words(p_text text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if private.has_blocked_word(p_text) then
    perform private.refuse_event('CF073', 'words', 'this text has a word that is not allowed');
  end if;
end;
$$;

create or replace function public.finish_sign_up(p_version text, p_adult boolean, p_name text default null)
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
         -- Nobody is kept from signing in by a name: a refused one is left out, and the app asks for one. As it
         -- would be saved, because the cut at 60 can end inside a word.
         and not private.has_blocked_word(left(btrim(regexp_replace(t.name, '\s+', ' ', 'g')), 60))
       order by t.n
       limit 1) n
   where u.id = v_user and u.display_name is null and n.name is not null;

  return public.my_sign_up();
end;
$$;

-- A name is also saved straight into the person's own row: the question after signing in, and Profile. Only
-- their own change is looked at, not the team's and not the server's.
create function private.check_own_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id = (select auth.uid()) then
    perform private.check_words(new.display_name);
  end if;
  return new;
end;
$$;

create trigger users_own_name
  before update of display_name on public.users
  for each row when (new.display_name is distinct from old.display_name)
  execute function private.check_own_name();

-- Reviews ------------------------------------------------------------------------------------------------
create or replace function public.post_review(
  p_cafe_id uuid,
  p_stars integer,
  p_coffee integer default null,
  p_atmosphere integer default null,
  p_service integer default null,
  p_tags text[] default '{}',
  p_text text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_tags text[] := coalesce(p_tags, '{}');
  v_text text := btrim(coalesce(p_text, ''), E' \t\r\n');
  v_access text;
  v_visit public.visits;
  v_review public.reviews;
  v_edited boolean;
  v_recent integer;
begin
  if not exists (select 1 from public.cafes c where c.id = p_cafe_id and c.status = 'live') then
    raise exception 'no such café' using errcode = 'P0002';
  end if;

  v_access := private.review_access(v_user, p_cafe_id) ->> 'kind';
  if v_access = 'staff' then
    raise exception 'staff cannot review their own café' using errcode = 'CF022';
  elsif v_access = 'removed' then
    raise exception 'the Commotion team removed your review of this café' using errcode = 'CF023';
  elsif v_access <> 'open' then
    raise exception 'a review needs a visit in the last 30 days' using errcode = 'CF021';
  end if;

  if p_stars is null or p_stars not between 1 and 5 or p_coffee not between 1 and 5
     or p_atmosphere not between 1 and 5 or p_service not between 1 and 5 then
    raise exception 'stars go from 1 to 5' using errcode = '22023';
  end if;
  if cardinality(v_tags) > 3 or not (v_tags <@ private.review_tags())
     or (select count(distinct t) from unnest(v_tags) t) <> cardinality(v_tags) then
    raise exception 'up to 3 different tags from the list' using errcode = '22023';
  end if;
  if char_length(v_text) > 600 then
    raise exception 'a review has at most 600 characters' using errcode = '22023';
  end if;
  if private.review_terms_to_accept(v_user) is not null then
    raise exception 'accept the review terms first' using errcode = 'CF025';
  end if;
  -- New stars on a text that was saved before do not look at the text again.
  if not exists (select 1 from public.reviews r
                  where r.cafe_id = p_cafe_id and r.user_id = v_user and r.body = v_text) then
    perform private.check_words(v_text);
  end if;

  select * into v_visit from private.review_visit(v_user, p_cafe_id);
  v_edited := exists (select 1 from public.reviews r where r.cafe_id = p_cafe_id and r.user_id = v_user);

  insert into public.reviews as r (cafe_id, user_id, visit_id, visited_at, stars, coffee,
                                   atmosphere, service, tags, body)
  values (p_cafe_id, v_user, v_visit.id, v_visit.created_at, p_stars, p_coffee,
          p_atmosphere, p_service, v_tags, v_text)
  on conflict (cafe_id, user_id) do update
    set visit_id = excluded.visit_id, visited_at = excluded.visited_at, stars = excluded.stars,
        coffee = excluded.coffee, atmosphere = excluded.atmosphere, service = excluded.service,
        tags = excluded.tags, body = excluded.body,
        edited_at = greatest(excluded.edited_at, r.created_at)
    where r.removed_at is null
  returning * into v_review;
  if not found then
    raise exception 'the Commotion team removed your review of this café' using errcode = 'CF023';
  end if;

  -- The refresh above holds the city's lock, so two reviews at once are counted one after another.
  if not v_edited then
    select count(*) into v_recent
      from public.reviews r
     where r.cafe_id = p_cafe_id and r.created_at > now() - interval '1 hour';
    if v_recent >= 5 and not exists (
      select 1 from public.flags f
       where f.kind = 'review_burst' and f.cafe_id = p_cafe_id
         and f.created_at > now() - interval '1 hour'
    ) then
      insert into public.flags (kind, cafe_id, detail)
      values ('review_burst', p_cafe_id, jsonb_build_object('reviews', v_recent, 'minutes', 60));
    end if;
  end if;

  return jsonb_build_object('id', v_review.id, 'edited', v_edited,
    'visited_at', v_review.visited_at, 'created_at', v_review.created_at,
    'edited_at', v_review.edited_at);
end;
$$;

create or replace function public.owner_reply_review(p_review_id uuid, p_text text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.reviews := private.owned_review(p_review_id);
  v_text text := btrim(coalesce(p_text, ''), E' \t\r\n');
  v_reply public.review_replies;
begin
  if char_length(v_text) not between 1 and 300 then
    raise exception 'a reply has 1 to 300 characters' using errcode = '22023';
  end if;
  perform private.check_words(v_text);
  insert into public.review_replies (review_id, body, replied_by)
  values (v_review.id, v_text, (select auth.uid()))
  on conflict (review_id) do update
    set body = excluded.body, replied_by = excluded.replied_by, edited_at = excluded.edited_at
  returning * into v_reply;
  return jsonb_build_object('text', v_reply.body, 'created_at', v_reply.created_at,
                            'edited_at', v_reply.edited_at);
end;
$$;

-- Communities --------------------------------------------------------------------------------------------
create or replace function public.submit_community_request(
  p_name text, p_kind text, p_about text, p_link text, p_people text, p_often text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_name text := private.one_line(p_name);
  v_about text := btrim(replace(coalesce(p_about, ''), E'\r\n', E'\n'), E' \t\n');
  v_link text := private.group_link(p_link);
  v_people text := private.one_line(p_people);
  v_often text := private.one_line(p_often);
begin
  -- Two taps at once are taken one after the other.
  perform 1 from public.users u where u.id = v_user for update;
  if not found then
    raise exception 'sign in first' using errcode = '42501';
  end if;

  if exists (select 1 from private.community_requests q where q.user_id = v_user and q.broke_rules) then
    perform private.refuse_event('CF064', 'not_allowed', 'an earlier request broke the rules');
  end if;
  if exists (select 1 from public.community_roles r where r.user_id = v_user) then
    perform private.refuse_event('CF063', 'already_organiser', 'a second community is asked for through the team');
  end if;
  if exists (select 1 from private.community_requests q where q.user_id = v_user and q.status = 'waiting') then
    perform private.refuse_event('CF062', 'already_waiting', 'one request at a time');
  end if;

  if char_length(v_name) not between 1 and 60 then
    perform private.refuse_event('22023', 'name', 'a name has 1 to 60 characters');
  end if;
  if p_kind is null or p_kind not in ('Books', 'Running', 'Games', 'Writing', 'Poetry') then
    perform private.refuse_event('22023', 'kind', 'no such kind');
  end if;
  if char_length(v_about) not between 1 and 400 then
    perform private.refuse_event('22023', 'about', 'about has 1 to 400 characters');
  end if;
  if char_length(v_people) not between 1 and 40 then
    perform private.refuse_event('22023', 'people', 'people has 1 to 40 characters');
  end if;
  if char_length(v_often) not between 1 and 40 then
    perform private.refuse_event('22023', 'often', 'often has 1 to 40 characters');
  end if;
  perform private.check_words(v_name);
  perform private.check_words(v_about);
  perform private.check_words(v_people);
  perform private.check_words(v_often);
  if private.community_name_taken(v_name) then
    perform private.refuse_event('CF060', 'name_taken', 'a community already has this name');
  end if;
  if v_link is null then
    perform private.refuse_event('CF061', 'bad_link', 'not an Instagram or WhatsApp group link');
  end if;

  insert into private.community_requests (user_id, name, kind, about, link, people, often)
  values (v_user, v_name, p_kind, v_about, v_link, v_people, v_often);
  return public.my_community_request();
end;
$$;

create or replace function public.edit_community_page(
  p_community_id uuid,
  p_kind text default null,
  p_about text default null,
  p_whatsapp text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community public.communities := private.community_as_organiser(p_community_id, true);
  v_kind text := coalesce(btrim(p_kind, E' \t\r\n'), v_community.kind);
  v_about text := coalesce(btrim(p_about, E' \t\r\n'), v_community.about);
  v_whatsapp text := case when p_whatsapp is null then v_community.whatsapp
                          else nullif(btrim(p_whatsapp, E' \t\r\n'), '') end;
begin
  if char_length(v_kind) not between 1 and 40 then
    perform private.refuse_event('22023', 'kind', 'what the community is has 1 to 40 characters');
  end if;
  perform private.check_event_text(v_about, 400, 'about');
  if v_whatsapp !~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,}$' then
    perform private.refuse_event('22023', 'whatsapp', 'this is not a WhatsApp group link');
  end if;
  -- Only what changes: a new link does not look at the About again.
  if v_kind is distinct from v_community.kind then
    perform private.check_words(v_kind);
  end if;
  if v_about is distinct from v_community.about then
    perform private.check_words(v_about);
  end if;

  update public.communities c
     set kind = v_kind, about = v_about, whatsapp = v_whatsapp
   where c.id = p_community_id;
  return jsonb_build_object('kind', v_kind, 'about', v_about, 'whatsapp', v_whatsapp);
end;
$$;

create or replace function public.post_announcement(p_community_id uuid, p_text text, p_event_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community public.communities := private.community_as_organiser(p_community_id, true);
  v_user constant uuid := (select auth.uid());
  -- After the lock.
  v_now constant timestamptz := clock_timestamp();
  v_text constant text := btrim(coalesce(p_text, ''), E' \t\r\n');
  v_event public.events;
  v_free boolean := false;
  v_id uuid;
begin
  if char_length(v_text) not between 1 and 300 then
    perform private.refuse_event('22023', 'length', 'an announcement has 1 to 300 characters');
  end if;
  perform private.check_words(v_text);

  if p_event_id is not null then
    select e.* into v_event from public.events e
     where e.id = p_event_id and e.community_id = p_community_id
       and e.status in ('confirmed', 'cancelled', 'done') and not e.withdrawn;
    if not found then
      perform private.refuse_event('22023', 'event', 'this is not an event on the community''s page');
    end if;
    v_free := private.message_due(v_event, v_now) is not null;
  end if;

  select a.id into v_id from public.announcements a
   where a.community_id = p_community_id and a.author_id = v_user and a.text = v_text
     and a.event_id is not distinct from p_event_id and a.deleted_at is null
     and a.created_at >= date_trunc('day', v_now at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'
   order by a.created_at limit 1;
  if v_id is null then
    if not v_free and private.next_announcement_at(p_community_id) is not null then
      perform private.refuse_event('CF040', 'one_a_day', 'this community has posted its announcement today');
    end if;
    insert into public.announcements (community_id, author_id, text, event_id, counts, created_at)
    values (p_community_id, v_user, v_text, p_event_id, not v_free, v_now)
    returning id into v_id;
  end if;

  return jsonb_build_object('id', v_id, 'members', public.member_count(v_community), 'followers', 0,
    'warnings', private.text_warnings(p_community_id, v_text, null, p_event_id));
end;
$$;

-- Events -------------------------------------------------------------------------------------------------
create or replace function public.propose_event(
  p_community_id uuid,
  p_cafe_id uuid,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_capacity integer,
  p_description text default '',
  p_audience text default 'open',
  p_repeat text default 'none',
  p_note text default '',
  p_approval boolean default null,
  p_walk_ins boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''), E' \t\r\n');
  v_description text := btrim(coalesce(p_description, ''), E' \t\r\n');
  v_note text := btrim(coalesce(p_note, ''), E' \t\r\n');
  -- An app from before 23 Dec 2026 knows two kinds the organiser approves, women and adults.
  v_audience text := case p_audience when 'adults' then 'open' else p_audience end;
  v_approval boolean := coalesce(p_approval, p_audience <> 'open');
  v_warnings jsonb;
  v_event public.events;
  v_series uuid;
  v_answer_by timestamptz;
  v_start timestamptz;
  v_id uuid;
  v_ids uuid[] := '{}';
begin
  if v_user is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to propose an event');
  end if;
  -- One proposal at a time per community, so a second tap finds the first.
  perform 1 from public.communities c where c.id = p_community_id for no key update;
  if not private.runs_community(p_community_id) then
    perform private.refuse_event('42501', 'not_organiser', 'only this community''s organisers can propose events');
  end if;
  perform private.require_verified(v_user);
  if v_title = '' then
    perform private.refuse_event('22023', 'no_title', 'an event has a title');
  end if;
  perform private.check_event_text(v_title, 60, 'title');
  perform private.check_event_text(v_description, 400, 'description');
  perform private.check_event_text(v_note, 300, 'note');
  perform private.check_words(v_title);
  perform private.check_words(v_description);
  perform private.check_words(v_note);
  if p_capacity is null or p_capacity not between 4 and 60 then
    perform private.refuse_event('22023', 'capacity', 'an event has 4 to 60 places');
  end if;
  if p_audience is null or p_audience not in ('open', 'women', 'adults') then
    perform private.refuse_event('22023', 'audience', 'audience is open or women');
  end if;
  if p_repeat is null or p_repeat not in ('none', 'weekly', 'monthly') then
    perform private.refuse_event('22023', 'repeat', 'repeat is none, weekly or monthly');
  end if;

  v_warnings := to_jsonb(private.names_place(v_title || ' | ' || v_description, p_cafe_id));

  select e.* into v_event from public.events e
   where e.community_id = p_community_id and e.cafe_id = p_cafe_id and e.title = v_title
     and e.starts_at = p_starts_at and e.ends_at = p_ends_at
     and private.event_state(e) in ('requested', 'confirmed')
   order by e.created_at, e.id
   limit 1;
  if found then
    return (
      select jsonb_build_object(
               'event_ids', jsonb_agg(e.id order by e.starts_at, e.id),
               'answer_by', (select q.answer_by from public.event_requests q
                              where q.event_id = v_event.id order by q.id desc limit 1),
               'warnings', v_warnings)
        from public.events e
       where e.id = v_event.id or e.series_id = v_event.series_id);
  end if;

  perform private.check_event_time(p_cafe_id, p_starts_at, p_ends_at);

  v_answer_by := least(now() + interval '48 hours', p_starts_at);
  if p_repeat <> 'none' then
    v_series := gen_random_uuid();
  end if;
  for i in 0 .. case p_repeat when 'weekly' then 3 when 'monthly' then 2 else 0 end loop
    v_start := (p_starts_at at time zone c_tz
      + i * case p_repeat when 'monthly' then interval '1 month' else interval '7 days' end) at time zone c_tz;
    insert into public.events (community_id, cafe_id, title, description, starts_at, ends_at, capacity,
                               status, audience, approval, walk_ins, repeats, series_id)
    values (p_community_id, p_cafe_id, v_title, v_description, v_start, v_start + (p_ends_at - p_starts_at),
            p_capacity, 'requested', v_audience, v_approval, coalesce(p_walk_ins, false), p_repeat, v_series)
    returning id into v_id;
    insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, note, requested_by, answer_by)
    values (v_id, 'new', p_cafe_id, v_start, v_start + (p_ends_at - p_starts_at), v_note, v_user, v_answer_by);
    v_ids := v_ids || v_id;
  end loop;

  return jsonb_build_object('event_ids', to_jsonb(v_ids), 'answer_by', v_answer_by, 'warnings', v_warnings);
end;
$$;

create or replace function public.change_event(
  p_event_id uuid,
  p_capacity integer default null,
  p_description text default null,
  p_cafe_id uuid default null,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_walk_ins boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_counting public.events;
  v_state public.event_status;
  v_open public.event_requests;
  v_description text := btrim(p_description, E' \t\r\n');
  v_cafe uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_moves boolean;
  v_requested boolean;
begin
  v_event := private.lock_event_as_organiser(p_event_id, false);
  v_state := private.event_state(v_event);
  if v_state not in ('confirmed', 'requested') then
    perform private.refuse_event('CF011', 'not_open', 'this event can no longer change');
  end if;

  -- Before anything is compared: the answer would tell an organiser who is not verified where it is. The
  -- description they are shown can be empty because it names the café, so they do not write over it.
  if v_description is not null or p_cafe_id is not null or p_starts_at is not null or p_ends_at is not null then
    perform private.require_verified((select auth.uid()));
  end if;

  if p_capacity is not null then
    if p_capacity not between 4 and 60 then
      perform private.refuse_event('22023', 'capacity', 'an event has 4 to 60 places');
    end if;
    -- Places taken, walk-ins included: what is gone from a very large capacity.
    v_counting := v_event;
    v_counting.capacity := 32000;
    if p_capacity < 32000 - public.places_left(v_counting) then
      perform private.refuse_event('22023', 'below_going', 'more people than that are going');
    end if;
  end if;
  perform private.check_event_text(v_description, 400, 'description');
  if v_description is distinct from v_event.description then
    perform private.check_words(v_description);
  end if;

  v_cafe := coalesce(p_cafe_id, v_event.cafe_id);
  v_start := coalesce(p_starts_at, v_event.starts_at);
  v_end := coalesce(p_ends_at, v_event.ends_at);
  v_moves := (v_cafe, v_start, v_end) is distinct from (v_event.cafe_id, v_event.starts_at, v_event.ends_at);
  v_requested := v_moves or (v_state = 'requested'
    and (p_cafe_id is not null or p_starts_at is not null or p_ends_at is not null));

  select q.* into v_open from public.event_requests q
   where q.event_id = p_event_id and q.status = 'open' and q.answer_by > clock_timestamp();

  -- The same change again keeps the request that is waiting.
  if v_moves and (v_open.id is null
      or (v_cafe, v_start, v_end) is distinct from (v_open.cafe_id, v_open.starts_at, v_open.ends_at)) then
    if clock_timestamp() >= v_event.starts_at - interval '3 hours' then
      perform private.refuse_event('CF016', 'locked', 'time and café are locked in the last 3 hours');
    end if;
    perform private.check_event_time(v_cafe, v_start, v_end);
    update public.event_requests q set status = 'withdrawn'
     where q.event_id = p_event_id and q.status = 'open';
    insert into public.event_requests (event_id, kind, cafe_id, starts_at, ends_at, note, requested_by, answer_by)
    values (p_event_id, case v_state when 'confirmed' then 'change' else 'new' end, v_cafe, v_start, v_end,
            coalesce((select q.note from public.event_requests q
                       where q.event_id = p_event_id order by q.id desc limit 1), ''),
            (select auth.uid()),
            -- A change to a confirmed event is answered before its time and café lock.
            case v_state when 'confirmed'
              then least(now() + interval '48 hours', v_event.starts_at - interval '3 hours', v_start)
              else least(now() + interval '48 hours', v_start) end)
    returning * into v_open;
    if v_state = 'requested' then
      update public.events e set cafe_id = v_cafe, starts_at = v_start, ends_at = v_end
       where e.id = p_event_id;
    end if;
  end if;

  update public.events e
     set capacity = coalesce(p_capacity, e.capacity), description = coalesce(v_description, e.description),
         walk_ins = coalesce(p_walk_ins, e.walk_ins)
   where e.id = p_event_id;
  perform private.move_up_waitlist(p_event_id);

  return jsonb_build_object('requested', v_requested,
    'answer_by', case when v_requested then v_open.answer_by end,
    'warnings', private.text_warnings(v_event.community_id,
      case when v_moves or v_description is not null
        then v_event.title || ' | ' || coalesce(v_description, v_event.description) else '' end, v_cafe, p_event_id));
end;
$$;

create or replace function public.cancel_event(p_event_id uuid, p_reason text default '', p_scope text default 'one')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_reason text := nullif(btrim(coalesce(p_reason, ''), E' \t\r\n'), '');
  v_ids uuid[];
begin
  if p_scope is null or p_scope not in ('one', 'rest') then
    perform private.refuse_event('22023', 'scope', 'scope is one or rest');
  end if;
  perform private.check_event_text(v_reason, 300, 'reason');
  perform private.check_words(v_reason);
  v_event := private.lock_event_as_organiser(p_event_id, p_scope = 'rest');
  if v_event.status <> 'cancelled' and private.event_state(v_event) not in ('confirmed', 'requested') then
    perform private.refuse_event('CF011', 'not_open', 'this event can no longer be cancelled');
  end if;

  with gone as (
    update public.events e
       set status = 'cancelled', withdrawn = (e.status = 'requested'), cancelled_at = clock_timestamp(),
           cancelled_by = (select auth.uid()), cancel_reason = v_reason
     where (e.id = p_event_id
            or (p_scope = 'rest' and e.series_id = v_event.series_id and e.starts_at > v_event.starts_at))
       and private.event_state(e) in ('confirmed', 'requested')
    returning e.id, e.starts_at
  )
  select array_agg(g.id order by g.starts_at, g.id) into v_ids from gone g;
  update public.event_requests q set status = 'withdrawn'
   where q.event_id = any (v_ids) and q.status = 'open';

  return jsonb_build_object('cancelled', to_jsonb(coalesce(v_ids, array[p_event_id])));
end;
$$;

create or replace function private.answer_event_request(
  p_event_id uuid, p_cafe_id uuid, p_staff_id uuid, p_accept boolean, p_reason text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_event public.events;
  v_request public.event_requests;
  v_reason text := case when not p_accept then nullif(btrim(coalesce(p_reason, ''), E' \t\r\n'), '') end;
begin
  if p_accept is null then
    perform private.refuse_event('22023', 'answer', 'accept is true or false');
  end if;
  perform private.check_event_text(v_reason, 300, 'reason');
  perform private.check_words(v_reason);
  v_event := private.lock_event_run(p_event_id, true);
  v_request := private.last_event_request(p_event_id, p_cafe_id);
  if v_request.id is null then
    perform private.refuse_event('P0002', 'not_found', 'no such request at this café');
  end if;

  if v_request.status in ('accepted', 'declined') then
    return jsonb_build_object('already', private.event_request_item(v_request) -> 'answered',
                              'state', private.event_state(v_event));
  end if;
  if v_request.status = 'lapsed'
     or (v_request.status = 'open' and v_request.answer_by <= clock_timestamp()) then
    perform private.refuse_event('CF017', 'lapsed', 'this request was not answered in time');
  end if;
  if v_request.status = 'withdrawn'
     or (v_request.kind = 'new' and v_event.status <> 'requested')
     or (v_request.kind = 'change' and v_event.status <> 'confirmed') then
    perform private.refuse_event('CF011', 'not_open', 'this request was taken back');
  end if;

  if v_request.kind = 'new' then
    with answered as (
      update public.event_requests q
         set status = case when p_accept then 'accepted' else 'declined' end,
             answered_at = clock_timestamp(), answered_by = p_staff_id, reason = v_reason
        from public.events e
       where e.id = q.event_id and e.status = 'requested'
         and (e.id = p_event_id or e.series_id = v_event.series_id)
         and q.cafe_id = p_cafe_id and q.kind = 'new' and q.status = 'open'
         and q.answer_by > clock_timestamp()
      returning q.event_id
    )
    update public.events e
       set status = case when p_accept then 'confirmed'::public.event_status
                         else 'declined'::public.event_status end
      from answered a
     where e.id = a.event_id;
  else
    update public.event_requests q
       set status = case when p_accept then 'accepted' else 'declined' end,
           answered_at = clock_timestamp(), answered_by = p_staff_id, reason = v_reason
     where q.id = v_request.id;
    if p_accept then
      -- Everyone keeps their place at the new time.
      update public.events e
         set cafe_id = v_request.cafe_id, starts_at = v_request.starts_at, ends_at = v_request.ends_at
       where e.id = p_event_id;
    end if;
  end if;

  return jsonb_build_object('already', null, 'state',
    (select private.event_state(e) from public.events e where e.id = p_event_id));
end;
$$;

-- Paid events --------------------------------------------------------------------------------------------
create or replace function public.set_event_price(
  p_event_id uuid, p_price integer, p_refund_rule text, p_refund_text text, p_method text,
  p_account_name text, p_account_number text, p_bank text default null, p_whole_run boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_text text := btrim(replace(coalesce(p_refund_text, ''), E'\r\n', E'\n'), E' \t\n');
  v_name text := btrim(regexp_replace(coalesce(p_account_name, ''), '\s+', ' ', 'g'));
  v_number text := upper(regexp_replace(coalesce(p_account_number, ''), '[\s-]+', '', 'g'));
  v_bank text := nullif(btrim(regexp_replace(coalesce(p_bank, ''), '\s+', ' ', 'g')), '');
  v_event public.events;
  e public.events;
  t private.event_terms;
  v_changed integer := 0;
  v_held integer := 0;
  v_other boolean := false;
  r record;
begin
  -- As in rsvp_going: a verification is never taken back in the middle of this.
  perform 1 from public.users u where u.id = v_user for key share;
  v_event := private.lock_event_as_organiser(p_event_id, coalesce(p_whole_run, false));
  perform private.require_verified(v_user);
  if not private.paid_allowed(v_user) then
    perform private.refuse_event('CF190', 'not_approved', 'the Commotion team has not approved you for paid events');
  end if;
  if p_price is null or p_price not between 100 and 25000 then
    perform private.refuse_event('22023', 'price', 'a price is 100 to 25,000 rupees');
  end if;
  if p_refund_rule is null or p_refund_rule not in ('none', 'until_48h', 'until_24h', 'until_start') then
    perform private.refuse_event('22023', 'refund_rule', 'choose a refund rule');
  end if;
  perform private.check_event_text(v_text, 200, 'refund_text');
  -- A new price keeps the words about refunds that are there. The name on the account and the bank are not
  -- looked at: they have to be what the bank has.
  if v_text is distinct from (private.terms_now(p_event_id)).refund_text then
    perform private.check_words(v_text);
  end if;
  if p_method is null or p_method not in ('jazzcash', 'easypaisa', 'bank') then
    perform private.refuse_event('22023', 'method', 'method is jazzcash, easypaisa or bank');
  end if;
  if char_length(v_name) not between 2 and 60 then
    perform private.refuse_event('22023', 'account_name', 'the name on the account has 2 to 60 characters');
  end if;
  if p_method = 'bank' then
    if v_bank is null or char_length(v_bank) not between 2 and 40 then
      perform private.refuse_event('22023', 'bank', 'the name of the bank has 2 to 40 characters');
    end if;
    if v_number !~ '^[A-Z0-9]{8,34}$' then
      perform private.refuse_event('22023', 'account_number', 'an account number or IBAN has 8 to 34 letters and digits');
    end if;
  else
    v_bank := null;
    if v_number !~ '^03[0-9]{9}$' then
      perform private.refuse_event('22023', 'account_number', 'a mobile account has 11 digits and starts with 03');
    end if;
  end if;

  -- Before anything is written: people who said yes to a free event get a day to pay.
  for e in select * from private.priceable(v_event, p_whole_run) loop
    if not private.is_paid(e) and e.starts_at < clock_timestamp() + interval '24 hours' and exists (
         select 1 from public.event_rsvps x where x.event_id = e.id and x.status = 'going'
            and not private.is_host(x.user_id, e.id)) then
      perform private.refuse_event('CF191', 'too_late', 'people are going and it starts within 24 hours');
    end if;
  end loop;

  for e in select * from private.priceable(v_event, p_whole_run) loop
    t := private.terms_now(e.id);
    if t.id is not null and (t.set_by, t.rs, t.refund_rule, t.refund_text, t.method, t.bank, t.account_name, t.account_number)
         is not distinct from (v_user, p_price, p_refund_rule, v_text, p_method, v_bank, v_name, v_number) then
      continue;
    end if;
    v_changed := v_changed + 1;
    v_other := v_other or (t.method, t.bank, t.account_name, t.account_number)
      is distinct from (p_method, v_bank, v_name, v_number);
    update private.event_terms x set current = false where x.id = t.id;
    insert into private.event_terms (event_id, rs, refund_rule, refund_text, method, bank, account_name, account_number, set_by)
    values (e.id, p_price, p_refund_rule, v_text, p_method, v_bank, v_name, v_number, v_user);
    if t.id is null and e.status = 'confirmed' then
      for r in select x.user_id from public.event_rsvps x
                where x.event_id = e.id and x.status = 'going' and not private.is_host(x.user_id, e.id)
                  -- Somebody who paid before the event was free for a while.
                  and (private.open_payment(e.id, x.user_id)).id is null
                order by x.user_id loop
        perform private.hold_place(e, r.user_id, 'early', private.payment_title(e) || ' has a price now');
        v_held := v_held + 1;
      end loop;
    end if;
    perform private.settle_paid_event(e.id);
  end loop;

  -- A number that somebody else changed is how a stolen account would be misused, so all of them hear it.
  if v_other then
    perform private.tell_hosts(v_event, 'pay_details:' || v_event.id || ':' || private.epoch(clock_timestamp()),
      'The payment details of ' || private.payment_title(v_event) || ' were changed',
      private.first_name(v_user) || ' changed where people pay. If that is not right, tell us at once.');
  end if;
  return jsonb_build_object('events', v_changed, 'held', v_held);
end;
$$;

create or replace function public.answer_payment(p_payment_id uuid, p_received boolean, p_reason text default null, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_note text := btrim(replace(coalesce(p_note, ''), E'\r\n', E'\n'), E' \t\n');
  p private.payments := private.host_payment(p_payment_id);
  v_event public.events;
  v_title text;
  v_first boolean;
  v_in boolean;
begin
  select e.* into v_event from public.events e where e.id = p.event_id;
  v_title := private.payment_title(v_event);
  if p_received is null or (not p_received and (p_reason is null
       or p_reason not in ('nothing_arrived', 'wrong_amount', 'cannot_read', 'other_account', 'other'))) then
    perform private.refuse_event('22023', 'reason', 'say why it was not received');
  end if;
  perform private.check_event_text(v_note, 200, 'note');
  if not p_received and p_reason = 'other' and v_note = '' then
    perform private.refuse_event('22023', 'note', 'say why in a few words');
  end if;
  if not p_received then
    perform private.check_words(v_note);
  end if;
  if p.state in ('holding', 'lapsed', 'released') then
    perform private.refuse_event('CF196', 'no_proof', 'there is no proof to answer');
  elsif p.state = 'received' and not p_received then
    perform private.refuse_event('CF196', 'received', 'you said that this payment arrived');
  elsif p.state = 'received' or (p.state in ('again', 'not_received') and not p_received) then
    perform private.refuse_event('CF196', 'same', 'that is the answer already');
  end if;

  v_first := not exists (select 1 from private.payment_answers a where a.payment_id = p.id and not a.received);
  v_in := p.user_id is not null and exists (
    select 1 from public.event_attendance a where a.event_id = p.event_id and a.user_id = p.user_id);
  insert into private.payment_answers (payment_id, received, reason, note, answered_by)
  values (p.id, p_received, case when not p_received then p_reason end, case when p_received then '' else v_note end, v_user);

  if p_received then
    p.state := 'received';
    p.until := null;
    p.next_proof := null;
    if p.place = 'held' then
      p.place := 'going';
      perform private.save_payment(p);
      update public.event_rsvps r set status = 'going', updated_at = clock_timestamp()
       where r.event_id = p.event_id and r.user_id = p.user_id;
    elsif p.place = 'gone' and p.refund is null then
      if v_event.status = 'cancelled' then
        p.refund := 'owed';
        p.refund_why := 'event_cancelled';
      elsif p.ended in ('cancelled', 'removed') then
        p.refund := private.refund_by_rule(p, v_event, p.ended_at);
        p.refund_why := case when p.refund = 'owed' and p.changed then 'event_changed' else 'rule' end;
      elsif p.ended = 'not_received' and clock_timestamp() < v_event.starts_at and private.may_attend(p.user_id, v_event)
            and public.places_left(v_event) > 0 and not exists (
              select 1 from public.event_rsvps r where r.event_id = p.event_id and r.user_id = p.user_id
                 and r.status in ('going', 'held', 'declined')) then
        -- It arrived late, and there is room.
        p.place := 'going';
        p.ended := null;
        p.ended_at := null;
        perform private.save_payment(p);
        insert into public.event_rsvps (event_id, user_id, status, updated_at)
        values (p.event_id, p.user_id, 'going', clock_timestamp())
        on conflict (event_id, user_id)
          do update set status = excluded.status, updated_at = excluded.updated_at, queued_at = null, walk_in_at = null;
      elsif p.ended = 'not_received' then
        p.refund := 'owed';
        p.refund_why := 'no_place';
      end if;
      perform private.save_payment(p);
    else
      perform private.save_payment(p);
    end if;
    perform private.tell_payer(p, 'pay_answer',
      case when p.place = 'going' and v_event.starts_at > clock_timestamp() then 'You are going to ' || v_title
           else 'The host answered about ' || v_title end,
      'The host says your payment arrived.' || case p.refund when 'owed' then ' They owe you a refund.' else '' end);
  elsif p.place in ('held', 'going') and v_first and not v_in and private.is_paid(v_event)
        and v_event.status = 'confirmed' and clock_timestamp() < v_event.starts_at then
    p.state := 'again';
    p.place := 'held';
    p.until := private.long_until(v_event, interval '12 hours');
    p.extended := false;
    perform private.save_payment(p);
    update public.event_rsvps r set status = 'held', updated_at = clock_timestamp()
     where r.event_id = p.event_id and r.user_id = p.user_id;
    perform private.tell_payer(p, 'pay_answer', 'The host did not find your payment for ' || v_title,
      private.refusal_text(p_reason, v_note) || ' Send another picture by ' || private.when_text(p.until)
      || ', or the place goes back.');
  else
    -- Before the start the place goes. After it, on an event that became free, or once they were scanned in,
    -- the answer is only written down.
    if p.place in ('held', 'going') and not v_in and private.is_paid(v_event)
       and v_event.status = 'confirmed' and clock_timestamp() < v_event.starts_at then
      p.state := 'not_received';
      p := private.closed_payment(p, v_event, 'not_received');
    else
      p.state := 'not_received';
      if p.refund in ('owed', 'not_owed') then
        -- By the host's word there is nothing to give back. The person can report it.
        p.refund := null;
        p.refund_why := null;
      end if;
    end if;
    perform private.save_payment(p);
    if p.ended = 'not_received' then
      update public.event_rsvps r set status = 'cancelled', updated_at = clock_timestamp()
       where r.event_id = p.event_id and r.user_id = p.user_id;
      perform private.move_up_waitlist(p.event_id);
    end if;
    perform private.tell_payer(p, 'pay_answer',
      case p.ended when 'not_received' then 'Your place at ' || v_title || ' went back'
                   else 'The host answered about ' || v_title end,
      'The host says your payment did not arrive. ' || private.refusal_text(p_reason, v_note)
      || ' If you paid, tell us from the payment page.');
  end if;
  return private.host_payment_item(p, v_user);
end;
$$;

revoke all on function private.has_blocked_word(text), private.check_own_name() from public, anon, authenticated;
