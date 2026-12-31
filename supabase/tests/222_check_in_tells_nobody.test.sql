-- Somebody checks in and says "Not now" (docs/contracts/check-in.md): nobody else can tell, from any answer. Every function
-- and every table that the app's roles may use is taken from the catalogue and asked before and after, as everybody the
-- person may know. A new function is asked by itself when its arguments have a value in pg_temp.given(); when they have
-- not, this test fails until they get one, or until the function is left out below with a reason.
-- The world is that of the store review (supabase/review/load.sql, copied beside the tests as for 178). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

\ir who_can_tell.inc

-- ---------------------------------------------------------------------------
-- Nothing is forgotten
-- ---------------------------------------------------------------------------
select is((select string_agg(distinct c.name || ': ' || c.missing, E'\n') from pg_temp.calls() c where c.missing is not null and not exists (select 1 from left_out l where l.name = c.name)),
  null, 'every function people may call can be asked: a new argument needs a value in pg_temp.given(), or the function a reason in left_out');
select pg_temp.look('before');
select pg_temp.look('again');
select is(pg_temp.told('before', 'again'), null, 'the same question gets the same answer when nothing happened');
select is((select string_agg(x.name || ': ' || x.answer, E'\n' order by x.name)
             from (select a.name, (array_agg(a.answer order by a.answer like 'refused 42501%', a.answer))[1] as answer from answers a where a.at = 'before' group by 1 having bool_and(a.answer like 'refused %')) x
            where not exists (select 1 from only_refused o where o.name = x.name)),
  null, 'every function answers somebody here, or has a reason in only_refused');
select is((select string_agg(o.name, ', ') from (select name from left_out union all select name from only_refused) o where not exists (select 1 from pg_temp.calls() c where c.name = o.name)),
  null, 'and no reason is left for a function that is gone');
-- What there is to notice: without these the rest would prove nothing.
select results_eq($$ select c.name, c.visits_30_days, c.check_ins_last_hour from public.explore_cafes(p_ids => array[pg_temp.id('cafe/2'), pg_temp.id('cafe/5')]) c order by 1 $$,
  $$ values ('Ferrow', null::integer, 0), ('Juniper', 12, 10) $$, 'one more visit would show at both cafés, if a visit of today counted');
select diag((select count(*) || ' questions, ' || count(distinct a.name) || ' functions and tables' from answers a where a.at = 'before'));

-- ---------------------------------------------------------------------------
-- She is there
-- ---------------------------------------------------------------------------
create temporary table was as select pg_temp.tables() as tables;
select pg_temp.act_as(pg_temp.her());
select is(public.check_in(pg_temp.id('cafe/5'), pg_temp.id('test/check-in')) ->> 'on', 'true', 'she checks in at a quiet café, and has not answered yet');
select pg_temp.act_as(null);
select pg_temp.look('there');
select is(pg_temp.told('before', 'there'), null, 'nobody can tell');
select pg_temp.act_as(pg_temp.her());
select is(public.check_in(pg_temp.id('cafe/2'), pg_temp.id('test/check-in/2')) ->> 'on', 'true', 'she goes on to Juniper, where her event is tonight');
select is(public.share_check_in(pg_temp.id('test/check-in/2'), false, 1) ->> 'share', 'false', 'and says "Not now"');
select pg_temp.act_as(null);
select pg_temp.look('not now');
select is(pg_temp.told('before', 'not now'), null, 'nobody can tell');
select is((select string_agg(n.key, ', ' order by n.key) from was w, jsonb_each(pg_temp.tables()) n where n.value is distinct from w.tables -> n.key),
  'private.cafe_day_visits, private.cafe_visit_months, private.check_ins', 'it is written down in three tables that nobody reads: no notice, no push and no live message');
select matches((select a.answer from answers a where a.at = 'not now' and a.who = 'a friend' and a.name = 'person_page' and a.variant = 11), '"visits": \d+', 'her page was among them, with its numbers');
select pg_temp.act_as(pg_temp.her());
select is(public.leave_cafe(), null, 'she leaves');
select pg_temp.act_as(null);
select pg_temp.look('left');
select is(pg_temp.told('before', 'left'), null, 'nobody can tell that either');
select pg_temp.act_as(pg_temp.her());
select is(public.check_in(pg_temp.id('cafe/2'), pg_temp.id('test/check-in/3')) ->> 'on', 'true', 'and is back');
select is(public.share_check_in(pg_temp.id('test/check-in/3'), false, 1) ->> 'share', 'false', 'with "Not now" again');

