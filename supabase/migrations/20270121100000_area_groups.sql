-- Which group a neighbourhood belongs to: Gulberg holds Gulberg II and Gulberg III, DHA holds DHA Phase 5.
-- Search uses it, and "near you" will. Ranks do not: a café is ranked in its exact neighbourhood, as before.
--
-- A group is the neighbourhood's name without its number, phase, block or sector, so a new one needs no work.
-- Where that is wrong the team says what is right, and only that is kept here.
create table private.area_groups (
  city text not null,
  area text not null,
  group_name text not null check (char_length(btrim(group_name)) between 1 and 60),
  changed_at timestamptz not null default now(),
  primary key (city, area)
);
alter table private.area_groups enable row level security;
revoke all on table private.area_groups from public, anon, authenticated;

-- Gulberg III, Gulberg 3 and Gulberg-III are Gulberg; DHA Phase 5, Phase 5, DHA and DHA Phase 5 Block C are DHA;
-- Johar Town Block G1 and Johar Town G1 Block are Johar Town. A name that is nothing else stays as it is.
create function private.area_group_name(p_area text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(nullif(btrim(regexp_replace(btrim(regexp_replace(regexp_replace(p_area,
      '(^|[[:space:],/-]+)((phase|block|sector)[[:space:].-]*([0-9]{1,3}[a-z]?|[ivx]+|[a-z]{1,2}[0-9]{0,2})|ph[[:space:].-]*[0-9]{1,2})\M', ' ', 'gi'),
      '[[:space:],/-]+[a-z]{1,2}[0-9]{0,2}[[:space:]-]+block\M', ' ', 'gi'), ' ,/-'),
      '[[:space:],/-]+([0-9]{1,3}[a-z]?|[ivx]+)$', '', 'i'), ' ,/-'), ''), p_area)
$$;

-- The one to ask. Two neighbourhoods are near each other when their groups are the same.
create function private.area_group(p_area text, p_city text default 'Lahore')
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select g.group_name from private.area_groups g where g.city = p_city and g.area = p_area),
                  private.area_group_name(p_area))
$$;

-- For the team: every neighbourhood with a café, live or not, its group, and whether the team set it.
create function public.team_area_groups(p_city text default 'Lahore')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_team();
  return coalesce((
    select jsonb_agg(jsonb_build_object('area', t.area, 'group', private.area_group(t.area, p_city), 'cafes', t.cafes,
             'corrected', exists (select 1 from private.area_groups g where g.city = p_city and g.area = t.area))
             order by private.area_group(t.area, p_city), t.area)
      from (select c.area, count(*)::integer as cafes from public.cafes c where c.city = p_city group by c.area) t
  ), '[]');
end;
$$;

-- An empty group takes the team's own away: the neighbourhood is grouped by its name again.
create function public.team_set_area_group(p_area text, p_group text, p_city text default 'Lahore')
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group constant text := private.one_line(p_group);
begin
  perform private.require_team();
  if not exists (select 1 from public.cafes c where c.city = p_city and c.area = p_area) then
    perform private.refuse_event('P0002', 'area', 'no café is in this neighbourhood');
  end if;
  if char_length(v_group) > 60 then
    perform private.refuse_event('22023', 'group', 'a group has up to 60 characters');
  end if;
  if v_group = '' then
    delete from private.area_groups g where g.city = p_city and g.area = p_area;
  else
    insert into private.area_groups (city, area, group_name) values (p_city, p_area, v_group)
    on conflict (city, area) do update set group_name = excluded.group_name, changed_at = now();
  end if;
end;
$$;

revoke all on function private.area_group_name(text), private.area_group(text, text), public.team_area_groups(text),
  public.team_set_area_group(text, text, text) from public, anon, authenticated;
grant execute on function public.team_area_groups(text), public.team_set_area_group(text, text, text) to authenticated, service_role;
