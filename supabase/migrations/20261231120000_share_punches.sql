-- Sharing an order's punches with friends, for the app. docs/contracts/friends.md has every answer and
-- refusal, 20261231110000_punch_shares.sql how it is kept.
--
--   my_shareable_orders, share_options, my_punch_shares   reads
--   share_preview                                         what it would do, before the person says yes
--   share_punches                                         does it
--
-- A refusal raises, with the word in DETAIL, and writes nothing.

-- ---------------------------------------------------------------------------
-- What is asked, checked. For the preview and, under the locks, for the share itself.
-- ---------------------------------------------------------------------------

-- [{person_id, punches}] as rows, in the order given.
create function private.read_shares(p_user uuid, p_shares jsonb)
returns table (person_id uuid, punches integer, n bigint)
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_shares is null or jsonb_typeof(p_shares) <> 'array' then
    perform private.refuse_event('22023', 'shares', 'a list of people and punches');
  end if;
  if jsonb_array_length(p_shares) not between 1 and 20 or exists (
    select 1 from jsonb_array_elements(p_shares) e(v)
     where coalesce(e.v ->> 'person_id', '') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        or coalesce(e.v ->> 'punches', '') !~ '^([1-9]|1[0-9]|20)$'
  ) then
    perform private.refuse_event('22023', 'shares', '1 to 20 people with 1 to 20 punches each');
  end if;
  if (select count(distinct lower(e.v ->> 'person_id')) from jsonb_array_elements(p_shares) e(v))
     <> jsonb_array_length(p_shares) then
    perform private.refuse_event('22023', 'shares', 'each person once');
  end if;
  if exists (select 1 from jsonb_array_elements(p_shares) e(v) where lower(e.v ->> 'person_id') = p_user::text) then
    perform private.refuse_event('22023', 'yourself', 'this is you');
  end if;
  return query
    select (e.v ->> 'person_id')::uuid, (e.v ->> 'punches')::integer, e.n
      from jsonb_array_elements(p_shares) with ordinality e(v, n);
end;
$$;

-- An order of this person's, or P0002.
create function private.own_order(p_user uuid, p_visit_id uuid)
returns public.visits
language plpgsql
stable
set search_path = ''
as $$
declare
  v_visit public.visits;
begin
  select v.* into v_visit from public.visits v where v.id = p_visit_id and v.user_id = p_user and v.drinks > 0;
  if not found then
    perform private.refuse_event('P0002', 'not_found', 'no such order');
  end if;
  return v_visit;
end;
$$;

-- The last moment to share the punches of a visit.
create function private.share_until(p_visit public.visits)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select p_visit.created_at + interval '24 hours'
$$;

-- Everything that can refuse a share, and what the payer's card is afterwards.
create function private.plan_share(
  p_user uuid, p_visit_id uuid, p_shares jsonb,
  out o_brand_id uuid, out o_cafe_id uuid, out o_punches integer, out o_left integer,
  out o_card_punches integer, out o_card_slots integer, out o_loses jsonb
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_visit public.visits;
  v_plan record;
begin
  select sum(s.punches) into o_punches from private.read_shares(p_user, p_shares) s;
  v_visit := private.own_order(p_user, p_visit_id);
  if v_visit.undone_at is not null then
    perform private.refuse_event('55000', 'undone', 'this order was undone at the counter');
  end if;
  if private.share_until(v_visit) <= now() then
    perform private.refuse_event('CF111', 'too_late', 'punches can be shared for 24 hours');
  end if;
  o_cafe_id := v_visit.cafe_id;
  select c.brand_id into o_brand_id from public.cafes c where c.id = v_visit.cafe_id;

  if exists (select 1 from private.read_shares(p_user, p_shares) s where not private.are_friends(p_user, s.person_id)) then
    perform private.refuse_event('CF113', 'not_friends', 'punches go to friends');
  end if;
  -- Staff earn no punches at their own café, from anybody.
  if exists (select 1 from private.read_shares(p_user, p_shares) s where private.is_brand_staff(s.person_id, o_brand_id)) then
    perform private.refuse_event('CF114', 'cannot_receive', 'somebody here cannot get punches from this café');
  end if;
  o_left := private.punches_to_share(v_visit, o_brand_id) - o_punches;
  if o_left < 0 then
    perform private.refuse_event('CF112', 'not_enough', 'fewer punches are left to share');
  end if;

  select * into v_plan from private.plan_take(p_user, o_brand_id, o_punches);
  o_card_punches := v_plan.punches;
  o_card_slots := coalesce(v_plan.slots, (select b.card_slots from public.brands b where b.id = o_brand_id));
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'reward_text', r.reward_text) order by r.id), '[]'::jsonb)
    into o_loses
    from public.punch_ledger l join public.rewards r on r.id = l.reward_id
   where l.id = any (v_plan.opens);
