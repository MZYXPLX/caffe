-- A community request of somebody who signed in with Google, and has no phone number, is approved while phone codes are
-- off, as in production. The rest of the requests is in test 47. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('32100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- As person n. What it answers, or "code word" of the refusal.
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

-- 1 asks for a community, 9 is the team.
insert into auth.users (id, email) select pg_temp.uid(n), n || '.t321@example.com' from unnest(array[1, 9]) n;
update public.users set display_name = 'Person ' || right(id::text, 1), phone = null where id in (pg_temp.uid(1), pg_temp.uid(9));
insert into public.admins (user_id) values (pg_temp.uid(9));
update private.sign_in_settings set phone_codes = false;

select isnt(pg_temp.act(1, $$select public.submit_community_request('Paper Boats 321', 'Writing', 'We fold and write.',
  'instagram.com/paper.boats.example', '10 to 15', 'Every Sunday')$$), '', 'somebody without a phone number asks for a community');
create temp table made as
  select pg_temp.act(9, format('select public.team_approve_community_request(%L, %L, %L, %L, %L, %L, %L, %L, %L)',
    (select q.id from private.community_requests q where q.user_id = pg_temp.uid(1)),
    'paper-boats-321', 'Writing circle', 'Writing', 'Gulberg III', 'Every Sunday', 'We fold and write.', '', ' Person O ')) as id;
select matches((select id from made), '^[0-9a-f-]{36}$', 'the team approves it');
select results_eq(
  $$select r.user_id, r.role::text, r.display_name from public.community_roles r where r.community_id::text = (select id from made)$$,
  $$values (pg_temp.uid(1), 'organiser', 'Person O')$$, 'who sent it runs it, under the name the team gave');
select is((select count(*)::integer from public.community_members m where m.community_id::text = (select id from made) and m.user_id = pg_temp.uid(1)),
  1, 'and is a member');
select is((select q.status::text from private.community_requests q where q.user_id = pg_temp.uid(1)), 'approved', 'the request is answered');
select is(pg_temp.act(9, format('select public.team_approve_community_request(%L, %L, %L, %L, %L, %L, %L, %L, %L)',
  (select q.id from private.community_requests q where q.user_id = pg_temp.uid(1)),
  'paper-boats-321-b', 'Writing circle', 'Writing', 'Gulberg III', 'Every Sunday', '', '', 'Person O')) ~ '^[0-9a-f-]{36}$', false, 'and only once');

select * from finish();
rollback;
