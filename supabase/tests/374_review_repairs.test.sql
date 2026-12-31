-- Replies, reports and old ids of reviews (20270220140000). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('37400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.short(r text) returns text language sql immutable as $$ select case when r like '{%' then 'ok' else coalesce(r, 'null') end $$;
create function pg_temp.review(n integer, p_cafe integer default 1, p_text text default 'Good beans') returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, format('select public.post_review(%L, 2, p_text => %L)', pg_temp.uid(200 + p_cafe), p_text)))
$$;
create function pg_temp.r(n integer, p_cafe integer default 1) returns uuid language sql as $$
  select r.id from public.reviews r where r.user_id = pg_temp.uid(n) and r.cafe_id = pg_temp.uid(200 + p_cafe)
$$;
create function pg_temp.del(n integer, p_cafe integer default 1) returns text language sql as $$
  select pg_temp.act(n, format('select public.delete_my_review(%L)', pg_temp.uid(200 + p_cafe)))
$$;
create function pg_temp.reply(p_review uuid, p_text text default 'Sorry to hear that') returns text language sql as $$
  select pg_temp.short(pg_temp.act(20, format('select public.owner_reply_review(%L, %L)', p_review, p_text)))
$$;
create function pg_temp.unreply(p_review uuid) returns text language sql as $$ select pg_temp.act(20, format('select public.owner_delete_reply(%L)', p_review)) $$;
create function pg_temp.pushes(n integer) returns text language sql as $$
  select (select count(*) from private.push_outbox o where o.user_id = pg_temp.uid(n) and o.title like '%replied to your review') || ' pushed, '
      || (select count(*) from public.notifications x where x.user_id = pg_temp.uid(n) and x.kind = 'review_reply') || ' in the list'
$$;
create function pg_temp.names(n integer, p_cafe integer default 1) returns text language sql as $$
  select coalesce(string_agg(r ->> 'name', ', ' order by r ->> 'name'), 'none')
    from jsonb_array_elements(pg_temp.act(n, format('select public.cafe_reviews(%L)', pg_temp.uid(200 + p_cafe)))::jsonb -> 'reviews') r
$$;

-- Cafés 1 and 2 of person 20. 1 to 9 were there. 21 is on the team.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300374' || lpad(n::text, 4, '0') from generate_series(1, 21) n;
update public.users set display_name = 'Guest' || right(id::text, 2)::integer where id::text like '37400000%';
insert into public.admins (user_id) values (pg_temp.uid(21));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(100), 'Reply Brand', 8, 'A free drink');
insert into public.cafes (id, has_card, brand_id, name, location, area, city, address, status)
select pg_temp.uid(200 + n), true, pg_temp.uid(100), 'Reply Café ' || n, extensions.st_point(41, 41 + n * 0.01, 4326)::extensions.geography, 'Reply Town', 'Replyville', 'Shop ' || n, 'live' from generate_series(1, 2) n;
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role) select pg_temp.uid(300 + n), pg_temp.uid(200 + n), pg_temp.uid(20), 'Owner', 'owner' from generate_series(1, 2) n;
insert into public.visits (user_id, cafe_id, staff_id, drinks, code_window, created_at)
select pg_temp.uid(n), pg_temp.uid(200 + c), pg_temp.uid(300 + c), 1, n * 10 + c, now() - interval '1 hour' from generate_series(1, 9) n, generate_series(1, 2) c;
insert into public.review_terms_acceptances (user_id, version) select pg_temp.uid(n), private.review_terms_version() from generate_series(1, 9) n;
-- Every person has a phone that takes pushes.
insert into public.devices (user_id, platform, push_token) select pg_temp.uid(n), 'android', 'ExponentPushToken[374-' || n || ']' from generate_series(1, 9) n;

