-- M12: the team hides a community and shows it again, and undoes a decline for breaking the rules.
--
-- A hidden community is in no list, search, board or map mark, its page is not available, its
-- organisers can do nothing with it and nobody can join. Nothing is deleted: members, organisers,
-- events, announcements and attendances stay as they are and are back when it is shown again.
--
-- Hiding cancels its coming events in the same transaction, one that is on now included, and takes
-- back what waits for a café's answer, as an organiser's own cancel does. Everybody going is told.
-- That is safer than refusing until the organisers have cancelled, who may be why it is hidden.
-- Showing it again brings no event back.
--
-- Replaced, each from its newest definition, with only what hidden needs:
--   private.runs_community          nobody runs a hidden community, so every organiser function refuses
--   private.only_one_running        it keeps nobody from deleting their account
--   public.community_shown_members, public.community_announcements   empty
--   public.community_board          left out, and those below move up; the frozen places are kept
--   public.team_community_requests  answered also has every request that broke the rules, however old
--
-- Refusals raise. DETAIL holds the word. By SQLSTATE:
--   42501  not the Commotion team
--   P0002  not_found  no such community, or no such request

alter table public.communities
  add column hidden_at timestamptz,
  add column hidden_by uuid references public.users (id) on delete set null;

-- People do not see a hidden community in any way; the team does, by "communities: admins manage".
drop policy "communities: signed-in people read" on public.communities;
create policy "communities: signed-in people read"
  on public.communities for select to authenticated
  using (hidden_at is null);

-- The community has to be one the person can see.
drop policy "community_members: join" on public.community_members;
create policy "community_members: join"
  on public.community_members for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.communities c where c.id = community_id)
  );

create or replace function private.runs_community(p_community_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.community_roles r
      join public.communities c on c.id = r.community_id
     where r.community_id = p_community_id and r.user_id = (select auth.uid()) and c.hidden_at is null
  )
$$;

-- The café or community that would be left with nobody to run it, {kind, name}, or null.
create or replace function private.only_one_running(p_user_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select o.found from (
    select 1 as n, c.name, jsonb_build_object('kind', 'cafe', 'name', c.name) as found
      from public.cafe_staff f
      join public.cafes c on c.id = f.cafe_id
     where f.user_id = p_user_id and f.role = 'owner' and f.removed_at is null
       and not exists (select 1 from public.cafe_staff x
                        where x.cafe_id = f.cafe_id and x.role = 'owner' and x.removed_at is null
                          and x.user_id <> p_user_id)
    union all
    select 2, c.name, jsonb_build_object('kind', 'community', 'name', c.name)
      from public.community_roles r
      join public.communities c on c.id = r.community_id
     where r.user_id = p_user_id and c.hidden_at is null
       and not exists (select 1 from public.community_roles x
                        where x.community_id = r.community_id and x.user_id <> p_user_id)
  ) o
  order by o.n, o.name
  limit 1
$$;

create or replace function public.community_shown_members(p_community_id uuid)
returns table (user_id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, private.customer_name(u.id)
    from public.community_members m
    join public.users u on u.id = m.user_id
    join public.communities c on c.id = m.community_id and c.hidden_at is null
   where m.community_id = p_community_id
     and u.show_name
   order by m.created_at, u.id
$$;

create or replace function public.community_announcements(p_community_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    perform private.refuse_event('42501', 'signed_out', 'Sign in to read a community''s page');
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', a.id,
             'author', case when r.user_id is null then 'An organiser'
                         else coalesce(r.display_name, private.customer_name(a.author_id)) end,
             'role', coalesce(r.role, 'organiser'),
             'at', a.created_at,
             'text', a.text,
             'event_id', a.event_id
           ) order by a.created_at desc, a.id)
      from (select x.* from public.announcements x
             where x.community_id = p_community_id and x.deleted_at is null
             order by x.created_at desc, x.id limit 30) a
      join public.communities c on c.id = a.community_id and c.hidden_at is null
      left join public.community_roles r on r.community_id = a.community_id and r.user_id = a.author_id
  ), '[]'::jsonb);
end;
$$;

