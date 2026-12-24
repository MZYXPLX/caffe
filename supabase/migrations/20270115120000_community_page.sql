-- What a community's page and an event's page had no answer for: an invite link (6.8, 12.5), where the community
-- meets and its past events (12.3), and an event that is on or over (12.12, 12.13).

-- ---------------------------------------------------------------------------
-- The invite link: https://thecommotion.app/i/<communities.slug>
-- ---------------------------------------------------------------------------

-- Before anybody has signed in, so no more than the name and what it is. Null for a link that leads nowhere, and
-- for a community the team has hidden. Joining is a row of one's own in community_members, as for everybody.
create function public.community_by_invite(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'kind', c.kind)
    from public.communities c
   where c.slug = lower(btrim(p_code)) and c.hidden_at is null
$$;

-- ---------------------------------------------------------------------------
-- Where a community meets, and what is behind it
-- ---------------------------------------------------------------------------

-- The cafés of a community's events, the usual one first: of the last 90 days and to come, and only of events whose
-- place this person may know. So nothing for somebody who is not verified, and nothing of one for women only for
-- anybody else (D125).
create function private.meeting_cafes(p_user uuid, p_community_id uuid default null)
returns table (community_id uuid, cafe_id uuid, place integer)
language sql
stable
security definer
set search_path = ''
as $$
  select e.community_id, e.cafe_id,
         row_number() over (partition by e.community_id order by count(*) desc, max(e.starts_at) desc, e.cafe_id)::integer
    from public.events e
    join public.cafes c on c.id = e.cafe_id and c.status = 'live'
   where e.status = 'confirmed' and e.ends_at > now() - interval '90 days'
     and (p_community_id is null or e.community_id = p_community_id)
     and private.event_access(p_user, e) = 'full'
   group by e.community_id, e.cafe_id
$$;

create function private.short_cafe(p_cafe public.cafes)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object('id', p_cafe.id, 'brand_id', p_cafe.brand_id, 'name', p_cafe.name,
    'short_name', coalesce(p_cafe.short_name, p_cafe.name), 'area', p_cafe.area, 'city', p_cafe.city,
    'building', p_cafe.building, 'paint', p_cafe.paint)
$$;

-- Three cafés and three past events, as the page has room for. How many came, never who.
create function public.community_more(p_community_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  return jsonb_build_object(
    'meets_at', coalesce((
      select jsonb_agg(private.short_cafe(c) || jsonb_build_object(
               'lat', extensions.st_y(c.location::extensions.geometry),
               'lon', extensions.st_x(c.location::extensions.geometry),
               'punches', (select k.punches from public.cards k where k.brand_id = c.brand_id and k.user_id = v_user),
               'rating', s.rating, 'reviews', coalesce(s.reviews, 0)) order by m.place)
        from private.meeting_cafes(v_user, p_community_id) m
        join public.cafes c on c.id = m.cafe_id
        left join public.cafe_scores s on s.cafe_id = c.id
       where m.place <= 3), '[]'::jsonb),
    'past', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'starts_at', p.starts_at,
               'cafe', private.short_cafe(c),
               'attended', (select count(*) from public.event_attendance a where a.event_id = p.id))
               order by p.starts_at desc, p.id)
        from (select e.* from public.events e
               where e.community_id = p_community_id and e.status in ('confirmed', 'done') and e.ends_at <= now()
                 and private.event_access(v_user, e) = 'full'
               order by e.starts_at desc, e.id limit 3) p
        join public.cafes c on c.id = p.cafe_id), '[]'::jsonb));
end;
$$;

