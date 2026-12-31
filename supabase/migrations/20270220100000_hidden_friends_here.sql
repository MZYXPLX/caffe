-- "Allow friends to see you're here" is for the friends a person did not hide (docs/contracts/check-in.md). To somebody
-- they hid it is as if they had said "Not now".
--
-- Replaced, with only this addition:
--   public.friends_at_cafes   from 20270125110000_hangouts_now_reads.sql
--
-- A hangout that is on now needs no change: private.hangout_access keeps it from who was hidden, and who is in it with them
-- goes on seeing the place, as with every hangout two people are in (docs/contracts/hangouts.md).

create or replace function public.friends_at_cafes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user constant uuid := private.require_signed_in();
begin
  if private.is_suspended(v_user) or private.is_banned(v_user) then
    return jsonb_build_object('friends', '[]'::jsonb);
  end if;
  return (
    -- First who is anywhere, along the index, so that the questions about a person are asked for those few.
    with here as materialized (
      select k.user_id, k.cafe_id, k.share, k.ends_at, least(k.ends_at, k.created_at + interval '2 hours') as two_hours
        from (select case when x.person_a = v_user then x.person_b else x.person_a end as friend_id
                from private.friends x where v_user in (x.person_a, x.person_b)) f
        join private.check_ins k on k.user_id = f.friend_id and k.left_at is null
       where k.ends_at > now()
    ), hosting as materialized (
      select h.user_id
        from here h
       where exists (select 1 from private.hangouts x
                      where x.starter_id = h.user_id and private.hangout_is_now(x) and private.hangout_place(v_user, x) is not null)
    ), shown as (
      select h.user_id, h.cafe_id,
             case when h.user_id in (select g.user_id from hosting g) then h.ends_at
                  -- For whom they hid, a yes is a "Not now".
                  when h.share and h.two_hours > now()
                       and not exists (select 1 from public.hidden_people p where p.user_id = h.user_id and p.hidden_user_id = v_user)
                    then h.two_hours end as until
        from here h
    ), seen as materialized (
      select s.cafe_id, s.until, private.person_tag(v_user, s.user_id) as person
        from shown s
       where s.until is not null
         and private.are_friends(v_user, s.user_id)
         and private.is_person(s.user_id)
         and not private.is_suspended(s.user_id)
         and not private.is_banned(s.user_id)
    )
    select jsonb_build_object('friends', coalesce(jsonb_agg(jsonb_build_object(
             'person', s.person,
             'cafe', jsonb_build_object('id', c.id, 'name', c.name, 'area', c.area),
             'until', s.until)
             order by lower(s.person ->> 'name'), s.person ->> 'id'), '[]'::jsonb))
      from seen s
      join public.cafes c on c.id = s.cafe_id and c.status = 'live');
end;
$$;
