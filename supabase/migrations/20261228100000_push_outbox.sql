-- Pushes: every notification goes once to its person's phone, through Expo's push service. How a job
-- adds a kind: docs/contracts/pushes.md. Setting it up: "Pushes" in supabase/README.md.
--
-- An outbox. private.tell writes the notification (7.8) and, for a phone that takes pushes, a row in
-- private.push_outbox, in the transaction of the thing itself: a rollback takes both back, and no
-- request to Expo is ever made inside it. The edge function send-pushes claims rows and sends them.
-- Two things call it: pg_net, which sends its request only after the commit, for an urgent kind, and
-- a job every minute for the rest and for whatever a call missed. The urgent call alone could be
-- lost, and the job alone would let a place on the waitlist wait up to a minute.
--
-- One phone, once: a row belongs to the run that claimed it, others skip it, and a repeat after a
-- lost answer carries the same collapse id, so the phone shows one.
--
-- For the edge function, service role only:
--   claim_pushes       up to 100 rows for one run, after checking switch, people and phone again
--   report_pushes      what Expo answered for them
--   pushes_to_check    tickets whose receipts are due, 15 minutes after sending
--   check_pushes       what the receipts say; a phone that is gone loses its token
--
-- For the app: my_badge_count, the number on the icon.
--
-- Replaced: private.tell, with four more arguments that can be left out; my_settings and
-- set_notice_switch, which now take their switches from private.notice_switches.
--
-- Errors: 22023 no such kind or switch.

create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------------
-- Switches and kinds. Rows, not a constraint, so that jobs adding a kind do not undo each other.
-- ---------------------------------------------------------------------------

create table private.notice_switches (
  switch text primary key check (switch ~ '^[a-z][a-z_]{1,29}$'),
  starts_on boolean not null
);
alter table private.notice_switches enable row level security;
revoke all on table private.notice_switches from public, anon, authenticated;
insert into private.notice_switches (switch, starts_on) values
  ('punches', true), ('rewards', true), ('challenges', true), ('events', true), ('season', false);

create table private.notice_kinds (
  kind text primary key check (kind ~ '^[a-z][a-z_]{1,39}$'),
  -- The switch of 7.3 that stops its push. Null: none does.
  switch text references private.notice_switches (switch),
  -- Android's group. The app makes these five; a phone shows nothing sent to one it does not have.
  channel text not null check (channel in ('cards', 'events', 'xp', 'messages', 'work')),
  -- The sender starts as soon as the transaction commits, not at the next minute.
  urgent boolean not null default false,
  -- After this long it is too late to send.
  lasts interval not null default '6 hours' check (lasts between interval '1 minute' and interval '1 day')
);
alter table private.notice_kinds enable row level security;
revoke all on table private.notice_kinds from public, anon, authenticated;
insert into private.notice_kinds (kind, switch, channel, urgent, lasts) values
  ('punches', 'punches', 'cards', true, '1 hour'),
  ('visit_undone', 'punches', 'cards', true, '1 hour'),
  ('reward_ready', 'rewards', 'cards', true, '6 hours'),
  ('reward_used', 'rewards', 'cards', true, '6 hours'),
  ('reward_ending', 'rewards', 'cards', false, '12 hours'),
  ('challenge', 'challenges', 'xp', false, '6 hours'),
  ('season', 'season', 'xp', false, '12 hours'),
  ('event', 'events', 'events', true, '3 hours'),
  ('community', null, 'events', false, '12 hours'),
  ('review_reply', null, 'events', false, '12 hours'),
  ('organiser', null, 'work', true, '12 hours'),
  ('owner', null, 'work', true, '12 hours'),
  ('team', null, 'work', true, '12 hours');

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_fkey
  foreign key (kind) references private.notice_kinds (kind);

-- What a push says when that is not what the list says: the words of a person, a café, or something
-- nobody else should read on a locked screen. By the first part of the source key. Words that change
-- with the happening are given to private.tell instead.
create table private.push_words (
  key_start text primary key check (key_start <> '' and key_start !~ ':'),
  push_title text check (push_title <> ''),
  push_body text check (push_body <> '')
);
alter table private.push_words enable row level security;
revoke all on table private.push_words from public, anon, authenticated;

