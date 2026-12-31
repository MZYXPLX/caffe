-- Reviews, their replies and their reports (docs/contracts/people.md, pushes.md).
--
--   private.count_in        counts, as private.chat_limit does, without refusing
--   private.held_reports    the reports on a review that its writer deleted. They are back on the next review the same person
--                           writes of the same café, and go a year after the deletion if there is none.
--
-- Replaced, with only these additions:
--   private.tell_reply          a customer gets one push a day for the replies of one café (from
--                               20261223190000_notifications.sql). The notice in the list always comes.
--   public.delete_my_review     holds the reports (from 20261222210000_reviews_ranking.sql)
--   public.post_review          puts them back, and takes 10 writes a day of one review (from
--                               20270123110000_check_in_reviews.sql): CF122 `day`
--   private.other_review        a review of somebody with a block between them is not there, as for review_to_report (from
--                               20261222210000_reviews_ranking.sql). It serves report_review and hide_review_author.
--   private.forget_old_reports  what is held for a year, and the counters of this file and the next after two days (from
--                               20270217100000_taken_off_is_erased.sql)

-- How often this came in p_in, with this one.
create function private.count_in(p_user uuid, p_what text, p_in interval)
returns integer
language sql
volatile
set search_path = ''
as $$
  insert into private.chat_counts as c (user_id, what) values (p_user, p_what)
  on conflict (user_id, what) do update
    set n = case when c.since + p_in <= now() then 1 else c.n + 1 end,
        since = case when c.since + p_in <= now() then now() else c.since end
  returning c.n
$$;
revoke all on function private.count_in(uuid, text, interval) from public, anon, authenticated;

create or replace function private.tell_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_writer uuid;
  v_cafe uuid;
  v_name text;
  v_first boolean;
begin
  if tg_op = 'DELETE' then
    delete from public.notifications n where n.source_key = 'reply:' || old.review_id;
  elsif tg_op = 'UPDATE' then
    update public.notifications n set body = new.body where n.source_key = 'reply:' || new.review_id;
  else
    select r.user_id, c.id, c.name into v_writer, v_cafe, v_name
      from public.reviews r join public.cafes c on c.id = r.cafe_id
     where r.id = new.review_id and r.removed_at is null;
    if found then
      -- By the café, because a review that is written again is a new one. Nothing is told when an account is put back.
      v_first := current_setting('commotion.tell_nobody', true) is not distinct from 'on'
        or private.count_in(v_writer, 'reply_push:' || v_cafe, interval '24 hours') = 1;
      perform private.tell(v_writer, 'review_reply', v_name || ' replied to your review', new.body,
        jsonb_build_object('screen', 'reviews', 'cafeId', v_cafe), 'reply:' || new.review_id, new.created_at,
        p_push_title => case when not v_first then '' end);
    end if;
  end if;
  return null;
end;
$$;

create table private.held_reports (
  id uuid primary key,
  -- Whose review it was, and of which café.
  user_id uuid not null references public.users (id) on delete cascade,
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  reporter_id uuid references public.users (id) on delete set null,
  source text not null,
  reason text not null,
  note text not null,
  status text not null,
  created_at timestamptz not null,
  answer_by timestamptz not null,
  resolved_at timestamptz,
  resolved_by uuid references public.users (id) on delete set null,
  held_at timestamptz not null default now()
);
create index held_reports_review_idx on private.held_reports (user_id, cafe_id);
create index held_reports_reporter_idx on private.held_reports (reporter_id);
alter table private.held_reports enable row level security;
revoke all on table private.held_reports from public, anon, authenticated;

