-- An order is shared once, the friend reads who it was, and the options say what sharing costs before anything is asked
-- (docs/contracts/friends.md, "Shared punches").
--
--   * after one share the order is done, also when punches are left in it: can_share is 0, and a second share is refused
--     with CF240 already_shared. Orders shared in part before today count as shared. The same request again still answers
--     as the first time. Two shares of one order at the same moment wait for each other, as before, on
--     private.lock_shares, and the second is refused
--   * share_options answers "after": the payer's card after sharing 1, 2, ... punches, and the rewards that go. It is
--     worked out by private.plan_share, which share_preview and share_punches ask too
--   * the friend is told "Ayesha sent you 1 punch at Grove Coffee", in the list and on a locked screen
--   * "A visit was undone at Grove Coffee", to the payer and to the friends whose punches went back
--
-- Replaced: private.punches_to_share, private.plan_share, public.share_options, private.share_title,
-- private.rename_share_notices; and a few words in private.receive_share, private.tell_undone and public.staff_undo_visit.

-- ---------------------------------------------------------------------------
-- Once
-- ---------------------------------------------------------------------------

-- How many punches of a visit its payer can share, whatever the time is: none once any of it was shared.
create or replace function private.punches_to_share(p_visit public.visits, p_brand_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select case
    when p_visit.undone_at is not null then 0
    when exists (select 1 from private.punch_shares s where s.visit_id = p_visit.id) then 0
    else greatest(0, least(p_visit.drinks,
           (select coalesce(sum(o.held - o.collected), 0)
              from private.punch_sources(p_visit.user_id, p_brand_id) o where o.visit_id = p_visit.id)))::integer end
$$;

-- Everything that can refuse a share, and what the payer's card is afterwards. Without p_shares it is asked about a number
-- of punches before anybody is chosen, and says nothing of people.
drop function private.plan_share(uuid, uuid, jsonb);
create function private.plan_share(
  p_user uuid, p_visit_id uuid, p_shares jsonb, p_punches integer default null,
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
  if p_punches is null then
    select sum(s.punches) into o_punches from private.read_shares(p_user, p_shares) s;
  else
    o_punches := p_punches;
  end if;
  v_visit := private.own_order(p_user, p_visit_id);
  if v_visit.undone_at is not null then
    perform private.refuse_event('55000', 'undone', 'this order was undone at the counter');
  end if;
  if exists (select 1 from private.punch_shares s where s.visit_id = v_visit.id) then
    perform private.refuse_event('CF240', 'already_shared', 'an order is shared once');
  end if;
  if private.share_until(v_visit) <= now() then
    perform private.refuse_event('CF111', 'too_late', 'punches can be shared for 24 hours');
  end if;
  o_cafe_id := v_visit.cafe_id;
  select c.brand_id into o_brand_id from public.cafes c where c.id = v_visit.cafe_id;

  if p_punches is null then
    if exists (select 1 from private.read_shares(p_user, p_shares) s where not private.are_friends(p_user, s.person_id)) then
      perform private.refuse_event('CF113', 'not_friends', 'punches go to friends');
    end if;
    -- Staff earn no punches at their own café, from anybody.
    if exists (select 1 from private.read_shares(p_user, p_shares) s where private.is_brand_staff(s.person_id, o_brand_id)) then
      perform private.refuse_event('CF114', 'cannot_receive', 'somebody here cannot get punches from this café');
    end if;
  end if;
  if o_punches > private.punches_to_share(v_visit, o_brand_id) then
    perform private.refuse_event('CF112', 'not_enough', 'fewer punches are left to share');
  end if;
  -- What can still be shared afterwards: nothing, whatever stays.
  o_left := 0;

  select * into v_plan from private.plan_take(p_user, o_brand_id, o_punches);
  o_card_punches := v_plan.punches;
  o_card_slots := coalesce(v_plan.slots, (select b.card_slots from public.brands b where b.id = o_brand_id));
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'reward_text', r.reward_text) order by r.id), '[]'::jsonb)
    into o_loses
    from public.punch_ledger l join public.rewards r on r.id = l.reward_id
   where l.id = any (v_plan.opens);
