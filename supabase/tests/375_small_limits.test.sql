-- Two small limits, and a hidden community's members (20270220150000). Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('37500000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
insert into auth.users (id, phone) select pg_temp.uid(n), '92300375' || lpad(n::text, 4, '0') from generate_series(1, 9) n;
insert into public.admins (user_id) values (pg_temp.uid(9));

-- Phones: 100 a day.
create function pg_temp.phones(n integer, p_times integer) returns text language plpgsql as $$
declare
  r text;
begin
  for i in 1 .. p_times loop
    r := pg_temp.act(n, 'select device_id from public.register_device(''android'')');
    if r like 'CF%' then return i || ' ' || r; end if;
  end loop;
  return 'all';
end $$;
select is(pg_temp.phones(1, 100), 'all', 'a hundred phones');
select is(pg_temp.phones(1, 1), '1 CF122 day', 'and no more that day');
select is((select count(*) || ' ' || count(*) filter (where d.revoked_at is null) from public.devices d where d.user_id = pg_temp.uid(1)), '100 1', 'the last one goes on working');
select is(pg_temp.phones(2, 1), 'all', 'for somebody else nothing changed');
update private.chat_counts set since = since - interval '1 day' where user_id = pg_temp.uid(1);
select is(pg_temp.phones(1, 1), 'all', 'the next day it goes on');

-- The numbers of verification: 20 a day for each step and person, without a refusal.
create function pg_temp.seen(p_step text) returns integer language sql as $$
  select coalesce(sum(k.n), 0)::integer from private.verification_counts k where k.step = p_step and k.day = private.lahore_date(now())
$$;
create temporary table counted as select pg_temp.seen('seen') as seen, pg_temp.seen('not_now') as not_now;
select is(string_agg(distinct coalesce(pg_temp.act(3, 'select public.count_verification_step(''seen'')'), 'null'), ' '), '', 'fifty times, never refused') from generate_series(1, 50);
select is(pg_temp.seen('seen') - (select seen from counted), 20, 'twenty are counted');
select is(pg_temp.act(3, 'select public.count_verification_step(''not_now'')'), '', 'the other step');
select is(pg_temp.seen('not_now') - (select not_now from counted), 1, 'counts by itself');
select is(pg_temp.act(4, 'select public.count_verification_step(''seen'')'), '', 'somebody else');
select is(pg_temp.seen('seen') - (select seen from counted), 21, 'counts too');
select is(pg_temp.act(4, 'select public.count_verification_step(''other'')'), '22023 step', 'an unknown step is refused as before');

-- Members of a hidden community: as if it did not exist, but for the team.
insert into public.communities (id, name, slug, kind, tag, area, often) values (pg_temp.uid(50), 'Limit Readers', 'limit-readers', 'Book circle', 'Books', 'Old Town', 'Every Sunday');
insert into public.community_members (community_id, user_id) select pg_temp.uid(50), pg_temp.uid(n) from generate_series(1, 7) n;
create function pg_temp.members(n integer, p_id uuid) returns text language sql as $$
  select pg_temp.act(n, format('select public.member_count(jsonb_populate_record(null::public.communities, jsonb_build_object(''id'', %L::text)))', p_id))
$$;
select is(pg_temp.members(8, pg_temp.uid(50)), '7', 'seven members');
update public.communities set hidden_at = now() where id = pg_temp.uid(50);
select is(pg_temp.members(8, pg_temp.uid(50)), pg_temp.members(8, pg_temp.uid(51)), 'hidden, it answers as one that does not exist');
select is(pg_temp.members(8, pg_temp.uid(51)), '0', 'which is none');
select is(pg_temp.members(1, pg_temp.uid(50)), '0', 'also to somebody who was in it');
select is(pg_temp.members(9, pg_temp.uid(50)), '7', 'the team still reads it');
select * from finish();
rollback;
