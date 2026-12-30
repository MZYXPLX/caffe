-- The 4 digits under a reward's code (board 10.5, flow 19): what the customer reads out when the counter
-- cannot scan. supabase/README.md, "Counter functions", has every answer.
--
--   my_reward_digits     the customer's phone asks for the digits of one ready reward of its own
--   staff_scan_digits    the counter sends the digits and gets what a scan of that phone's code gives
--
-- The digits redeem nothing. They lead to the pass of the phone that shows them, made here, and the counter goes
-- on with it as after a scan: staff_redeem_reward and staff_record_visit stay the only two ways to use a reward
-- up and to add punches, with the same lock and the same limit of one visit for a code window.

-- The digits of a phone and a reward, for 2 minutes. An ended row keeps its digits for 10 minutes more, so that
-- digits written down for one customer never open the reward of the next one.
create table private.reward_digits (
  id bigint generated always as identity primary key,
  brand_id uuid not null references public.brands (id) on delete cascade,
  digits text not null check (digits ~ '^[0-9]{4}$'),
  reward_id uuid not null references public.rewards (id) on delete cascade,
  device_id uuid not null references public.devices (id) on delete cascade,
  expires_at timestamptz not null,
  constraint reward_digits_one_live unique (brand_id, digits)
);
create index reward_digits_reward_idx on private.reward_digits (reward_id, device_id, expires_at);
create index reward_digits_device_idx on private.reward_digits (device_id);

-- Wrong digits at a counter phone, for its limit.
create table private.digit_tries (
  id bigint generated always as identity primary key,
  counter_device_id uuid not null references public.counter_devices (id) on delete cascade,
  tried_at timestamptz not null default now()
);
create index digit_tries_counter_idx on private.digit_tries (counter_device_id, tried_at);

alter table private.reward_digits enable row level security;
alter table private.digit_tries enable row level security;
revoke all on table private.reward_digits, private.digit_tries from public, anon, authenticated;

