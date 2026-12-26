-- One-time cards are out for good (the owner's decision of 26 Dec 2026). Nobody switches one on, uses one
-- or prints one any more. This takes away everything of 20270103100000 to 20270103130000:
--
--   the counter    staff_card, staff_switch_on_card, staff_switch_off_card, staff_cards
--   the customer   use_card
--   the team       team_make_cards, team_card_batches, team_withdraw_cards
--   the tables     private.card_tries, private.one_time_cards, private.card_batches
--   the flag       card_customer
--   the visit      method 'card'
--
-- No later migration changed or calls any of these, so nothing else is written again here. The two rules at the
-- end refuse to be added while a visit by card or its flag is left, so none is lost without a word.
--
-- private.card_invites is not of these cards: it holds the invites of a customer added by phone number
-- (20261213160000), and stays.

drop function public.use_card(text);
drop function public.staff_card(text, text);
drop function public.staff_switch_on_card(text, text, integer);
drop function public.staff_switch_off_card(text, uuid);
drop function public.staff_cards(text);
drop function public.team_make_cards(uuid, integer);
drop function public.team_card_batches(uuid);
drop function public.team_withdraw_cards(uuid);

drop function private.card_batch_item(private.card_batches);
drop function private.one_time_card_item(private.one_time_cards);
drop function private.one_time_card_state(private.one_time_cards);
drop function private.one_time_card_code(text);
-- Only the cards asked when a café's day ends.
drop function private.cafe_day_end(jsonb, timestamptz);

drop table private.card_tries;
drop table private.one_time_cards;
drop table private.card_batches;

drop index public.flags_card_customer_open_idx;
alter table public.flags
  drop constraint flags_kind_check,
  add constraint flags_kind_check check (kind in ('large_order', 'late_scans', 'organiser_staff', 'review_burst',
    'same_customer', 'share_kept', 'share_receiver', 'share_ring'));

alter table public.visits
  drop constraint visits_method_check,
  add constraint visits_method_check check (method in ('pass', 'phone'));
comment on column public.visits.method is
  'pass: the customer''s check-in pass was scanned. phone: staff added them by number at the counter.';