end;
$$;

-- ---------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------

-- The other person of a share that was made before. Null when they left or either blocked the other (D117).
create function private.share_person(p_viewer uuid, p_person uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case when not private.blocked_between(p_viewer, p_person) then private.person_tag(p_viewer, p_person) end
$$;

create function private.order_item(p_visit public.visits)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'visit_id', p_visit.id, 'cafe', jsonb_build_object('id', c.id, 'name', c.name), 'brand_id', c.brand_id,
    'at', p_visit.created_at, 'until', private.share_until(p_visit), 'drinks', p_visit.drinks,
    'shared', (select coalesce(sum(s.punches), 0) from private.punch_shares s where s.visit_id = p_visit.id),
    'can_share', case when private.share_until(p_visit) > now()
                      then private.punches_to_share(p_visit, c.brand_id) else 0 end)
    from public.cafes c where c.id = p_visit.cafe_id
$$;

create function public.my_shareable_orders()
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
    select coalesce(jsonb_agg(t.item order by t.created_at desc, t.id), '[]'::jsonb)
      from (select v.id, v.created_at, private.order_item(v) as item
              from public.visits v
             where v.user_id = v_user and v.drinks > 0 and v.undone_at is null
               and v.created_at > now() - interval '24 hours') t
     where (t.item ->> 'can_share')::integer > 0 or (t.item ->> 'shared')::integer > 0);
end;
$$;

create function public.share_options(p_visit_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_visit public.visits := private.own_order(v_user, p_visit_id);
  v_brand_id uuid;
begin
  select c.brand_id into v_brand_id from public.cafes c where c.id = v_visit.cafe_id;
  return private.order_item(v_visit) || jsonb_build_object(
    'friends', (
      select coalesce(jsonb_agg(t.person || jsonb_build_object('can_receive', t.can_receive)
                                order by lower(t.person ->> 'name'), t.person ->> 'id'), '[]'::jsonb)
        from (select private.person_tag(v_user, f.friend_id) as person,
                     not private.is_brand_staff(f.friend_id, v_brand_id) as can_receive
                from private.friends_of(v_user) f) t),
    'shares', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'person', private.share_person(v_user, s.to_user),
                                                   'punches', s.punches, 'at', s.created_at)
                                order by s.created_at, s.id), '[]'::jsonb)
        from private.punch_shares s where s.visit_id = v_visit.id));
end;
$$;

create function public.my_punch_shares(p_brand_id uuid default null)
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
    select coalesce(jsonb_agg(
             jsonb_build_object('id', t.id, 'way', t.way,
               'person', private.share_person(v_user, case t.way when 'given' then t.to_user else t.from_user end),
               'punches', t.punches, 'taken_back', coalesce(t.taken_back, 0),
               'cafe', jsonb_build_object('id', c.id, 'name', c.name), 'brand_id', t.brand_id, 'at', t.created_at)
             -- The friend made no visit, and the payer's is not theirs to know.
             || case t.way when 'given' then jsonb_build_object('visit_id', t.visit_id) else '{}'::jsonb end
             order by t.created_at desc, t.id), '[]'::jsonb)
      from (select s.*, case when s.from_user = v_user then 'given' else 'received' end as way
              from private.punch_shares s
             where v_user in (s.from_user, s.to_user) and (p_brand_id is null or s.brand_id = p_brand_id)
             order by s.created_at desc, s.id limit 100) t
      join public.cafes c on c.id = t.cafe_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Sharing
-- ---------------------------------------------------------------------------

