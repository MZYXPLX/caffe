-- Three places where an event said more than docs/contracts/events-access.md gives.
--
--   going_count, places_left, perk   took a row of events, which anybody could make up from an id, and so
--                 told of events the person may not know of. Only the server calls them now. The app reads
--                 the same numbers in event_page and the lists, which ask who is there.
--   my_data       of an event that is not available to the person any more: that they answered one, and when.
--   staff_scan, private.record_visit_core
--                 an event for women has no title and no community_name when the person scanned is not on its
--                 list and this scan would not check them in: the counter says "Not on the list" and no more.
--                 Every other event is named, as on boards 17.2 to 17.4.
--
-- Replaced, otherwise as they were: public.staff_scan and private.record_visit_core (20261230130000), and
-- public.my_data (20270104130000). A later job that replaces one starts from here, with a number after this.

revoke execute on function public.going_count(public.events), public.places_left(public.events),
  public.perk(public.events) from public, anon, authenticated;

create or replace function public.staff_scan(p_shift_token text, p_payload text)
returns jsonb
language plpgsql
-- A new secret can be written here, so the API must not give it a read-only transaction.
volatile
security definer
set search_path = ''
as $$
declare
  v_shift private.staff_shifts;
  v_brand public.brands;
  v_cafe_id uuid;
  v_pass record;
  v_visit_cafe uuid;
  v_undone_at timestamptz;
begin
  v_shift := private.live_shift(p_shift_token);
  v_cafe_id := v_shift.cafe_id;
  select b.* into v_brand
    from public.brands b join public.cafes c on c.brand_id = b.id
   where c.id = v_cafe_id;

  select * into v_pass from private.verify_pass(p_payload);
  if v_pass.problem is not null then
    return jsonb_build_object('status', 'invalid_pass', 'reason', v_pass.problem);
  end if;

  select v.cafe_id, v.undone_at into v_visit_cafe, v_undone_at
    from public.visits v
   where v.user_id = v_pass.user_id and v.code_window = v_pass.code_window;
  if v_visit_cafe is not null and v_visit_cafe <> v_cafe_id then
    return jsonb_build_object('status', 'code_used');
  end if;
  if v_undone_at is not null then
    return jsonb_build_object('status', 'undone');
  end if;

  return jsonb_build_object(
    'status', 'ok',
    'customer', jsonb_build_object('display_name', private.customer_name(v_pass.user_id)),
    'card', private.card_state(v_pass.user_id, v_brand.id),
    'is_staff_here', private.is_brand_staff(v_pass.user_id, v_brand.id),
    'already_recorded', v_visit_cafe is not null,
    'max_drinks', v_brand.max_drinks_per_scan,
    'new_card_slots', v_brand.card_slots,
    'phone_masked', (select private.mask_phone(u.phone) from public.users u where u.id = v_pass.user_id),
    'member_since', (
      select c.created_at from public.cards c
       where c.user_id = v_pass.user_id and c.brand_id = v_brand.id
    ),
    'xp_drinks_left', private.xp_drinks_left(v_pass.user_id, v_cafe_id),
    'first_visit', not exists (
      select 1 from public.visits v
       where v.user_id = v_pass.user_id and v.cafe_id = v_cafe_id and v.undone_at is null
    ),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id,
               -- One for women is not named over somebody who is not on its list.
               'title', case when h.shown then e.title end,
               'community_name', case when h.shown then m.name end,
               'starts_at', e.starts_at,
               'ends_at', e.ends_at,
               'going', (h.in_already or h.may) and exists (
                 select 1 from public.event_rsvps r
                  where r.event_id = e.id and r.user_id = v_pass.user_id and r.status = 'going'),
               'attended', h.in_already,
               'has_room', (h.in_already or h.may) and public.places_left(e) > 0,
               'perk', case when h.in_already or h.may then public.perk(e) else 'none' end,
               -- One reason for everybody this scan would not check in. Others at the counter can read it.
               'can_check_in', h.may and not h.in_already,
               'reason', case when not h.in_already and not h.may then 'not_on_list' end
             ) order by e.starts_at, e.id)
        from public.events e
        join public.communities m on m.id = e.community_id
        cross join lateral (
          select x.may, x.in_already, x.may or x.in_already or e.audience <> 'women' as shown
            from (select private.may_check_in(v_pass.user_id, e) as may, exists (
                           select 1 from public.event_attendance a
                            where a.event_id = e.id and a.user_id = v_pass.user_id) as in_already) x
        ) h
       where e.cafe_id = v_cafe_id
         and e.status = 'confirmed'
         and now() between private.event_opens_at(e) and e.ends_at
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function private.record_visit_core(
  p_cafe public.cafes,
  p_brand public.brands,
  p_staff_id uuid,
  p_user_id uuid,
  p_method text,
  p_device_id uuid,
  p_code_window bigint,
  p_drinks integer,
  p_event_id uuid default null
)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_tz constant text := 'Asia/Karachi';
  c_xp_per_drink constant integer := 10;
  c_xp_drinks_per_day constant integer := 3;
  c_xp_checkins_per_day constant integer := 2;
  c_first_visit_xp constant integer := 40;
  c_event_xp constant integer := 30;
  c_xp_events_per_day constant integer := 2;
  c_flag_above constant integer := 10;
  v_visit_id uuid;
  v_punches integer := 0;
  v_rewards jsonb := '[]'::jsonb;
  v_day_start timestamptz;
  v_prior_checkins integer;
  v_counted_drinks integer;
  v_xp_drinks integer := 0;
  v_xp_first integer := 0;
  v_xp_event integer := 0;
  v_xp_challenges integer := 0;
  v_challenges jsonb;
  v_xp_total integer;
  v_attends boolean := false;
  v_was_in boolean := false;
  v_no_xp_reason text;
  v_season uuid;
  v_result jsonb;
