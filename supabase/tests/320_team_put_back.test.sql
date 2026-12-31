-- The team puts a deleted account back in the admin: who may, what the list says, and what is refused. What comes back is
-- in test 46. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('32000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- As person n; 0 is signed out. What it answers, or "code word" of the refusal.
create function pg_temp.act(n integer, q text) returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', case n when 0 then '{"role": "anon"}'
    else jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case n when 0 then 'anon' else 'authenticated' end, true);
  begin
    execute q into r;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
    r := btrim(v_state || ' ' || coalesce(v_detail, ''));
  end;
  perform set_config('role', 'postgres', true);
  return r;
end $$;
create function pg_temp.archive_of(n integer) returns uuid language sql as $$
  select a.id from private.archived_accounts a where a.user_id = pg_temp.uid(n) order by a.archived_at desc, a.id limit 1
$$;
create function pg_temp.back(n integer, who integer) returns text language sql as $$
  select pg_temp.act(n, format('select public.team_put_back_account(%L)', pg_temp.archive_of(who)))
$$;
-- The names in the list, the newest first.
create function pg_temp.names(p_search text default '') returns text language sql as $$
  select coalesce(string_agg(coalesce(x.value ->> 'name', '-'), ', ' order by x.o), '')
    from jsonb_array_elements(pg_temp.act(9, format('select public.team_deleted_accounts(%L)', p_search))::jsonb) with ordinality x(value, o)
$$;

-- 1 to 4 delete their accounts, 4 without a name; 8 checks verifications, 9 is the team.
insert into auth.users (id, phone) select pg_temp.uid(n), '92300320' || lpad(n::text, 4, '0') from unnest(array[1, 2, 3, 4, 8, 9]) n;
update public.users set display_name = case right(id::text, 1) when '1' then 'Amna Example' when '2' then 'Bilal Example' when '3' then 'Zara Example' end
 where id::text like '32000000-%' and right(id::text, 1) in ('1', '2', '3');
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into private.verification_reviewers (user_id) values (pg_temp.uid(8));

select is(pg_temp.act(9, 'select public.team_deleted_accounts()'), '[]', 'nobody deleted their account yet');

select private.archive_account(pg_temp.uid(n)) from generate_series(1, 4) n;
update private.archived_accounts a set archived_at = now() - make_interval(days => right(a.user_id::text, 1)::integer),
       erase_after = now() + make_interval(days => 30 - right(a.user_id::text, 1)::integer)
 where a.user_id::text like '32000000-%';

select is(pg_temp.names(), 'Amna Example, Bilal Example, Zara Example, -', 'the newest first, also one without a name');
select is(pg_temp.names('BILAL'), 'Bilal Example', 'found by name');
select is(pg_temp.names('nobody at all'), '', 'a name that is not there');
select is((select string_agg(k, ' ' order by k) from jsonb_object_keys(pg_temp.act(9, 'select public.team_deleted_accounts()')::jsonb -> 0) k),
  'banned deleted_at erase_after id name since', 'no number, no address and no person id');
select ok((pg_temp.act(9, 'select public.team_deleted_accounts()')::jsonb -> 0 ->> 'erase_after')::timestamptz > now() + interval '28 days',
  'it says until when');

select is(pg_temp.act(n, 'select public.team_deleted_accounts()'), '42501', 'the list is not for ' || who)
  from (values (0, 'somebody signed out'), (8, 'a reviewer')) t(n, who);
select is(pg_temp.back(n, 1), '42501', 'putting back is not for ' || who)
  from (values (0, 'somebody signed out'), (8, 'a reviewer')) t(n, who);
select ok(not exists (select 1 from auth.users u where u.id = pg_temp.uid(1)), 'and nothing came back');

select is(pg_temp.back(9, 1), '{"left": 0}', 'the team puts it back, and nothing is missing');
select is((select u.display_name from public.users u where u.id = pg_temp.uid(1)), 'Amna Example', 'the person is there again');
select is(pg_temp.names(), 'Bilal Example, Zara Example, -', 'and off the list');
select is((select count(*) from public.notifications n where n.user_id::text like '32000000-%'), 0::bigint, 'nobody is told');

select is(pg_temp.back(9, 1), 'CF052 restored', 'once only');
insert into auth.users (id, phone) select pg_temp.uid(12), u.phone from (select a.phone from private.archived_accounts a where a.user_id = pg_temp.uid(2)) u;
select is(pg_temp.back(9, 2), 'CF053 phone_in_use', 'not when the sign-in has a new account');
select is(pg_temp.act(9, format('select public.team_put_back_account(%L)', pg_temp.uid(77))), 'P0002', 'an account that is not there');

select public.team_ban_person(pg_temp.uid(3), 'Test') from (select set_config('request.jwt.claims', '{"role": "service_role"}', true)) s;
select is((select string_agg(x.value ->> 'name', ', ') from jsonb_array_elements(pg_temp.act(9, 'select public.team_deleted_accounts()')::jsonb) x
            where (x.value ->> 'banned')::boolean), 'Zara Example', 'a banned one is marked');

update private.archived_accounts set erase_after = now() - interval '1 minute' where user_id = pg_temp.uid(3);
select is(pg_temp.names(), 'Bilal Example, -', 'after 30 days it is off the list, also before the night erases it');

select * from finish();
rollback;