-- One push a day for a reply, however often it is taken back.
select is(pg_temp.review(1), 'ok', 'a review');
select is(pg_temp.reply(pg_temp.r(1)), 'ok', 'the café answers');
select is(pg_temp.pushes(1), '1 pushed, 1 in the list', 'its writer is told');
select is(string_agg(pg_temp.unreply(pg_temp.r(1)) || pg_temp.reply(pg_temp.r(1), 'Answer ' || n), ',' order by n), 'ok,ok,ok,ok,ok', 'taken back and written again five times') from generate_series(1, 5) n;
select is(pg_temp.pushes(1), '1 pushed, 1 in the list', 'no more pushes, and the last answer is in the list');
select is((select x.body like 'Answer 5%' from public.notifications x where x.user_id = pg_temp.uid(1) and x.kind = 'review_reply'), true, 'with its words');
select is(pg_temp.del(1) || pg_temp.review(1) || pg_temp.reply(pg_temp.r(1)), 'okok', 'the review is written again, and answered again');
select is(pg_temp.pushes(1), '1 pushed, 1 in the list', 'which is still the same day');
select is(pg_temp.review(1, 2) || pg_temp.reply(pg_temp.r(1, 2)), 'okok', 'another café answers');
select is(pg_temp.pushes(1), '2 pushed, 2 in the list', 'that is another reply');
update private.chat_counts set since = since - interval '1 day' where user_id = pg_temp.uid(1);
select is(pg_temp.unreply(pg_temp.r(1)) || pg_temp.reply(pg_temp.r(1)), 'ok', 'a day later');
select is(pg_temp.pushes(1), '3 pushed, 2 in the list', 'one push again');

-- The reports stay with who wrote the review.
create function pg_temp.report(n integer, p_review uuid, p_reason text default null) returns text language sql as $$
  select pg_temp.short(pg_temp.act(n, format('select public.report_review(%L, %L, ''Please look'')', p_review, coalesce(p_reason, (private.report_reasons('customer'))[1]))))
$$;
create function pg_temp.team() returns text language sql as $$
  select coalesce((select string_agg(concat_ws(' ', g ->> 'writer', g ->> 'body', jsonb_array_length(g -> 'reports'), 'by', (g ->> 'answer_by')::timestamptz - now()), '; ' order by g ->> 'writer')
    from jsonb_array_elements(pg_temp.act(21, 'select public.team_review_reports()')::jsonb -> 'open') g), 'nothing')
$$;
delete from public.review_reports;
select is(pg_temp.review(5, p_text => 'Mean words'), 'ok', 'somebody writes');
select is(pg_temp.report(2, pg_temp.r(5)) || pg_temp.report(3, pg_temp.r(5)), 'okok', 'two people report it');
select is(pg_temp.short(pg_temp.act(20, format('select public.owner_report_review(%L, %L)', pg_temp.r(5), (private.report_reasons('cafe'))[1]))), 'ok', 'and the café');
update public.review_reports set created_at = created_at - interval '1 day', answer_by = answer_by - interval '1 day';
select is(pg_temp.team(), 'Guest5 Mean words 3 by 2 days', 'the team has them');
create temporary table old_ids as select 'deleted' as what, pg_temp.r(5) as id;
select is(pg_temp.del(5), '', 'the writer deletes it');
select is(pg_temp.team(), 'nothing', 'nothing is left to look at');
select is(pg_temp.names(2), 'Guest1', 'for nobody');
select is(pg_temp.review(5, p_text => 'Mean words again'), 'ok', 'and writes it again');
select is(pg_temp.team(), 'Guest5 Mean words again 3 by 2 days', 'the reports are there again, to be answered by the same time');
select is(pg_temp.names(2) || ' / ' || pg_temp.names(3), 'Guest1 / Guest1', 'who reported it does not find it');
select is(pg_temp.names(4), 'Guest1, Guest5', 'everybody else does');
select is((select count(*)::integer from private.held_reports), 0, 'nothing is held any more');
select is((select count(*)::integer from private.chat_counts c where c.user_id = pg_temp.uid(5) and c.what = 'review_reports_day'), 0, 'they are not the writer''s own reports of the day');
-- What the team kept stays answered.
select is(pg_temp.act(21, 'select public.team_dismiss_reports(array(select x.id from public.review_reports x))'), '3', 'the team keeps it');
select is(pg_temp.del(5) || pg_temp.review(5), 'ok', 'deleted and written once more');
select is(pg_temp.team(), 'nothing', 'nothing is open');
select is((select string_agg(x.status, ' ') from public.review_reports x where x.review_id = pg_temp.r(5)), 'dismissed dismissed dismissed', 'the answers are there');
-- Not written again: a year.
select is(pg_temp.report(4, pg_temp.r(5)) || pg_temp.del(5), 'ok', 'reported once more, and deleted');
update private.held_reports set held_at = now() - interval '364 days';
select private.forget_old_reports();
select is((select count(*)::integer from private.held_reports), 4, 'held');
update private.held_reports set held_at = now() - interval '366 days';
select private.forget_old_reports();
select is((select count(*)::integer from private.held_reports), 0, 'and gone after a year');

