-- C3: reviews from verified visits, the café's reply, reports, hiding a person, and the score and
-- rank of every café.
--
-- Every write happens in the security definer functions below, one transaction each. No client
-- role can insert, update or delete any of these tables. Whatever changes a review (a function, a
-- deleted account, the team by hand), a trigger brings cafe_scores up to date in the same
-- transaction.
--
-- Errors, by SQLSTATE:
--   42501  not signed in; or not this café's owner; or not the Commotion team
--   P0002  no such café, review or report (a café that is not live, a review the team removed)
--   22023  a value breaks a limit: stars, tags, length, reason, sort, filter
--   CF021  no verified visit to this café in the last 30 days
--   CF022  the caller works, or has worked, at this café, or works at another of its brand
--   CF023  the Commotion team removed the caller's review of this café
--   CF024  it is the caller's own review: it cannot be reported or hidden
--
-- Not here yet: the pushes (a reply, a decision on a report) and the admin pages.

-- ---------------------------------------------------------------------------
-- Fixed lists. The words are the app's own (app/src/data/reviewTypes.ts, ownerTypes.ts).
-- ---------------------------------------------------------------------------
create function private.review_tags()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['Good for work', 'Quiet', 'Plug sockets', 'Friendly staff', 'Good value', 'Busy at night']
$$;

-- A customer's five reasons (8.12) and a café's five (14.6).
create function private.report_reasons(p_source text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_source
    when 'customer' then array['Rude, hateful or threatening', 'Shares private details',
      'Fake or spam', 'Not about this café', 'Something else']
    when 'cafe' then array['Not about a visit to my café', 'Rude, hateful or threatening',
      'Shares private details', 'Fake or spam', 'Something else']
  end
$$;

-- ---------------------------------------------------------------------------
-- reviews: one per person per café. Writing again edits the row.
-- ---------------------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id),
  -- Deleting an account deletes the person's reviews.
  user_id uuid not null references public.users (id) on delete cascade,
  -- The verified visit it rests on: the latest one when it was written or last edited.
  visit_id uuid not null references public.visits (id) on delete cascade,
  visited_at timestamptz not null,
  stars smallint not null check (stars between 1 and 5),
  coffee smallint check (coffee between 1 and 5),
  atmosphere smallint check (atmosphere between 1 and 5),
  service smallint check (service between 1 and 5),
  tags text[] not null default '{}'
    constraint reviews_tags_known check (cardinality(tags) <= 3 and tags <@ private.review_tags()),
  body text not null default '' check (char_length(body) <= 600),
  created_at timestamptz not null default now(),
  -- When it was written or last edited. Its weight in the score halves every 12 months from here.
  edited_at timestamptz not null default now(),
  -- Set by the Commotion team only. A removed review is shown to nobody and counts nowhere.
  removed_at timestamptz,
  removed_by uuid references public.users (id) on delete set null,
  constraint reviews_cafe_user_key unique (cafe_id, user_id),
  constraint reviews_edited_after_created check (edited_at >= created_at)
);

create index reviews_user_id_idx on public.reviews (user_id);
create index reviews_visit_id_idx on public.reviews (visit_id);
create index reviews_cafe_created_idx on public.reviews (cafe_id, created_at);

comment on table public.reviews is 'Written only by post_review, delete_my_review and team_remove_review.';

alter table public.reviews enable row level security;

-- ---------------------------------------------------------------------------
-- review_replies: the café's one reply to a review.
-- ---------------------------------------------------------------------------
create table public.review_replies (
  review_id uuid primary key references public.reviews (id) on delete cascade,
  body text not null check (char_length(btrim(body)) > 0 and char_length(body) <= 300),
  -- The owner who wrote or last edited it. Never shown to customers.
  replied_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz not null default now()
);

alter table public.review_replies enable row level security;

-- ---------------------------------------------------------------------------
-- review_reports: the team's queue. Not in public.flags, which holds patterns the server spots:
-- a report has a writer, a reason and a time to answer by, and goes when its review goes.
--   open       waiting for the team
--   dismissed  the team kept the review
--   removed    the team removed the review
-- ---------------------------------------------------------------------------
create table public.review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews (id) on delete cascade,
  -- Who sent it. Only the team reads this: neither the writer nor the café is told.
  reporter_id uuid references public.users (id) on delete set null,
  source text not null check (source in ('customer', 'cafe')),
  reason text not null,
  note text not null default '' check (char_length(note) <= 300),
  status text not null default 'open' check (status in ('open', 'dismissed', 'removed')),
  created_at timestamptz not null default now(),
  -- A report is answered within 3 days.
  answer_by timestamptz not null default now() + interval '3 days',
  resolved_at timestamptz,
  resolved_by uuid references public.users (id) on delete set null,
  constraint review_reports_reason_known check (reason = any (private.report_reasons(source))),
  constraint review_reports_resolved check ((status = 'open') = (resolved_at is null))
);

