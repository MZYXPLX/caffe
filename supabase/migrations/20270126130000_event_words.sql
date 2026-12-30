-- An event can be at any active café, with a punch card or without one (docs/LAUNCH-FLOWS.md, "Two kinds of café").
-- What somebody who is not verified may read of it stays: docs/contracts/events-access.md.
--
--   20270126130000  the words: the area counts every active café, and a title that gives the café away
--   20270126140000  the day: nothing that moves with the clock, and one for women is nowhere
--   20270126150000  hosts take no place
--   20270126160000  the team: a list of events, and cancelling one
--
-- What is asked for every row stays plpgsql, which keeps its plan (20270116100000_load_fixes.sql, test 185).

-- ---------------------------------------------------------------------------
-- 1. The area. It says which café an event is at when only one there could be meant: any active one of the city now.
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
  return (
    select (select count(*) from public.cafes o
             where o.status = 'live' and o.city = c.city and o.area = c.area) < 2
      from public.cafes c where c.id = p_cafe_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. A text without what can be typed in more than one way: capitals, accents (also one typed as a sign of its own),
--    wide letters, punctuation. Single spaces, one at each end.
-- ---------------------------------------------------------------------------
create or replace function private.place_text(p_text text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  return ' ' || btrim(regexp_replace(
    replace(replace(replace(
      translate(lower(regexp_replace(normalize(coalesce(p_text, ''), nfkd), '[\u0300-\u036f]', '', 'g')), 'øłđðħı', 'olddhi'),
      'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe'),
    '[^a-z0-9]+', ' ', 'g')) || ' ';
end;
$$;

-- Whether these words stand in that text, both as private.place_text gives them: as whole words, with the spaces
-- anywhere ("Booknook", "Book Nook"), and with an s after them ("Juniper's").
create function private.says_words(p_said text, p_words text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_letters constant text := replace(p_words, ' ', '');
begin
  -- The quick answer first: most texts do not have the letters at all.
  if coalesce(v_letters, '') = '' or position(v_letters in replace(p_said, ' ', '')) = 0 then
    return false;
  end if;
  return p_said ~ (' ' || regexp_replace(v_letters, '(.)(?=.)', '\1 ?', 'g') || '( ?s)? ');
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Whether a text names the café or its street. A café without a brand has a name too.
-- ---------------------------------------------------------------------------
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
        select 1 from names n
         where case
           -- One letter alone says nothing when it is a word, or what is left of one.
           when btrim(n.core) not in ('', 'a', 'i', 's', 't')
             then private.says_words(n.said, n.core) or private.says_words(n.said_core, n.core) or private.says_words(n.said, n.name)
           -- "The Coffee House" has nothing of its own, so only the whole name counts.
           else btrim(n.name) not in ('the', 'cafe', 'caffe', 'coffee', 'lahore', 'a', 'i', 's', 't')
                and private.says_words(n.said, regexp_replace(n.name, '^ the (?=.* )', ' ')) end) then 'cafe' end,
      case when exists (select 1 from streets s
                         where private.says_words(s.said, s.street)
                            or (char_length(btrim(s.core)) >= 5 and private.says_words(s.said, s.core)))
             or exists (select 1 from numbered m where private.says_words(m.said, m.street)) then 'street' end
    ], null));
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. What an event is called for somebody who may not know where it is. The one place: every list, notice, link and
--    error has its title from here.
-- ---------------------------------------------------------------------------
create or replace function private.gives_away(p_text text, p_cafe_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return private.names_place(p_text, p_cafe_id) <> '{}'
      or exists (select 1 from public.cafes c
                  where c.id = p_cafe_id and private.area_tells(c.id)
                    and private.says_words(private.place_text(p_text), private.place_text(c.area)));
end;
$$;

create or replace function private.shown_title(p_event public.events, p_access text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_access is not distinct from 'full' or not coalesce(private.gives_away(p_event.title, p_event.cafe_id), false) then
    return p_event.title;
  end if;
  return (
    -- A community called after the café would say it again.
    select case when private.gives_away(m.name, p_event.cafe_id) then 'An event by a community' else 'An event by ' || m.name end
      from public.communities m where m.id = p_event.community_id);
end;
$$;

-- In a sentence: "You are going to an event by Margin Notes". A text that is not there exactly once stops the migration.
do $$
declare
  v_body text := pg_get_functiondef('private.tell'::regproc);
  c_was constant text := '  insert into public.notifications (user_id, kind, title, body, target, source_key, created_at)';
begin
  if array_length(string_to_array(v_body, c_was), 1) <> 2 then
    raise exception 'private.tell does not have "%" exactly once', c_was;
  end if;
  execute replace(v_body, c_was, '  -- What stands for a title that gives the café away starts with a capital only where the sentence does.
  p_title := regexp_replace(p_title, ''(?<=[a-z:,] )An event by '', ''an event by '', ''g'');
  p_body := regexp_replace(p_body, ''(?<=[a-z:,] )An event by '', ''an event by '', ''g'');
  p_push_title := regexp_replace(p_push_title, ''(?<=[a-z:,] )An event by '', ''an event by '', ''g'');
  p_push_body := regexp_replace(p_push_body, ''(?<=[a-z:,] )An event by '', ''an event by '', ''g'');
' || c_was);
end $$;

revoke all on function private.says_words(text, text) from public, anon, authenticated;
