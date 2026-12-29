-- The Leaderboard is hidden at the launch (the owner, 26 Dec 2026), and XP shows nowhere in the app. XP is
-- counted as before: the ledger, the season totals, the challenges, the monthly close and the community
-- totals are not touched here, and the ranking of communities needs them. What changes is what a person is told:
--   1. No notice of a finished challenge, a season's result or a season that ends, in the list or as a push.
--   2. An undo speaks of punches only, and opens the punch card.
--   3. The ones kept from before are in nobody's list and do not count on the app's icon.
-- One switch for all of it, private.leaderboard_shown(). A migration that makes it answer true brings
-- the notices back, with LEADERBOARD_SHOWN in app/src/lib/firstVersion.ts for the screens.

create function private.leaderboard_shown()
returns boolean
language sql
stable
set search_path = ''
as $$ select false $$;
revoke all on function private.leaderboard_shown() from public, anon, authenticated;
-- The rule on public.notifications below asks it for the person who reads.
grant execute on function private.leaderboard_shown() to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Challenges and seasons: as in 20261223190000_notifications.sql and 20261223210000_scheduled_jobs.sql
-- ---------------------------------------------------------------------------

create or replace function private.tell_challenge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.leaderboard_shown() then
    return null;
  end if;
  perform private.tell(new.user_id, 'challenge', 'Challenge complete',
    c.title || '. +' || new.xp_paid || ' XP added.', jsonb_build_object('screen', 'challenges'),
    'challenge:' || c.id, new.completed_at)
    from public.challenges c where c.id = new.challenge_id;
  return null;
end;
$$;

create or replace function private.tell_season()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.leaderboard_shown() then
    return null;
  end if;
  perform private.tell(new.user_id, 'season',
    to_char(s.starts_at at time zone 'Asia/Karachi', 'FMMonth') || ' is done. You finished #' || new.rank,
    to_char(new.xp, 'FM999,999,999') || ' XP. A new season has started.',
    jsonb_build_object('screen', 'season', 'seasonId', private.season_month(s.starts_at)),
    'season:' || s.id)
    from public.seasons s
   where s.id = new.season_id and s.ends_at at time zone 'Asia/Karachi' = date_trunc('month', now() at time zone 'Asia/Karachi');
  return null;
end;
$$;

-- The daily job still has this step: it finds nobody to tell.
create or replace function private.tell_season_ending(p_at timestamptz default now())
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell(b.user_id, 'season',
    'The ' || to_char(s.starts_at at time zone 'Asia/Karachi', 'FMMonth') || ' season ends '
      || case private.lahore_date(s.ends_at) - private.lahore_date(p_at) when 1 then 'today' else 'in 2 days' end,
    case
      when b.rank = 1 then 'You are #1 with ' || to_char(b.xp, 'FM999,999,999') || ' XP.'
      when b.behind = 0 then 'You are level with #' || b.rank - 1 || '.'
      else 'You are ' || to_char(b.behind, 'FM999,999,999') || ' XP behind #' || b.rank - 1 || '.'
    end
    -- 10 XP a coffee, and a tie does not move anyone up. Only a number two days have room for.
    || case
      when b.rank = 1 or b.behind >= 100 then ''
      when b.behind < 10 then ' 1 coffee at a partner café would move you up.'
      else ' ' || b.behind / 10 + 1 || ' coffees at partner cafés would move you up.'
    end,
    jsonb_build_object('screen', 'leaderboard'), 'season_ending:' || s.id)
    from public.seasons s
    cross join lateral (
      select k.user_id, k.rank, k.xp, lag(k.xp) over (order by k.rank) - k.xp as behind
        from private.season_ranking(s.id) k
    ) b
   where private.leaderboard_shown()
     and s.closed_at is null and private.lahore_date(s.ends_at) - private.lahore_date(p_at) in (1, 2)
$$;

-- ---------------------------------------------------------------------------
-- 2. A visit taken back
-- ---------------------------------------------------------------------------

-- What an undo took off. A visit without a drink, at an event, had no punches.
create function private.undone_words(p_punches integer)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when private.leaderboard_shown() and p_punches > 0
      then private.punches_text(p_punches) || ' and the XP from that visit were taken off.'
    when private.leaderboard_shown() then 'The XP from that visit was taken off.'
    when p_punches > 0
      then private.punches_text(p_punches) || ' from that visit ' || case p_punches when 1 then 'was' else 'were' end || ' taken off.'
    else 'No punches came with that visit, so none were taken off.'
  end
$$;
revoke all on function private.undone_words(integer) from public, anon, authenticated;

create or replace function private.tell_undone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_punches integer;
begin
  select coalesce(sum(p.delta), 0)::integer into v_punches
    from public.punch_ledger p
   where p.visit_id = new.id and p.reason in ('visit', 'event_perk');
  perform private.tell(new.user_id, 'visit_undone',
    'Visit undone at ' || (select c.name from public.cafes c where c.id = new.cafe_id),
    private.undone_words(v_punches),
    case when v_punches = 0 and private.leaderboard_shown() then jsonb_build_object('screen', 'leaderboard')
      else jsonb_build_object('screen', 'card', 'cafeId', new.cafe_id) end,
    'undone:' || new.id, new.undone_at);
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. What is there from before
-- ---------------------------------------------------------------------------

alter policy "notifications: read own, for 30 days"
  on public.notifications
  using (user_id = (select auth.uid()) and created_at > now() - interval '30 days'
         and (kind not in ('challenge', 'season') or (select private.leaderboard_shown())));

-- As in 20270101100000_chat_tables.sql otherwise.
create or replace function private.badge_count(p_user_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer + private.chats_unread(p_user_id) from public.notifications n
   where n.user_id = p_user_id and n.read_at is null and n.created_at > now() - interval '30 days'
     and (n.kind not in ('challenge', 'season') or private.leaderboard_shown())
$$;

-- The undone visits of the last 30 days, in the new words and with the way to the card.
update public.notifications n
   set body = private.undone_words(p.punches),
       target = jsonb_build_object('screen', 'card', 'cafeId', v.cafe_id)
  from public.visits v
  cross join lateral (
    select coalesce(sum(l.delta), 0)::integer as punches
      from public.punch_ledger l
     where l.visit_id = v.id and l.reason in ('visit', 'event_perk')
  ) p
 where n.kind = 'visit_undone' and n.source_key = 'undone:' || v.id;
