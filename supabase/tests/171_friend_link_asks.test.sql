-- A friend link asks first (20270114100000_friend_link_asks.sql): what looking at a code says, that it changes
-- nothing, one answer for every code that adds nobody, and the limit it shares with adding. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b1710000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
-- As person n in the app; 0 is signed out. What it answers, or "code word" of the refusal.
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
create function pg_temp.code(n integer) returns text language sql as $$
  select pg_temp.act(n, 'select public.my_friend_code()')::jsonb ->> 'code'
$$;
create function pg_temp.look(n integer, code text) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.look_at_friend_code(%L)', code))::jsonb
$$;
create function pg_temp.add(n integer, code text) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.add_friend(%L)', code))::jsonb
$$;
create function pg_temp.wrong(n integer) returns integer language sql as $$
  select count(*)::integer from private.friend_tries t where t.user_id = pg_temp.uid(n) and t.kind = 'wrong'
$$;

insert into auth.users (id, phone)
select pg_temp.uid(n), '92301171' || lpad(n::text, 4, '0') from generate_series(1, 12) n;
update public.users u set display_name = 'P' || lpad(n::text, 2, '0') || ' Example'
  from generate_series(1, 12) n where u.id = pg_temp.uid(n);

-- Whose it is, and nothing else happens ----------------------------------------------------------------------
create temp table shown as select pg_temp.code(1) as c;
create temp table before as select k.* from private.friend_codes k join shown s on s.c = k.code;
select is(pg_temp.look(2, pg_temp.code(1)),
  '{"status": "person", "person": {"name": "P01", "initials": "PE", "photo": null, "picture": null}}'::jsonb, 'a first name, initials and a picture, and no id');
select is(pg_temp.look(2, 'https://thecommotion.app/f/' || pg_temp.code(1)) ->> 'status', 'person', 'the whole link works too, and so does looking again');
select is((select count(*)::int from private.friends), 0, 'nobody is added');
select is((select count(*)::int from private.friend_tries), 0, 'and nothing is counted');
select is((select count(*)::int from public.notifications where user_id in (pg_temp.uid(1), pg_temp.uid(2))), 0, 'nobody is told');
select results_eq('select code, user_id, created_at, expires_at from private.friend_codes where user_id = pg_temp.uid(1)',
  'select code, user_id, created_at, expires_at from before', 'the code is as it was: no longer, and not used up');
select is(pg_temp.add(2, pg_temp.code(1)) ->> 'status', 'added', 'then the person says yes');

-- One answer for every code that adds nobody -----------------------------------------------------------------
create temp table old_code as select pg_temp.code(4) as c;
grant select on old_code to public;
update private.friend_codes set expires_at = now() where user_id = pg_temp.uid(4);
select is(pg_temp.act(6, format('select public.block_person(%L)', pg_temp.uid(3))), '', '6 blocks 3');
select is(pg_temp.add(3, pg_temp.code(7)) ->> 'status', 'added', '3 and 7 are friends');
select is(pg_temp.look(3, c), '{"status": "wrong_code"}'::jsonb, what) from (values
  ((select c from old_code), 'one that ran out'), (repeat('0', 32), 'a guess'), ('hello', 'something else'), (null, 'nothing'),
  (pg_temp.code(7), 'a friend''s'), (pg_temp.code(6), 'of somebody who blocked the caller')) x(c, what);
select is(pg_temp.wrong(3), 6, 'and each of them counts, so the count does not say which it was either');
select is(pg_temp.look(3, pg_temp.code(3)), '{"status": "yourself"}'::jsonb, 'their own');
select is(pg_temp.look(6, pg_temp.code(3)),
  '{"status": "you_blocked", "person": {"name": "P03", "initials": "PE", "photo": null, "picture": null}}'::jsonb, 'somebody they blocked themselves');
select is(pg_temp.wrong(6), 0, 'which is no wrong try');
select is(pg_temp.act(3, format('select public.block_person(%L)', pg_temp.uid(6))), '', 'blocked both ways');
select is(pg_temp.look(3, pg_temp.code(6)) ->> 'status', 'you_blocked', 'they hear of their own block only');

-- It ran out while the person was looking -----------------------------------------------------------------------
create temp table last_code as select pg_temp.code(8) as c;
grant select on last_code to public;
select is(pg_temp.look(9, (select c from last_code)) ->> 'status', 'person', 'it works');
update private.friend_codes set expires_at = now() where user_id = pg_temp.uid(8);
select is(pg_temp.add(9, (select c from last_code)), '{"status": "wrong_code"}'::jsonb, 'and a moment later it does not');

-- The limit is one for looking and adding together ---------------------------------------------------------------
select is(pg_temp.look(5, repeat('1', 32)) ->> 'status', 'wrong_code', 'look ' || n) from generate_series(1, 5) n;
select is(pg_temp.add(5, repeat('1', 32)) ->> 'status', 'wrong_code', 'add ' || n) from generate_series(1, 5) n;
select is(pg_temp.look(5, pg_temp.code(1)),
  jsonb_build_object('status', 'wait', 'try_again_at', now() + interval '15 minutes'), 'after 10 wrong ones looking waits');
select is(pg_temp.add(5, pg_temp.code(1)) ->> 'status', 'wait', 'and so does adding');
update private.friend_tries set tried_at = now() - interval '15 minutes' where user_id = pg_temp.uid(5);
select is(pg_temp.look(5, pg_temp.code(1)) ->> 'status', 'person', 'until they are 15 minutes old');

-- A deleted account ------------------------------------------------------------------------------------------------
create temp table gone_code as select pg_temp.code(10) as c;
grant select on gone_code to public;
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(10), 'role', 'authenticated', 'amr',
  jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, true);
select lives_ok('select public.delete_my_account()', '10 leaves');
select is(pg_temp.look(11, (select c from gone_code)), '{"status": "wrong_code"}'::jsonb, 'and their code says nothing any more');

-- Who can call it --------------------------------------------------------------------------------------------------
select is(pg_temp.act(0, $$select public.look_at_friend_code('x')$$), '42501', 'nobody who is signed out');

select * from finish();
rollback;
