-- M11b, first part: where a block shows outside the person page (D117), and the data export.
--
-- Replaced, each from its newest definition with only what is said here:
--   public.cafe_reviews, public.review_to_report   without reviews between two people who are blocked.
--                                    count, rating, spread and tags are the café's and stay as they are
--   public.event_shown_going, public.community_shown_members   without the names. A community the team
--                                    hid gives none either: that column comes with M12, and is read by
--                                    name so that the two changes can go in in either order
--   private.board_place              the place stays, as "A Commotion member" (D108)
--   public.my_data                   with the page, blocks, own reports, terms and suspensions
-- An organiser still sees who asks to join an event, and staff who they scan: they have a job to do.

create or replace function public.cafe_reviews(
  p_cafe_id uuid,
  p_sort text default 'recent',
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_cafe public.cafes;
  v_score public.cafe_scores;
  v_result jsonb;
begin
  if p_sort is null or p_sort not in ('recent', 'highest', 'lowest', 'replies') then
    raise exception 'no such sort' using errcode = '22023';
  end if;
  select * into v_cafe from public.cafes c where c.id = p_cafe_id and c.status = 'live';
  if not found then
    return null;
  end if;
  select * into v_score from public.cafe_scores s where s.cafe_id = p_cafe_id;

  with seen as (
    select r as review, r.id, r.stars, r.visited_at,
           coalesce(r.user_id = v_user, false) as mine
      from public.reviews r
     where r.cafe_id = p_cafe_id
       and r.removed_at is null
       and not exists (select 1 from public.hidden_people h
                        where h.user_id = v_user and h.hidden_user_id = r.user_id)
       and not private.blocked_between(v_user, r.user_id)
       and not exists (select 1 from public.review_reports x
                        where x.review_id = r.id and x.source = 'customer' and x.reporter_id = v_user)
       and (p_sort <> 'replies' or coalesce(r.user_id = v_user, false)
            or exists (select 1 from public.review_replies y where y.review_id = r.id))
  ), numbered as (
    select s.*, row_number() over (
             order by s.mine desc,
                      case p_sort when 'highest' then -s.stars when 'lowest' then s.stars end,
                      s.visited_at desc, s.id) as n
      from seen s
  )
  select jsonb_build_object(
    'cafe_id', p_cafe_id,
    'count', coalesce(v_score.reviews, 0),
    'rating', v_score.rating,
    'rank', private.score_rank(v_score, v_cafe.area),
    'parts', private.score_parts(v_score),
    'spread', (
      select jsonb_agg((select count(*) from public.reviews r
                         where r.cafe_id = p_cafe_id and r.removed_at is null and r.stars = k)
                       order by k desc)
        from generate_series(1, 5) k),
    'tags', coalesce((
      select jsonb_agg(jsonb_build_object('label', g.tag, 'count', g.n) order by g.n desc, g.tag)
        from (select t.tag, count(*) as n
                from public.reviews r cross join unnest(r.tags) t(tag)
               where r.cafe_id = p_cafe_id and r.removed_at is null
               group by t.tag) g), '[]'::jsonb),
    'access', private.review_access(v_user, p_cafe_id),
    'total', (select count(*) from seen),
    'reviews', coalesce((
      select jsonb_agg(private.review_item(q.review, v_user) order by q.n)
        from numbered q
       where q.n > greatest(coalesce(p_offset, 0), 0)
         and q.n <= greatest(coalesce(p_offset, 0), 0)::bigint
                    + least(greatest(coalesce(p_limit, 20), 1), 50)), '[]'::jsonb))
    into v_result;
  return v_result;
end;
$$;

create or replace function public.review_to_report(p_review_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', r.id, 'cafe_id', c.id, 'cafe_name', c.name,
           'author', private.customer_name(r.user_id), 'visited_at', r.visited_at,
           'mine', r.user_id = (select auth.uid()))
    from public.reviews r
    join public.cafes c on c.id = r.cafe_id
   where r.id = p_review_id
     and r.removed_at is null
     and c.status = 'live'
     and not exists (select 1 from public.hidden_people h
                      where h.user_id = (select auth.uid()) and h.hidden_user_id = r.user_id)
     and not private.blocked_between((select auth.uid()), r.user_id)
     and not exists (select 1 from public.review_reports x
                      where x.review_id = r.id and x.source = 'customer'
                        and x.reporter_id = (select auth.uid()))
$$;

create or replace function public.event_shown_going(p_event_id uuid)
returns table (user_id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, private.customer_name(u.id)
    from public.event_rsvps r
    join public.events e on e.id = r.event_id
    join public.users u on u.id = r.user_id
   where r.event_id = p_event_id
     and r.status = 'going'
     and e.status in ('confirmed', 'cancelled', 'done')
     and u.show_name
     and not private.blocked_between((select auth.uid()), u.id)
   order by r.updated_at, u.id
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
    join public.communities c on c.id = m.community_id
   where m.community_id = p_community_id
     and u.show_name
     and to_jsonb(c) ->> 'hidden_at' is null
     and not private.blocked_between((select auth.uid()), u.id)
   order by m.created_at, u.id
$$;

create or replace function private.board_place(p_user_id uuid, p_rank integer, p_xp integer, p_viewer uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case
    when p_user_id is distinct from p_viewer
         and (coalesce((select u.hidden_from_boards from public.users u where u.id = p_user_id), true)
              or private.blocked_between(p_user_id, p_viewer))
    then jsonb_build_object('rank', p_rank, 'xp', p_xp, 'you', false, 'hidden', true)
    else jsonb_build_object(
      'rank', p_rank,
      'name', private.customer_name(p_user_id),
      'xp', p_xp,
      'you', p_user_id is not distinct from p_viewer,
      'hidden', false
    )
  end
$$;

-- ---------------------------------------------------------------------------
-- Export my data (7.3)
-- ---------------------------------------------------------------------------

-- The part of my_data that is about the person page and meeting people. What the person took off the
-- page is in it, because it is kept.
create function private.my_people_data(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'page', jsonb_build_object(
      'visibility', coalesce((select s.visibility from private.page_settings s where s.user_id = p_user), 'everyone'),
      'photos', (select coalesce(jsonb_agg(jsonb_build_object('path', p.path, 'added_at', p.created_at,
                   'removed_at', p.removed_at) order by p.position, p.id), '[]')
                   from private.page_photos p where p.user_id = p_user),
      'prompts', (select coalesce(jsonb_agg(jsonb_build_object('prompt', c.prompt, 'answer', p.answer,
                    'at', p.edited_at, 'removed_at', p.removed_at) order by p.position, p.id), '[]')
                    from private.page_prompts p join private.page_prompt_choices c on c.key = p.prompt
                   where p.user_id = p_user)),
    'blocked_people', (select coalesce(jsonb_agg(jsonb_build_object('name', private.first_name(k.blocked_user_id),
                         'at', k.created_at) order by k.created_at, k.blocked_user_id), '[]')
                         from private.person_blocks k where k.user_id = p_user),
    'people_reports', (select coalesce(jsonb_agg(jsonb_build_object('kind', r.kind, 'reason', r.reason, 'note', r.note,
                         'at', r.created_at, 'answered_at', r.answered_at) order by r.created_at, r.id), '[]')
                         from private.people_reports r where r.reporter_id = p_user),
    'meeting_terms', (select coalesce(jsonb_agg(jsonb_build_object('version', a.version, 'accepted_at', a.accepted_at)
                        order by a.accepted_at, a.version), '[]')
                        from private.meeting_terms_acceptances a where a.user_id = p_user),
    'suspensions', (select coalesce(jsonb_agg(jsonb_build_object('reason', s.reason, 'since', s.created_at,
                      'lifted_at', s.lifted_at) order by s.created_at, s.id), '[]')
                      from private.people_suspensions s where s.user_id = p_user))
$$;
revoke all on function private.my_people_data(uuid) from public, anon, authenticated;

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
      || private.my_people_data(v_user)
      from public.users u where u.id = v_user);
end;
$$;