create function public.share_preview(p_visit_id uuid, p_shares jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_plan record;
begin
  select * into v_plan from private.plan_share(v_user, p_visit_id, p_shares);
  return jsonb_build_object('punches', v_plan.o_punches, 'can_share_after', v_plan.o_left,
    'card', jsonb_build_object('slots', v_plan.o_card_slots, 'punches', v_plan.o_card_punches),
    'loses', v_plan.o_loses);
end;
$$;

-- p_loses: the rewards the person was told would go away. When others would go now, because the card
-- changed since the preview, nothing is shared.
create function public.share_punches(p_visit_id uuid, p_shares jsonb, p_loses uuid[], p_request_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_repeat boolean;
  v_plan record;
  v_one record;
  v_share private.punch_shares;
begin
  if p_request_id is null then
    perform private.refuse_event('22023', 'request', 'each share needs an id of its own');
  end if;
  perform 1 from private.read_shares(v_user, p_shares);
  perform private.own_order(v_user, p_visit_id);

  -- One share or undo of an order at a time; then the payer and the friends, against visits, undos and
  -- redeems of any of them.
  perform private.lock_shares(p_visit_id);
  perform private.lock_punches(array(select s.person_id from private.read_shares(v_user, p_shares) s) || v_user);

  v_repeat := exists (select 1 from private.punch_shares s
                       where s.request_id = p_request_id and s.from_user = v_user and s.visit_id = p_visit_id);
  if not v_repeat then
    select * into v_plan from private.plan_share(v_user, p_visit_id, p_shares);
    if (select coalesce(array_agg(distinct x.id order by x.id), '{}') from unnest(p_loses) x(id))
       <> (select coalesce(array_agg((x.v ->> 'id')::uuid order by (x.v ->> 'id')::uuid), '{}')
             from jsonb_array_elements(v_plan.o_loses) x(v)) then
      perform private.refuse_event('55000', 'changed', 'other rewards would go away now');
    end if;

    for v_one in select s.person_id, s.punches from private.read_shares(v_user, p_shares) s order by s.n loop
      insert into private.punch_shares (request_id, visit_id, brand_id, cafe_id, from_user, to_user, punches)
      values (p_request_id, p_visit_id, v_plan.o_brand_id, v_plan.o_cafe_id, v_user, v_one.person_id, v_one.punches)
      returning * into v_share;
      perform private.take_from_card(v_user, v_share.brand_id, v_share.punches, 'card_open', v_share.id, null);
      insert into public.punch_ledger (user_id, brand_id, cafe_id, delta, reason, visit_id, share_id)
      values (v_user, v_share.brand_id, v_share.cafe_id, -v_share.punches, 'share_out', v_share.visit_id, v_share.id);
      perform private.receive_share(v_share);
    end loop;
  end if;

  return (
    select jsonb_build_object(
      'punches', sum(s.punches), 'repeat', v_repeat,
      'shares', jsonb_agg(jsonb_build_object('id', s.id, 'person', private.person_tag(v_user, s.to_user),
                                             'punches', s.punches, 'at', s.created_at) order by s.created_at, s.id),
      'loses', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'reward_text', r.reward_text) order by r.id), '[]'::jsonb)
                  from public.punch_ledger l
                  join public.rewards r on r.id = l.reward_id
                  join private.punch_shares o on o.id = l.share_id
                 where o.request_id = p_request_id and o.from_user = v_user
                   and l.user_id = v_user and l.reason = 'card_open'),
      'card', private.card_state(v_user, (min(s.brand_id::text))::uuid))
      from private.punch_shares s
     where s.request_id = p_request_id and s.from_user = v_user and s.visit_id = p_visit_id);
end;
$$;

revoke all on function
  private.read_shares(uuid, jsonb), private.own_order(uuid, uuid), private.share_until(public.visits),
  private.plan_share(uuid, uuid, jsonb), private.share_person(uuid, uuid), private.order_item(public.visits)
  from public, anon, authenticated;
revoke all on function
  public.my_shareable_orders(), public.share_options(uuid), public.my_punch_shares(uuid),
  public.share_preview(uuid, jsonb), public.share_punches(uuid, jsonb, uuid[], uuid)
  from public, anon, authenticated;
grant execute on function
  public.my_shareable_orders(), public.share_options(uuid), public.my_punch_shares(uuid),
  public.share_preview(uuid, jsonb), public.share_punches(uuid, jsonb, uuid[], uuid)
  to authenticated, service_role;
