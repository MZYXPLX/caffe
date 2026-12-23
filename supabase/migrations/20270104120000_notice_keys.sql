-- What a person can read of their own notices: what the app shows, not the key the server finds a notice by.
--
-- public.notifications.source_key keeps a notice from being made twice. Some keys hold ids: the answer of a
-- café to an event (cafe_answer:...) and a request that lapsed (lapsed:...) hold the café's, so an organiser
-- who is not verified could read there which café it is, while the notice only says "The café"
-- (docs/contracts/events-access.md). A walk-in's key (walk_in:...) let them test who walked in, also where
-- the notice says "Someone".
--
-- The rows stay as they were: the policy still gives a person their own, for 30 days. A new column is not
-- readable by the app until it is granted here in the same way.

revoke select on table public.notifications from authenticated;
grant select (id, user_id, kind, title, body, target, created_at, read_at) on table public.notifications to authenticated;
