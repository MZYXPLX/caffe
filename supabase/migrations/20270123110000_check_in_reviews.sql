-- Reviews at a café without a punch card rest on a check-in in the last 30 days (docs/LAUNCH-FLOWS.md, flow 6), and
-- the answers say which of the two a review rests on. At a café with a card nothing changes: a barista's scan.
--
-- Replaced, otherwise as they were:
--   private.review_access   an open one also has checked_in, and terms while there are terms to accept; without a
--                           visit it says what is needed and when the last one was
--   private.review_item     also checked_in; of somebody else's review only the days
--   public.review_to_report only the day
--   public.post_review      also from a check-in

-- ---------------------------------------------------------------------------
-- 1. What a review rests on. Kept on the review itself: the check-in goes after 30 days, and the café may get its
--    card. Written again it rests on the visit of that day.
-- ---------------------------------------------------------------------------
alter table public.reviews
  alter column visit_id drop not null,
  add column checked_in boolean not null default false,
  add constraint reviews_rest_on_one check (checked_in = (visit_id is null));
comment on column public.reviews.checked_in is
  'True: rests on a check-in at a café without a punch card, "Checked in". Else on the visit in visit_id, "Verified visit".';
comment on column public.reviews.visited_at is
  'When that visit was. Of a check-in only the day is told, as noon in Lahore: a review says nothing of when somebody was where.';

-- A moment as everybody else is told it: the day, as noon in Lahore.
create function private.day_only(p_at timestamptz)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (private.lahore_date(p_at) + time '12:00') at time zone 'Asia/Karachi'
$$;
revoke all on function private.day_only(timestamptz) from public, anon, authenticated;

-- The visit in the last 30 days a review here can rest on; no row without one. A scan at an event with no drink is
-- none where there is no card.
create function private.review_rests_on(p_user_id uuid, p_cafe_id uuid)
returns table (visit_id uuid, visited_at timestamptz, checked_in boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select x.visit_id, x.visited_at, x.checked_in
    from public.cafes c
    cross join lateral (
      select v.id as visit_id, v.created_at as visited_at, false as checked_in
        from private.review_visit(p_user_id, c.id) v
       where c.has_card or v.drinks > 0
      union all
      select null, k.created_at, true
        from private.check_ins k
       where not c.has_card and k.user_id = p_user_id and k.cafe_id = c.id
         and k.created_at between now() - interval '30 days' and now()
    ) x
   where c.id = p_cafe_id
   order by x.checked_in, x.visited_at desc
   limit 1
$$;
revoke all on function private.review_rests_on(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Whether a person may write or edit a review here, and if not, why:
--      {kind "open", visited_at, checked_in}   and terms: the version to accept first, only while there is one
--      {kind "noVisit", needs, last_visit_at}  needs "scan" at a café with a card, else "check_in". last_visit_at is
--                                              their last visit with a scan, over 30 days ago, or null with none
--      {kind "staff"}, {kind "removed"}, {kind "signedOut"}
-- ---------------------------------------------------------------------------
create or replace function private.review_access(p_user_id uuid, p_cafe_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_user_id is null then jsonb_build_object('kind', 'signedOut')
    when exists (select 1 from public.cafe_staff s
                  where s.cafe_id = p_cafe_id and s.user_id = p_user_id)
      or private.is_brand_staff(p_user_id, (select c.brand_id from public.cafes c where c.id = p_cafe_id))
      then jsonb_build_object('kind', 'staff')
    when exists (select 1 from public.reviews r
                  where r.cafe_id = p_cafe_id and r.user_id = p_user_id and r.removed_at is not null)
      then jsonb_build_object('kind', 'removed')
    else coalesce(
      (select jsonb_build_object('kind', 'open', 'visited_at', o.visited_at, 'checked_in', o.checked_in)
              || jsonb_strip_nulls(jsonb_build_object('terms', private.review_terms_to_accept(p_user_id)))
         from private.review_rests_on(p_user_id, p_cafe_id) o),
      jsonb_build_object('kind', 'noVisit',
        'needs', case when (select c.has_card from public.cafes c where c.id = p_cafe_id) then 'scan' else 'check_in' end,
        'last_visit_at', (select max(v.created_at) from public.visits v
                           where v.user_id = p_user_id and v.cafe_id = p_cafe_id and v.undone_at is null)))
  end
$$;

-- One review as screens show it: the app's ReviewItem, without the writer's account id. Of somebody else's the three
-- times are days only: a review is often written at the table, and its hour with a name would say who is where. They
-- stay in order by the real times, which are the server's.
create or replace function private.review_item(p_review public.reviews, p_viewer uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', (p_review).id,
    'name', n.name,
    'initials', private.initials(n.name),
    'visited_at', case when n.mine then (p_review).visited_at else private.day_only((p_review).visited_at) end,
    'checked_in', (p_review).checked_in,
    'created_at', case when n.mine then (p_review).created_at else private.day_only((p_review).created_at) end,
    'edited_at', case when n.mine then (p_review).edited_at else private.day_only((p_review).edited_at) end,
    'stars', (p_review).stars,
    'tags', (p_review).tags,
    'text', (p_review).body,
    'reply', (select y.body from public.review_replies y where y.review_id = (p_review).id),
    'mine', n.mine)
    from (select private.customer_name((p_review).user_id) as name, coalesce((p_review).user_id = p_viewer, false) as mine) n
$$;

-- What a report opens with (8.12). As in 20261225230000_people_blocked_and_data.sql, with the day alone.
create or replace function public.review_to_report(p_review_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', r.id, 'cafe_id', c.id, 'cafe_name', c.name,
           'author', private.customer_name(r.user_id), 'visited_at', private.day_only(r.visited_at),
           'mine', r.user_id = (select auth.uid()))
    from public.reviews r
    join public.cafes c on c.id = r.cafe_id
   where r.id = p_review_id
     and r.removed_at is null
     and c.status = 'live'
     and not exists (select 1 from public.hidden_people h
                      where h.user_id = (select auth.uid()) and h.hidden_user_id = r.user_id)
     and not private.blocked_between((select auth.uid()), r.user_id)
     and not exists (select 1 from public.review_reports x
                      where x.review_id = r.id and x.source = 'customer'
                        and x.reporter_id = (select auth.uid()))
$$;

-- ---------------------------------------------------------------------------
-- 3. Writing one. As in 20270112100000_words_everywhere.sql, from either kind of visit.
-- ---------------------------------------------------------------------------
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

-- When a café's score was last counted is when its newest review was written, and anybody could read it from the table.
-- The other columns stay as they were; the app reads no time here.
revoke select on table public.cafe_scores from anon, authenticated;
grant select (cafe_id, reviews, score, rating, coffee, atmosphere, service, rank_in_area, rank_in_city)
  on table public.cafe_scores to anon, authenticated;