-- The usual café of every community, for the rows of the Communities tab: "Book circle, meets at Juniper".
create function public.communities_meet_at()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  return coalesce((
    select jsonb_object_agg(m.community_id, private.short_cafe(c))
      from private.meeting_cafes(v_user) m join public.cafes c on c.id = m.cafe_id
     where m.place = 1), '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- An event that is on or over
-- ---------------------------------------------------------------------------

-- What the person got for being there, or null; how many came, once it is over; and what is next then.
create function private.event_after(p_event public.events, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'here', (select jsonb_build_object('xp', (select coalesce(sum(x.delta), 0) from public.xp_ledger x
                                               where x.visit_id = a.visit_id and x.source = 'event'))
               from public.event_attendance a where a.event_id = p_event.id and a.user_id = p_user),
    'attended', case when private.event_state(p_event) = 'done'
                  then (select count(*) from public.event_attendance a where a.event_id = p_event.id) end,
    'staff', exists (select 1 from public.cafe_staff s where s.cafe_id = p_event.cafe_id and s.user_id = p_user
                        and s.removed_at is null),
    'next', case when private.event_state(p_event) = 'done' then (
      select private.event_item(n, p_user, private.event_access(p_user, n))
        from public.events n
       where n.community_id = p_event.community_id and n.id <> p_event.id and n.status = 'confirmed' and n.starts_at > now()
         and private.event_access(p_user, n) <> 'none'
       order by n.starts_at, n.id limit 1) end)
$$;

-- As in 20261230110000_event_reads.sql, with the four above.
create or replace function public.event_page(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_event public.events;
  v_access text;
  v_page jsonb;
begin
  select e.* into v_event from public.events e
   where e.id = p_event_id and e.status in ('confirmed', 'cancelled', 'done');
  v_access := private.event_access(v_user, v_event);
  if v_event.id is null or v_access = 'none' then
    return null;
  end if;
  v_page := private.event_item(v_event, v_user, v_access)
    || jsonb_build_object('button', private.event_button_kind(v_event, v_user, v_access));
  if v_access <> 'full' then
    return v_page;
  end if;
  return v_page || private.event_after(v_event, v_user) || jsonb_build_object(
    'description', v_event.description,
    'cancelled', private.event_cancelled(v_event),
    'cafe', (select (v_page -> 'cafe') || jsonb_build_object('address', c.address,
                      'lat', extensions.st_y(c.location::extensions.geometry),
                      'lon', extensions.st_x(c.location::extensions.geometry),
                      'punches', (select k.punches from public.cards k where k.brand_id = c.brand_id and k.user_id = v_user))
               from public.cafes c where c.id = v_event.cafe_id),
    'organisers', (select coalesce(jsonb_agg(jsonb_build_object('name', r.display_name, 'role', r.role)
                             order by r.created_at, r.user_id), '[]'::jsonb)
                     from public.community_roles r where r.community_id = v_event.community_id),
    'organiser', exists (select 1 from public.community_roles r
                          where r.community_id = v_event.community_id and r.user_id = v_user),
    'shown', (select coalesce(jsonb_agg(jsonb_build_object('user_id', g.user_id, 'name', g.name)), '[]'::jsonb)
                from public.event_shown_going(p_event_id) g),
    'show_name', (select jsonb_build_object('show', u.show_name, 'asked', u.show_name_asked)
                    from public.users u where u.id = v_user));
end;
$$;

-- As in 20270105190000_payments_forgotten.sql, with the communities a person follows and their alerts.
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
      'following', (select coalesce(jsonb_agg(jsonb_build_object(
                    'name', c.name, 'since', f.created_at) order by f.created_at, c.name), '[]')
                      from public.community_followers f join public.communities c on c.id = f.community_id
                     where f.user_id = v_user),
      'community_alerts', (select coalesce(jsonb_agg(jsonb_build_object(
                    'name', c.name, 'events', a.events, 'announcements', a.announcements) order by c.name, c.id), '[]')
                             from public.community_alerts a join public.communities c on c.id = a.community_id
                            where a.user_id = v_user),
      'community_requests', (select coalesce(jsonb_agg(jsonb_build_object(
                    'name', q.name, 'kind', q.kind, 'about', q.about, 'link', q.link,
                    'people', q.people, 'often', q.often, 'status', q.status, 'sent_at', q.sent_at,
                    'answered_at', q.answered_at, 'reason', q.reason) order by q.sent_at, q.id), '[]')
                               from private.community_requests q where q.user_id = v_user),
      'events', (select coalesce(jsonb_agg(case when a.access = 'none'
                    then jsonb_build_object('answered_at', r.created_at)
                    else jsonb_build_object(
                      'title', private.shown_title(e, a.access), 'starts_at', e.starts_at,
                      'answer', r.status, 'answered_at', r.created_at,
                      'attended', exists (select 1 from public.event_attendance t
                                           where t.event_id = e.id and t.user_id = v_user)) end
                    -- Not by the time of the event, which would tell it.
                    order by r.created_at, e.id), '[]')
                 from public.event_rsvps r join public.events e on e.id = r.event_id
                 cross join lateral (select private.event_access(v_user, e) as access) a
                where r.user_id = v_user),
      'notifications', (select coalesce(jsonb_agg(jsonb_build_object(
                    'at', n.created_at, 'title', n.title, 'body', n.body) order by n.created_at, n.id), '[]')
                          from public.notifications n
                         where n.user_id = v_user and n.created_at > now() - interval '30 days'))
      || private.my_people_data(v_user)
      || private.my_friends_data(v_user)
      || private.my_sign_in_data(v_user)
      || jsonb_build_object('verification', private.verification_data(v_user))
      || jsonb_build_object('chat', private.my_chat_data(private.chat_me()))
    || jsonb_build_object('hangouts', private.my_hangouts_data(v_user))
      || jsonb_build_object('payments', private.my_payments_data(v_user))
      from public.users u where u.id = v_user);
end;
$$;

revoke all on function
  private.meeting_cafes(uuid, uuid), private.short_cafe(public.cafes), private.event_after(public.events, uuid)
  from public, anon, authenticated;
revoke all on function
  public.community_by_invite(text), public.community_more(uuid), public.communities_meet_at()
  from public, anon, authenticated;
grant execute on function public.community_by_invite(text) to anon, authenticated;
grant execute on function public.community_more(uuid), public.communities_meet_at() to authenticated;
