-- The admin's communities page: who may write, adding an organiser by number, at most three, and
-- the last one leaving only on purpose.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('40000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.com(n integer) returns uuid language sql immutable as $$
  select ('d4000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
-- The refusal's own word, or 'none' when the call went through.
create function pg_temp.refusal(p_sql text) returns text language plpgsql as $$
declare v_detail text;
begin
  execute p_sql;
  return 'none';
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  return v_detail;
end $$;

-- Fixtures, all invented. Person 9 is on the team, person 2 has already joined community 1.
insert into auth.users (id, phone)
select pg_temp.uid(n), '9230040000' || lpad(n::text, 2, '0') from generate_series(1, 9) n;
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.communities (id, name, slug, kind, tag, area, often)
values (pg_temp.com(1), 'Team Page Circle', 'team-page-circle', 'Book circle', 'Books', 'Test Area', 'Every Thursday');
insert into public.community_members (community_id, user_id) values (pg_temp.com(1), pg_temp.uid(2));

-- Only the team.
select ok(not has_function_privilege('anon', 'public.team_add_organiser(uuid,text,public.community_role,text)', 'execute'),
  'signed out: no adding');
select ok(not has_function_privilege('anon', 'public.team_remove_organiser(uuid,uuid,boolean)', 'execute'),
  'signed out: no removing');
select pg_temp.login(1);
select throws_ok($$ select public.team_add_organiser(pg_temp.com(1), '+923004000001', 'organiser', 'Asad K') $$,
  '42501', null, 'a customer cannot make themselves an organiser');
select throws_ok($$ select public.team_remove_organiser(pg_temp.com(1), pg_temp.uid(1), true) $$,
  '42501', null, 'nor remove one');
select throws_ok($$ insert into public.communities (name, slug, kind, tag, area, often)
    values ('Mine', 'mine-only', 'Run crew', 'Running', 'Test Area', 'Daily') $$,
  '42501', null, 'nor create a community');

-- The team creates and edits under row security.
select pg_temp.login(9);
select lives_ok($$ insert into public.communities (id, name, slug, kind, tag, area, often)
    values (pg_temp.com(2), 'Second Circle', 'second-circle', 'Run crew', 'Running', 'Test Area', 'Daily') $$,
  'the team creates a community');
select lives_ok($$ update public.communities set about = repeat('a', 400) where id = pg_temp.com(2) $$, 'an About of 400');
select throws_ok($$ update public.communities set about = repeat('a', 401) where id = pg_temp.com(2) $$,
  '23514', null, 'and no longer');
select throws_ok($$ update public.communities set slug = 'team-page-circle' where id = pg_temp.com(2) $$,
  '23505', null, 'a link belongs to one community');

-- Adding by number.
select throws_ok($$ select public.team_add_organiser(pg_temp.com(8), '+923004000001', 'organiser', 'Asad K') $$,
  'P0002', null, 'no such community');
select is(pg_temp.refusal($$ select public.team_add_organiser(pg_temp.com(1), '+923004000077', 'organiser', 'Nobody') $$),
  'no_account', 'a number nobody signed in with');
select lives_ok($$ select public.team_add_organiser(pg_temp.com(1), '+923004000001', 'organiser', ' Asad K ') $$,
  'an organiser who had not joined');
select lives_ok($$ select public.team_add_organiser(pg_temp.com(1), '+923004000002', 'co-host', 'Beena S') $$,
  'a co-host who had');
select results_eq($$ select user_id, role::text, display_name from public.community_roles
    where community_id = pg_temp.com(1) order by user_id $$,
  $$ values (pg_temp.uid(1), 'organiser', 'Asad K'), (pg_temp.uid(2), 'co-host', 'Beena S') $$, 'both with their role and name');
select is((select public.member_count(c) from public.communities c where id = pg_temp.com(1)), 2, 'both are members, once each');
select is(pg_temp.refusal($$ select public.team_add_organiser(pg_temp.com(1), '+923004000002', 'organiser', 'Beena S') $$),
  'already_runs', 'the same person twice');
select throws_ok($$ select public.team_add_organiser(pg_temp.com(1), '+923004000003', 'organiser', repeat('n', 61)) $$,
  '23514', null, 'a name of more than 60');
select is((select public.member_count(c) from public.communities c where id = pg_temp.com(1)), 2, 'a refusal writes nothing');
select lives_ok($$ select public.team_add_organiser(pg_temp.com(1), '+923004000003', 'co-host', 'Careem B') $$, 'a third');
select is(pg_temp.refusal($$ select public.team_add_organiser(pg_temp.com(1), '+923004000004', 'co-host', 'Dua M') $$),
  'three_already', 'never a fourth');

-- Changing a role.
select lives_ok($$ update public.community_roles set role = 'organiser'
    where community_id = pg_temp.com(1) and user_id = pg_temp.uid(3) $$, 'the team changes a role with three there');
select is((select role::text from public.community_roles where community_id = pg_temp.com(1) and user_id = pg_temp.uid(3)),
  'organiser', 'and it is saved');

-- Removing.
select is(pg_temp.refusal($$ select public.team_remove_organiser(pg_temp.com(1), pg_temp.uid(4), false) $$),
  'not_found', 'someone who does not run it');
select public.team_remove_organiser(pg_temp.com(1), pg_temp.uid(3), false);
select public.team_remove_organiser(pg_temp.com(1), pg_temp.uid(2), false);
select is(pg_temp.refusal($$ select public.team_remove_organiser(pg_temp.com(1), pg_temp.uid(1), false) $$),
  'last_one', 'the last one does not go by accident');
select is(pg_temp.refusal($$ select public.team_remove_organiser(pg_temp.com(1), pg_temp.uid(1), null) $$),
  'last_one', 'null is not a yes');
select lives_ok($$ select public.team_remove_organiser(pg_temp.com(1), pg_temp.uid(1), true) $$, 'on purpose they do');
select is((select count(*) from public.community_roles where community_id = pg_temp.com(1)), 0::bigint, 'nobody runs it now');
select is((select public.member_count(c) from public.communities c where id = pg_temp.com(1)), 3, 'all three stay members');

select * from finish();
rollback;
