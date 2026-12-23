-- Paid events: the tables. No client reads or writes them.
--
-- New refusals. DETAIL holds the word:
--   CF190  not_approved              the team has not approved this organiser for paid events
--   CF191  too_late                  a first price, less than 24 hours before, with places taken
--   CF192  hold_limit                three holds at this event ended without a proof
--   CF193  stopped                   two "Not received" answers
--   CF194  paused                    the event takes no new paid places right now
--   CF195  no_hold                   no place is held for this person to pay for, or the time ran out
--   CF196  no_proof, received, same  the host's answer does not fit
--   CF197  no_refund                 there is nothing to mark or confirm
--   CF198  too_many_held             this person holds three places they have not paid for

-- The switch of each organiser. The newest row counts, so who and when is always there.
create table private.paid_organiser_changes (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  allowed boolean not null,
  note text not null check (char_length(note) between 1 and 300),
  changed_at timestamptz not null default clock_timestamp(),
  changed_by uuid references public.users (id) on delete set null
);
create index paid_organiser_changes_user_idx on private.paid_organiser_changes (user_id, id desc);

-- A price, a refund rule and where to pay. A change is a new row, so everybody keeps what they were shown.
create table private.event_terms (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  current boolean not null default true,
  rs integer not null check (rs between 100 and 25000),
  refund_rule text not null check (refund_rule in ('none', 'until_48h', 'until_24h', 'until_start')),
  refund_text text not null default '' check (char_length(refund_text) <= 200),
  method text not null check (method in ('jazzcash', 'easypaisa', 'bank')),
  bank text check ((method = 'bank') = (bank is not null)),
  -- Null once they are deleted: 90 days after the event, or 30 after the host deleted their account.
  account_name text,
  account_number text,
  set_by uuid references public.users (id) on delete set null,
  set_at timestamptz not null default clock_timestamp(),
  -- When the host's account went.
  left_at timestamptz
);
create unique index event_terms_one_current on private.event_terms (event_id) where current;
create index event_terms_event_idx on private.event_terms (event_id);
create index event_terms_set_by_idx on private.event_terms (set_by);

-- One row for each time a place was held for a person.
create table private.payments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  -- Null once they deleted their account. The row stays: a payment never leaves the host's list.
  user_id uuid references public.users (id) on delete set null,
  -- Where to pay. The price and the rule are copied, so that they stay when only the account changes.
  terms_id uuid not null references private.event_terms (id) on delete cascade,
  rs integer not null,
  refund_rule text not null,
  refund_text text not null,
  -- tap: they tapped Going. early: the yes came before they could pay. waitlist: a place came free.
  hold text not null check (hold in ('tap', 'walk_in', 'early', 'waitlist')),
  held_at timestamptz not null default clock_timestamp(),
  until timestamptz,
  -- An upload that began in time gets up to two minutes more, once for each proof.
  extended boolean not null default false,
  state text not null default 'holding'
    check (state in ('holding', 'sent', 'again', 'received', 'not_received', 'lapsed', 'released')),
  place text not null default 'held' check (place in ('held', 'going', 'gone')),
  -- free: the event has no price any more, and the person is going.
  ended text check (ended in ('cancelled', 'event_cancelled', 'removed', 'not_received', 'lapsed', 'walked_in', 'free')),
  ended_at timestamptz,
  -- The time or the café changed since the place was held.
  changed boolean not null default false,
  proof text,
  proof_at timestamptz,
  old_proof text,
  -- Where the picture that is being sent will be.
  next_proof text,
  refund text check (refund in ('owed', 'not_owed', 'marked', 'confirmed', 'reported')),
  refund_why text check (refund_why in ('rule', 'event_cancelled', 'event_changed', 'no_place')),
  refund_marked_at timestamptz,
  left_at timestamptz,
  constraint payments_ended check ((place = 'gone') = (ended is not null) and (ended is null) = (ended_at is null)),
  constraint payments_until check ((until is not null) = (state in ('holding', 'again')))
);
create unique index payments_one_open on private.payments (event_id, user_id) where place <> 'gone';
create index payments_event_idx on private.payments (event_id, held_at desc);
create index payments_user_idx on private.payments (user_id, held_at desc);
create index payments_terms_idx on private.payments (terms_id);

