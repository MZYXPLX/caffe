-- Searching among thousands of cafés: groups of neighbourhoods, the best matches first, and an answer of a size a
-- phone can take. The cafés are chosen by name first and only those are then read in full.

-- As before, without its own search_path so that it can be written into the caller's query, which is what makes
-- looking at thousands of names quick. It names nothing outside pg_catalog.
create or replace function private.search_words(p_text text)
returns text[]
language sql
immutable
as $$
  select coalesce(string_to_array(nullif(btrim(regexp_replace(
    lower(regexp_replace(normalize(left(p_text, 200), NFD), '[\u0300-\u036f]', '', 'g')),
    '[^a-z0-9]+', ' ', 'g')), ''), ' '), '{}')
$$;

-- How well a name fits the words of a search: 0 it is that name, 1 it starts with it, 2 every word starts a word of
-- it, null not at all. As lib/search in the app: case and accents do not matter, Gulberg III is also Gulberg 3, and
-- Fernhouse is also Fern House.
create function private.search_match(p_name text, p_words text[])
returns integer
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  v_names constant text[] := private.search_words(p_name);
  v_name constant text := array_to_string(v_names, ' ');
  v_typed constant text := array_to_string(p_words, ' ');
  v_figures text := '';
  v_word text;
begin
  if v_typed = '' or v_name = '' then
    return null;
  end if;
  if v_name ~ '\m[ivx]+\M' then
    select string_agg(coalesce(array_position(array['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'], w.word)::text, w.word), ' ' order by w.n)
      into v_figures from unnest(v_names) with ordinality w(word, n);
  end if;
  if v_typed in (v_name, v_figures) or replace(v_name, ' ', '') = replace(v_typed, ' ', '') then
    return 0;
  end if;
  if starts_with(v_name, v_typed) or starts_with(v_figures, v_typed)
     or starts_with(replace(v_name, ' ', ''), replace(v_typed, ' ', '')) then
    return 1;
  end if;
  foreach v_word in array p_words loop
    if position(' ' || v_word in ' ' || v_name || ' ' || v_figures) = 0 then
      return null;
    end if;
  end loop;
  return 2;
end;
$$;