-- The digits to show now. In their last 30 seconds they make way for new ones and still work, so the digits on a
-- screen that asks again in time never fail. Asking uses nothing up. Times are seconds from now, for a phone with
-- the wrong time.
--   status 'ok'    digits, good_for, ask_again_in
--   status 'none'  no digits to show: the reward is not this person's or not ready, or the phone is not the one
--                  their code works on (a sign-in on a new phone stops the old one)
create function public.my_reward_digits(p_reward_id uuid, p_device_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_good constant interval := interval '2 minutes';
  c_last constant interval := interval '30 seconds';
  c_rest constant interval := interval '10 minutes';
  v_user uuid := private.require_signed_in();
  v_brand uuid;
  v_row private.reward_digits;
begin
  select r.brand_id into v_brand
    from public.rewards r
    join public.devices d on d.id = p_device_id and d.user_id = r.user_id and d.revoked_at is null
   where r.id = p_reward_id and r.user_id = v_user
     and r.redeemed_at is null and r.voided_at is null and r.expires_at > now();
  if not found then
    return jsonb_build_object('status', 'none');
  end if;

  select k.* into v_row from private.reward_digits k
   where k.reward_id = p_reward_id and k.device_id = p_device_id and k.expires_at > now() + c_last
   order by k.expires_at desc limit 1;
  if not found then
    delete from private.reward_digits k where k.brand_id = v_brand and k.expires_at <= now() - c_rest;
    -- Digits that somebody else has are passed over. The unique constraint holds for two phones at one moment.
    for i in 1..60 loop
      insert into private.reward_digits (brand_id, digits, reward_id, device_id, expires_at)
      values (v_brand,
              lpad((('x' || encode(extensions.gen_random_bytes(3), 'hex'))::bit(24)::integer % 10000)::text, 4, '0'),
              p_reward_id, p_device_id, now() + c_good)
      on conflict on constraint reward_digits_one_live do nothing
      returning * into v_row;
      exit when found;
    end loop;
    if v_row.id is null then
      return jsonb_build_object('status', 'none');
    end if;
  end if;
  return jsonb_build_object('status', 'ok', 'digits', v_row.digits,
    'good_for', floor(extract(epoch from v_row.expires_at - now()))::integer,
    'ask_again_in', floor(extract(epoch from v_row.expires_at - c_last - now()))::integer);
end;
$$;

-- Digits typed at the counter. Redeems nothing. It answers and does not raise, because a refusal that raises
-- would also undo the count of wrong tries.
--   good digits            the answer of staff_scan for that customer, with payload (their pass, for
--                          staff_redeem_reward and staff_record_visit) and reward_id (the reward they opened)
--   status 'wrong_digits'  one answer for digits that never were, that ran out, of another brand, and of a reward
--                          that is used, ended or undone
--   status 'wait'          10 wrong ones on this counter phone in 15 minutes: try_again_in, seconds
create function public.staff_scan_digits(p_shift_token text, p_digits text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_wrong_max constant integer := 10;
  c_wrong_in constant interval := interval '15 minutes';
  v_shift private.staff_shifts;
  v_first timestamptz;
  v_reward uuid;
  v_user uuid;
  v_device uuid;
  v_secret bytea;
  v_window bigint := private.code_window(now());
  v_payload text;
begin
  v_shift := private.live_shift(p_shift_token);
  -- One try at a time for each counter phone, so that the limit holds for tries at the same moment.
  perform pg_advisory_xact_lock(hashtext('commotion.digit_tries'), hashtext(v_shift.counter_device_id::text));
  delete from private.digit_tries t
   where t.counter_device_id = v_shift.counter_device_id and t.tried_at <= now() - c_wrong_in;

  -- Before the digits are looked at: whoever is guessing learns nothing more.
  select t.tried_at into v_first from private.digit_tries t
   where t.counter_device_id = v_shift.counter_device_id
   order by t.tried_at desc, t.id desc offset c_wrong_max - 1 limit 1;
  if found then
    return jsonb_build_object('status', 'wait',
      'try_again_in', ceil(extract(epoch from v_first + c_wrong_in - now()))::integer);
  end if;

  select r.id, r.user_id, d.id, s.totp_secret into v_reward, v_user, v_device, v_secret
    from private.reward_digits k
    join public.rewards r on r.id = k.reward_id
    join public.devices d on d.id = k.device_id and d.user_id = r.user_id and d.revoked_at is null
    join private.device_secrets s on s.device_id = d.id
   where k.brand_id = (select c.brand_id from public.cafes c where c.id = v_shift.cafe_id)
     and k.digits = p_digits and k.expires_at > now()
     and r.redeemed_at is null and r.voided_at is null and r.expires_at > now();
  if not found then
    insert into private.digit_tries (counter_device_id) values (v_shift.counter_device_id);
    return jsonb_build_object('status', 'wrong_digits');
  end if;

  -- The order that filled the card may have used this window up seconds ago. The next one is good already.
  if exists (select 1 from public.visits v where v.user_id = v_user and v.code_window = v_window) then
    v_window := v_window + 1;
  end if;
  v_payload := 'caffe1:' || v_device || ':' || private.totp_code(v_secret, v_window);
  return public.staff_scan(p_shift_token, v_payload)
      || jsonb_build_object('payload', v_payload, 'reward_id', v_reward);
end;
$$;

-- Ended rows go by themselves, also where nobody asks again.
create function private.clean_reward_digits()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from private.reward_digits k where k.expires_at <= now() - interval '10 minutes';
  delete from private.digit_tries t where t.tried_at <= now() - interval '15 minutes';
$$;

revoke all on function private.clean_reward_digits() from public, anon, authenticated;
revoke all on function public.my_reward_digits(uuid, uuid), public.staff_scan_digits(text, text)
  from public, anon, authenticated;
grant execute on function public.my_reward_digits(uuid, uuid) to authenticated, service_role;
-- The counter phone has no session: its shift token is checked inside.
grant execute on function public.staff_scan_digits(text, text) to anon, authenticated, service_role;

select cron.schedule('commotion-reward-digits', '*/10 * * * *', 'select private.clean_reward_digits()');
