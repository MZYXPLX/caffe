-- Two small things about notices (docs/contracts/pushes.md).
--
--   the reward in a notice    "Your reward is ready" and "ends in 7 days" say which reward: {"screen": "reward", "cafeId",
--                             "rewardId"}. Two at one café are two notices, and each opens its own. Older notices have none.
--   a first Going, once       going, cancelling and going again to the same event is no first Going (18.3).
--
-- Changed where they stand, by the text that is there now: private.tell_visit, private.receive_share,
-- private.tell_rewards_ending and public.notice_ask_due.

-- Set when somebody who had cancelled takes a place again.
alter table public.event_rsvps add column again boolean not null default false;
comment on column public.event_rsvps.again is 'They had cancelled before: not their first Going (public.notice_ask_due).';

create function private.rsvp_again()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.again := true;
  return new;
end;
$$;
revoke all on function private.rsvp_again() from public, anon, authenticated;
create trigger event_rsvps_again before update of status on public.event_rsvps
  for each row when (old.status = 'cancelled' and new.status <> 'cancelled') execute function private.rsvp_again();

do $$
declare
  r record;
  v_def text;
begin
  for r in select * from (values
    ('private.tell_visit', 'jsonb_build_object(''screen'', ''reward'', ''cafeId'', v_visit.cafe_id)',
                           'jsonb_build_object(''screen'', ''reward'', ''cafeId'', v_visit.cafe_id, ''rewardId'', v_reward.id)'),
    ('private.receive_share', 'jsonb_build_object(''screen'', ''reward'', ''cafeId'', p_share.cafe_id)',
                              'jsonb_build_object(''screen'', ''reward'', ''cafeId'', p_share.cafe_id, ''rewardId'', v_reward_id)'),
    ('private.tell_rewards_ending', 'jsonb_build_object(''screen'', ''reward'', ''cafeId'', c.id)',
                                    'jsonb_build_object(''screen'', ''reward'', ''cafeId'', c.id, ''rewardId'', r.id)'),
    ('public.notice_ask_due', 'bool_and(r.status <> ''cancelled'')', 'bool_and(r.status <> ''cancelled'' and not r.again)')
  ) as t(f, was, is_now)
  loop
    v_def := pg_get_functiondef(r.f::regproc);
    if (length(v_def) - length(replace(v_def, r.was, ''))) <> length(r.was) then
      raise exception '% does not have this once: %', r.f, r.was;
    end if;
    execute replace(v_def, r.was, r.is_now);
  end loop;
end $$;
