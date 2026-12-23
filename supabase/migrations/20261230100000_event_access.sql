-- Who sees an event, and who may come (the owner's direction of 23 Dec 2026, section 5; D125, D126).
-- The contract is docs/contracts/events-access.md. The one rule: the server never sends where an event
-- is to somebody who is not verified.
--
--   20261230100000  who sees an event, who may come, and the end of reading the tables directly
--   20261230110000  what is read: the map, the tab, a page, an event, the board
--   20261230120000  what is done: going, walking in, the organiser's tools
--   20261230130000  the barista's scan
--   20261230140000  the notices
--   20261230150000  taking a verification back, and correcting "woman"
--
-- For other jobs, and the only way to ask:
--   private.event_access, private.may_attend, private.require_may_attend
--
-- New refusals. DETAIL holds the word:
--   CF170  no_walk_ins  walk-ins are off for this event
--   CF171  not_on       walk-ins open 30 minutes before the start and close at the end

-- ---------------------------------------------------------------------------
-- An event says who it is for, and apart from that whether the organisers answer each request. The kind
-- "18 and over" is gone: the whole app is. Its events become open ones with approval.
-- ---------------------------------------------------------------------------
alter table public.events
  add column approval boolean not null default false,
  -- Somebody without a place may come while there is room. The organiser turns it on.
  add column walk_ins boolean not null default false;
alter table public.events drop constraint events_audience_check;
update public.events set approval = true where audience <> 'open';
update public.events set audience = 'open' where audience = 'adults';
alter table public.events add constraint events_audience_check check (audience in ('open', 'women'));

-- When this place was taken with "Walk in". Null for every other place.
alter table public.event_rsvps add column walk_in_at timestamptz;

-- ---------------------------------------------------------------------------
-- Nobody but the team reads these tables: a row of events says which café it is.
-- ---------------------------------------------------------------------------
drop policy "events: signed-in people read confirmed and after" on public.events;
drop policy "event_rsvps: read own" on public.event_rsvps;
drop policy "event_attendance: read own" on public.event_attendance;

-- ---------------------------------------------------------------------------
-- Who sees it
-- ---------------------------------------------------------------------------

-- full: everything. locked: title, community, day and private.shown_area. none: as if there were no such event.
-- This one looks at the person only, for telling somebody about an event that has just gone.
create function private.audience_access(p_user uuid, p_event public.events)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_event.audience = 'women' and not (runs.it or works.there or private.is_verified_woman(p_user)) then 'none'
    -- The café is no news to its own staff.
    when works.there or private.is_verified(p_user) then 'full'
    else 'locked'
  end
    from public.communities m
    cross join lateral (
      select exists (select 1 from public.community_roles r
                      where r.community_id = m.id and r.user_id = p_user) as it
    ) runs
    cross join lateral (
      select exists (select 1 from public.cafe_staff s
                      where s.cafe_id = p_event.cafe_id and s.user_id = p_user and s.removed_at is null) as there
    ) works
   where m.id = p_event.community_id
$$;

-- What everything else asks.
create function private.event_access(p_user uuid, p_event public.events)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_event.withdrawn or m.hidden_at is not null then 'none'
              else private.audience_access(p_user, p_event) end
    from public.communities m where m.id = p_event.community_id
$$;

-- Who may hold a place and be checked in. No exception for organisers and staff: seeing is not coming.
create function private.may_attend(p_user uuid, p_event public.events)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_event.audience when 'women' then private.is_verified_woman(p_user)
                               else private.is_verified(p_user) end
$$;

-- For what gives somebody a place. "Verify" only where the person knows of the event and that is what is
-- missing; for everybody else there is no such event, which does not say why.
create function private.require_may_attend(p_user uuid, p_event public.events)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if private.may_attend(p_user, p_event) then
    return;
  end if;
  if private.event_access(p_user, p_event) <> 'none' then
    perform private.require_verified(p_user);
  end if;
  perform private.refuse_event('P0002', 'not_found', 'no such event');
end;
$$;

-- ---------------------------------------------------------------------------
-- A text that says where an event is
-- ---------------------------------------------------------------------------

-- Small letters and digits only, one space around each word.
create function private.place_text(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select ' ' || btrim(regexp_replace(
    translate(lower(coalesce(p_text, '')), 'áàâäãåéèêëíìîïóòôöõúùûüçñ', 'aaaaaaeeeeiiiiooooouuuucn'),
    '[^a-z0-9]+', ' ', 'g')) || ' '
$$;

-- cafe: the café's name, its short name or its brand's, whole or without words like "coffee".
-- street: a street of its address. Empty when the text names neither.
create function private.names_place(p_text text, p_cafe_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  with cafe as (
    select private.place_text(p_text) as said, c.address, array[c.name, c.short_name, b.name] as names,
           -- The neighbourhood in a café's name is not what tells it apart (private.gives_away has the rest).
           '( (the|cafe|caffe|coffee|house|bar|roasters|roastery|bakery|kitchen|lahore|'
             || replace(btrim(private.place_text(c.area)), ' ', '|') || ')(?= ))+' as common
      from public.cafes c join public.brands b on b.id = c.brand_id
     where c.id = p_cafe_id
  ), names as (
    select a.said, n.name, regexp_replace(n.name, a.common, '', 'g') as core
      from cafe a cross join lateral (select distinct private.place_text(x) as name from unnest(a.names) x where x is not null) n
  ), streets as (
    select s.said, s.street, regexp_replace(regexp_replace(s.street, s.word, ' ', 'g'), s.common, '', 'g') as core
      from (
        select a.said, a.common, '( (road|rd|street|st|lane|avenue|ave|boulevard|blvd|drive|market|plaza|mall|chowk)(?= ))+ ' as word,
               -- Without the number of the house, the shop or the floor.
               regexp_replace(private.place_text(p.part),
                 '( ([a-z]*[0-9]+[a-z0-9]*|shop|plot|house|floor|ground|first|second|third|no|number|near|opposite|off|on)(?= ))+', '', 'g') as street
          from cafe a cross join lateral regexp_split_to_table(coalesce(a.address, ''), '[,;\n]') p(part)
      ) s
     where s.street ~ s.word and btrim(regexp_replace(s.street, s.word, ' ', 'g')) <> ''
  )
  select array_remove(array[
    case when exists (select 1 from names n
                       where (char_length(btrim(n.core)) >= 3 and position(n.core in n.said) > 0)
                          -- "The Coffee House" has nothing of its own, so only the whole name counts.
                          or (btrim(n.name) like '% %' and position(n.name in n.said) > 0)) then 'cafe' end,
    case when exists (select 1 from streets s
                       where position(s.street in s.said) > 0
                          or (char_length(btrim(s.core)) >= 5 and position(s.core in s.said) > 0)) then 'street' end
  ], null)
$$;

-- Whether its neighbourhood is as good as the café's name: fewer than two active partner cafés are in it.
-- The one place that decides. Counted at the moment of asking, so it follows cafés that join and leave.
create function private.area_tells(p_cafe_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) from public.cafes o
           where o.status = 'live' and o.city = c.city and o.area = c.area) < 2
    from public.cafes c where c.id = p_cafe_id
$$;

-- What somebody with this access reads for the neighbourhood of an event: the city where it would tell.
create function private.shown_area(p_event public.events, p_access text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_access is distinct from 'full' and private.area_tells(c.id) then c.city else c.area end
    from public.cafes c where c.id = p_event.cafe_id
$$;

-- Whether a text tells where the café is: by its name, its street, or a neighbourhood that is as good.
create function private.gives_away(p_text text, p_cafe_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.names_place(p_text, p_cafe_id) <> '{}'
      or exists (select 1 from public.cafes c
                  where c.id = p_cafe_id and private.area_tells(c.id)
                    and btrim(private.place_text(c.area)) <> ''
                    and position(private.place_text(c.area) in private.place_text(p_text)) > 0)
$$;

-- The title for somebody with this access: the community's name where the title gives the place away.
create function private.shown_title(p_event public.events, p_access text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_access is distinct from 'full' and private.gives_away(p_event.title, p_event.cafe_id)
              then (select m.name from public.communities m where m.id = p_event.community_id)
              else p_event.title end
$$;

revoke all on function
  private.audience_access(uuid, public.events), private.event_access(uuid, public.events),
  private.may_attend(uuid, public.events),
  private.require_may_attend(uuid, public.events), private.place_text(text),
  private.names_place(text, uuid), private.shown_title(public.events, text), private.area_tells(uuid),
  private.shown_area(public.events, text), private.gives_away(text, uuid)
  from public, anon, authenticated;
