-- An account put back by the team while its ban stands: no places at events to come. What is over stays, and so does
-- everything of somebody who is not banned. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('42100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into r;
  exception when others then
    r := sqlstate || ' ' || sqlerrm;
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.archive_of(n integer) returns uuid language sql as $$
  select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(n) order by a.archived_at desc, a.id limit 1
$$;
-- Put back by the team: how many things did not come back.
create function pg_temp.back(who integer) returns text language sql as $$
  select pg_temp.act(9, format('select public.team_put_back_account(%L) ->> ''left''', pg_temp.archive_of(who)))
$$;
-- Person n's places: the last figure of each event, and the status.
create function pg_temp.places(n integer) returns text language sql as $$
  select coalesce(string_agg(right(r.event_id::text, 1) || ' ' || r.status, ', ' order by r.event_id), 'none')
    from public.event_rsvps r where r.user_id = pg_temp.uid(n)
$$;

-- 1 is banned while away, 2 is banned and the ban is lifted, 3 only deleted the account, 9 is the team. 4 to 7 fill the
-- third evening.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300421' || lpad(n::text, 4, '0') from unnest(array[1, 2, 3, 4, 5, 6, 7, 9]) n;
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.uid(101), 'Lantern Roasters', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, address, status)
values (true, pg_temp.uid(102), pg_temp.uid(101), 'Lantern Coffee House', extensions.st_point(74.34, 31.51, 4326)::extensions.geography,
  'Gulberg III', '1 Copperfield Road, Gulberg III', 'live');
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.uid(103), 'Page Turners', 'page-turners-421', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday');
insert into public.events (id, community_id, cafe_id, title, starts_at, ends_at, capacity, status, audience)
select pg_temp.uid(200 + n), pg_temp.uid(103), pg_temp.uid(102), 'Evening ' || n, now() + later, now() + later + interval '2 hours', case n when 3 then 4 else 10 end, 'confirmed', 'open'
  from (values (1, interval '5 days'), (2, interval '-5 days'), (3, interval '6 days')) x(n, later);
insert into public.event_rsvps (event_id, user_id, status) select pg_temp.uid(203), pg_temp.uid(n), 'going' from generate_series(4, 7) n;
insert into public.event_rsvps (event_id, user_id, status, queued_at)
select pg_temp.uid(200 + e), pg_temp.uid(p), case e when 3 then 'waitlist' else 'going' end::public.rsvp_status, case e when 3 then now() end
  from generate_series(1, 3) e, generate_series(1, 3) p;

select private.archive_account(pg_temp.uid(n)) from generate_series(1, 3) n;
select ok(pg_temp.act(9, format('select public.team_ban_person(%L, ''Example'')', pg_temp.uid(n))) !~ '^[0-9A-Z]{5} ', 'the ban reaches a deleted account: ' || n)
  from generate_series(1, 2) n;
select ok(pg_temp.act(9, format('select public.team_lift_ban(%L)', pg_temp.uid(2))) !~ '^[0-9A-Z]{5} ', 'one of them is lifted');

select is(pg_temp.back(1), '2', 'put back while banned: two things stay behind');
select is(pg_temp.places(1), '2 going', 'no place and no waitlist at what is still to come; what is over stays');
select is(private.is_banned(pg_temp.uid(1)), true, 'the ban stands');
select is(pg_temp.back(2), '0', 'put back after the ban was lifted: all of it');
select is(pg_temp.places(2), '1 going, 2 going, 3 waitlist', 'their places too');
select is(pg_temp.back(3), '0', 'somebody never banned');
select is(pg_temp.places(3), '1 going, 2 going, 3 waitlist', 'gets everything back as before');

select * from finish();
rollback;