-- One report per customer per review; one open report per review from the café.
create unique index review_reports_customer_key on public.review_reports (review_id, reporter_id)
  where source = 'customer';
create unique index review_reports_cafe_open_key on public.review_reports (review_id)
  where source = 'cafe' and status = 'open';
create index review_reports_reporter_idx on public.review_reports (reporter_id);
create index review_reports_queue_idx on public.review_reports (answer_by) where status = 'open';

alter table public.review_reports enable row level security;

-- ---------------------------------------------------------------------------
-- hidden_people: whose reviews and name a person hid, for themselves only.
-- ---------------------------------------------------------------------------
create table public.hidden_people (
  user_id uuid not null references public.users (id) on delete cascade,
  hidden_user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, hidden_user_id),
  constraint hidden_people_not_self check (user_id <> hidden_user_id)
);

create index hidden_people_hidden_idx on public.hidden_people (hidden_user_id);

comment on table public.hidden_people is 'Written only by hide_review_author. No client reads it.';

alter table public.hidden_people enable row level security;

-- ---------------------------------------------------------------------------
-- cafe_scores: a cache, one row per live café with a review. Written only by
-- private.refresh_cafe_scores, from reviews and nothing else: rank is never paid for.
--   reviews     how many count: not removed by the team
--   score       (10 * m + sum(w * stars)) / (10 + sum(w)); what ranks a café, not shown
--   rating      the plain average of the stars, which screens show
--   coffee, atmosphere, service   plain averages of the reviews that gave that part
-- Below 5 reviews the score, the averages and the ranks are null and the café shows "New". A part
-- also needs 5 reviews that gave it.
-- ---------------------------------------------------------------------------
create table public.cafe_scores (
  cafe_id uuid primary key references public.cafes (id) on delete cascade,
  reviews integer not null check (reviews > 0),
  score numeric,
  rating numeric,
  coffee numeric,
  atmosphere numeric,
  service numeric,
  rank_in_area integer check (rank_in_area > 0),
  rank_in_city integer check (rank_in_city > 0),
  computed_at timestamptz not null,
  constraint cafe_scores_ranked_from_five check (
    case when reviews >= 5
      then score is not null and rating is not null
        and rank_in_area is not null and rank_in_city is not null
      else num_nonnulls(score, rating, coffee, atmosphere, service, rank_in_area, rank_in_city) = 0
    end
  )
);

alter table public.cafe_scores enable row level security;

-- A burst of reviews joins the patterns the team looks at.
--   review_burst  5 or more new reviews of one café within an hour
alter table public.flags drop constraint flags_kind_check;
alter table public.flags add constraint flags_kind_check check (kind in ('large_order', 'review_burst'));

-- ---------------------------------------------------------------------------
-- Grants and row-level security. Other people's reviews come only from the functions, which leave
-- out who the caller hid and never give an account id.
-- ---------------------------------------------------------------------------
revoke all on table public.reviews, public.review_replies, public.review_reports,
  public.hidden_people, public.cafe_scores from anon, authenticated;

grant all on table public.reviews, public.review_replies, public.review_reports,
  public.hidden_people, public.cafe_scores to service_role;

grant select on table public.reviews, public.review_replies, public.review_reports to authenticated;
grant select on table public.cafe_scores to anon, authenticated;

create policy "reviews: read own, unless removed"
  on public.reviews for select to authenticated
  using (user_id = (select auth.uid()) and removed_at is null);
create policy "reviews: admins read all"
  on public.reviews for select to authenticated
  using ((select public.is_admin()));
create policy "review_replies: admins read all"
  on public.review_replies for select to authenticated
  using ((select public.is_admin()));
create policy "review_reports: admins read all"
  on public.review_reports for select to authenticated
  using ((select public.is_admin()));
create policy "cafe_scores: anyone reads"
  on public.cafe_scores for select to anon, authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- The score and the ranks. m is the city's average star with every review weighted by age, the