-- 11.2: a season's board. p_season null is the running month. Null when the city has no such
-- season; rows is empty when nobody has been scanned at an event yet.
--   {season, city, starts_at, ends_at, closed,
--    rows: [{rank, community: {id, name, kind}, events, cafes: [names], attended, yours}]}
create or replace function public.community_board(p_city text, p_season text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := private.board_viewer();
  v_starts timestamptz := private.season_start(p_season);
  v_season public.seasons;
begin
  select s.* into v_season from public.seasons s where s.city = p_city and s.starts_at = v_starts;
  if not found then
    -- As in season_board: a new month has a board before its season has a row.
    if v_starts <> private.season_start(null)
       or not exists (select 1 from public.cafes c where c.city = p_city and c.status = 'live') then
      return null;
    end if;
    v_season.city := p_city;
    v_season.starts_at := v_starts;
    v_season.ends_at := ((v_starts at time zone 'Asia/Karachi') + interval '1 month')
                        at time zone 'Asia/Karachi';
  end if;

  return jsonb_build_object(
    'season', private.season_month(v_season.starts_at),
    'city', v_season.city,
    'starts_at', v_season.starts_at,
    'ends_at', v_season.ends_at,
    'closed', v_season.closed_at is not null,
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
               'rank', b.place,
               'community', jsonb_build_object('id', m.id, 'name', m.name, 'kind', m.kind),
               'events', b.events,
               'cafes', (select jsonb_agg(c.name order by c.name) from public.cafes c where c.id = any (b.cafe_ids)),
               'attended', b.attended,
               'yours', exists (select 1 from public.community_members x
                                 where x.community_id = m.id and x.user_id = v_viewer)
             ) order by b.place)
        from (
          -- Without the hidden ones, and with no gap where they were.
          select x.*, row_number() over (order by x.rank) as place
            from (
              select t.community_id, t.rank, t.attended, t.events, t.cafe_ids
                from private.community_totals(v_season.city, v_season.starts_at, v_season.ends_at) t
               where v_season.closed_at is null
              union all
              select r.community_id, r.rank, r.attended, r.events, r.cafe_ids
                from public.community_season_results r
               where r.season_id = v_season.id and v_season.closed_at is not null
            ) x
            join public.communities h on h.id = x.community_id and h.hidden_at is null
        ) b
        join public.communities m on m.id = b.community_id
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- The team's queue: {waiting, answered}.
--   waiting   the oldest first: {id, name, kind, about, link, people, often, sent_at, answer_by,
--             overdue, sender, runs, name_taken}. runs: the communities the sender already runs.
--   answered  the last 50 approved or declined and all that broke the rules, the newest first: {id, status, name, sender, sent_at,
--             answered_at, answered_by, reason, broke_rules, community_id}
-- ---------------------------------------------------------------------------
create or replace function public.team_community_requests()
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
           where q.broke_rules or q.id in (
             select l.id from private.community_requests l
              where l.status in ('approved', 'declined')
              order by l.answered_at desc, l.id
              limit 50)
        ) a
        join public.users u on u.id = a.user_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- Undoes "it broke the rules" on a declined request: the sender can send another one. The answer and
-- its reason stay. Nothing is sent to them; the screen with the answer offers it from then on.
-- ---------------------------------------------------------------------------
create function public.team_allow_community_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  update private.community_requests q set broke_rules = false where q.id = p_request_id;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such request');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Hide and show. Either one twice changes nothing.
-- ---------------------------------------------------------------------------

-- Returns how many events it cancelled.
create function public.team_hide_community(p_community_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := (select auth.uid());
  v_ids uuid[];
begin
  perform private.require_team();
  -- propose_event takes the same lock, so no event is proposed meanwhile.
  update public.communities c
     set hidden_by = case when c.hidden_at is null then v_user else c.hidden_by end,
         hidden_at = coalesce(c.hidden_at, now())
   where c.id = p_community_id;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such community');
  end if;

  -- In the order everything else locks events, and read again once they are held.
  perform 1 from public.events e where e.community_id = p_community_id and e.ends_at > now()
    order by e.id for update;
  with gone as (
    update public.events e
       set status = 'cancelled', withdrawn = (e.status = 'requested'), cancelled_at = clock_timestamp(),
           cancelled_by = v_user, cancel_reason = 'The Commotion team cancelled this event.'
     where e.community_id = p_community_id and private.event_state(e) in ('confirmed', 'requested')
    returning e.id
  )
  select coalesce(array_agg(g.id), '{}') into v_ids from gone g;
  update public.event_requests q set status = 'withdrawn'
   where q.event_id = any (v_ids) and q.status = 'open';
  return cardinality(v_ids);
end;
$$;

create function public.team_show_community(p_community_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  update public.communities c set hidden_at = null, hidden_by = null where c.id = p_community_id;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such community');
  end if;
end;
$$;

revoke all on function public.team_allow_community_request(uuid), public.team_hide_community(uuid),
  public.team_show_community(uuid) from public, anon, authenticated;
grant execute on function public.team_allow_community_request(uuid), public.team_hide_community(uuid),
  public.team_show_community(uuid) to authenticated, service_role;
