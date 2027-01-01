-- A café that is open day and night refused an event that runs past midnight, because each day's hours were looked at alone.
-- Hours that touch are one stretch now: 24 hours on Friday and on Saturday, or until midnight and again from midnight.
create or replace function private.inside_cafe_hours(p_hours jsonb, p_starts_at timestamptz, p_ends_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_hours = '{}'::jsonb or coalesce((
    select range_agg(tsrange(t.opens, t.closes + case when t.closes <= t.opens then interval '1 day' else interval '0' end))
             @> tsrange(min(l.starts), min(l.ends))
      from (select p_starts_at at time zone 'Asia/Karachi' as starts,
                   p_ends_at at time zone 'Asia/Karachi' as ends) l
      -- From the day before, for a café still open after midnight, to the day it ends.
      cross join lateral generate_series(l.starts::date - 1, l.ends::date, interval '1 day') g(at)
      cross join lateral (select g.at::date as day) d
      cross join lateral (
        select p_hours -> (array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])
                 [extract(isodow from d.day)::integer] as spans) w
      cross join lateral jsonb_array_elements(
        case jsonb_typeof(w.spans) when 'array' then w.spans else '[]'::jsonb end) h(span)
      cross join lateral (select d.day + (h.span ->> 0)::time as opens,
                                 d.day + (h.span ->> 1)::time as closes) t
  ), false)
$$;