-- same rule as the app's lib/ranking, so one review moves every score in its city and the whole
-- city is worked out together.
-- Ties: the higher score rounded to 6 places, then more reviews, then the name, then the id.
-- Without a city it recomputes every city: run that daily, since weights fall with age.
-- ---------------------------------------------------------------------------
create function private.refresh_cafe_scores(p_city text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_city text;
begin
  for v_city in
    select distinct c.city from public.cafes c where p_city is null or c.city = p_city order by 1
  loop
    -- One at a time per city. The statements after this see what the one before committed.
    perform pg_advisory_xact_lock(hashtextextended('cafe_scores:' || v_city, 0));

    delete from public.cafe_scores s
     using public.cafes c
     where c.id = s.cafe_id
       and c.city = v_city
       and (c.status <> 'live' or not exists (
         select 1 from public.reviews r where r.cafe_id = c.id and r.removed_at is null
       ));

    insert into public.cafe_scores as s (cafe_id, reviews, score, rating, coffee, atmosphere,
                                         service, rank_in_area, rank_in_city, computed_at)
    with weighed as (
      select r.cafe_id, r.stars, r.coffee, r.atmosphere, r.service,
             power(0.5::double precision,
               greatest(extract(epoch from now() - r.edited_at), 0)::double precision
                 / (365 * 86400)) as w
        from public.reviews r
        join public.cafes c on c.id = r.cafe_id
       where c.city = v_city and c.status = 'live' and r.removed_at is null
    ), city as (
      select sum(w * stars) / sum(w) as m from weighed
    ), summed as (
      select cafe_id, count(*)::integer as n, sum(w) as weight, sum(w * stars) as weighted_stars,
             avg(stars) as rating,
             case when count(coffee) >= 5 then avg(coffee) end as coffee,
             case when count(atmosphere) >= 5 then avg(atmosphere) end as atmosphere,
             case when count(service) >= 5 then avg(service) end as service
        from weighed
       group by cafe_id
    ), scored as (
      select x.*, c.area, c.name,
             round(((10 * city.m + x.weighted_stars) / (10 + x.weight))::numeric, 6) as score
        from summed x
        join public.cafes c on c.id = x.cafe_id
        cross join city
       where x.n >= 5
    ), placed as (
      select cafe_id, score,
             row_number() over (partition by area order by score desc, n desc, name, cafe_id) as in_area,
             row_number() over (order by score desc, n desc, name, cafe_id) as in_city
        from scored
    )
    select x.cafe_id, x.n, p.score,
           case when x.n >= 5 then round(x.rating, 4) end,
           round(x.coffee, 4), round(x.atmosphere, 4), round(x.service, 4),
           p.in_area, p.in_city, now()
      from summed x
      left join placed p on p.cafe_id = x.cafe_id
    on conflict (cafe_id) do update
      set reviews = excluded.reviews, score = excluded.score, rating = excluded.rating,
          coffee = excluded.coffee, atmosphere = excluded.atmosphere, service = excluded.service,
          rank_in_area = excluded.rank_in_area, rank_in_city = excluded.rank_in_city,
          computed_at = excluded.computed_at;
  end loop;
end;
$$;

-- Once per statement that touched reviews, however it came about.
create function private.reviews_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_city text;
begin
  for v_city in
    select distinct c.city from changed r join public.cafes c on c.id = r.cafe_id order by 1
  loop
    perform private.refresh_cafe_scores(v_city);
  end loop;
  return null;
end;
$$;

create trigger reviews_inserted after insert on public.reviews
  referencing new table as changed
  for each statement execute function private.reviews_changed();
create trigger reviews_updated after update on public.reviews
  referencing new table as changed
  for each statement execute function private.reviews_changed();
create trigger reviews_deleted after delete on public.reviews
  referencing old table as changed
  for each statement execute function private.reviews_changed();

-- A café that opens, pauses or moves changes who is ranked, and where.
create function private.cafes_changed_rank()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.refresh_cafe_scores(old.city);
  if new.city <> old.city then
    perform private.refresh_cafe_scores(new.city);
  end if;
  return null;
end;
$$;

create trigger cafes_changed_rank
  after update of status, area, city on public.cafes
  for each row
  when (old.status is distinct from new.status or old.area is distinct from new.area
        or old.city is distinct from new.city)
  execute function private.cafes_changed_rank();

-- ---------------------------------------------------------------------------
-- Private helpers.
-- ---------------------------------------------------------------------------

-- "Zara Malik" gives "ZM".
create function private.initials(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(string_agg(upper(left(t.word, 1)), '' order by t.n), '')
    from regexp_split_to_table(btrim(p_name), '\s+') with ordinality t(word, n)
   where t.n <= 2
$$;

-- The latest verified visit in the last 30 days, both ends included; no row without one. An
-- event visit with no drinks counts; an undone visit does not.
create function private.review_visit(p_user_id uuid, p_cafe_id uuid)
returns setof public.visits
language sql
stable
security definer
set search_path = ''
as $$
  select v.*
    from public.visits v
   where v.user_id = p_user_id
     and v.cafe_id = p_cafe_id
     and v.undone_at is null
     and v.created_at between now() - interval '30 days' and now()
   order by v.created_at desc, v.id
   limit 1
$$;

-- Whether a person may write or edit a review here: {kind, visited_at}. kind is the app's
-- ReviewAccess (open, noVisit, staff, signedOut), or removed.
create function private.review_access(p_user_id uuid, p_cafe_id uuid)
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
      (select jsonb_build_object('kind', 'open', 'visited_at', v.created_at)
         from private.review_visit(p_user_id, p_cafe_id) v),
      jsonb_build_object('kind', 'noVisit'))
  end
$$;

-- One review as screens show it: the app's ReviewItem, without the writer's account id.
create function private.review_item(p_review public.reviews, p_viewer uuid)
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
    'visited_at', (p_review).visited_at,
    'created_at', (p_review).created_at,
    'edited_at', (p_review).edited_at,
    'stars', (p_review).stars,
    'tags', (p_review).tags,
    'text', (p_review).body,
    'reply', (select y.body from public.review_replies y where y.review_id = (p_review).id),
    'mine', coalesce((p_review).user_id = p_viewer, false))
    from (select private.customer_name((p_review).user_id) as name) n