-- Only whether it fits: the admin's list of cafés (team_cafes) finds what the app's search finds.
create or replace function private.name_matches(p_name text, p_words text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select private.search_match(p_name, p_words) is not null
$$;

revoke all on function private.search_words(text), private.search_match(text, text[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- search_cafes: the shape of the app's CafeSearch. Cafés are rows of explore_cafes.
--   city            {name, cafes} when the search is empty or names the city, else null
--   groups          [{name, cafes, areas}] of two or more neighbourhoods that match; all when empty
--   neighbourhoods  [{name, cafes}] that match, by their own name or their group's; all when empty
--   in_area         the best of both, or null; null when empty: {area, areas, total, cafes}. `area` is the name of
--                   the group or neighbourhood, `areas` the neighbourhoods in it, `total` its cafés, and `cafes` the
--                   first 100 of them
--   named           up to 50 cafés that match by name or short name, leaving out those in in_area's neighbourhoods
--   named_total     how many there are
-- Best matches first: the name itself, names that start with it, the rest. Then the most cafés for a place, and the
-- best ranked in the city for a café. Every list ends with something no two share, so it is the same each time.
--
-- The rest of a neighbourhood's cafés are in explore_map, by `areas`: the phone has it already.
-- ---------------------------------------------------------------------------
create or replace function public.search_cafes(p_query text, p_city text default 'Lahore')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
set jit = off
as $$
declare
  c_in_area constant integer := 100;
  c_named constant integer := 50;
  v_words constant text[] := private.search_words(p_query);
  v_empty constant boolean := cardinality(v_words) = 0;
  v_city integer;
  v_hoods jsonb;
  v_groups jsonb;
  v_place text;
  v_areas text[];
  v_total integer;
  v_area_ids uuid[];
  v_named integer := 0;
  v_name_ids uuid[];
  v_area_cafes jsonb;
  v_name_cafes jsonb;
begin
  -- The places.
  with areas as materialized (
    select c.area as name, count(*)::integer as cafes, private.area_group(c.area, p_city) as in_group
      from public.cafes c where c.status = 'live' and c.city = p_city group by c.area
  ), hoods as materialized (
    select a.name, a.cafes, case when v_empty then 0 else coalesce(private.search_match(a.name, v_words),
             -- By its group alone, for one the team moved: Cavalry Ground when somebody types Cantt.
             case when private.search_match(a.in_group, v_words) is not null then 3 end) end as match
      from areas a
  ), groups as materialized (
    select g.*, case when v_empty then 0 else private.search_match(g.name, v_words) end as match
      from (select a.in_group as name, sum(a.cafes)::integer as cafes, array_agg(a.name order by a.cafes desc, a.name) as areas
              from areas a group by a.in_group having count(*) > 1) g
  ), best as (
    -- A group always has more cafés than one of its neighbourhoods, so it goes before them.
    select p.name, p.areas, p.cafes
      from (select g.name, g.areas, g.cafes, g.match from groups g
             union all select h.name, array[h.name], h.cafes, h.match from hoods h) p
     where p.match is not null and not v_empty
     order by p.match, p.cafes desc, p.name, cardinality(p.areas) desc limit 1
  )
  select (select coalesce(sum(a.cafes), 0) from areas a),
         coalesce((select jsonb_agg(jsonb_build_object('name', h.name, 'cafes', h.cafes) order by h.match, h.cafes desc, h.name)
                     from hoods h where h.match is not null), '[]'),
         coalesce((select jsonb_agg(jsonb_build_object('name', g.name, 'cafes', g.cafes, 'areas', g.areas) order by g.match, g.cafes desc, g.name)
                     from groups g where g.match is not null), '[]'),
         (select b.name from best b), (select b.areas from best b), (select b.cafes from best b)
    into v_city, v_hoods, v_groups, v_place, v_areas, v_total;

  -- Which cafés, by id.
  if v_areas is not null then
    select (array_agg(c.id order by s.rank_in_city nulls last, coalesce(s.reviews, 0) desc, c.name, c.id))[1:c_in_area]
      into v_area_ids
      from public.cafes c left join public.cafe_scores s on s.cafe_id = c.id
     where c.status = 'live' and c.city = p_city and c.area = any (v_areas);
  end if;
  if not v_empty then
    with found as materialized (
      select c.id, c.name, s.rank_in_city, coalesce(s.reviews, 0) as reviews,
             least(private.search_match(c.name, v_words), private.search_match(c.short_name, v_words)) as match
        from public.cafes c left join public.cafe_scores s on s.cafe_id = c.id
       where c.status = 'live' and c.city = p_city and (v_areas is null or c.area <> all (v_areas))
    )
    select count(*)::integer, (array_agg(f.id order by f.match, f.rank_in_city nulls last, f.reviews desc, f.name, f.id))[1:c_named]
      into v_named, v_name_ids
      from found f where f.match is not null;
  end if;

  -- Those cafés in full.
  if v_area_ids is not null or v_name_ids is not null then
    with cafes as materialized (
      select e.id, to_jsonb(e) as cafe from public.explore_cafes(p_city, null, coalesce(v_area_ids, '{}') || coalesce(v_name_ids, '{}')) e
    )
    select (select jsonb_agg(c.cafe order by t.n) from unnest(v_area_ids) with ordinality t(id, n) join cafes c on c.id = t.id),
           (select jsonb_agg(c.cafe order by t.n) from unnest(v_name_ids) with ordinality t(id, n) join cafes c on c.id = t.id)
      into v_area_cafes, v_name_cafes;
  end if;

  return jsonb_build_object(
    'query', p_query,
    'city', case when v_empty or private.search_match(p_city, v_words) is not null
      then jsonb_build_object('name', p_city, 'cafes', v_city) end,
    'groups', v_groups,
    'neighbourhoods', v_hoods,
    'in_area', case when v_place is not null
      then jsonb_build_object('area', v_place, 'areas', v_areas, 'total', v_total, 'cafes', v_area_cafes) end,
    'named', coalesce(v_name_cafes, '[]'),
    'named_total', v_named
  );
end;
$$;
