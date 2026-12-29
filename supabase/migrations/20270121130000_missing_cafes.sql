-- "Can't find your café? Tell us": what people name, and the team's list of it.

-- Fern House, fernhouse and FERNHOUSE are one name, and so is one with accents and without. Letters of every
-- alphabet count. No search_path of its own, so that it can be written into a query over every café.
create function private.cafe_key(p_name text)
returns text
language sql
immutable
as $$
  select regexp_replace(lower(regexp_replace(normalize(p_name, NFD), '[\u0300-\u036f]', '', 'g')), '[^[:alnum:]]+', '', 'g')
$$;

-- One row per person and name. It goes with the account.
create table private.missing_cafe_asks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  key text not null check (key <> ''),
  name text not null check (char_length(name) between 1 and 80),
  area text check (char_length(area) between 1 and 60),
  -- The last time this person named it.
  asked_at timestamptz not null default now(),
  constraint missing_cafe_asks_once unique (user_id, key)
);
create index missing_cafe_asks_key_idx on private.missing_cafe_asks (key);

-- What the team said of a name. Without a row nobody has looked yet.
create table private.missing_cafe_answers (
  key text primary key check (key <> ''),
  answer text not null check (answer in ('added', 'not_a_cafe')),
  -- The café that was added, where the team pointed to it.
  cafe_id uuid references public.cafes (id) on delete set null,
  answered_at timestamptz not null default now(),
  constraint missing_cafe_answers_cafe check (cafe_id is null or answer = 'added')
);
create index missing_cafe_answers_cafe_idx on private.missing_cafe_answers (cafe_id);

alter table private.missing_cafe_asks enable row level security;
alter table private.missing_cafe_answers enable row level security;
revoke all on table private.missing_cafe_asks, private.missing_cafe_answers from public, anon, authenticated;

create trigger limit_per_day before insert on private.missing_cafe_asks
  for each row execute function private.limit_per_day('missing_cafes_day', '20');

