-- The notices about cards, rewards and reviews, gone through once against the list of every push (docs/contracts/pushes.md,
-- "Every push at the launch").
--
--   * the words of the list: "2 punches at Grove Coffee", "Your reward is ready at Lantern", "You used your reward at
--     Lantern". A punch opens the card, a reward the reward
--   * "Juniper now has a punch card" has no switch: it comes once, to somebody who asked, and is not a reward
--   * a reward's end is told at noon, not at half past midnight, and a push that waits does not go once the reward is used
--     or gone
--   * a locked screen says nothing of a photo or an answer that the team took off a page
--   * the question of 18.3 comes after the first punch or the first Going, not after a second Going: at the first the app may
--     have asked "Show your name?" instead, and then it waits for the next punch
--
-- Replaced: public.notice_ask_due; and a few words in private.tell_visit, private.receive_share, private.tell_reward_used
-- and private.tell_rewards_ending.

update private.notice_kinds set switch = null where kind = 'card_here';

update private.push_words set push_title = 'A message from the Commotion team', push_body = 'Open the app to read it.'
 where key_start in ('page_photo', 'page_prompt');

-- 19:27 is half past midnight in Lahore, and a push that is not urgent goes within a minute. 7:00 is noon.
select cron.schedule('commotion-daily-rewards-ending', '0 7 * * *', $$select private.daily_step('rewards_ending')$$);

-- ---------------------------------------------------------------------------
-- A reward that is used, or whose card was opened again, is not ready and does not end
-- ---------------------------------------------------------------------------

create function private.drop_reward_pushes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One a run holds is on its way.
  update private.push_outbox o set status = 'dropped', error = 'taken back'
   where o.id in (select w.id from private.push_outbox w join public.notifications n on n.id = w.notification_id
                   where w.user_id = new.user_id and w.status = 'waiting'
                     and n.source_key in ('reward:' || new.id, 'reward_ending:' || new.id)
                     for update of w skip locked);
  return null;
end;
$$;
revoke all on function private.drop_reward_pushes() from public, anon, authenticated;

create trigger rewards_drop_pushes
  after update of redeemed_at, voided_at on public.rewards
  for each row when ((old.redeemed_at is null and old.voided_at is null) and (new.redeemed_at is not null or new.voided_at is not null))
  execute function private.drop_reward_pushes();

-- ---------------------------------------------------------------------------
-- Ask for notifications (18.3)
-- ---------------------------------------------------------------------------

create or replace function public.notice_ask_due()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_first timestamptz;
  v_second timestamptz;
begin
  select s.asked_at, s.asked_again_at into v_first, v_second
    from private.person_settings s where s.user_id = v_user;
  if v_second is not null then
    return false;
  elsif v_first is not null then
    -- Once more, after a full card.
    return exists (select 1 from public.rewards r
                    where r.user_id = v_user and r.voided_at is null and r.created_at > v_first);
  end if;
  return exists (select 1 from public.visits v
                  where v.user_id = v_user and v.undone_at is null and v.drinks > 0)
      -- Going to one event, or a place there that they sent the payment for, and never to another.
      or (select count(*) = 1 and bool_and(r.status <> 'cancelled')
            from public.event_rsvps r where r.user_id = v_user and r.status in ('going', 'held', 'cancelled'));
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
      (1, 'private.tell_visit', ''' added at ''', ''' at '''),
      (2, 'private.tell_visit', '''screen'', case when v_full then ''reward'' else ''card'' end', '''screen'', ''card'''),
      (3, 'private.tell_visit', '''Reward ready at ''', '''Your reward is ready at '''),
      (4, 'private.tell_visit', '''. Redeem at the counter.''', '''. Get it at the counter.'''),
      (5, 'private.receive_share', '''screen'', case when cardinality(v_rewards) > 0 then ''reward'' else ''card'' end', '''screen'', ''card'''),
      (6, 'private.receive_share', '''Reward ready at ''', '''Your reward is ready at '''),
      (7, 'private.receive_share', '''. Redeem at the counter.''', '''. Get it at the counter.'''),
      (8, 'private.tell_reward_used', '''Reward used at ''', '''You used your reward at '''),
      (9, 'private.tell_rewards_ending', '''. Redeem at the counter.''', '''. Get it at the counter.''')
    ) x(n, f, was, becomes) order by x.n
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.was;
    end if;
    execute replace(v_body, r.was, r.becomes);
  end loop;
end $$;