-- Switches added after the first five. Null, not empty: an account archived before this comes back.
alter table private.person_settings
  add column more jsonb check (jsonb_typeof(more) = 'object');

create function private.switch_on(p_user_id uuid, p_switch text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select coalesce((s.more ->> p_switch)::boolean, (to_jsonb(s) ->> p_switch)::boolean)
       from private.person_settings s where s.user_id = p_user_id),
    (select w.starts_on from private.notice_switches w where w.switch = p_switch),
    true)
$$;

-- As in 20261223190000_notifications.sql, with the switches there are.
create or replace function public.my_settings()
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
    'area', (select s.home_area from private.person_settings s where s.user_id = v_user),
    'areas', (select coalesce(jsonb_agg(a.area order by a.area), '[]'::jsonb)
                from (select distinct c.area from public.cafes c where c.status = 'live') a),
    'switches', (select jsonb_object_agg(w.switch, private.switch_on(v_user, w.switch))
                   from private.notice_switches w));
end;
$$;

create or replace function public.set_notice_switch(p_switch text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  if p_on is null or not exists (select 1 from private.notice_switches w where w.switch = p_switch) then
    raise exception 'no such switch' using errcode = '22023';
  end if;
  insert into private.person_settings (user_id) values (v_user) on conflict (user_id) do nothing;
  if p_switch in ('punches', 'rewards', 'challenges', 'events', 'season') then
    update private.person_settings s
       set punches = case p_switch when 'punches' then p_on else s.punches end,
           rewards = case p_switch when 'rewards' then p_on else s.rewards end,
           challenges = case p_switch when 'challenges' then p_on else s.challenges end,
           events = case p_switch when 'events' then p_on else s.events end,
           season = case p_switch when 'season' then p_on else s.season end
     where s.user_id = v_user;
  else
    update private.person_settings s
       set more = coalesce(s.more, '{}'::jsonb) || jsonb_build_object(p_switch, p_on)
     where s.user_id = v_user;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- The outbox
-- ---------------------------------------------------------------------------

-- A person's rows go with their account, and every row goes after 3 days. An account that is put back
-- brings its rows with it and none is sent: its phones have no token then. A notification that is gone
-- is seen when the row is claimed.
create table private.push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  -- The row of 7.8 it speaks for. Null for private.push_only.
  notification_id bigint,
  kind text not null,
  title text not null,
  body text not null,
  target jsonb,
  -- The person it is about or from.
  about_id uuid references public.users (id) on delete cascade,
  -- A newer push with the same one takes its place.
  collapse text not null check (octet_length(collapse) <= 64),
  urgent boolean not null,
  -- waiting, sending (a run has it), sent (Expo took it), accepted (Apple or Google took it),
  -- dropped (it should not go; error says why), failed.
  status text not null default 'waiting'
    check (status in ('waiting', 'sending', 'sent', 'accepted', 'dropped', 'failed')),
  error text,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  next_at timestamptz not null default now(),
  ends_at timestamptz not null,
  run uuid,
  run_at timestamptz,
  -- The phone it went to. The token goes once the outcome is known.
  device_id uuid,
  token text,
  ticket text,
  sent_at timestamptz,
  checked_at timestamptz
);
create index push_outbox_waiting_idx on private.push_outbox (urgent desc, id) where status = 'waiting';
create index push_outbox_collapse_idx on private.push_outbox (user_id, collapse) where status = 'waiting';
create index push_outbox_sending_idx on private.push_outbox (run_at) where status = 'sending';
create index push_outbox_ticket_idx on private.push_outbox (ticket) where status = 'sent';
create index push_outbox_created_at_idx on private.push_outbox (created_at);
create index push_outbox_user_id_idx on private.push_outbox (user_id);
create index push_outbox_about_id_idx on private.push_outbox (about_id) where about_id is not null;
comment on table private.push_outbox is
  'Pushes on their way. Written by private.queue_push, claim_pushes, private.settle_push and private.push_job only.';
alter table private.push_outbox enable row level security;
revoke all on table private.push_outbox from public, anon, authenticated;