-- For anybody signed in, verified or not. The same name again counts once.
create function public.tell_missing_cafe(p_name text, p_area text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.require_signed_in();
  v_name constant text := private.one_line(p_name);
  v_area constant text := nullif(private.one_line(p_area), '');
  v_key constant text := private.cafe_key(v_name);
begin
  if not private.is_person(v_user) then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 80 or v_key = '' then
    perform private.refuse_event('22023', 'name', 'a name has 1 to 80 characters, letters or figures among them');
  end if;
  if char_length(v_area) > 60 then
    perform private.refuse_event('22023', 'area', 'a neighbourhood has up to 60 characters');
  end if;
  perform private.check_words(v_name);
  perform private.check_words(v_area);
  insert into private.missing_cafe_asks as a (user_id, key, name, area) values (v_user, v_key, v_name, v_area)
  on conflict on constraint missing_cafe_asks_once
    do update set name = excluded.name, area = coalesce(excluded.area, a.area), asked_at = excluded.asked_at;
end;
$$;

-- The team's page, without anybody's name:
--   open        up to 200 names, the most asked first: key, name (as most people wrote it), people, last_asked,
--               areas [{area, people}], added_before {at, cafe} for one named again after "added", and matches: up to
--               5 cafés the database has under such a name, live or not
--   open_total  how many there are
--   answered    the last 50: key, name, people, answer, answered_at, cafe
-- A name is open until the team answers it, and again when somebody names it after "added": people counts those who
-- did since. "Not a café" stays off the list.
create function public.team_missing_cafes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return (
    with asks as materialized (
      select a.*, w.answer, w.answered_at, w.cafe_id, w.answer is null or (w.answer = 'added' and a.asked_at > w.answered_at) as is_open
        from private.missing_cafe_asks a left join private.missing_cafe_answers w on w.key = a.key
    ), open as materialized (
      select a.key, count(*)::integer as people, mode() within group (order by a.name) as name, max(a.asked_at) as last_asked
        from asks a where a.is_open group by a.key
    ), shown as materialized (
      select o.* from open o order by o.people desc, o.name, o.key limit 200
    ), known as materialized (
      select c.id, c.name, c.area, private.cafe_key(c.name) as key from public.cafes c
    ), answered as (
      select a.key, count(*)::integer as people, mode() within group (order by a.name) as name, a.answer, a.answered_at, a.cafe_id
        from asks a where a.key not in (select o.key from open o)
       group by a.key, a.answer, a.answered_at, a.cafe_id order by a.answered_at desc, a.key limit 50
    )
    select jsonb_build_object(
      'open_total', (select count(*) from open),
      'open', coalesce((
        select jsonb_agg(jsonb_build_object('key', s.key, 'name', s.name, 'people', s.people, 'last_asked', s.last_asked,
                 'areas', coalesce((
                   select jsonb_agg(jsonb_build_object('area', t.area, 'people', t.people) order by t.people desc, t.area)
                     from (select mode() within group (order by a.area) as area, count(*)::integer as people
                             from asks a where a.key = s.key and a.is_open and a.area is not null group by private.cafe_key(a.area)) t), '[]'),
                 'added_before', (
                   select jsonb_build_object('at', w.answered_at,
                            'cafe', (select jsonb_build_object('id', k.id, 'name', k.name, 'area', k.area) from known k where k.id = w.cafe_id))
                     from private.missing_cafe_answers w where w.key = s.key),
                 'matches', coalesce((
                   select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'area', m.area) order by m.exact desc, m.name, m.id)
                     from (select k.id, k.name, k.area, k.key = s.key as exact from known k
                            where starts_with(k.key, s.key) or (char_length(k.key) >= 4 and starts_with(s.key, k.key))
                            order by 4 desc, k.name, k.id limit 5) m), '[]'))
                 order by s.people desc, s.name, s.key)
          from shown s), '[]'),
      'answered', coalesce((
        select jsonb_agg(jsonb_build_object('key', d.key, 'name', d.name, 'people', d.people, 'answer', d.answer, 'answered_at', d.answered_at,
                 'cafe', (select jsonb_build_object('id', k.id, 'name', k.name, 'area', k.area) from known k where k.id = d.cafe_id))
                 order by d.answered_at desc, d.key)
          from answered d), '[]'))
  );
end;
$$;

-- 'added', with the café where there is one to point to, or 'not_a_cafe': both take the name off the list.
-- 'open' takes an answer back.
create function public.team_answer_missing_cafe(p_key text, p_answer text, p_cafe_id uuid default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  if p_answer is null or p_answer not in ('added', 'not_a_cafe', 'open') or (p_cafe_id is not null and p_answer <> 'added') then
    perform private.refuse_event('22023', 'answer', 'an answer is added, not_a_cafe or open, and only added has a café');
  end if;
  if not exists (select 1 from private.missing_cafe_asks a where a.key = p_key) then
    perform private.refuse_event('P0002', 'name', 'nobody named this café');
  end if;
  if p_cafe_id is not null and not exists (select 1 from public.cafes c where c.id = p_cafe_id) then
    perform private.refuse_event('P0002', 'cafe', 'no such café');
  end if;
  if p_answer = 'open' then
    delete from private.missing_cafe_answers w where w.key = p_key;
  else
    insert into private.missing_cafe_answers (key, answer, cafe_id) values (p_key, p_answer, p_cafe_id)
    on conflict (key) do update set answer = excluded.answer, cafe_id = excluded.cafe_id, answered_at = now();
  end if;
end;
$$;

revoke all on function private.cafe_key(text), public.tell_missing_cafe(text, text), public.team_missing_cafes(),
  public.team_answer_missing_cafe(text, text, uuid) from public, anon, authenticated;
grant execute on function public.tell_missing_cafe(text, text), public.team_missing_cafes(),
  public.team_answer_missing_cafe(text, text, uuid) to authenticated, service_role;
