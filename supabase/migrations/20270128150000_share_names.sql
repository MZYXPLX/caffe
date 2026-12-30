-- What a shared punch says of other people, and what it says when the reward it made goes again
-- (docs/contracts/friends.md, "Shared punches").
--
--   * one rule for a name, private.share_name: in the notice, in the push that waits and in the history of a card. Somebody
--     is named while the two are friends, and only the one who hid the other reads "A friend". So nobody can tell from a
--     missing name that they were hidden; and when it goes from everywhere, the other removed them, blocked them or left,
--     and nothing says which. Friends again: the name comes back
--   * nobody learns where a friend works: share_options leaves out the friends who cannot get this café's punches, and
--     asking for one of them is refused as for anybody who is no friend. CF114 cannot_receive is not answered any more
--   * when a barista undoes an order and a reward goes with it, of the person or of a friend who got punches of it, "Your
--     reward is ready" goes from that list, and the notice of the undo says that the reward went. A push of it that waits
--     was dropped already (private.drop_reward_pushes)
--
-- Replaced: private.share_person, private.share_title, private.rename_share_notices, private.plan_share,
-- public.share_options, private.tell_undone; and a few words in public.share_punches and public.staff_undo_visit.

-- ---------------------------------------------------------------------------
-- The name
-- ---------------------------------------------------------------------------