-- The phone the person is signed in on, if it takes pushes. A phone signed out or replaced has no token.
create function private.push_phone(p_user_id uuid)
returns table (device_id uuid, token text)
language sql
stable
set search_path = ''
as $$
  select d.id, d.push_token
    from public.devices d
   where d.user_id = p_user_id and d.revoked_at is null and d.push_token is not null
   order by d.created_at desc
   limit 1
$$;

-- Why this person gets no push of this kind now, or null.
create function private.push_refusal(p_user_id uuid, p_kind text, p_about uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when not exists (select 1 from private.push_phone(p_user_id)) then 'no phone'
    when not private.is_person(p_user_id) then 'no account'
    when private.is_banned(p_user_id) then 'banned'
    when not private.switch_on(p_user_id, (select k.switch from private.notice_kinds k where k.kind = p_kind))
      then 'switched off'
    when p_about is not null and not private.is_person(p_about) then 'the other has no account'
    when p_about is not null and private.kept_apart(p_user_id, p_about) then 'hidden or blocked'
  end
$$;

-- The number on the app's icon: what is not read of the last 30 days. Chat adds its own here.
create function private.badge_count(p_user_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer from public.notifications n
   where n.user_id = p_user_id and n.read_at is null and n.created_at > now() - interval '30 days'
$$;

-- The same for the app, which sets the number again when something was read.
create function public.my_badge_count()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return private.badge_count(private.require_signed_in());
end;
$$;

-- One line, short enough for a locked screen.
create function private.push_text(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when char_length(t.line) > 140 then rtrim(left(t.line, 137)) || '...' else t.line end
    from (select btrim(regexp_replace(p_text, '\s+', ' ', 'g')) as line) t
$$;

-- Calls the sender once this transaction commits, at most once in it. The address and the key are the
-- vault's project_url and service_role_key, as for erasing files (20261226110000_erase_accounts.sql).
-- Without them, as on a computer, it does nothing. It never stops what it is called from: the job of the next minute
-- sends what is left.
create function private.wake_push_sender()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_now constant text := pg_catalog.pg_current_xact_id()::text;
  v_url text;
  v_key text;
begin
  if current_setting('commotion.push_woken', true) = v_now then
    return true;
  end if;
  select rtrim(max(s.decrypted_secret) filter (where s.name = 'project_url'), '/'),
         max(s.decrypted_secret) filter (where s.name = 'service_role_key')
    into v_url, v_key
    from vault.decrypted_secrets s
   where s.name in ('project_url', 'service_role_key');
  if coalesce(v_url, '') = '' or coalesce(v_key, '') = '' then
    return false;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/send-pushes',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key),
    timeout_milliseconds := 60000);
  perform set_config('commotion.push_woken', v_now, true);
  return true;
exception when others then
  raise warning 'the push sender was not called: % %', sqlstate, sqlerrm;
  return false;
end;
$$;

create function private.queue_push(
  p_user_id uuid, p_kind text, p_title text, p_body text, p_target jsonb, p_collapse text,
  p_about uuid default null, p_notification_id bigint default null, p_at timestamptz default now()
)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_kind private.notice_kinds;
  v_collapse constant text := case when octet_length(p_collapse) > 64 then md5(p_collapse) else p_collapse end;
begin
  select k.* into v_kind from private.notice_kinds k where k.kind = p_kind;
  if not found then
    raise exception 'no such kind of notification' using errcode = '22023';
  end if;
  if current_setting('commotion.tell_nobody', true) is not distinct from 'on'
     or p_at + v_kind.lasts <= now()
     or private.push_refusal(p_user_id, p_kind, p_about) is not null then
    return;
  end if;
  -- One another run holds is on its way: the phone puts the newer in its place.
  update private.push_outbox o set status = 'dropped', error = 'replaced'
   where o.id in (select w.id from private.push_outbox w
                   where w.user_id = p_user_id and w.collapse = v_collapse and w.status = 'waiting'
                     for update skip locked);
  insert into private.push_outbox
    (user_id, notification_id, kind, title, body, target, about_id, collapse, urgent, ends_at)
  values (p_user_id, p_notification_id, p_kind, private.push_text(p_title), private.push_text(p_body),
          p_target, p_about, v_collapse, v_kind.urgent, p_at + v_kind.lasts);
  if v_kind.urgent then
    perform private.wake_push_sender();
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Telling
-- ---------------------------------------------------------------------------

-- As in 20261223190000_notifications.sql, and now it sends. Calls with six or seven arguments stay
-- as they are.
drop function private.tell(uuid, text, text, text, jsonb, text, timestamptz);
create function private.tell(
  p_user_id uuid, p_kind text, p_title text, p_body text, p_target jsonb, p_key text,
  p_at timestamptz default now(), p_push_title text default null, p_push_body text default null,
  p_about uuid default null
)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id bigint;
  v_words private.push_words;
begin
  if p_at is null or p_at <= now() - interval '1 day'
     or current_setting('commotion.tell_nobody', true) is not distinct from 'on'
     or (p_about is not null and private.kept_apart(p_user_id, p_about)) then
    return;
  end if;
  insert into public.notifications (user_id, kind, title, body, target, source_key, created_at)
  select u.id, p_kind, p_title, p_body, p_target, p_key, p_at
    from public.users u
   where u.id = p_user_id
  on conflict (user_id, source_key) do nothing
  returning id into v_id;
  if v_id is null then
    return;
  end if;

  select w.* into v_words from private.push_words w where w.key_start = split_part(p_key, ':', 1);
  begin
    perform private.queue_push(p_user_id, p_kind,
      coalesce(p_push_title, v_words.push_title, p_title),
      coalesce(p_push_body, v_words.push_body, p_body),
      p_target, 'n' || v_id, p_about, v_id, p_at);
  exception when others then
    -- A push never stops a punch, a place or a reward.
    raise warning 'a push was not queued: % %', sqlstate, sqlerrm;
  end;
end;
$$;

-- Everyone in the team, on their own phone in the normal app.
create function private.tell_team(
  p_kind text, p_title text, p_body text, p_target jsonb, p_key text,
  p_push_title text default null, p_push_body text default null
)
returns void
language sql
volatile
set search_path = ''
as $$
  select private.tell(a.user_id, p_kind, p_title, p_body, p_target, p_key,
                      p_push_title => p_push_title, p_push_body => p_push_body)
    from public.admins a
$$;

-- A push without a row in the list, kept up to date under one name: a chat's new messages.
create function private.push_only(
  p_user_id uuid, p_kind text, p_title text, p_body text, p_target jsonb, p_collapse text,
  p_about uuid default null
)
returns void
language sql
volatile
set search_path = ''
as $$
  select private.queue_push(p_user_id, p_kind, p_title, p_body, p_target, p_collapse, p_about)
$$;

-- ---------------------------------------------------------------------------
-- Sending
-- ---------------------------------------------------------------------------

-- What became of one push:
--   sent      Expo took it and gave a ticket
--   accepted  its receipt says that Apple or Google took it
--   retry     it may work later: five times at most, and never once it is too late
--   gone      the phone takes no more pushes: its token goes, unless it has a new one already
--   failed    it will never work
create function private.settle_push(p_id bigint, p_result text, p_ticket text, p_error text)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_push private.push_outbox;
  v_next timestamptz;
begin
  select o.* into v_push from private.push_outbox o where o.id = p_id for update;
  if not found then
    return;
  end if;
  if p_result = 'sent' then
    update private.push_outbox o
       set status = 'sent', ticket = p_ticket, sent_at = now(), checked_at = null, error = null
     where o.id = p_id;
    return;
  elsif p_result = 'accepted' then
    update private.push_outbox o set status = 'accepted', token = null, error = null where o.id = p_id;
    return;
  elsif p_result = 'retry' then
    v_next := now() + case v_push.attempts
      when 1 then interval '15 seconds' when 2 then interval '1 minute' when 3 then interval '5 minutes'
      else interval '15 minutes' end;
    if exists (select 1 from private.push_outbox n
                where n.user_id = v_push.user_id and n.collapse = v_push.collapse and n.id > v_push.id
                  and n.status in ('waiting', 'sending', 'sent', 'accepted')) then
      update private.push_outbox o set status = 'dropped', error = 'replaced', token = null where o.id = p_id;
      return;
    elsif v_push.attempts < 5 and v_next < v_push.ends_at then
      update private.push_outbox o
         set status = 'waiting', next_at = v_next, error = p_error, token = null, ticket = null, run = null
       where o.id = p_id;
      return;
    end if;
  elsif p_result = 'gone' then
    update public.devices d set push_token = null
     where d.id = v_push.device_id and d.push_token = v_push.token;
  end if;
  update private.push_outbox o
     set status = 'failed', error = coalesce(p_error, 'no reason given'), token = null
   where o.id = p_id;
end;
$$;

-- {run, more, pushes: [{id, to, title, body, data: {id, kind, target}, channel, urgent, badge, ttl,
-- collapse}]}. `more`: there may be others waiting. Rows another run is claiming are skipped, and
-- what should not go any more is dropped here.
create function public.claim_pushes(p_limit integer default 100)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_run constant uuid := gen_random_uuid();
  v_limit constant integer := least(greatest(coalesce(p_limit, 100), 1), 100);
  v_ids bigint[];
begin
  select array_agg(d.id) into v_ids
    from (select o.id from private.push_outbox o
           where o.status = 'waiting' and o.next_at <= now()
           order by o.urgent desc, o.id
           limit v_limit
             for update skip locked) d;
  if v_ids is null then
    return jsonb_build_object('run', v_run, 'more', false, 'pushes', '[]'::jsonb);
  end if;

  update private.push_outbox o
     set status = case when c.why is null then 'sending' else 'dropped' end,
         error = c.why,
         attempts = o.attempts + case when c.why is null then 1 else 0 end,
         run = v_run,
         run_at = now(),
         device_id = case when c.why is null then c.device_id end,
         token = case when c.why is null then c.token end
    from (select q.id, p.device_id, p.token,
                 case
                   when q.ends_at <= now() then 'too late'
                   when q.notification_id is not null and n.id is null then 'taken back'
                   when n.read_at is not null then 'read already'
                   else private.push_refusal(q.user_id, q.kind, q.about_id)
                 end as why
            from private.push_outbox q
            left join public.notifications n on n.id = q.notification_id
            left join lateral private.push_phone(q.user_id) p on true
           where q.id = any (v_ids)) c
   where o.id = c.id;

  return jsonb_build_object(
    'run', v_run,
    'more', cardinality(v_ids) = v_limit,
    'pushes', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', o.id, 'to', o.token, 'title', o.title, 'body', o.body,
               'data', jsonb_build_object('id', o.notification_id::text, 'kind', o.kind, 'target', o.target),
               'channel', k.channel, 'urgent', o.urgent, 'badge', private.badge_count(o.user_id),
               'ttl', greatest(ceil(extract(epoch from o.ends_at - now()))::integer, 1),
               'collapse', o.collapse) order by o.urgent desc, o.id), '[]'::jsonb)
        from private.push_outbox o
        join private.notice_kinds k on k.kind = o.kind
       where o.id = any (v_ids) and o.status = 'sending'));
