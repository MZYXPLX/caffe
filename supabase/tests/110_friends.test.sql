-- Friends (20261231100000_friends.sql): the code and how long it works, the limits on wrong tries and on new
-- friends, removing, blocking, what friends see of each other, who can read what, and a deleted account.
-- Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('b1100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
create function pg_temp.add(n integer, code text) returns jsonb language sql as $$
  select pg_temp.act(n, format('select public.add_friend(%L)', code))::jsonb
$$;
create function pg_temp.names(n integer) returns text language sql as $$
  select coalesce(string_agg(f ->> 'name', ' ' order by o), '-')
    from jsonb_array_elements(pg_temp.act(n, 'select public.my_friends()')::jsonb -> 'friends') with ordinality x(f, o)
$$;
create function pg_temp.state(n integer, who integer) returns text language sql as $$
  select pg_temp.act(n, format('select public.person_page(%L)', pg_temp.uid(who)))::jsonb ->> 'state'
$$;

insert into auth.users (id, phone)
select pg_temp.uid(n), '92301100' || lpad(n::text, 4, '0') from generate_series(1, 60) n;
update public.users u set display_name = 'P' || lpad(n::text, 2, '0') || ' Example'
  from generate_series(1, 60) n where u.id = pg_temp.uid(n);

-- The code ---------------------------------------------------------------------------------------------------
create temp table shown as select pg_temp.act(1, 'select public.my_friend_code()')::jsonb as c;
grant select on shown to public;
select matches(c ->> 'code', '^[0-9a-f]{32}$', 'a code nobody can guess') from shown;
select is(c ->> 'link', 'https://thecommotion.app/f/' || (c ->> 'code'), 'and the link for the QR') from shown;
select is((c ->> 'expires_at')::timestamptz, now() + interval '5 minutes', 'it works for 5 minutes') from shown;
select is((c ->> 'refresh_at')::timestamptz, now() + interval '4 minutes', 'and is due for a new one after 4') from shown;
select is(pg_temp.code(1), (select c ->> 'code' from shown), 'asking again gives the same code');
select isnt(pg_temp.code(2), pg_temp.code(1), 'somebody else has another');
update private.friend_codes set expires_at = now() + interval '1 minute' where user_id = pg_temp.uid(1);
select isnt(pg_temp.code(1), (select c ->> 'code' from shown), 'in its last minute there is a new one');
select is(pg_temp.add(3, (select c ->> 'code' from shown)) ->> 'status', 'added', 'and the old one still works');

-- Becoming friends -------------------------------------------------------------------------------------------
select is(pg_temp.names(1) || ' ' || pg_temp.names(3), 'P03 P01', 'they are friends at once, both ways');
select is(pg_temp.add(2, 'https://thecommotion.app/f/' || pg_temp.code(1)) - 'friend', '{"status": "added"}'::jsonb, 'the whole link works too');
select is(pg_temp.add(2, pg_temp.code(1)) -> 'friend',
  jsonb_build_object('id', pg_temp.uid(1), 'name', 'P01', 'initials', 'PE', 'photo', null, 'picture', null), 'a friend is a first name, initials and a picture');
select is(pg_temp.add(2, pg_temp.code(1)) ->> 'status', 'already', 'scanning again changes nothing');
select is(pg_temp.add(1, pg_temp.code(2)) ->> 'status', 'already', 'nor does scanning back');
select is((select count(*)::int from private.friends), 2, 'one row for a pair');
select is(pg_temp.add(1, pg_temp.code(1)), '{"status": "yourself"}'::jsonb, 'not your own code');
select is((select count(*)::int from public.notifications where user_id in (pg_temp.uid(1), pg_temp.uid(2))), 0, 'nobody gets a notice');
select is(pg_temp.act(1, 'select public.my_friends()')::jsonb -> 'count', '2'::jsonb, 'the count');

-- Codes that do not work -------------------------------------------------------------------------------------
create temp table old_code as select pg_temp.code(4) as c;
grant select on old_code to public;
update private.friend_codes set expires_at = now() where user_id = pg_temp.uid(4);
select is(pg_temp.add(5, (select c from old_code)), '{"status": "wrong_code"}'::jsonb, 'not once it ran out');
select is(pg_temp.add(5, 'hello'), '{"status": "wrong_code"}'::jsonb, 'nor something else');
select is(pg_temp.add(5, repeat('0', 32)), '{"status": "wrong_code"}'::jsonb, 'nor a guess');
select is(pg_temp.add(5, null), '{"status": "wrong_code"}'::jsonb, 'nor nothing');
select is(pg_temp.names(5), '-', 'and nobody is added');
select is(pg_temp.add(5, repeat('1', 32)) ->> 'status', 'wrong_code', 'try ' || n) from generate_series(5, 10) n;
select is(pg_temp.add(5, pg_temp.code(4)),
  jsonb_build_object('status', 'wait', 'try_again_at', now() + interval '15 minutes'), 'after 10 wrong ones even the right code waits');
update private.friend_tries set tried_at = now() - interval '15 minutes'
 where id = (select min(id) from private.friend_tries where user_id = pg_temp.uid(5));
select is(pg_temp.add(5, pg_temp.code(4)) ->> 'status', 'added', 'and works again when the first of them is 15 minutes old');

-- Twenty a day, for both -------------------------------------------------------------------------------------
select is(pg_temp.add(10, pg_temp.code(10 + n)) ->> 'status', 'added', 'friend ' || n) from generate_series(1, 20) n;
select is(pg_temp.add(10, pg_temp.code(31)),
  jsonb_build_object('status', 'day_limit', 'whose', 'yours', 'try_again_at', now() + interval '24 hours'), 'the 21st waits a day');
select is(pg_temp.add(32, pg_temp.code(10)) ->> 'whose', 'theirs', 'also when others scan them');
select is(pg_temp.names(31) || pg_temp.names(32), '--', 'and nobody is added');
select is(pg_temp.act(10, format('select public.remove_friend(%L)', pg_temp.uid(11))), '', 'removing one');
select is(pg_temp.add(10, pg_temp.code(31)) ->> 'status', 'day_limit', 'makes no room');
update private.friend_tries set tried_at = now() - interval '24 hours' where user_id = pg_temp.uid(10);
select is(pg_temp.add(10, pg_temp.code(31)) ->> 'status', 'added', 'the next day there is room');

-- Removing ---------------------------------------------------------------------------------------------------
select is(pg_temp.act(3, format('select public.remove_friend(%L)', pg_temp.uid(1))), '', 'remove');
select is(pg_temp.names(1) || ' ' || pg_temp.names(3), 'P02 -', 'gone for both');
select is(pg_temp.act(1, format('select public.remove_friend(%L)', pg_temp.uid(3))), '', 'the other one cannot tell');
select is(pg_temp.act(1, format('select public.remove_friend(%L)', pg_temp.uid(99))), '', 'nor for somebody who is nobody');
select is((select count(*)::int from public.notifications where user_id in (pg_temp.uid(1), pg_temp.uid(3))), 0, 'and nobody is told');

-- What friends see of each other ------------------------------------------------------------------------------
select is(pg_temp.state(1, 2) || ' ' || pg_temp.state(2, 1) || ' ' || pg_temp.state(1, 3), 'open open unavailable', 'the page opens for a friend and nobody else');
select ok(not pg_temp.act(1, format('select public.person_page(%L)', pg_temp.uid(2)))::jsonb ?| array['phone', 'cards', 'rewards', 'friends'],
  'without phone number, cards, rewards and friends');
select pg_temp.act(2, $$select public.set_page_visibility('hangouts')$$);
select is(pg_temp.state(1, 2), 'open', 'also one for people in their hangouts');
select pg_temp.act(2, $$select public.set_page_visibility('private')$$);
select is(pg_temp.state(1, 2), 'private', 'a private page stays private');
select pg_temp.act(2, $$select public.set_page_visibility('everyone')$$);
select is(pg_temp.act(1, format($$select public.report_person(%L, 'Rude or hateful')$$, pg_temp.uid(2)))::jsonb ->> 'status', 'open', 'a friend can be reported');
select is(pg_temp.act(1, format($$select public.report_person(%L, 'Rude or hateful')$$, pg_temp.uid(3))), 'P0002 not_found', 'a stranger cannot');

-- Blocking ---------------------------------------------------------------------------------------------------
select is(private.are_friends(pg_temp.uid(1), pg_temp.uid(2)), true, 'friends');
select is(private.are_friends(pg_temp.uid(2), pg_temp.uid(1)), true, 'either way round');
select is(private.are_friends(pg_temp.uid(1), pg_temp.uid(1)), false, 'not with yourself');
select is(private.are_friends(pg_temp.uid(1), null), false, 'nor with nobody');
select is(pg_temp.act(2, format('select public.block_person(%L)', pg_temp.uid(1))), '', '2 blocks 1');
select is(private.are_friends(pg_temp.uid(1), pg_temp.uid(2)), false, 'which ends the friendship');
select is(pg_temp.names(1) || pg_temp.names(2), '--', 'for both');
select is(pg_temp.add(1, pg_temp.code(2)), '{"status": "wrong_code"}'::jsonb, '1 hears that the code does not work, and not why');
select is(pg_temp.add(2, pg_temp.code(1)) ->> 'status', 'you_blocked', '2 hears that they blocked 1');
select is(pg_temp.act(2, format('select public.unblock_person(%L)', pg_temp.uid(1))), '', 'unblocking');
select is(pg_temp.names(1) || pg_temp.names(2), '--', 'does not bring it back');
select is(pg_temp.add(1, pg_temp.code(2)) ->> 'status', 'added', 'a new scan does');

-- Who can call and read what ---------------------------------------------------------------------------------
select is(pg_temp.act(0, q), '42501', 'signed out: ' || q)
  from unnest(array['select public.my_friend_code()', $$select public.add_friend('x')$$, 'select public.my_friends()',
                    'select public.remove_friend(gen_random_uuid())']) q;
select is(pg_temp.act(1, q), '42501', 'not for the app: ' || q)
  from unnest(array['select count(*) from private.friends', 'select count(*) from private.friend_codes',
                    'select count(*) from private.friend_tries', 'select private.are_friends(null, null)',
                    'select count(*) from private.friends_of(null)']) q;
select is((select string_agg(c.relname, ' ' order by c.relname) from pg_class c
            where c.relnamespace = 'private'::regnamespace and c.relname in ('friends', 'friend_codes', 'friend_tries')
              and not c.relrowsecurity), null, 'row level security is on');

-- A deleted account --------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.uid(2), 'role', 'authenticated', 'amr',
  jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint)))::text, true);
select lives_ok('select public.delete_my_account()', '2 leaves');
select is(pg_temp.names(1), '-', 'and is no friend any more');
select is((select count(*)::int from private.friends f where pg_temp.uid(2) in (f.person_a, f.person_b)), 0, 'the row is gone');
select is(private.restore_account(a.id), '[]'::jsonb, 'an account that is put back')
  from private.archived_accounts a where a.user_id = pg_temp.uid(2);
select is(pg_temp.names(1), 'P02', 'has its friends again');

select * from finish();
rollback;