begin
  -- Only somebody this event may count, whom private.may_check_in lets in. For everybody else it is an
  -- ordinary visit, and the answer gives one reason for all of them.
  if p_event_id is not null then
    v_was_in := exists (
      select 1 from public.event_attendance a where a.event_id = p_event_id and a.user_id = p_user_id);
    v_attends := not v_was_in
      and exists (select 1 from public.events e where e.id = p_event_id and e.cafe_id = p_cafe.id
                     and private.may_check_in(p_user_id, e));
  end if;

  -- The visit.
  insert into public.visits (user_id, cafe_id, staff_id, device_id, drinks, method, code_window, event_id)
  values (p_user_id, p_cafe.id, p_staff_id, p_device_id, p_drinks, p_method, p_code_window,
          case when v_attends then p_event_id end)
  returning id into v_visit_id;

  -- Punches: one per drink on the brand's card, and the event's perk. No drinks, no card.
  if p_drinks > 0 then
    v_rewards := private.punch_card(p_user_id, p_brand, p_cafe.id, v_visit_id, p_staff_id, p_drinks, now());
    select sum(p.delta) into v_punches
      from public.punch_ledger p
     where p.visit_id = v_visit_id and p.reason in ('visit', 'event_perk');
  end if;

  -- XP for drinks. Per customer, per café, per Asia/Karachi day: only the first 2 check-ins with
  -- drinks earn, and across them only 3 drinks. Undone visits do not count.
  v_day_start := date_trunc('day', now() at time zone c_tz) at time zone c_tz;

  select count(*) into v_prior_checkins
    from public.visits v
   where v.user_id = p_user_id and v.cafe_id = p_cafe.id
     and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
     and v.undone_at is null
     and v.drinks > 0
     and v.id <> v_visit_id;

  select coalesce(sum(x.delta), 0) / c_xp_per_drink into v_counted_drinks
    from public.xp_ledger x
    join public.visits v on v.id = x.visit_id
   where x.source = 'visit'
     and v.user_id = p_user_id and v.cafe_id = p_cafe.id
     and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
     and v.undone_at is null;

  if v_prior_checkins < c_xp_checkins_per_day then
    v_xp_drinks := greatest(0, least(p_drinks, c_xp_drinks_per_day - v_counted_drinks));
  end if;

  if v_xp_drinks > 0 then
    v_season := private.season_for(p_cafe.city, now());
    insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
    values (p_user_id, v_season, p_cafe.city, v_xp_drinks * c_xp_per_drink, 'visit',
            v_visit_id::text, p_cafe.id, v_visit_id);
  end if;

  -- First visit to this café: no other live visit there. An undone visit does not count, and
  -- its bonus was taken back with it.
  if not exists (
    select 1 from public.visits v
     where v.user_id = p_user_id and v.cafe_id = p_cafe.id
       and v.undone_at is null and v.id <> v_visit_id
  ) then
    v_season := coalesce(v_season, private.season_for(p_cafe.city, now()));
    insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
    values (p_user_id, v_season, p_cafe.city, c_first_visit_xp, 'first_visit',
            v_visit_id::text, p_cafe.id, v_visit_id);
    v_xp_first := c_first_visit_xp;
  end if;

  -- Attendance and its XP: once per event, at most 2 events per Asia/Karachi day at any café, and
  -- never for the community's own organisers and co-hosts. The host café's staff never get here:
  -- the visit itself is refused.
  if v_attends then
    insert into public.event_attendance (event_id, user_id, visit_id)
    values (p_event_id, p_user_id, v_visit_id);

    if exists (
      select 1
        from public.events e
        join public.community_roles r on r.community_id = e.community_id
       where e.id = p_event_id and r.user_id = p_user_id
    ) then
      v_no_xp_reason := 'organiser';
    elsif (
      select count(*)
        from public.xp_ledger x
        join public.visits v on v.id = x.visit_id
       where x.user_id = p_user_id and x.source = 'event'
         and v.created_at >= v_day_start and v.created_at < v_day_start + interval '1 day'
         and v.undone_at is null
    ) >= c_xp_events_per_day then
      v_no_xp_reason := 'daily_limit';
    else
      v_season := coalesce(v_season, private.season_for(p_cafe.city, now()));
      insert into public.xp_ledger (user_id, season_id, city, delta, source, source_id, cafe_id, visit_id)
      select p_user_id, v_season, p_cafe.city, c_event_xp, 'event',
             concat_ws(':', p_event_id, p_user_id, count(*)), p_cafe.id, v_visit_id
        from public.xp_ledger x
        join public.xp_ledger u on u.source = 'undo' and u.source_id = x.id::text
       where x.user_id = p_user_id and x.source = 'event'
         and x.source_id like concat_ws(':', p_event_id, p_user_id, '%');
      v_xp_event := c_event_xp;
    end if;
  elsif p_event_id is not null then
    v_no_xp_reason := case when v_was_in then 'already_attended' else 'not_on_list' end;
  end if;

  -- Challenges this visit moves, and the XP of any it completes.
  v_challenges := private.update_challenges(p_user_id, p_cafe.city, now());
  if v_challenges <> '[]'::jsonb then
    select sum((c ->> 'xp')::integer) into v_xp_challenges from jsonb_array_elements(v_challenges) c;
    v_season := coalesce(v_season, private.season_for(p_cafe.city, now()));
  end if;

  v_xp_total := v_xp_drinks * c_xp_per_drink + v_xp_first + v_xp_event + v_xp_challenges;
  if v_xp_total > 0 then
    insert into public.season_totals (user_id, season_id, xp, reached_at)
    values (p_user_id, v_season, v_xp_total, now())
    on conflict (user_id, season_id) do update
      set xp = public.season_totals.xp + excluded.xp,
          reached_at = excluded.reached_at;
  end if;

  -- Trust.
  if p_drinks > c_flag_above then
    insert into public.flags (kind, cafe_id, user_id, staff_id, visit_id, detail)
    values ('large_order', p_cafe.id, p_user_id, p_staff_id, v_visit_id,
            jsonb_build_object('drinks', p_drinks));
  end if;

  v_result := jsonb_build_object(
    'status', 'recorded',
    'repeat', false,
    'visit_id', v_visit_id,
    'customer', jsonb_build_object('display_name', private.customer_name(p_user_id)),
    'drinks', p_drinks,
    'punches_added', v_punches,
    'rewards_created', v_rewards,
    'card', private.card_state(p_user_id, p_brand.id),
    'xp_added', v_xp_total,
    'xp', jsonb_build_object('drinks', v_xp_drinks * c_xp_per_drink, 'first_visit', v_xp_first)
  );
  if v_challenges <> '[]'::jsonb then
    v_result := jsonb_set(v_result, '{xp,challenges}', to_jsonb(v_xp_challenges))
      || jsonb_build_object('challenges', v_challenges);
  end if;
  if p_event_id is null then
    return v_result;
  end if;

  return jsonb_set(v_result, '{xp,event}', to_jsonb(v_xp_event)) || (
    select jsonb_build_object('event', jsonb_build_object(
             'id', e.id,
             'title', case when s.shown then e.title end,
             'community_name', case when s.shown then m.name end,
             'attendance', v_attends,
             'bonus_punches', v_punches - p_drinks,
             'xp', v_xp_event,
             'no_xp_reason', v_no_xp_reason))
      from public.events e
      join public.communities m on m.id = e.community_id
      -- As in staff_scan: one for women is not named over somebody who is not on its list.
      cross join lateral (select v_attends or v_was_in or e.audience <> 'women' as shown) s
     where e.id = p_event_id
  );
end;
$$;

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
      from public.users u where u.id = v_user);
end;
$$;