end;
$$;

-- [{id, result, ticket, error}] for the rows this run still holds. How many it settled.
create function public.report_pushes(p_run uuid, p_results jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_count integer := 0;
begin
  for v_row in
    select o.id, x.result, x.ticket, x.error
      from jsonb_to_recordset(p_results) as x(id bigint, result text, ticket text, error text)
      join private.push_outbox o on o.id = x.id
     where o.run = p_run and o.status = 'sending'
     order by o.id
  loop
    perform private.settle_push(v_row.id, v_row.result, v_row.ticket, v_row.error);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- Tickets sent 15 minutes ago or more, whose receipts were not asked for in the last 15 minutes.
create function public.pushes_to_check(p_limit integer default 300)
returns jsonb
language sql
volatile
security definer
set search_path = ''
as $$
  with due as (
    update private.push_outbox o set checked_at = now()
     where o.id in (select s.id from private.push_outbox s
                     where s.status = 'sent' and s.ticket is not null
                       and s.sent_at <= now() - interval '15 minutes'
                       and (s.checked_at is null or s.checked_at <= now() - interval '15 minutes')
                     order by s.id
                     limit least(greatest(coalesce(p_limit, 300), 1), 1000)
                       for update skip locked)
    returning o.ticket
  )
  select coalesce(jsonb_agg(d.ticket), '[]'::jsonb) from due d
$$;

-- [{ticket, result, error}], result accepted, gone, retry or failed. How many it settled.
create function public.check_pushes(p_receipts jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_count integer := 0;
begin
  for v_row in
    select o.id, x.result, x.error
      from jsonb_to_recordset(p_receipts) as x(ticket text, result text, error text)
      join private.push_outbox o on o.ticket = x.ticket
     where o.status = 'sent' and x.result in ('accepted', 'gone', 'retry', 'failed')
     order by o.id
  loop
    perform private.settle_push(v_row.id, v_row.result, null, v_row.error);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- Every minute: what is too late goes, what a run left behind waits again, and the sender is called
-- if there is something for it.
create function private.push_job()
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  delete from private.push_outbox o where o.created_at <= now() - interval '3 days';
  update private.push_outbox o set status = 'dropped', error = 'too late'
   where o.status = 'waiting' and o.ends_at <= now();
  -- Expo keeps a receipt for a day.
  update private.push_outbox o set ticket = null, token = null, error = 'no receipt'
   where o.status = 'sent' and o.ticket is not null and o.sent_at <= now() - interval '1 day';
  -- A run lasts a minute at most, so one from 5 minutes ago is not coming back.
  perform private.settle_push(o.id, 'retry', null, 'the run did not come back')
     from private.push_outbox o
    where o.status = 'sending' and o.run_at <= now() - interval '5 minutes';

  if exists (select 1 from private.push_outbox o where o.status = 'waiting' and o.next_at <= now())
     or exists (select 1 from private.push_outbox o
                 where o.status = 'sent' and o.ticket is not null
                   and o.sent_at <= now() - interval '15 minutes'
                   and (o.checked_at is null or o.checked_at <= now() - interval '15 minutes')) then
    perform private.wake_push_sender();
  end if;

  -- 1,440 runs a day would bury the other jobs in cron's own list.
  if extract(minute from now()) = 7 then
    delete from cron.job_run_details d
     using cron.job j
     where j.jobid = d.jobid and j.jobname = 'commotion-pushes' and d.end_time < now() - interval '1 day';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke all on function private.switch_on(uuid, text) from public, anon, authenticated;
revoke all on function private.push_phone(uuid) from public, anon, authenticated;
revoke all on function private.push_refusal(uuid, text, uuid) from public, anon, authenticated;
revoke all on function private.badge_count(uuid) from public, anon, authenticated;
revoke all on function private.push_text(text) from public, anon, authenticated;
revoke all on function private.wake_push_sender() from public, anon, authenticated;
revoke all on function private.queue_push(uuid, text, text, text, jsonb, text, uuid, bigint, timestamptz)
  from public, anon, authenticated;
revoke all on function private.tell(uuid, text, text, text, jsonb, text, timestamptz, text, text, uuid)
  from public, anon, authenticated;
revoke all on function private.tell_team(text, text, text, jsonb, text, text, text) from public, anon, authenticated;
revoke all on function private.push_only(uuid, text, text, text, jsonb, text, uuid) from public, anon, authenticated;
revoke all on function private.settle_push(bigint, text, text, text) from public, anon, authenticated;
revoke all on function private.push_job() from public, anon, authenticated;

revoke all on function public.my_badge_count() from public, anon, authenticated;
grant execute on function public.my_badge_count() to authenticated, service_role;
revoke all on function public.claim_pushes(integer) from public, anon, authenticated;
revoke all on function public.report_pushes(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.pushes_to_check(integer) from public, anon, authenticated;
revoke all on function public.check_pushes(jsonb) from public, anon, authenticated;
grant execute on function public.claim_pushes(integer) to service_role;
grant execute on function public.report_pushes(uuid, jsonb) to service_role;
grant execute on function public.pushes_to_check(integer) to service_role;
grant execute on function public.check_pushes(jsonb) to service_role;

select cron.schedule('commotion-pushes', '* * * * *', 'select private.push_job()');