-- The first name of the other person of a share as this one reads it; null for "A friend". Whoever left is no friend.
create function private.share_name(p_viewer uuid, p_other uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private.first_name(u.id) from public.users u
   where u.id = p_other and u.display_name is not null
     and private.is_person(u.id) and private.are_friends(p_viewer, u.id)
     and not exists (select 1 from public.hidden_people h where h.user_id = p_viewer and h.hidden_user_id = u.id)
$$;
revoke all on function private.share_name(uuid, uuid) from public, anon, authenticated;

-- The other person of a share, for the lists. Null when they are not named.
create or replace function private.share_person(p_viewer uuid, p_person uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case when private.share_name(p_viewer, p_person) is not null then private.person_tag(p_viewer, p_person) end
$$;

-- In the list of 7.8 and on a locked screen.
create or replace function private.share_title(p_share private.punch_shares)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(private.share_name(p_share.to_user, p_share.from_user), 'A friend')
         || ' sent you ' || private.punches_text(p_share.punches)
         || ' at ' || (select c.name from public.cafes c where c.id = p_share.cafe_id)
$$;

-- A notice stays for 30 days and says what the history says: it, and a push that still waits, is written again when the two
-- become friends or stop being it, when one of them hides or shows the other, and when either leaves or is put back: a notice
-- comes back with its account as it was. One that says the same already is not touched.
create or replace function private.rename_share_notices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_one uuid;
  v_pair uuid[];
  v_share private.punch_shares;
  v_title text;
begin
  case tg_table_name
    when 'punch_shares' then v_one := (v_row ->> 'id')::uuid;
    when 'friends' then v_pair := array[v_row ->> 'person_a', v_row ->> 'person_b']::uuid[];
    when 'hidden_people' then v_pair := array[v_row ->> 'user_id', v_row ->> 'hidden_user_id']::uuid[];
  end case;
  for v_share in
    select s.* from private.punch_shares s where s.id = v_one
    union all
    select s.* from private.punch_shares s where s.from_user = any (v_pair) and s.to_user = any (v_pair)
  loop
    v_title := private.share_title(v_share);
    with named as (
      update public.notifications n set title = v_title
       where n.user_id = v_share.to_user and n.source_key = 'share:' || v_share.id and n.title <> v_title
      returning n.id)
    update private.push_outbox o set title = private.push_text(v_title)
      from named where o.notification_id = named.id and o.status = 'waiting';
  end loop;
  return null;
end;
$$;

-- A block ends the friendship, and so takes the same way as removing somebody.
drop trigger person_blocks_rename_notices on private.person_blocks;
drop trigger punch_shares_rename_notice on private.punch_shares;
create trigger punch_shares_rename_notice
  after update of from_user, to_user on private.punch_shares
  for each row when (old.from_user is distinct from new.from_user or old.to_user is distinct from new.to_user)
  execute function private.rename_share_notices();
create trigger friends_rename_notices
  after insert or delete on private.friends
  for each row execute function private.rename_share_notices();
create trigger hidden_people_rename_notices
  after insert or delete on public.hidden_people
  for each row execute function private.rename_share_notices();

-- ---------------------------------------------------------------------------
-- Where a friend works
-- ---------------------------------------------------------------------------

-- As in 20270128100000_share_once.sql, with one refusal where there were two.
create or replace function private.plan_share(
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

  -- Staff earn no punches at their own café, from anybody. They are refused as somebody who is no friend, in the same
  -- words and at the same place: another answer would say where a friend works.
  if p_punches is null and exists (
       select 1 from private.read_shares(p_user, p_shares) s
        where not private.are_friends(p_user, s.person_id) or private.is_brand_staff(s.person_id, o_brand_id)) then
    perform private.refuse_event('CF113', 'not_friends', 'punches go to friends');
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
    -- Only those who can get the punches. can_receive is for an app from before, which looks at it.
    'friends', (
      select coalesce(jsonb_agg(t.person || jsonb_build_object('can_receive', true)
                                order by lower(t.person ->> 'name'), t.person ->> 'id'), '[]'::jsonb)
        from (select private.person_tag(v_user, f.friend_id) as person
                from private.friends_of(v_user) f
               where not private.is_brand_staff(f.friend_id, v_brand_id)) t),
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
-- A reward that an undo took back
-- ---------------------------------------------------------------------------

-- What the person was told of these rewards goes from their list: it is not true any more. Answers what the notice of the
-- undo says of it.
create function private.rewards_went(p_user_id uuid, p_rewards uuid[])
returns text
language plpgsql
volatile
set search_path = ''
as $$
begin
  delete from public.notifications n
   where n.user_id = p_user_id
     and n.source_key in (select k || r from unnest(p_rewards) r, unnest(array['reward:', 'reward_ending:']) k);
  return case cardinality(p_rewards) when 0 then '' when 1 then ' Your reward went with it.' else ' Your rewards went with it.' end;
end;
$$;
revoke all on function private.rewards_went(uuid, uuid[]) from public, anon, authenticated;

-- As in 20270117110000_quiet_xp.sql and 20270128100000_share_once.sql, with the rewards that went. The undo has opened
-- their cards by now, after it reversed the visit's own rows, and only the newest visit is undone: so they are the rows of
-- rewards from there on.
create or replace function private.tell_undone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_punches integer;
  v_went uuid[];
begin
  select coalesce(sum(p.delta), 0)::integer into v_punches
    from public.punch_ledger p
   where p.visit_id = new.id and p.reason in ('visit', 'event_perk');
  select coalesce(array_agg(p.reward_id), '{}') into v_went
    from public.punch_ledger p
   where p.user_id = new.user_id and p.reason = 'undo' and p.reward_id is not null
     and p.id > (select min(o.id) from public.punch_ledger o where o.visit_id = new.id and o.reason = 'undo');
  perform private.tell(new.user_id, 'visit_undone',
    'A visit was undone at ' || (select c.name from public.cafes c where c.id = new.cafe_id),
    private.undone_words(v_punches) || private.rewards_went(new.user_id, v_went),
    case when v_punches = 0 and private.leaderboard_shown() then jsonb_build_object('screen', 'leaderboard')
      else jsonb_build_object('screen', 'card', 'cafeId', new.cafe_id) end,
    'undone:' || new.id, new.undone_at);
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Functions with a few other words, otherwise as they were. A text that is not there exactly once stops the migration.
-- ---------------------------------------------------------------------------
do $$
declare
  v_body text;
  r record;
begin
  for r in
    select x.f, x.was, x.becomes from (values
      -- The same request again, after the friend blocked the payer or left: the lists name nobody, and so does this.
      (1, 'public.share_punches', '''person'', private.person_tag(v_user, s.to_user)', '''person'', private.share_person(v_user, s.to_user)'),
      (2, 'public.staff_undo_visit', '  v_shared jsonb := ''{}''::jsonb;' || E'\n', '  v_shared jsonb := ''{}''::jsonb;' || E'\n  v_went text;\n'),
      (3, 'public.staff_undo_visit', 'perform private.take_from_card(' || E'\n        v_share.to_user, v_brand_id, v_back, ''undo'', v_share.id, v_shift.cafe_staff_id);',
        'v_went := private.rewards_went(v_share.to_user, array(select (r.v ->> ''id'')::uuid from jsonb_array_elements(private.take_from_card(' || E'\n'
          || '        v_share.to_user, v_brand_id, v_back, ''undo'', v_share.id, v_shift.cafe_staff_id)) r(v)));'),
      (4, 'public.staff_undo_visit', 'because the order was undone at the counter.'',',
        'because the order was undone at the counter.'' || v_went,')
    ) x(n, f, was, becomes) order by x.n
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.was;
    end if;
    execute replace(v_body, r.was, r.becomes);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- What is in the lists already
-- ---------------------------------------------------------------------------
with named as (
  update public.notifications n set title = private.share_title(s)
    from private.punch_shares s
   where n.user_id = s.to_user and n.source_key = 'share:' || s.id and n.title <> private.share_title(s)
  returning n.id, n.title)
update private.push_outbox o set title = private.push_text(named.title)
  from named where o.notification_id = named.id and o.status = 'waiting';
