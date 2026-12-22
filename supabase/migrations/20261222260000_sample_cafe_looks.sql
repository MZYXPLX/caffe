-- C2: the look and the opening date of every sample café (D105). private.sample_dress_cafes gives the
-- cafés private.sample_load made a building, a paint, a live_at and, where the list has one, a short
-- name. sample_load calls it last; it can also be called on a world that is already loaded, where it
-- changes nothing else. See "Looks and opening dates" in supabase/README.md.
--
-- Everything follows from the seed, the cafés, the moment of loading and the first visits, so a
-- second call with the same seed changes nothing, also days later.

create function private.sample_dress_cafes(p_seed integer default 1)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_loaded timestamptz;
  v_changed integer;
begin
  perform private.sample_guard();
  if p_seed is null then
    raise exception 'give a seed number' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('commotion.sample'));

  -- When the world was loaded: each load makes its people anew, and nobody can sign in as one.
  select min(a.updated_at) into v_loaded
    from auth.users a join private.sample_rows s on s.kind = 'user' and s.id = a.id;
  if v_loaded is null then
    raise exception 'the sample world is not loaded' using errcode = '55000';
  end if;

  with cafe as (
    select c.id, c.name, c.area, c.brand_id, c.created_at, count(*) over () as total,
           -- Numbered area by area. Taking the buildings and the paints in turn along these numbers
           -- uses each about equally often, and any six cafés in a row differ in both.
           (row_number() over (order by private.sample_rand(p_seed, 'dress/area/' || c.city || '/' || c.area), c.city, c.area,
                                        private.sample_rand(p_seed, 'dress/' || c.id), c.id) - 1)::integer as i,
           -- The first thing that happened here, whoever it was.
           least((select min(v.created_at) from public.visits v where v.cafe_id = c.id),
                 (select min(e.starts_at) from public.events e where e.cafe_id = c.id)) as first_at
      from private.sample_rows s
      join public.cafes c on c.id = s.id
     where s.kind = 'cafe'
  ), fresh as (
    -- One in eight is new: of the cafés whose visits allow it, the ones the loader added last.
    select t.id
      from (select c.id, c.total, row_number() over (
                     order by c.created_at desc, private.sample_rand(p_seed, 'dress/new/' || c.id), c.id) as place
              from cafe c
             where c.first_at is null or c.first_at > v_loaded - interval '26 days') t
     where t.place <= greatest(1, round(t.total / 8.0))
  ), dressed as (
    select c.id,
           (select array_agg(b.b order by private.sample_rand(p_seed, 'dress/building/' || b.b), b.b)
              from unnest(enum_range(null::public.cafe_building)) b(b))[c.i % 8 + 1] as building,
           (select array_agg(p.p order by private.sample_rand(p_seed, 'dress/paint/' || p.p), p.p)
              from unnest(enum_range(null::public.cafe_paint)) p(p))[c.i % 6 + 1] as paint,
           -- New: 2 to 28 days before the load. The rest: 2 to 14 months. Always at least a day
           -- before the first visit.
           date_trunc('second', least(
             v_loaded - case when f.id is not null
               then interval '2 days' + private.sample_rand(p_seed, 'dress/live/' || c.id) * interval '22 days'
               else interval '60 days' + private.sample_rand(p_seed, 'dress/live/' || c.id) * interval '365 days' end,
             c.first_at - interval '1 day' - private.sample_rand(p_seed, 'dress/before/' || c.id) * interval '1 day')) as live_at,
           -- "Oakline Model Town" of the brand Oakline goes by Oakline, unless the area has another.
           case when lower(left(c.name, char_length(b.name))) = lower(b.name)
                 and substr(c.name, char_length(b.name) + 1) ~ '^[ ,(|-]'
                 and char_length(b.name) <= 40
                 and not exists (select 1 from public.cafes o
                                  where o.brand_id = c.brand_id and o.area = c.area and o.id <> c.id)
                then b.name end as short_name
      from cafe c
      join public.brands b on b.id = c.brand_id
      left join fresh f on f.id = c.id
  )
  update public.cafes c
     set building = d.building, paint = d.paint, live_at = d.live_at,
         short_name = coalesce(c.short_name, d.short_name)
    from dressed d
   where d.id = c.id
     and (c.building, c.paint, c.live_at, c.short_name)
         is distinct from (d.building, d.paint, d.live_at, coalesce(c.short_name, d.short_name));
  get diagnostics v_changed = row_count;

  -- The trigger on cafes stamped the change above, but this is the look as first added.
  update public.cafes c set look_changed_at = null
   where c.look_changed_at is not null
     and c.id in (select s.id from private.sample_rows s where s.kind = 'cafe');

  return (
    select jsonb_build_object(
             'cafes', count(*),
             'changed', v_changed,
             'new', count(*) filter (where c.live_at > now() - interval '30 days'),
             'short_names', count(c.short_name))
      from private.sample_rows s
      join public.cafes c on c.id = s.id
     where s.kind = 'cafe');
end;
$$;

revoke all on function private.sample_dress_cafes(integer) from public, anon, authenticated;

-- As in 20261222190000_sample_data.sql, with one more call after sample_attendance.
create or replace function private.sample_load(p_cafes jsonb, p_communities jsonb, p_seed integer default 1)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_unloaded jsonb;
begin
  perform private.sample_guard();
  if jsonb_typeof(p_cafes) is distinct from 'array' or jsonb_typeof(p_communities) is distinct from 'array'
     or p_seed is null then
    raise exception 'give a list of cafés, a list of communities and a seed number' using errcode = '22023';
  end if;
  if jsonb_array_length(p_cafes) not between 1 and 100 or jsonb_array_length(p_communities) > 30 then
    raise exception 'give 1 to 100 cafés and at most 30 communities' using errcode = '22023';
  end if;

  v_unloaded := private.sample_unload();

  -- A later job adds its section here, in a function of its own (supabase/README.md).
  perform private.sample_cafes(p_cafes, p_seed);
  perform private.sample_people(p_seed);
  perform private.sample_history(p_seed);
  perform private.sample_communities(p_communities, p_seed);
  perform private.sample_attendance(p_seed);
  perform private.sample_dress_cafes(p_seed);

  return (
    with mine as (select s.id from private.sample_rows s where s.kind = 'user')
    select jsonb_build_object(
      'people', (select count(*) from mine),
      'visits', (select count(*) from public.visits v where v.user_id in (select id from mine)),
      'drinks', (select sum(v.drinks) from public.visits v where v.user_id in (select id from mine)),
      'cards', (select count(*) from public.cards c where c.user_id in (select id from mine)),
      'rewards', (select count(*) from public.rewards w where w.user_id in (select id from mine)),
      'rewards_redeemed', (select count(w.redeemed_at) from public.rewards w where w.user_id in (select id from mine)),
      'xp', (select sum(x.delta) from public.xp_ledger x where x.user_id in (select id from mine)),
      'members', (select count(*) from public.community_members m where m.user_id in (select id from mine)),
      'going', (select count(*) from public.event_rsvps x where x.status = 'going' and x.user_id in (select id from mine)),
      'attended', (select count(*) from public.event_attendance a where a.user_id in (select id from mine)),
      'kept_from_before', v_unloaded -> 'kept')
    || (select jsonb_object_agg(t.kind, t.total)
          from (select s.kind, count(*) as total from private.sample_rows s where s.kind <> 'user' group by s.kind) t)
  );
end;
$$;