end;
$$;
revoke all on function private.plan_share(uuid, uuid, jsonb, integer) from public, anon, authenticated;

create or replace function public.share_options(p_visit_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_visit public.visits := private.own_order(v_user, p_visit_id);
  v_order jsonb := private.order_item(v_visit);
  v_brand_id uuid;
begin
  select c.brand_id into v_brand_id from public.cafes c where c.id = v_visit.cafe_id;
  return v_order || jsonb_build_object(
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
        from private.punch_shares s where s.visit_id = v_visit.id),
    'after', (
      select coalesce(jsonb_agg(jsonb_build_object('punches', n,
               'card', jsonb_build_object('slots', p.o_card_slots, 'punches', p.o_card_punches), 'loses', p.o_loses) order by n), '[]'::jsonb)
        from generate_series(1, (v_order ->> 'can_share')::integer) n
        cross join lateral private.plan_share(v_user, p_visit_id, null, n) p));
end;
$$;

-- ---------------------------------------------------------------------------
-- What the friend is told
-- ---------------------------------------------------------------------------

-- In the list of 7.8 and on a locked screen. The two are friends, so it names the payer, unless they gave no name, left, or
-- one of the two hid or blocked the other.
create or replace function private.share_title(p_share private.punch_shares)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce((
           select private.first_name(u.id) from public.users u
            where u.id = p_share.from_user and u.display_name is not null
              and not private.kept_apart(p_share.from_user, p_share.to_user)), 'A friend')
         || ' sent you ' || private.punches_text(p_share.punches)
         || ' at ' || (select c.name from public.cafes c where c.id = p_share.cafe_id)
$$;

-- As in 20261231110000_punch_shares.sql, and a push that still waits gets the new words too.
create or replace function private.rename_share_notices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_share private.punch_shares;
begin
  for v_share in
    select s.* from private.punch_shares s
     where case tg_table_name
             when 'punch_shares' then s.id = (to_jsonb(new) ->> 'id')::uuid
             else s.from_user in ((to_jsonb(new) ->> 'user_id')::uuid, (to_jsonb(new) ->> 'blocked_user_id')::uuid)
              and s.to_user in ((to_jsonb(new) ->> 'user_id')::uuid, (to_jsonb(new) ->> 'blocked_user_id')::uuid) end
  loop
    with named as (
      update public.notifications n set title = private.share_title(v_share)
       where n.user_id = v_share.to_user and n.source_key = 'share:' || v_share.id
      returning n.id, n.title)
    update private.push_outbox o set title = private.push_text(named.title)
      from named where o.notification_id = named.id and o.status = 'waiting';
  end loop;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Functions with other words, otherwise as they were. A text that is not there exactly once stops the migration.
-- ---------------------------------------------------------------------------
do $$
declare
  v_body text;
  r record;
begin
  for r in
    select x.f, x.was, x.becomes from (values
      (1, 'private.receive_share', 'The list names the friend; the push, which anybody can read on'
          || E'\n  -- a locked screen, names nobody (docs/contracts/pushes.md).',
        'The title names the friend, in the list and in the push.'),
      (2, 'private.receive_share', 'private.share_title(p_share), ''At '' || v_cafe || ''. '' || v_line,', 'private.share_title(p_share), v_line,'),
      (3, 'private.receive_share', '''share:'' || p_share.id,'
          || E'\n    p_push_title => private.punches_text(p_share.punches) || '' from a friend at '' || v_cafe,'
          || E'\n    p_push_body => v_line);',
        '''share:'' || p_share.id);'),
      (4, 'private.tell_undone', '''Visit undone at ''', '''A visit was undone at '''),
      (5, 'public.staff_undo_visit', '''Shared punches taken back at ''', '''A visit was undone at ''')
    ) x(n, f, was, becomes) order by x.n
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.was;
    end if;
    execute replace(v_body, r.was, r.becomes);
  end loop;
end $$;