-- What the host said. Every answer stays, also one they changed.
create table private.payment_answers (
  id bigint generated always as identity primary key,
  payment_id uuid not null references private.payments (id) on delete cascade,
  received boolean not null,
  reason text check (reason in ('nothing_arrived', 'wrong_amount', 'cannot_read', 'other_account', 'other')),
  note text not null default '' check (char_length(note) <= 200),
  answered_at timestamptz not null default clock_timestamp(),
  answered_by uuid references public.users (id) on delete set null,
  constraint payment_answers_reason check (received = (reason is null))
);
create index payment_answers_payment_idx on private.payment_answers (payment_id, id);
create index payment_answers_by_idx on private.payment_answers (answered_by);

-- Each time somebody taking a place was shown the host's account.
create table private.payment_detail_reads (
  id bigint generated always as identity primary key,
  payment_id uuid not null references private.payments (id) on delete cascade,
  terms_id uuid not null references private.event_terms (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  read_at timestamptz not null default clock_timestamp()
);
create index payment_detail_reads_payment_idx on private.payment_detail_reads (payment_id);
create index payment_detail_reads_user_idx on private.payment_detail_reads (user_id);
create index payment_detail_reads_terms_idx on private.payment_detail_reads (terms_id);

-- "Not received" answers from before a lift do not count any more.
create table private.paid_stop_lifts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  note text not null check (char_length(note) between 1 and 300),
  lifted_at timestamptz not null default clock_timestamp(),
  lifted_by uuid references public.users (id) on delete set null
);
create index paid_stop_lifts_user_idx on private.paid_stop_lifts (user_id, lifted_at desc);

do $$
declare
  t text;
begin
  foreach t in array array['paid_organiser_changes', 'event_terms', 'payments', 'payment_answers',
                           'payment_detail_reads', 'paid_stop_lifts'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on table private.%I from public, anon, authenticated', t);
  end loop;
end;
$$;

-- Notices. A locked screen says nothing of a payment, a price, a name or a number.
insert into private.notice_kinds (kind, switch, channel, urgent, lasts)
values ('payment', null, 'events', true, '12 hours');
insert into private.push_words (key_start, push_title, push_body) values
  ('pay_hold', 'About your place at an event', 'Open the app to read it.'),
  ('pay_lapsed', 'About your place at an event', 'Open the app to read it.'),
  ('pay_answer', 'About your place at an event', 'Open the app to read it.'),
  ('pay_refund', 'About your place at an event', 'Open the app to read it.'),
  ('pay_changed', 'About your place at an event', 'Open the app to read it.'),
  ('pay_proof', 'Something is waiting for your answer', 'Open the app to read it.'),
  ('pay_wait', 'Something is waiting for your answer', 'Open the app to read it.'),
  ('pay_refunds', 'About one of your events', 'Open the app to read it.'),
  ('pay_details', 'About one of your events', 'Open the app to read it.');

-- One more kind of report, beside the ones that are there by now.
do $$
declare
  v_was text;
begin
  select pg_get_expr(c.conbin, c.conrelid) into strict v_was from pg_constraint c
   where c.conrelid = 'private.people_reports'::regclass and c.conname = 'people_reports_kind_check';
  alter table private.people_reports drop constraint people_reports_kind_check;
  execute format('alter table private.people_reports add constraint people_reports_kind_check check (kind = ''payment'' or %s)', v_was);
end;
$$;

-- Only the edge function payment-proof writes to it, with the service role: there is no policy to add, change
-- or delete a file. Who reads one is in 20270105150000.
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'no storage here: the bucket for payment proofs is left out';
    return;
  end if;
  execute $sql$
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('payment-proofs', 'payment-proofs', false, 5 * 1024 * 1024, array['image/jpeg'])
    on conflict (id) do update
      set public = excluded.public, file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types
  $sql$;
end;
$$;
