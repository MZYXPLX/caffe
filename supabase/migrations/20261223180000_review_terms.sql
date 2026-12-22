-- D110: a person accepts the review terms before their first review. post_review refuses a review
-- without it, so no app can skip the step.
--
-- private.review_terms holds the versions, and is the one place that says which is current. To
-- bring in a new one:  insert into private.review_terms (version) values ('2027-03-01');
-- Everyone is then asked again at their next review.
--
-- Replaces post_review and review_draft of 20261222210000_reviews_ranking.sql.
-- New error, by SQLSTATE:
--   CF025  the current review terms are not accepted yet

create table private.review_terms (
  version text primary key check (btrim(version) <> ''),
  -- The version that started last is the current one.
  starts_at timestamptz not null default now()
);
alter table private.review_terms enable row level security;
revoke all on table private.review_terms from public, anon, authenticated;

insert into private.review_terms (version) values ('2026-12-23');

-- ---------------------------------------------------------------------------
-- review_terms_acceptances: who accepted which version, and when. Never changed afterwards.
-- ---------------------------------------------------------------------------
create table public.review_terms_acceptances (
  user_id uuid not null references public.users (id) on delete cascade,
  version text not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);

comment on table public.review_terms_acceptances is 'Written only by accept_review_terms.';

alter table public.review_terms_acceptances enable row level security;
revoke all on table public.review_terms_acceptances from anon, authenticated;
grant all on table public.review_terms_acceptances to service_role;
grant select on table public.review_terms_acceptances to authenticated;

create policy "review_terms_acceptances: read own"
  on public.review_terms_acceptances for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Private helpers
-- ---------------------------------------------------------------------------
create function private.review_terms_version()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select t.version from private.review_terms t
   where t.starts_at <= now()
   order by t.starts_at desc, t.version desc
   limit 1
$$;

-- The version this person has to accept before their next review; null when there is nothing to
-- ask. The first version does not ask someone whose review was up before there were any terms.
create function private.review_terms_to_accept(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select v.version
    from (select private.review_terms_version() as version) v
   where not exists (select 1 from public.review_terms_acceptances a
                      where a.user_id = p_user_id and a.version = v.version)
     and not (
       exists (select 1 from public.reviews r where r.user_id = p_user_id and r.removed_at is null)
       and (select count(*) from private.review_terms t where t.starts_at <= now()) = 1
     )
$$;

revoke all on function private.review_terms_version(), private.review_terms_to_accept(uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- What the app calls
-- ---------------------------------------------------------------------------

-- Keeps that the caller accepted the terms. They send the version they were shown: 22023 when it
-- is not the current one. Accepting again keeps the first time.
create function public.accept_review_terms(p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_signed_in();
begin
  if p_version is distinct from private.review_terms_version() then
    raise exception 'these are not the current review terms' using errcode = '22023';
  end if;
  insert into public.review_terms_acceptances (user_id, version)
  values (v_user, p_version)
  on conflict do nothing;
end;
$$;

revoke all on function public.accept_review_terms(text) from public, anon;
grant execute on function public.accept_review_terms(text) to authenticated, service_role;

-- What Write a review opens with (8.11): {access, mine}, mine being the caller's own review
-- {id, stars, coffee, atmosphere, service, tags, text} or null. With them, only when there is
-- something to accept first, terms: the version. Null for no such live café.
create or replace function public.review_draft(p_cafe_id uuid)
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
    || coalesce(
      (select jsonb_build_object('terms', t.version)
         from (select private.review_terms_to_accept((select auth.uid())) as version) t
        where t.version is not null),
      '{}'::jsonb)
    from public.cafes c
   where c.id = p_cafe_id and c.status = 'live'
$$;

-- Writes the caller's review of a café, or edits the one they wrote: the row then holds exactly
-- what was sent. Editing needs a visit in the last 30 days too, and moves the review to that visit.
-- Returns {id, edited, visited_at, created_at, edited_at}.
-- The terms come after every other refusal, so nobody accepts them for a review that cannot be sent.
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
  if private.review_terms_to_accept(v_user) is not null then
    raise exception 'accept the review terms first' using errcode = 'CF025';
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
