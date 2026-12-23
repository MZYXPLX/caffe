-- J3: a signed-in person asks for a community (12.17 to 12.21); the Commotion team approves it or
-- declines it with a reason. One waiting request at a time, answered within 7 days. A request is
-- never deleted: a withdrawn one keeps its row.
--
-- For the app:
--   submit_community_request    sends one, and returns it as my_community_request does
--   my_community_request        the person's latest one, or null
--   withdraw_community_request  takes back the one that waits
-- For the team: team_community_requests, team_approve_community_request,
-- team_decline_community_request.
-- Notices, by private.tell_community_request: approved opens the community (13.13), declined opens
-- the answer (12.21, target screen communityRequest).
-- Replaced, otherwise as it was: public.my_data, which now has community_requests.
--
-- Refusals raise. DETAIL holds the word. By SQLSTATE:
--   42501  not signed in, or not the Commotion team
--   22023  name, kind, about, people or often: missing, too long, or no such kind
--   CF060  name_taken         a listed community has this name
--   CF061  bad_link           not an Instagram or WhatsApp group link, or none
--   CF062  already_waiting    one request at a time
--   CF063  already_organiser  a second community is asked for through the team
--   CF064  not_allowed        an earlier one was declined for breaking the rules
-- and for the team:
--   P0002  not_found          no such request
--   55000  not_waiting        answered or withdrawn in the meantime
--   23505  name_taken         a community took the name in the meantime

create table private.community_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  status text not null default 'waiting'
    check (status in ('waiting', 'approved', 'declined', 'withdrawn')),
  -- As on public.communities, where kind is called tag.
  name text not null check (char_length(name) between 1 and 60),
  kind text not null check (kind in ('Books', 'Running', 'Games', 'Writing', 'Poetry')),
  about text not null check (char_length(about) between 1 and 400),
  -- Without https:// and without what follows a question mark, for example instagram.com/example.
  link text not null check (char_length(link) <= 200),
  people text not null check (char_length(people) between 1 and 40),
  often text not null check (char_length(often) between 1 and 40),
  sent_at timestamptz not null default now(),
  -- When it was approved, declined or withdrawn.
  answered_at timestamptz,
  answered_by uuid references public.users (id) on delete set null,
  reason text check (char_length(reason) between 1 and 300),
  broke_rules boolean not null default false,
  community_id uuid references public.communities (id) on delete set null,
  constraint community_requests_answered check ((status = 'waiting') = (answered_at is null)),
  constraint community_requests_reason check ((status = 'declined') = (reason is not null)),
  constraint community_requests_rules check (status = 'declined' or not broke_rules)
);
create unique index community_requests_one_waiting on private.community_requests (user_id)
  where status = 'waiting';
create index community_requests_user_sent_idx on private.community_requests (user_id, sent_at desc);
comment on table private.community_requests is
  'Read and written only through the community_request functions. Rows are never deleted by them.';
alter table private.community_requests enable row level security;
revoke all on table private.community_requests from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers. No client can call them.
-- ---------------------------------------------------------------------------

-- One line: no spaces at the ends, one between words.
create function private.one_line(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'))
$$;

-- Whether a listed community has this name. Capitals and spaces do not make a name different.
create function private.community_name_taken(p_name text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.communities c
     where lower(regexp_replace(c.name, '\s', '', 'g')) = lower(regexp_replace(p_name, '\s', '', 'g')))
$$;

-- "https://www.instagram.com/example/?x=1" as "instagram.com/example", or null when it is not an
-- Instagram or WhatsApp group link.
create function private.group_link(p_link text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_link text := regexp_replace(private.one_line(p_link), '^(https?://)?(www\.)?', '', 'i');
  v_host text;
begin
  v_link := regexp_replace(v_link, '/*([?#].*)?$', '');
  v_host := lower(split_part(v_link, '/', 1));
  v_link := v_host || substr(v_link, char_length(v_host) + 1);
  if char_length(v_link) <= 200
     and v_link ~ '^(instagram\.com(/[A-Za-z0-9._-]+)+|chat\.whatsapp\.com/(invite/)?[A-Za-z0-9]{10,})$' then
    return v_link;
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- The person's latest request, or null when there is none or they withdrew it: {id, status, name,
-- kind, about, link, people, often, sent_at, answer_by, answered_at, reason, can_send_again,
-- community_id}. can_send_again is about a declined one: false when it broke the rules.
-- ---------------------------------------------------------------------------
create function public.my_community_request()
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
    select case when q.status <> 'withdrawn' then jsonb_build_object(
             'id', q.id, 'status', q.status, 'name', q.name, 'kind', q.kind, 'about', q.about,
             'link', q.link, 'people', q.people, 'often', q.often, 'sent_at', q.sent_at,
             'answer_by', q.sent_at + interval '7 days', 'answered_at', q.answered_at,
             'reason', q.reason, 'can_send_again', q.status = 'declined' and not q.broke_rules,
             'community_id', q.community_id) end
      from private.community_requests q
     where q.user_id = v_user
     order by q.sent_at desc, q.status = 'waiting' desc
     limit 1);