-- Ten changes a day of one review. To delete it is never refused.
select is(string_agg(pg_temp.review(6, p_text => 'Text ' || n), ' ' order by n), 'ok ok ok ok ok ok ok ok ok ok CF122 day', 'ten, and no more') from generate_series(1, 11) n;
select is((select r.body from public.reviews r where r.id = pg_temp.r(6)), 'Text 10', 'the tenth stays');
select is(pg_temp.review(6, 2), 'ok', 'another café is another review');
select is(pg_temp.del(6), '', 'it can be deleted');
select is(pg_temp.review(6), 'CF122 day', 'that is no way round the limit');
update private.chat_counts set since = since - interval '1 day' where user_id = pg_temp.uid(6);
select is(pg_temp.review(6), 'ok', 'the next day it goes on');

-- The counters are not kept: they say who wrote about which café.
select cmp_ok((select count(*)::integer from private.chat_counts c where c.what like 'review\_day:%' or c.what like 'reply\_push:%'), '>', 0, 'counters of the day');
select private.forget_old_reports();
select isnt((select count(*)::integer from private.chat_counts c where c.what like 'review\_day:%'), 0, 'stay for that day');
update private.chat_counts set since = now() - interval '49 hours';
select private.forget_old_reports();
select is((select count(*)::integer from private.chat_counts c where c.what like 'review\_day:%' or c.what like 'reply\_push:%'), 0, 'and go two days later');

-- An old id: a block, a review the team took away and one that was deleted answer the same.
select is(pg_temp.review(7) || pg_temp.review(8) || pg_temp.review(9), 'okokok', 'three reviews');
insert into old_ids values ('blocked me', pg_temp.r(7)), ('hidden by the team', pg_temp.r(8)), ('blocked by me', pg_temp.r(9)), ('never', pg_temp.uid(999));
select is(pg_temp.act(7, format('select public.block_person(%L)', pg_temp.uid(4))) || pg_temp.act(4, format('select public.block_person(%L)', pg_temp.uid(9))), '', 'a block each way');
select is(pg_temp.short(pg_temp.act(21, format('select public.team_remove_review(%L)', pg_temp.r(8)))), 'ok', 'the team takes one away');
select is(string_agg(distinct concat_ws(' | ', pg_temp.short(pg_temp.act(4, format('select public.review_to_report(%L)', o.id))), pg_temp.report(4, o.id),
    pg_temp.act(4, format('select public.hide_review_author(%L)', o.id))), ' and '), 'null | P0002 | P0002', 'one answer for all of them') from old_ids o;
select is(pg_temp.act(4, 'select jsonb_array_length(public.my_blocked_people() -> ''hidden'')'), '0', 'and no name comes from it');
select is(pg_temp.report(5, pg_temp.r(7)), 'ok', 'for somebody else the review is there');

select is((select string_agg(r, ', ') from unnest(array['anon', 'authenticated']) r where has_table_privilege(r, 'private.held_reports', 'select')
            or has_function_privilege(r, 'private.count_in(uuid, text, interval)', 'execute')), null, 'the app reads and calls none of it');
select * from finish();
rollback;