$$;

-- The averages of the three parts together, as the app's ReviewParts; null until all three have one.
create function private.score_parts(p_score public.cafe_scores)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when num_nulls((p_score).coffee, (p_score).atmosphere, (p_score).service) = 0 then
    jsonb_build_object('coffee', (p_score).coffee, 'atmosphere', (p_score).atmosphere,
                       'service', (p_score).service)
  end
$$;

-- The app's CafeRank; null until the café is ranked.
create function private.score_rank(p_score public.cafe_scores, p_area text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when (p_score).rank_in_city is not null then
    jsonb_build_object('area', p_area, 'in_area', (p_score).rank_in_area,
                       'in_city', (p_score).rank_in_city)
  end
$$;

create function private.require_signed_in()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return (select auth.uid());
end;
$$;

create function private.require_team()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not (public.is_admin() or coalesce((select auth.role()), '') = 'service_role') then
    raise exception 'only the Commotion team can do this' using errcode = '42501';
  end if;
end;
$$;

-- A review the caller may report or hide the writer of: shown at a live café, and not their own.
create function private.other_review(p_review_id uuid)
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
   where r.id = p_review_id and r.removed_at is null and c.status = 'live';
  if not found then
    raise exception 'no such review' using errcode = 'P0002';
  end if;
  if v_review.user_id = v_user then
    raise exception 'this is your own review' using errcode = 'CF024';
  end if;
  return v_review;
end;
$$;

-- A review of a café the caller owns now.
create function private.owned_review(p_review_id uuid)
returns public.reviews
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_review public.reviews;
begin
  perform private.require_signed_in();
  select * into v_review from public.reviews r where r.id = p_review_id and r.removed_at is null;
  if not found then
    raise exception 'no such review' using errcode = 'P0002';
  end if;
  if not public.is_owner_at(v_review.cafe_id) then
    raise exception 'only the café''s owner can do this' using errcode = '42501';
  end if;
  return v_review;
end;
$$;

-- Writes a report, or returns the one already there. {id, status, answer_by}
create function private.write_report(p_review_id uuid, p_source text, p_reason text, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
  v_note text := btrim(coalesce(p_note, ''), E' \t\r\n');
  v_report public.review_reports;
begin
  if p_reason is null or p_reason <> all (private.report_reasons(p_source)) then
    raise exception 'pick one of the five reasons' using errcode = '22023';
  end if;
  if char_length(v_note) > 300 then
    raise exception 'a note has at most 300 characters' using errcode = '22023';
  end if;

  insert into public.review_reports (review_id, reporter_id, source, reason, note)
  values (p_review_id, v_user, p_source, p_reason, v_note)
  on conflict do nothing
  returning * into v_report;
  if not found then
    select * into v_report
      from public.review_reports x
     where x.review_id = p_review_id
       and x.source = p_source
       and case p_source when 'customer' then x.reporter_id = v_user else x.status = 'open' end;
  end if;

  return jsonb_build_object('id', v_report.id, 'status', v_report.status,
                            'answer_by', v_report.answer_by);
end;
$$;

-- ---------------------------------------------------------------------------
-- The customer: write, edit, delete.
-- ---------------------------------------------------------------------------

-- Writes the caller's review of a café, or edits the one they wrote: the row then holds exactly
-- what was sent. Editing needs a visit in the last 30 days too, and moves the review to that visit.
-- Returns {id, edited, visited_at, created_at, edited_at}.
create function public.post_review(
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
  v_visit public.visits;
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

  select * into v_visit from private.review_visit(v_user, p_cafe_id);
  v_edited := exists (select 1 from public.reviews r where r.cafe_id = p_cafe_id and r.user_id = v_user);

  insert into public.reviews as r (cafe_id, user_id, visit_id, visited_at, stars, coffee,
                                   atmosphere, service, tags, body)
  values (p_cafe_id, v_user, v_visit.id, v_visit.created_at, p_stars, p_coffee,
          p_atmosphere, p_service, v_tags, v_text)
  on conflict (cafe_id, user_id) do update
    set visit_id = excluded.visit_id, visited_at = excluded.visited_at, stars = excluded.stars,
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

-- Deletes the caller's review of a café, with its reply and reports. One the team removed stays
-- removed, or deleting it would open the way to post it again.
create function public.delete_my_review(p_cafe_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  delete from public.reviews r
   where r.cafe_id = p_cafe_id and r.user_id = v_user and r.removed_at is null;
  if not found then
    if exists (select 1 from public.reviews r where r.cafe_id = p_cafe_id and r.user_id = v_user) then
      raise exception 'the Commotion team removed your review of this café' using errcode = 'CF023';
    end if;
    raise exception 'no such review' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- The customer: read, report, hide.
-- ---------------------------------------------------------------------------

-- All reviews of a live café (8.10), or null when there is none such:
--   cafe_id, count, rating, rank, parts   as in cafe_scores; every review counts, hidden or not
--   spread   how many have each star, 5 first
--   tags     [{label, count}], the most chosen first
--   access   private.review_access for the caller
--   total    how many reviews the caller sees in this sort
--   reviews  this page of them, the caller's own first
-- p_sort is recent (by visit), highest, lowest, or replies (only those with a reply, and the
-- caller's own). A page is 1 to 50 reviews. Left out: reviews the team removed, by people the
-- caller hid, and ones the caller reported.
create function public.cafe_reviews(
  p_cafe_id uuid,
  p_sort text default 'recent',
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_cafe public.cafes;
  v_score public.cafe_scores;
  v_result jsonb;
begin
  if p_sort is null or p_sort not in ('recent', 'highest', 'lowest', 'replies') then
    raise exception 'no such sort' using errcode = '22023';
  end if;
  select * into v_cafe from public.cafes c where c.id = p_cafe_id and c.status = 'live';
  if not found then
    return null;
  end if;
  select * into v_score from public.cafe_scores s where s.cafe_id = p_cafe_id;

  with seen as (
    select r as review, r.id, r.stars, r.visited_at,
           coalesce(r.user_id = v_user, false) as mine
      from public.reviews r
     where r.cafe_id = p_cafe_id
       and r.removed_at is null
       and not exists (select 1 from public.hidden_people h
                        where h.user_id = v_user and h.hidden_user_id = r.user_id)
       and not exists (select 1 from public.review_reports x
                        where x.review_id = r.id and x.source = 'customer' and x.reporter_id = v_user)
       and (p_sort <> 'replies' or coalesce(r.user_id = v_user, false)
            or exists (select 1 from public.review_replies y where y.review_id = r.id))
  ), numbered as (
    select s.*, row_number() over (
             order by s.mine desc,
                      case p_sort when 'highest' then -s.stars when 'lowest' then s.stars end,
                      s.visited_at desc, s.id) as n
      from seen s
  )
  select jsonb_build_object(
    'cafe_id', p_cafe_id,
    'count', coalesce(v_score.reviews, 0),
    'rating', v_score.rating,
    'rank', private.score_rank(v_score, v_cafe.area),
    'parts', private.score_parts(v_score),
    'spread', (
      select jsonb_agg((select count(*) from public.reviews r
                         where r.cafe_id = p_cafe_id and r.removed_at is null and r.stars = k)
                       order by k desc)
        from generate_series(1, 5) k),
    'tags', coalesce((
      select jsonb_agg(jsonb_build_object('label', g.tag, 'count', g.n) order by g.n desc, g.tag)
        from (select t.tag, count(*) as n
                from public.reviews r cross join unnest(r.tags) t(tag)
               where r.cafe_id = p_cafe_id and r.removed_at is null
               group by t.tag) g), '[]'::jsonb),
    'access', private.review_access(v_user, p_cafe_id),
    'total', (select count(*) from seen),
    'reviews', coalesce((
      select jsonb_agg(private.review_item(q.review, v_user) order by q.n)
        from numbered q
       where q.n > greatest(coalesce(p_offset, 0), 0)
         and q.n <= greatest(coalesce(p_offset, 0), 0)::bigint
                    + least(greatest(coalesce(p_limit, 20), 1), 50)), '[]'::jsonb))
    into v_result;
  return v_result;
end;
$$;

-- What Write a review opens with (8.11): {access, mine}, mine being the caller's own review
-- {id, stars, coffee, atmosphere, service, tags, text} or null. Null for no such live café.
create function public.review_draft(p_cafe_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'access', private.review_access((select auth.uid()), c.id),
    'mine', (
      select jsonb_build_object('id', r.id, 'stars', r.stars, 'coffee', r.coffee,
               'atmosphere', r.atmosphere, 'service', r.service, 'tags', r.tags, 'text', r.body)
        from public.reviews r
       where r.cafe_id = c.id and r.user_id = (select auth.uid()) and r.removed_at is null))
    from public.cafes c
   where c.id = p_cafe_id and c.status = 'live'
$$;

-- The review a report is about (8.12): {id, cafe_id, cafe_name, author, visited_at, mine}. Null
-- when the caller does not see it.
create function public.review_to_report(p_review_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', r.id, 'cafe_id', c.id, 'cafe_name', c.name,
           'author', private.customer_name(r.user_id), 'visited_at', r.visited_at,
           'mine', r.user_id = (select auth.uid()))
    from public.reviews r
    join public.cafes c on c.id = r.cafe_id
   where r.id = p_review_id
     and r.removed_at is null
     and c.status = 'live'
     and not exists (select 1 from public.hidden_people h
                      where h.user_id = (select auth.uid()) and h.hidden_user_id = r.user_id)
     and not exists (select 1 from public.review_reports x
                      where x.review_id = r.id and x.source = 'customer'
                        and x.reporter_id = (select auth.uid()))
$$;

-- Reports a review to the team; the caller no longer sees it. Everyone else does, and it still
-- counts. Reporting it again returns the first report.
create function public.report_review(p_review_id uuid, p_reason text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.reviews := private.other_review(p_review_id);
begin
  return private.write_report(v_review.id, 'customer', p_reason, p_note);
end;
$$;

-- Hides every review and the name of the person who wrote this one, for the caller only.
create function public.hide_review_author(p_review_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.reviews := private.other_review(p_review_id);
begin
  insert into public.hidden_people (user_id, hidden_user_id)
  values ((select auth.uid()), v_review.user_id)
  on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- The café's owner (14.4 to 14.6), from their own account.
-- ---------------------------------------------------------------------------

-- One review as the owner sees it: a review_item, and whether the café's report is waiting.
create function private.owner_review_item(p_review public.reviews)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.review_item(p_review, null) || jsonb_build_object('reported', exists (
    select 1 from public.review_reports x
     where x.review_id = (p_review).id and x.source = 'cafe' and x.status = 'open'))
$$;

-- {cafe_id, count, rating, rank, counts {no_reply, all, reported}, reviews}. No reply yet first,
-- then the newest visit. p_filter is no_reply, all or reported. A page is 1 to 50 reviews.
create function public.owner_reviews(
  p_cafe_id uuid,
  p_filter text default 'all',
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_area text;
  v_score public.cafe_scores;
  v_result jsonb;
begin
  perform private.require_signed_in();
  if not public.is_owner_at(p_cafe_id) then
    raise exception 'only the café''s owner can do this' using errcode = '42501';
  end if;
  if p_filter is null or p_filter not in ('no_reply', 'all', 'reported') then
    raise exception 'no such filter' using errcode = '22023';
  end if;
  select c.area into v_area from public.cafes c where c.id = p_cafe_id;
  select * into v_score from public.cafe_scores s where s.cafe_id = p_cafe_id;

  with here as (
    select r as review, r.id, r.visited_at,
           not exists (select 1 from public.review_replies y where y.review_id = r.id) as no_reply,
           exists (select 1 from public.review_reports x
                    where x.review_id = r.id and x.source = 'cafe' and x.status = 'open') as reported
      from public.reviews r
     where r.cafe_id = p_cafe_id and r.removed_at is null
  ), numbered as (
    select h.*, row_number() over (order by h.no_reply desc, h.visited_at desc, h.id) as n
      from here h
     where case p_filter when 'no_reply' then h.no_reply when 'reported' then h.reported else true end
  )
  select jsonb_build_object(
    'cafe_id', p_cafe_id,
    'count', (select count(*) from here),
    'rating', v_score.rating,
    'rank', private.score_rank(v_score, v_area),
    'counts', (select jsonb_build_object('no_reply', count(*) filter (where h.no_reply),
                        'all', count(*), 'reported', count(*) filter (where h.reported)) from here h),
    'reviews', coalesce((
      select jsonb_agg(private.owner_review_item(q.review) order by q.n)
        from numbered q
       where q.n > greatest(coalesce(p_offset, 0), 0)
         and q.n <= greatest(coalesce(p_offset, 0), 0)::bigint
                    + least(greatest(coalesce(p_limit, 20), 1), 50)), '[]'::jsonb))
    into v_result;
  return v_result;
end;
$$;

-- One review, with its café: what Reply and Report open with.
create function public.owner_review(p_review_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_review public.reviews := private.owned_review(p_review_id);
begin
  return private.owner_review_item(v_review) || jsonb_build_object('cafe_id', v_review.cafe_id,
    'cafe_name', (select c.name from public.cafes c where c.id = v_review.cafe_id));
end;
$$;

-- Writes the café's one reply, or edits it. {text, created_at, edited_at}
create function public.owner_reply_review(p_review_id uuid, p_text text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.reviews := private.owned_review(p_review_id);
  v_text text := btrim(coalesce(p_text, ''), E' \t\r\n');
  v_reply public.review_replies;
begin
  if char_length(v_text) not between 1 and 300 then
    raise exception 'a reply has 1 to 300 characters' using errcode = '22023';
  end if;
  insert into public.review_replies (review_id, body, replied_by)
  values (v_review.id, v_text, (select auth.uid()))
  on conflict (review_id) do update
    set body = excluded.body, replied_by = excluded.replied_by, edited_at = excluded.edited_at
  returning * into v_reply;
  return jsonb_build_object('text', v_reply.body, 'created_at', v_reply.created_at,
                            'edited_at', v_reply.edited_at);
end;
$$;

create function public.owner_delete_reply(p_review_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.reviews := private.owned_review(p_review_id);
begin
  delete from public.review_replies y where y.review_id = v_review.id;
  if not found then
    raise exception 'no reply to delete' using errcode = 'P0002';
  end if;
end;
$$;

-- Reports a review for the café. It stays up while the team checks. While that report is open,
-- reporting again returns it.
create function public.owner_report_review(p_review_id uuid, p_reason text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.reviews := private.owned_review(p_review_id);
begin
  return private.write_report(v_review.id, 'cafe', p_reason, p_note);
end;
$$;

-- ---------------------------------------------------------------------------
-- The Commotion team.
-- ---------------------------------------------------------------------------

-- Removes a review for good and closes its open reports as removed. Twice does nothing more.
-- Returns {id, removed_at, reports_closed}.
create function public.team_remove_review(p_review_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_at timestamptz;
  v_closed integer;
begin
  perform private.require_team();
  select r.removed_at into v_at from public.reviews r where r.id = p_review_id for update;
  if not found then
    raise exception 'no such review' using errcode = 'P0002';
  end if;
  if v_at is null then
    v_at := now();
    update public.reviews r set removed_at = v_at, removed_by = (select auth.uid())
     where r.id = p_review_id;
  end if;
  update public.review_reports x
     set status = 'removed', resolved_at = now(), resolved_by = (select auth.uid())
   where x.review_id = p_review_id and x.status = 'open';
  get diagnostics v_closed = row_count;
  return jsonb_build_object('id', p_review_id, 'removed_at', v_at, 'reports_closed', v_closed);
end;
$$;

-- Closes one report and keeps the review. A report already closed keeps its first answer.
-- Returns {id, status, resolved_at}.
create function public.team_close_report(p_report_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.review_reports;
begin
  perform private.require_team();
  update public.review_reports x
     set status = 'dismissed', resolved_at = now(), resolved_by = (select auth.uid())
   where x.id = p_report_id and x.status = 'open';
  select * into v_report from public.review_reports x where x.id = p_report_id;
  if not found then
    raise exception 'no such report' using errcode = 'P0002';
  end if;
  return jsonb_build_object('id', v_report.id, 'status', v_report.status,
                            'resolved_at', v_report.resolved_at);
end;
$$;

-- ---------------------------------------------------------------------------
-- The ranked list (8.7): {area, city, cafes}, or null when there is no live café there. Each café
-- is {id, name, area, city, rating, reviews, rank, parts}. Ranked cafés come first, by their place
-- in the area or, without an area, in the city; then the ones too new to rank, the most reviewed
-- first. Anyone may call it, as anyone may read live cafés.
-- ---------------------------------------------------------------------------
create function public.ranked_cafes(p_city text default 'Lahore', p_area text default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when count(*) > 0 then jsonb_build_object(
    'area', p_area,
    'city', p_city,
    'cafes', jsonb_agg(
      jsonb_build_object('id', c.id, 'name', c.name, 'area', c.area, 'city', c.city,
        'rating', s.rating, 'reviews', coalesce(s.reviews, 0),
        'rank', private.score_rank(s, c.area), 'parts', private.score_parts(s))
      order by case when p_area is null then s.rank_in_city else s.rank_in_area end nulls last,
               coalesce(s.reviews, 0) desc, c.name, c.id))
  end
    from public.cafes c
    left join public.cafe_scores s on s.cafe_id = c.id
   where c.status = 'live' and c.city = p_city and (p_area is null or c.area = p_area)
$$;

-- ---------------------------------------------------------------------------
-- Who may call what. Nothing in private is callable by a client.
-- ---------------------------------------------------------------------------
revoke all on function private.review_tags(), private.report_reasons(text),
  private.refresh_cafe_scores(text), private.reviews_changed(), private.cafes_changed_rank(),
  private.initials(text), private.review_visit(uuid, uuid), private.review_access(uuid, uuid),
  private.review_item(public.reviews, uuid), private.score_parts(public.cafe_scores),
  private.score_rank(public.cafe_scores, text), private.require_signed_in(), private.require_team(),
  private.other_review(uuid), private.owned_review(uuid),
  private.write_report(uuid, text, text, text), private.owner_review_item(public.reviews)
  from public, anon, authenticated;

revoke all on function
  public.post_review(uuid, integer, integer, integer, integer, text[], text),
  public.delete_my_review(uuid), public.cafe_reviews(uuid, text, integer, integer),
  public.review_draft(uuid), public.review_to_report(uuid), public.report_review(uuid, text, text),
  public.hide_review_author(uuid), public.owner_reviews(uuid, text, integer, integer),
  public.owner_review(uuid), public.owner_reply_review(uuid, text), public.owner_delete_reply(uuid),
  public.owner_report_review(uuid, text, text), public.team_remove_review(uuid),
  public.team_close_report(uuid), public.ranked_cafes(text, text)
  from public, anon;

grant execute on function
  public.post_review(uuid, integer, integer, integer, integer, text[], text),
  public.delete_my_review(uuid), public.cafe_reviews(uuid, text, integer, integer),
  public.review_draft(uuid), public.review_to_report(uuid), public.report_review(uuid, text, text),
  public.hide_review_author(uuid), public.owner_reviews(uuid, text, integer, integer),
  public.owner_review(uuid), public.owner_reply_review(uuid, text), public.owner_delete_reply(uuid),
  public.owner_report_review(uuid, text, text), public.team_remove_review(uuid),
  public.team_close_report(uuid), public.ranked_cafes(text, text)
  to authenticated, service_role;
grant execute on function public.ranked_cafes(text, text) to anon;
