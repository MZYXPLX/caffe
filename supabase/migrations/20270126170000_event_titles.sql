-- What somebody who may not know where an event is reads of its title and its neighbourhood. docs/contracts/events-access.md,
-- "area" and "What a title gives away".
--
--   20270126170000  the words: one rule for the neighbourhood, and which words of a café's name count
--   20270126171000  the notices, the pushes and the announcements
--   20270126172000  a guest who becomes a host, and an event that the team cancels
--
-- What is asked for every row stays plpgsql, which keeps its plan (20270116100000_load_fixes.sql, test 185).

-- ---------------------------------------------------------------------------
-- 1. The neighbourhood, by the rule of hangouts: three active cafés or more have to be what a name can mean. The
--    neighbourhood when it has three, else its group, else the city alone (private.hangout_shown_area).
-- ---------------------------------------------------------------------------
create or replace function private.area_tells(p_cafe_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return (select private.hangout_shown_area(c.area, c.city) is distinct from c.area from public.cafes c where c.id = p_cafe_id);
end;
$$;

create or replace function private.shown_area(p_event public.events, p_access text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return (
    select case when p_access is not distinct from 'full' then c.area
                else coalesce(private.hangout_shown_area(c.area, c.city), c.city) end
      from public.cafes c where c.id = p_event.cafe_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Which word of a café's name says which café it is: the first one that is not an ordinary word. "Sorrel" for "Sorrel &
--    Rye", "mill" for "The Old Mill", none for "Winter Garden". The app has the same words in src/data/eventDay.ts.
-- ---------------------------------------------------------------------------
create function private.telling_word(p_name text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  c_ordinary constant text[] := regexp_split_to_array(btrim($words$
    a an the and or of in on at by to for from with as so if up do go be am is are it its we us our you your he his she her they
    their me my i no not all any this that oh ok hi vs
    one two three four five six seven eight nine ten twelve hundred first second third last next half double single
    new old young big small little tiny great good best better fine fresh happy lucky lovely sweet hot cold cool warm wild quiet
    slow fast high low long short open free real true full simple
    red blue green black white yellow orange pink purple brown grey gray gold golden silver
    day days night nights morning mornings evening evenings afternoon noon midnight today tonight week weekend month year hour
    hours time dawn dusk sunrise sunset sun moon star stars sky rain
    monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october
    november december spring summer autumn winter season monsoon
    cafe cafes caffe coffee coffees tea teas chai matcha espresso latte mocha brew brews bean beans roast roasts roaster roasters
    roastery cup cups mug mugs pot kettle milk sugar honey bread toast cake cakes pie cookie cookies bake bakes baker bakers
    bakery kitchen food foods eat eats eatery diner dine dining restaurant bistro grill burger burgers pizza pasta breakfast
    brunch lunch dinner dessert desserts juice bar pub lounge deli canteen
    house houses home room rooms place space spot corner nook garden gardens yard courtyard court patio terrace terraces roof
    rooftop balcony park gate door doors window table tables shop shops store stores stall studio hall hub club hut cabin
    cottage villa floor upstairs downstairs station stop point city town village country world street road lane avenue square
    plaza market mall
    book books bookshop library read reads reader readers reading story stories poem poems poetry poet poets word words page
    pages chapter letter letters pen paper art arts artist artists craft crafts music song songs film films cinema movie movies
    photo photos game games board play player players chess quiz run runs runner runners walk walks walker ride hike yoga dance
    talk talks friend friends people family women men girls boys kids meet meeting meetup social community society circle group
    crew class workshop event events party fun life love peace
    co company brothers sons lahore lahori punjab punjabi pakistan pakistani desi dhaba khana ghar adda baithak mehfil bazaar
    north south east west central main upper lower
  $words$), '\s+');
  v_word text;
begin
  foreach v_word in array string_to_array(btrim(p_name), ' ') loop
    if v_word ~ '^[a-z][a-z0-9]+$' and v_word <> all (c_ordinary) then
      return v_word;
    end if;
  end loop;
  return null;
end;
$$;

-- As in 20270126130000_event_words.sql, with that word. A name also counts whole, and without the words that many cafés
-- have ("Grove" for "Grove Coffee House"), unless one ordinary word or a number is all that is left of it.
create or replace function private.names_place(p_text text, p_cafe_id uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return (
    with cafe as (
      -- "Salt and Stone" is "Salt & Stone".
      select regexp_replace(private.place_text(p_text), '( and(?= ))+', '', 'g') as said, c.address, array[c.name, c.short_name, b.name] as names,
             -- The neighbourhood in a café's name is not what tells it apart (private.gives_away has the rest).
             '( (the|cafe|caffe|coffee|house|bar|roasters|roastery|bakery|kitchen|co|company|restaurant|lahore|'
               || replace(btrim(private.place_text(c.area)), ' ', '|') || ')(?= ))+' as common
        from public.cafes c left join public.brands b on b.id = c.brand_id
       where c.id = p_cafe_id
    ), names as (
      -- The core: what is left without the words that many cafés have. "Butler's" is "Butler".
      select a.said, regexp_replace(a.said, a.common, '', 'g') as said_core, n.name,
             regexp_replace(regexp_replace(n.name, a.common, '', 'g'), ' s $', ' ') as core
        from cafe a cross join lateral (
          select distinct regexp_replace(private.place_text(x), '( and(?= ))+', '', 'g') as name from unnest(a.names) x where x is not null) n
    ), streets as (
      select s.said, s.street, regexp_replace(regexp_replace(s.street, s.word, ' ', 'g'), s.common, '', 'g') as core
        from (
          select a.said, a.common, '( (road|rd|street|st|lane|avenue|ave|boulevard|blvd|drive|market|plaza|mall|chowk)(?= ))+ ' as word,
                 regexp_replace(private.place_text(p.part), v.number, '', 'g') as street
            from cafe a cross join lateral regexp_split_to_table(coalesce(a.address, ''), '[,;\n]') p(part)
            -- Without the number of the house, the shop or the floor: "13", and "13-C" with the letter or without.
            cross join (values ('( ([a-z]*[0-9]+[a-z0-9]*|shop|plot|house|floor|ground|first|second|third|no|number|near|opposite|off|on|and)(?= ))+'),
                               ('( ([a-z]*[0-9]+[a-z0-9]*( [a-z])?|shop|plot|house|floor|ground|first|second|third|no|number|near|opposite|off|on|and)(?= ))+')
                       ) v(number)
        ) s
       where s.street ~ s.word and btrim(regexp_replace(s.street, s.word, ' ', 'g')) <> ''
    ), numbered as (
      -- A street that has a number for a name: "Street 12", "5th Street".
      select a.said, substring(private.place_text(p.part) from
               ' ((?:street|st|road|rd|lane|avenue|ave) [0-9]+[a-z]?|[0-9]+(?:st|nd|rd|th) (?:street|st|road|rd|lane|avenue|ave))(?= )') as street
        from cafe a cross join lateral regexp_split_to_table(coalesce(a.address, ''), '[,;\n]') p(part)
    )
    select array_remove(array[
      case when exists (
        select 1 from names n cross join lateral (select private.telling_word(n.core) as telling) w
         where private.says_words(n.said, w.telling)
            or ((w.telling is not null or btrim(n.core) ~ ' ')
                and (private.says_words(n.said, n.core) or private.says_words(n.said_core, n.core)))
            -- The whole name. "The Coffee House" is also "Coffee House", and "The Garden" is not every garden.
            or (btrim(n.name) not in ('the', 'cafe', 'caffe', 'coffee', 'lahore', 'a', 'i', 's', 't')
                and private.says_words(n.said, regexp_replace(n.name, '^ the (?=[^ ]+ [^ ])', ' ')))) then 'cafe' end,
      case when exists (select 1 from streets s
                         where private.says_words(s.said, s.street)
                            or (char_length(btrim(s.core)) >= 5 and private.says_words(s.said, s.core)))
             or exists (select 1 from numbered m where private.says_words(m.said, m.street)) then 'street' end
    ], null));
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Whether a text says more than the area does
-- ---------------------------------------------------------------------------
create or replace function private.gives_away(p_text text, p_cafe_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_said constant text := private.place_text(p_text);
begin
  return private.names_place(p_text, p_cafe_id) <> '{}'
      or exists (select 1 from public.cafes c
                  where c.id = p_cafe_id
                    and ((private.says_words(v_said, private.place_text(c.area)) and private.area_tells(c.id))
                      -- Where the city stands alone, the name of the group would say more too.
                      or (private.says_words(v_said, private.place_text(private.area_group(c.area, c.city)))
                          and private.hangout_shown_area(c.area, c.city) is null)));
end;
$$;

-- An event and a text about it. The dates of a run have one title, so it is held against the café of each of them, and
-- against a café that is asked to take one over: what one date hides, no other shows.
create function private.event_gives_away(p_event public.events, p_text text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_ids uuid[] := array[p_event.id];
  v_cafes uuid[] := '{}';
  v_asked uuid[];
begin
  -- It is asked for every row of a list, so in small steps, each of which keeps its plan.
  if private.gives_away(p_text, p_event.cafe_id) then
    return true;
  end if;
  if p_event.series_id is not null then
    select array_agg(o.id), array_agg(distinct o.cafe_id) into v_ids, v_cafes from public.events o where o.series_id = p_event.series_id;
  end if;
  select array_agg(q.cafe_id) into v_asked from public.event_requests q where q.event_id = any (v_ids) and q.status = 'open';
  return exists (
    select 1 from (select distinct x.id from unnest(v_cafes || v_asked) x(id)) k
     where k.id <> p_event.cafe_id and private.gives_away(p_text, k.id));
end;
$$;

-- The one place for what an event is called: every list, notice, link and error has its title from here. The community's
-- name stands in for the title. It is beside it in every answer, so nothing is said by it.
create or replace function private.shown_title(p_event public.events, p_access text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_access is not distinct from 'full' or not private.event_gives_away(p_event, p_event.title) then
    return p_event.title;
  end if;
  return (select 'An event by ' || m.name from public.communities m where m.id = p_event.community_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. A few words in other functions, which are otherwise as they were. A text that is not there exactly once stops the
--    migration.
-- ---------------------------------------------------------------------------
do $$
declare
  v_body text;
  r record;
begin
  for r in
    select x.f, x.was, x.becomes from (values
      -- The group is told with the neighbourhood or in its place, and not where the city stands alone.
      (1, 'public.hangouts_near', 'case when not private.area_tells(c.id) then', 'case when private.hangout_shown_area(c.area, c.city) is not null then'),
      -- The hosts' own list: the description follows the title, and who came is counted without the hosts.
      (2, 'private.organiser_event_item', 'not private.gives_away(p_event.description, p_event.cafe_id)', 'not private.event_gives_away(p_event, p_event.description)'),
      (3, 'private.organiser_event_item', '(select count(*) from public.event_attendance a where a.event_id = p_event.id)', 'private.guests_came(p_event)'),
      -- A form sent twice is known by its id within its own community.
      (4, 'private.write_posting', 'from public.events e where e.id = p_id;' || E'\n' || '    if found then' || E'\n'
          || '      if v_event.community_id <> p_community_id then' || E'\n'
          || '        perform private.refuse_event(''P0002'', ''not_found'', ''no such event'');' || E'\n'
          || '      end if;' || E'\n',
        'from public.events e where e.id = p_id and e.community_id = p_community_id;' || E'\n' || '    if found then' || E'\n'),
      (5, 'private.write_posting', '  -- The form sent twice. An id that is not this community''s says no more than that.', '  -- The form sent twice.')
    ) x(n, f, was, becomes) order by x.n
  loop
    v_body := pg_get_functiondef(r.f::regproc);
    if array_length(string_to_array(v_body, r.was), 1) <> 2 then
      raise exception '% does not have "%" exactly once', r.f, r.was;
    end if;
    execute replace(v_body, r.was, r.becomes);
  end loop;
end $$;

revoke all on function private.telling_word(text), private.event_gives_away(public.events, text) from public, anon, authenticated;
