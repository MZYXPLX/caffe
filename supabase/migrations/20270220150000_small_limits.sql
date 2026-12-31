-- Two small limits, and how many people a hidden community has.
--
-- Replaced, with only these additions:
--   public.register_device          100 phones a day for one person: CF122 `day` (from 20261224140000_review_followups.sql)
--   public.count_verification_step  one person counts up to 20 times a day for each step. More is not refused, only not
--                                   counted (from 20261229110000_verification_app.sql)
--   public.member_count             0 for a hidden community, as for one that does not exist, but for the team (from
--                                   20261222120000_communities_events.sql)

create or replace function public.register_device(p_platform public.device_platform)
returns table (device_id uuid, totp_secret text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  new_device uuid;
  secret bytea := extensions.gen_random_bytes(20);
begin
  if caller is null then
    raise exception 'Sign in to register a device' using errcode = '42501';
  end if;

  -- One at a time per person, so that two phones registering at once do not both stay.
  perform 1 from public.users u where u.id = caller for no key update;
  perform private.chat_limit(caller, 'devices_day', 100, interval '24 hours', 'day');
  delete from private.device_secrets s
   using public.devices d
   where d.id = s.device_id and d.user_id = caller;
  update public.devices d
     set revoked_at = now(), push_token = null
   where d.user_id = caller and d.revoked_at is null;

  insert into public.devices (user_id, platform)
  values (caller, p_platform)
  returning id into new_device;

  insert into private.device_secrets (device_id, totp_secret)
  values (new_device, secret);

  return query select new_device, private.base32_encode(secret);
end;
$$;

create or replace function public.count_verification_step(p_step text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  if p_step is null or p_step not in ('seen', 'not_now') then
    perform private.refuse_event('22023', 'step', 'no such step');
  end if;
  if private.count_in(v_user, 'verification_' || p_step, interval '24 hours') <= 20 then
    perform private.count_verification(p_step);
  end if;
end;
$$;

create or replace function public.member_count(public.communities)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.community_members m
   where m.community_id = ($1).id
     -- By the table, not by the row somebody hands in.
     and exists (select 1 from public.communities c
                  where c.id = ($1).id and (c.hidden_at is null or public.is_admin() or (select auth.role()) = 'service_role'))
$$;