create or replace function public.delete_my_review(p_cafe_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_review uuid;
begin
  select r.id into v_review from public.reviews r
   where r.cafe_id = p_cafe_id and r.user_id = v_user and r.removed_at is null for update;
  if not found then
    if exists (select 1 from public.reviews r where r.cafe_id = p_cafe_id and r.user_id = v_user) then
      raise exception 'the Commotion team removed your review of this café' using errcode = 'CF023';
    end if;
    raise exception 'no such review' using errcode = 'P0002';
  end if;
  insert into private.held_reports (id, user_id, cafe_id, reporter_id, source, reason, note, status, created_at, answer_by,
                                    resolved_at, resolved_by)
  select x.id, v_user, p_cafe_id, x.reporter_id, x.source, x.reason, x.note, x.status, x.created_at, x.answer_by,
         x.resolved_at, x.resolved_by
    from public.review_reports x where x.review_id = v_review;
  delete from public.reviews r where r.id = v_review;
end;
$$;

create or replace function public.post_review(
  p_cafe_id uuid,
  p_stars integer,
  p_coffee integer default null,
  p_atmosphere integer default null,
  p_service integer default null,
  p_tags text[] default '{}',
  p_text text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_tags text[] := coalesce(p_tags, '{}');
  v_text text := btrim(coalesce(p_text, ''), E' \t\r\n');
  v_access text;
  v_visit record;
  v_review public.reviews;
  v_edited boolean;
  v_recent integer;
  v_quiet text := coalesce(current_setting('commotion.tell_nobody', true), '');
begin
  if not exists (select 1 from public.cafes c where c.id = p_cafe_id and c.status = 'live') then
    raise exception 'no such café' using errcode = 'P0002';
  end if;

  v_access := private.review_access(v_user, p_cafe_id) ->> 'kind';
  if v_access = 'staff' then
    raise exception 'staff cannot review their own café' using errcode = 'CF022';
  elsif v_access = 'removed' then
    raise exception 'the Commotion team removed your review of this café' using errcode = 'CF023';
  elsif v_access <> 'open' then
    raise exception 'a review needs a visit in the last 30 days' using errcode = 'CF021';
  end if;

  if p_stars is null or p_stars not between 1 and 5 or p_coffee not between 1 and 5
     or p_atmosphere not between 1 and 5 or p_service not between 1 and 5 then
    raise exception 'stars go from 1 to 5' using errcode = '22023';
  end if;
  if cardinality(v_tags) > 3 or not (v_tags <@ private.review_tags())
     or (select count(distinct t) from unnest(v_tags) t) <> cardinality(v_tags) then
    raise exception 'up to 3 different tags from the list' using errcode = '22023';
  end if;
  if char_length(v_text) > 600 then
    raise exception 'a review has at most 600 characters' using errcode = '22023';
  end if;
  if private.review_terms_to_accept(v_user) is not null then
    raise exception 'accept the review terms first' using errcode = 'CF025';
  end if;
  -- New stars on a text that was saved before do not look at the text again.
  if not exists (select 1 from public.reviews r
                  where r.cafe_id = p_cafe_id and r.user_id = v_user and r.body = v_text) then
    perform private.check_words(v_text);
  end if;

  select o.visit_id, o.checked_in,
         case when o.checked_in then private.day_only(o.visited_at) else o.visited_at end as visited_at
    into v_visit from private.review_rests_on(v_user, p_cafe_id) o;
  v_edited := exists (select 1 from public.reviews r where r.cafe_id = p_cafe_id and r.user_id = v_user);

  perform private.chat_limit(v_user, 'review_day:' || p_cafe_id, 10, interval '24 hours', 'day');
  insert into public.reviews as r (cafe_id, user_id, visit_id, visited_at, checked_in, stars, coffee,
                                   atmosphere, service, tags, body)
  values (p_cafe_id, v_user, v_visit.visit_id, v_visit.visited_at, v_visit.checked_in, p_stars, p_coffee,
          p_atmosphere, p_service, v_tags, v_text)
  on conflict (cafe_id, user_id) do update
    set visit_id = excluded.visit_id, visited_at = excluded.visited_at,
        checked_in = excluded.checked_in, stars = excluded.stars,
        coffee = excluded.coffee, atmosphere = excluded.atmosphere, service = excluded.service,
        tags = excluded.tags, body = excluded.body,
        edited_at = greatest(excluded.edited_at, r.created_at)
    where r.removed_at is null
  returning * into v_review;
  if not found then
    raise exception 'the Commotion team removed your review of this café' using errcode = 'CF023';
  end if;

  -- Reports on the review they deleted before. The limit on reports is for who sends them.
  if not v_edited and exists (select 1 from private.held_reports x where x.user_id = v_user and x.cafe_id = p_cafe_id) then
    perform set_config('commotion.tell_nobody', 'on', true);
    insert into public.review_reports (id, review_id, reporter_id, source, reason, note, status, created_at, answer_by,
                                       resolved_at, resolved_by)
    select x.id, v_review.id, x.reporter_id, x.source, x.reason, x.note, x.status, x.created_at, x.answer_by, x.resolved_at, x.resolved_by
      from private.held_reports x where x.user_id = v_user and x.cafe_id = p_cafe_id;
    perform set_config('commotion.tell_nobody', v_quiet, true);
    delete from private.held_reports x where x.user_id = v_user and x.cafe_id = p_cafe_id;
  end if;

  -- The refresh above holds the city's lock, so two reviews at once are counted one after another.
  if not v_edited then
    select count(*) into v_recent
      from public.reviews r
     where r.cafe_id = p_cafe_id and r.created_at > now() - interval '1 hour';
    if v_recent >= 5 and not exists (
      select 1 from public.flags f
       where f.kind = 'review_burst' and f.cafe_id = p_cafe_id
         and f.created_at > now() - interval '1 hour'
    ) then
      insert into public.flags (kind, cafe_id, detail)
      values ('review_burst', p_cafe_id, jsonb_build_object('reviews', v_recent, 'minutes', 60));
    end if;
  end if;

  return jsonb_build_object('id', v_review.id, 'edited', v_edited,
    'visited_at', v_review.visited_at, 'created_at', v_review.created_at,
    'edited_at', v_review.edited_at);
end;
$$;

create or replace function private.other_review(p_review_id uuid)
returns public.reviews
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_review public.reviews;
begin
  select r.* into v_review
    from public.reviews r
    join public.cafes c on c.id = r.cafe_id
   where r.id = p_review_id and r.removed_at is null and c.status = 'live'
     and not private.blocked_between(v_user, r.user_id);
  if not found then
    raise exception 'no such review' using errcode = 'P0002';
  end if;
  if v_review.user_id = v_user then
    raise exception 'this is your own review' using errcode = 'CF024';
  end if;
  return v_review;
end;
$$;

create or replace function private.forget_old_reports()
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_keep constant interval := interval '1 year';
begin
  delete from private.people_reports r
   where r.answered_at <= now() - c_keep
     and not (r.kind = 'photo' and r.status <> 'dismissed' and exists (
       select 1 from private.page_photos p where p.id::text = r.thing and not p.removed_by_team))
     and not (r.kind = 'message' and r.status <> 'dismissed' and exists (
       select 1 from private.chat_messages m where m.id::text = r.thing and m.photo_id is not null and m.deleted_at is null));

  delete from public.flags f
   where f.status <> 'open' and coalesce(f.resolved_at, f.created_at) <= now() - c_keep;

  -- Of a review its writer deleted and did not write again.
  delete from private.held_reports x where x.held_at <= now() - c_keep;

  -- Counted by the day, and by the café: they say who wrote a review of which one.
  delete from private.chat_counts c
   where c.since <= now() - interval '2 days' and (c.what like 'review\_day:%' or c.what like 'reply\_push:%' or c.what like 'verification\_%');
end;
$$;