-- ---------------------------------------------------------------------------
-- She writes a review while she is there
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.her());
select isnt(public.post_review(pg_temp.id('cafe/2'), 4, p_text => 'Good beans') ->> 'id', null, 'she writes a review');
select is((select r.checked_in from public.reviews r where r.user_id = pg_temp.her() and r.cafe_id = pg_temp.id('cafe/2')), true, 'which rests on the check-in');
select pg_temp.act_as(null);
select pg_temp.look('review');
select is((select string_agg(distinct c.name || c.path, ', ') from pg_temp.changes('not now', 'review') c
            where c.name not in ('cafe_reviews', 'review_to_report', 'report_review', 'hide_review_author', 'owner_review', 'owner_reply_review', 'owner_delete_reply', 'owner_report_review',
                                 'team_remove_review', 'table reviews')),
  'community_more.meets_at.rating, community_more.meets_at.reviews, ranked_cafes.cafes.rating, ranked_cafes.cafes.reviews, table cafe_scores.rating, table cafe_scores.reviews, table cafe_scores.score',
  'the review can be read, and answered or reported; and the café''s score follows from it. Nothing else');
select is(pg_temp.hours('not now', 'review'), null, 'with the day alone, wherever a time is told');

-- ---------------------------------------------------------------------------
-- That this test would see it
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.her());
select is(public.share_check_in(pg_temp.id('test/check-in/3'), true, 2) ->> 'share', 'true', 'she changes her mind');
select pg_temp.act_as(null);
select pg_temp.look('yes');
select is((select string_agg(distinct c.who || ', ' || c.name, E'\n') from pg_temp.changes('review', 'yes') c), 'a friend, friends_at_cafes', 'now her friend is told, and nobody else');
-- As it was before the review of this work: the hour in a review. And her visits as ones of last week, which count.
create or replace function private.day_only(p_at timestamptz) returns timestamptz language sql stable set search_path = '' as $$ select p_at $$;
-- Both of hers at Juniper: the second there on one day is no second visit.
update private.check_ins k set created_at = k.created_at - interval '8 days', ends_at = k.ends_at - interval '8 days', left_at = k.left_at - interval '8 days' where k.user_id = pg_temp.her();
select pg_temp.look('it would show');
select matches(pg_temp.hours('review', 'it would show'), 'cafe_reviews.reviews.created_at', 'an hour in a review would fail this test');
select ok(exists (select 1 from pg_temp.changes('review', 'it would show') c where c.who = 'signed out' and c.name = 'explore_map' and c.value = '13'), 'and so would a visit that counts at once');
select ok(exists (select 1 from pg_temp.changes('review', 'it would show') c where c.who = 'a friend' and c.name = 'person_page'), 'also on her page');

-- ---------------------------------------------------------------------------
-- A barista scans her
-- ---------------------------------------------------------------------------
select public.staff_record_visit('tells-1', (select g.v from pg_temp.given() g where g.name = 'p_payload'), 2);
select is((select count(*) from public.visits v where v.user_id = pg_temp.her() and v.cafe_id = pg_temp.id('cafe/1') and v.created_at = now()), 1::bigint, 'two drinks at Grove, with punches and XP');
select pg_temp.look('scanned');
-- What is asked with the counter's own secret (staff_...) is the café too, whoever holds the phone.
select is((select string_agg(distinct format('%s, %s%s: %s', c.who, c.name, c.path, c.value), E'\n') from pg_temp.changes('it would show', 'scanned') c
            where c.who not in ('works there', 'owns the café', 'the team') and c.name not like 'staff\_%'),
  null, 'nobody can tell but the café and the team');
select ok(exists (select 1 from pg_temp.changes('it would show', 'scanned') c where c.who = 'owns the café'), 'who do see it');

select * from finish();
rollback;