end;
$$;

-- ---------------------------------------------------------------------------
-- Sends a request. Other people's waiting requests are not looked at, since a refusal would tell
-- about them: the team sorts out two with the same name.
-- ---------------------------------------------------------------------------
create function public.submit_community_request(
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

-- Takes back the request that waits. None waiting, or answered a moment ago: nothing changes.
create function public.withdraw_community_request()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  update private.community_requests q
     set status = 'withdrawn', answered_at = now()
   where q.user_id = v_user and q.status = 'waiting';
end;
$$;

-- ---------------------------------------------------------------------------
-- The team's queue: {waiting, answered}.
--   waiting   the oldest first: {id, name, kind, about, link, people, often, sent_at, answer_by,
--             overdue, sender, runs, name_taken}. runs: the communities the sender already runs.
--   answered  the last 50 approved or declined, the newest first: {id, status, name, sender, sent_at,
--             answered_at, answered_by, reason, broke_rules, community_id}
-- ---------------------------------------------------------------------------
create function public.team_community_requests()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return jsonb_build_object(
    'waiting', (
      select coalesce(jsonb_agg(
               jsonb_build_object(
                 'id', q.id, 'name', q.name, 'kind', q.kind, 'about', q.about, 'link', q.link,
                 'people', q.people, 'often', q.often, 'sent_at', q.sent_at,
                 'answer_by', q.sent_at + interval '7 days',
                 'overdue', q.sent_at + interval '7 days' < now(),
                 'sender', u.display_name,
                 'runs', (select coalesce(jsonb_agg(c.name order by c.name), '[]'::jsonb)
                            from public.community_roles r
                            join public.communities c on c.id = r.community_id
                           where r.user_id = q.user_id),
                 'name_taken', private.community_name_taken(q.name))
               order by q.sent_at, q.id), '[]'::jsonb)
        from private.community_requests q
        join public.users u on u.id = q.user_id
       where q.status = 'waiting'),
    'answered', (
      select coalesce(jsonb_agg(
               jsonb_build_object(
                 'id', a.id, 'status', a.status, 'name', a.name, 'sender', u.display_name,
                 'sent_at', a.sent_at, 'answered_at', a.answered_at,
                 'answered_by', (select t.display_name from public.users t where t.id = a.answered_by),
                 'reason', a.reason, 'broke_rules', a.broke_rules, 'community_id', a.community_id)
               order by a.answered_at desc, a.id), '[]'::jsonb)
        from (
          select * from private.community_requests q
           where q.status in ('approved', 'declined')
           order by q.answered_at desc, q.id
           limit 50
        ) a
        join public.users u on u.id = a.user_id));
end;
$$;

-- The request, locked, while it still waits for an answer.
create function private.waiting_request(p_request_id uuid)
returns private.community_requests
language plpgsql
set search_path = ''
as $$
declare
  v_request private.community_requests;
begin
  select q.* into v_request from private.community_requests q where q.id = p_request_id for update;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such request');
  end if;
  if v_request.status <> 'waiting' then
    perform private.refuse_event('55000', 'not_waiting', 'answered or withdrawn in the meantime');
  end if;
  return v_request;
end;
$$;

-- ---------------------------------------------------------------------------
-- Creates the community, as the admin's Create community does, with the name of the request, and
-- makes the sender its first organiser through team_add_organiser. A sender who runs another
-- community by now gets this one too: it is the team that decides on a second one. Returns the
-- community's id.
-- ---------------------------------------------------------------------------
create function public.team_approve_community_request(
  p_request_id uuid, p_slug text, p_kind text, p_tag text, p_area text, p_often text, p_about text,
  p_whatsapp text, p_display_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request private.community_requests;
  v_community uuid;
begin
  perform private.require_team();
  -- Two requests with the same name are approved one after the other.
  perform pg_advisory_xact_lock(hashtext('caffe.community_name'));
  v_request := private.waiting_request(p_request_id);
  if private.community_name_taken(v_request.name) then
    perform private.refuse_event('23505', 'name_taken', 'a community already has this name');
  end if;

  insert into public.communities (name, slug, kind, tag, area, often, about, whatsapp)
  values (v_request.name, p_slug, p_kind, p_tag, p_area, p_often, coalesce(p_about, ''),
          nullif(btrim(p_whatsapp), ''))
  returning id into v_community;
  perform public.team_add_organiser(v_community,
    (select u.phone from public.users u where u.id = v_request.user_id), 'organiser', p_display_name);

  update private.community_requests q
     set status = 'approved', answered_at = now(), answered_by = (select auth.uid()),
         community_id = v_community
   where q.id = v_request.id;
  return v_community;
end;
$$;

-- Declines with a reason of up to 300 characters, which the sender reads as written. p_broke_rules:
-- they cannot send another one.
create function public.team_decline_community_request(
  p_request_id uuid, p_reason text, p_broke_rules boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request private.community_requests;
  v_reason text := btrim(replace(coalesce(p_reason, ''), E'\r\n', E'\n'), E' \t\n');
begin
  perform private.require_team();
  if char_length(v_reason) not between 1 and 300 then
    perform private.refuse_event('22023', 'reason', 'a reason has 1 to 300 characters');
  end if;
  v_request := private.waiting_request(p_request_id);
  update private.community_requests q
     set status = 'declined', answered_at = now(), answered_by = (select auth.uid()),
         reason = v_reason, broke_rules = coalesce(p_broke_rules, false)
   where q.id = v_request.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- The team's answer reaches the sender.
-- ---------------------------------------------------------------------------
create function private.tell_community_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' then
    perform private.tell(new.user_id, 'community', new.name || ' is approved',
      'People can find it in Discover from now on.',
      jsonb_build_object('screen', 'community', 'communityId', new.community_id),
      'community_request:' || new.id);
  else
    perform private.tell(new.user_id, 'community', new.name || ' was not approved', new.reason,
      jsonb_build_object('screen', 'communityRequest'), 'community_request:' || new.id);
  end if;
  return null;
end;
$$;

create trigger community_requests_tell
  after update of status on private.community_requests
  for each row when (old.status = 'waiting' and new.status in ('approved', 'declined'))
  execute function private.tell_community_request();

-- ---------------------------------------------------------------------------
-- Export my data (7.3), as in 20261223200000_delete_account.sql, with community_requests: every
-- request the person sent, also the withdrawn ones.
-- ---------------------------------------------------------------------------
create or replace function public.my_data()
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
    select jsonb_build_object(
      'name', u.display_name,
      'phone', u.phone,
      'joined_at', u.created_at,
      'show_name', u.show_name,
      'hidden_from_boards', u.hidden_from_boards,
      'home_area', (select s.home_area from private.person_settings s where s.user_id = v_user),
      'cards', (select coalesce(jsonb_agg(jsonb_build_object(
                    'brand', b.name, 'punches', c.punches, 'since', c.created_at) order by c.created_at, b.name), '[]')
                  from public.cards c join public.brands b on b.id = c.brand_id where c.user_id = v_user),
      'visits', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', v.created_at, 'cafe', c.name, 'drinks', v.drinks, 'undone', v.undone_at is not null)
                    order by v.created_at, v.id), '[]')
                   from public.visits v join public.cafes c on c.id = v.cafe_id where v.user_id = v_user),
      'rewards', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', r.created_at, 'cafe', c.name, 'reward', private.reward_item(r.reward_text),
                    'expires_at', r.expires_at, 'used_at', r.redeemed_at) order by r.created_at, r.id), '[]')
                    from public.rewards r join public.cafes c on c.id = r.cafe_id
                   where r.user_id = v_user and r.voided_at is null),
      'seasons', (select coalesce(jsonb_agg(jsonb_build_object(
                    'season', private.season_month(s.starts_at), 'city', s.city, 'xp', t.xp,
                    'rank', (select o.rank from public.season_results o
                              where o.season_id = s.id and o.user_id = v_user)) order by s.starts_at, s.city), '[]')
                    from public.season_totals t join public.seasons s on s.id = t.season_id
                   where t.user_id = v_user),
      'challenges', (select coalesce(jsonb_agg(jsonb_build_object(
                    'title', h.title, 'done', p.done, 'goal', h.goal) order by h.starts_at, h.title), '[]')
                       from public.challenge_progress p join public.challenges h on h.id = p.challenge_id
                      where p.user_id = v_user),
      'reviews', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', r.edited_at, 'cafe', c.name, 'stars', r.stars, 'coffee', r.coffee,
                    'atmosphere', r.atmosphere, 'service', r.service, 'tags', r.tags, 'text', r.body)
                    order by r.edited_at, r.id), '[]')
                    from public.reviews r join public.cafes c on c.id = r.cafe_id
                   where r.user_id = v_user and r.removed_at is null),
      'communities', (select coalesce(jsonb_agg(jsonb_build_object(
                    'name', c.name, 'since', m.created_at) order by m.created_at, c.name), '[]')
                        from public.community_members m join public.communities c on c.id = m.community_id
                       where m.user_id = v_user),
      'community_requests', (select coalesce(jsonb_agg(jsonb_build_object(
                    'name', q.name, 'kind', q.kind, 'about', q.about, 'link', q.link,
                    'people', q.people, 'often', q.often, 'status', q.status, 'sent_at', q.sent_at,
                    'answered_at', q.answered_at, 'reason', q.reason) order by q.sent_at, q.id), '[]')
                               from private.community_requests q where q.user_id = v_user),
      'events', (select coalesce(jsonb_agg(jsonb_build_object(
                    'title', e.title, 'starts_at', e.starts_at, 'answer', r.status,
                    'attended', exists (select 1 from public.event_attendance a
                                         where a.event_id = e.id and a.user_id = v_user))
                    order by e.starts_at, e.id), '[]')
                   from public.event_rsvps r join public.events e on e.id = r.event_id where r.user_id = v_user),
      'notifications', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', n.created_at, 'title', n.title, 'body', n.body) order by n.created_at, n.id), '[]')
                          from public.notifications n
                         where n.user_id = v_user and n.created_at > now() - interval '30 days'))
      from public.users u where u.id = v_user);
end;
$$;

revoke all on function private.one_line(text) from public, anon, authenticated;
revoke all on function private.community_name_taken(text) from public, anon, authenticated;
revoke all on function private.group_link(text) from public, anon, authenticated;
revoke all on function private.waiting_request(uuid) from public, anon, authenticated;
revoke all on function private.tell_community_request() from public, anon, authenticated;
revoke all on function
  public.my_community_request(),
  public.submit_community_request(text, text, text, text, text, text),
  public.withdraw_community_request(),
  public.team_community_requests(),
  public.team_approve_community_request(uuid, text, text, text, text, text, text, text, text),
  public.team_decline_community_request(uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function
  public.my_community_request(),
  public.submit_community_request(text, text, text, text, text, text),
  public.withdraw_community_request(),
  public.team_community_requests(),
  public.team_approve_community_request(uuid, text, text, text, text, text, text, text, text),
  public.team_decline_community_request(uuid, text, boolean)
  to authenticated, service_role;
