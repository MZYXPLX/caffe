-- One-time links for owners, baristas, organisers, co-hosts and the team: who makes them, what is kept, once
-- only, seven days, withdrawn, and every reason a role cannot be given. Names are invented.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '810000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.uid(n integer) returns uuid language sql immutable as $$ select pg_temp.id('00', n) $$;
-- As person n in the app, with more in the token when given. The answer, or the error's code and detail.
create function pg_temp.act(n integer, q text, more jsonb default '{}') returns text language plpgsql as $$
declare
  r text;
  v_state text;
  v_detail text;
begin
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', pg_temp.uid(n), 'role', 'authenticated') || more)::text, true);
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

insert into auth.users (id, created_at, raw_app_meta_data) select pg_temp.uid(n), now(), '{"provider": "google"}' from generate_series(1, 12) n;
update public.users set display_name = 'Person ' || right(id::text, 2) where id in (select pg_temp.uid(n) from generate_series(1, 12) n);
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b1', 1), 'Link Brand', 6, '6 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, location, area, city, status)
select true, pg_temp.id('c1', n), pg_temp.id('b1', 1), 'Link Café ' || n, extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Link Area', 'Lahore', 'draft'
  from generate_series(1, 2) n;
insert into public.cafe_staff (id, cafe_id, user_id, display_name, role, created_at, removed_at) values
  (pg_temp.id('f1', 1), pg_temp.id('c1', 1), null, 'Bilal', 'barista', now(), null),
  (pg_temp.id('f1', 3), pg_temp.id('c1', 1), pg_temp.uid(3), 'Once Here', 'barista', now() - interval '9 days', now()),
  (pg_temp.id('f1', 4), pg_temp.id('c1', 1), pg_temp.uid(4), 'Four', 'barista', now(), null);
insert into private.staff_pins (cafe_staff_id, pin_hash) values (pg_temp.id('f1', 1), extensions.crypt('2468', extensions.gen_salt('bf')));
insert into public.communities (id, name, slug, kind, tag, area, often)
select pg_temp.id('a1', n), 'Link Readers ' || n, 'link-readers-' || n, 'Book circle', 'Books', 'Link Area', 'Every Thursday' from generate_series(1, 2) n;

create temp table made (k text primary key, v jsonb);
-- A link by the team, kept as k. Gives the refusal, or null.
create function pg_temp.make(k text, role text, name text, cafe integer default null, community integer default null, staff integer default null, who integer default 9)
returns text language plpgsql as $$
declare
  r text := pg_temp.act(who, format('select public.team_make_role_link(%L, %L, %L, %L, %L)', role, name,
    pg_temp.id('c1', cafe), pg_temp.id('a1', community), pg_temp.id('f1', staff)));
begin
  if r !~ '^\{' then return r; end if;
  insert into made values (k, r::jsonb);
  return null;
end $$;
create function pg_temp.code(p_k text) returns text language sql as $$ select v ->> 'code' from made where k = p_k $$;
create function pg_temp.use(n integer, p_code text) returns text language sql as $$
  select case when r ~ '^\{' then (r::jsonb ->> 'role') || ' at ' || (r::jsonb #>> '{place,name}') else r end
    from pg_temp.act(n, format('select public.use_role_link(%L)', p_code)) r
$$;
create function pg_temp.states(cafe integer, community integer default null) returns text language sql as $$
  select string_agg(l ->> 'state', ' ' order by l ->> 'name')
    from jsonb_array_elements(pg_temp.act(9, format('select public.team_role_links(%L, %L)', pg_temp.id('c1', cafe), pg_temp.id('a1', community)))::jsonb) l
$$;

-- Making -------------------------------------------------------------------------------------------------
select is(pg_temp.make('x', 'team', 'Me', who => 1), '42501', 'only the team makes one');
select is(pg_temp.act(1, 'select public.team_role_links()') || ' ' || pg_temp.act(1, format('select public.team_withdraw_role_link(%L)', pg_temp.uid(1))), '42501 42501', 'sees them, or withdraws one');
select is(pg_temp.make('owner', 'owner', ' Owner One ', 1), null, 'a link for an owner');
select ok((v ->> 'code') ~ '^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$'
      and v ->> 'url' = 'https://thecommotion.app/l/' || replace(v ->> 'code', '-', '')
      and (v ->> 'expires_at')::timestamptz = now() + interval '7 days'
      and v ->> 'name' = 'Owner One', 'the code, the address and seven days') from made where k = 'owner';
select ok(not exists (select 1 from private.role_links l where l::text ilike '%' || replace(pg_temp.code('owner'), '-', '') || '%'), 'the code itself is kept nowhere');
select is(pg_temp.make('x', 'king', 'K', 1), '22023 role', 'no such role');
select is(pg_temp.make('x', 'owner', '  ', 1) || ', ' || pg_temp.make('x', 'team', repeat('n', 41)), '22023 name, 22023 name', 'a name of 1 to 40');
select is(pg_temp.make('x', 'owner', 'K') || ', ' || pg_temp.make('x', 'organiser', 'K', 1) || ', ' || pg_temp.make('x', 'team', 'K', 1)
  || ', ' || pg_temp.make('x', 'owner', 'K', 1, 1) || ', ' || pg_temp.make('x', 'organiser', 'K', null, 1, 1),
  '22023 place, 22023 place, 22023 place, 22023 place, 22023 place', 'each role with its own place');
select is(pg_temp.make('x', 'owner', 'K', 8) || ', ' || pg_temp.make('x', 'co-host', 'K', null, 8), 'P0002 not_found, P0002 not_found', 'which is there');
select is(pg_temp.make('x', 'owner', 'bilal ', 1), 'CF103 name_taken', 'a name the counter has already');
select is(pg_temp.make('x', 'barista', 'Four B', 1, null, 4) || ', ' || pg_temp.make('x', 'barista', 'Bilal', 2, null, 1),
  'CF103 staff_gone, CF103 staff_gone', 'an entry that has an account, or is another café''s');

-- Using --------------------------------------------------------------------------------------------------
select is(pg_temp.act(1, format('select public.role_link(%L)', pg_temp.code('owner')))::jsonb - 'expires_at',
  jsonb_build_object('role', 'owner', 'name', 'Owner One', 'place', jsonb_build_object('kind', 'cafe', 'id', pg_temp.id('c1', 1), 'name', 'Link Café 1')), 'what it offers');
select is((select count(*) from public.cafe_staff where user_id = pg_temp.uid(1)), 0::bigint, 'looking changes nothing');
select is(pg_temp.use(1, 'K7P4-8QMX-2RTN') || ', ' || pg_temp.use(1, '') || ', ' || pg_temp.use(1, null), 'CF102 wrong, CF102 wrong, CF102 wrong', 'a code that is none');
select is(pg_temp.use(1, ' ' || lower(replace(pg_temp.code('owner'), '-', ' ')) || ' '), 'owner at Link Café 1', 'typed in small letters with spaces');
select results_eq($$ select display_name, role::text, removed_at is null from public.cafe_staff where user_id = pg_temp.uid(1) $$, $$ values ('Owner One', 'owner', true) $$, 'the owner');
select is(pg_temp.use(1, pg_temp.code('owner')), 'owner at Link Café 1', 'the same person again at once gets the same answer');
select is(pg_temp.use(2, pg_temp.code('owner')), 'CF102 used', 'nobody else does');
update private.role_links set used_at = now() - interval '11 minutes' where used_by = pg_temp.uid(1);
select is(pg_temp.use(1, pg_temp.code('owner')), 'CF102 used', 'nor they, later');
select is((select count(*) from public.cafe_staff where cafe_id = pg_temp.id('c1', 1) and user_id = pg_temp.uid(1)), 1::bigint, 'one entry');

select pg_temp.make('again', 'owner', 'Another Name', 1);
select is(pg_temp.use(1, pg_temp.code('again')), 'CF103 already', 'an owner already');
select is(pg_temp.use(4, pg_temp.code('again')), 'owner at Link Café 1', 'the link was still open, and makes a barista with an account an owner');
select results_eq($$ select id, display_name, role::text from public.cafe_staff where user_id = pg_temp.uid(4) $$, $$ values (pg_temp.id('f1', 4), 'Another Name', 'owner') $$, 'in the entry they had');
select pg_temp.make('back', 'barista', 'Here Again', 1);
select is(pg_temp.use(3, pg_temp.code('back')), 'barista at Link Café 1', 'somebody who had left');
select results_eq($$ select id, removed_at is null from public.cafe_staff where user_id = pg_temp.uid(3) $$, $$ values (pg_temp.id('f1', 3), true) $$, 'has their old entry back');

select pg_temp.make('pin', 'barista', 'Bilal A', 1, null, 1);
select is(pg_temp.use(3, pg_temp.code('pin')), 'CF103 already', 'one entry for one account');
select is(pg_temp.use(2, (select v ->> 'url' from made where k = 'pin')), 'barista at Link Café 1', 'the whole address pasted, for a barista with only a PIN');
select results_eq($$ select id, display_name, private.check_staff_pin(id, '2468') from public.cafe_staff where user_id = pg_temp.uid(2) $$, $$ values (pg_temp.id('f1', 1), 'Bilal A', true) $$, 'the entry is theirs, with its PIN');
select pg_temp.make('late name', 'barista', 'Quick', 1);
insert into public.cafe_staff (cafe_id, display_name) values (pg_temp.id('c1', 1), 'quick');
select is(pg_temp.use(5, pg_temp.code('late name')), 'CF103 name_taken', 'a name that somebody took meanwhile');

-- Ends ---------------------------------------------------------------------------------------------------
select pg_temp.make('withdrawn', 'owner', 'W', 2);
select is(pg_temp.act(9, format('select public.team_withdraw_role_link(%L)', (select v ->> 'id' from made where k = 'withdrawn'))), '', 'the team withdraws it');
select is(pg_temp.use(5, pg_temp.code('withdrawn')), 'CF102 withdrawn', 'and it is no use');
select is(pg_temp.act(9, format('select public.team_withdraw_role_link(%L)', (select v ->> 'id' from made where k = 'withdrawn'))), '55000 closed', 'once');
select is(pg_temp.act(9, format('select public.team_withdraw_role_link(%L)', pg_temp.uid(1))), 'P0002 not_found', 'no such link');
select pg_temp.make('expired', 'owner', 'X', 2);
update private.role_links set expires_at = now() where id = (select (v ->> 'id')::uuid from made where k = 'expired');
select is(pg_temp.use(5, pg_temp.code('expired')), 'CF102 expired', 'after seven days');
select pg_temp.make('open', 'owner', 'Y', 2), pg_temp.make('used', 'owner', 'Z', 2);
select pg_temp.use(5, pg_temp.code('used'));
select is(pg_temp.states(2), 'withdrawn expired open used', 'the team''s list of a café');
select ok(l ->> 'made_by' = 'Person 09' and l ->> 'used_by' = 'Person 05' and not l ? 'code', 'who made it and who used it, never the code')
  from jsonb_array_elements(pg_temp.act(9, format('select public.team_role_links(%L)', pg_temp.id('c1', 2)))::jsonb) l where l ->> 'name' = 'Z';

-- Communities and the team ------------------------------------------------------------------------------
select pg_temp.make('org', 'organiser', 'Org', null, 1), pg_temp.make('co', 'co-host', 'Co', null, 1), pg_temp.make('co2', 'co-host', 'Co Two', null, 1), pg_temp.make('co3', 'co-host', 'Co Three', null, 1);
select is(pg_temp.use(6, pg_temp.code('org')) || ', ' || pg_temp.use(6, pg_temp.code('co')) || ', ' || pg_temp.use(7, pg_temp.code('co')),
  'organiser at Link Readers 1, CF103 already, co-host at Link Readers 1', 'an organiser and a co-host');
select is((select string_agg(r.role || ' ' || r.display_name || ' ' || (m.user_id is not null), ', ' order by r.role) from public.community_roles r
             left join public.community_members m using (community_id, user_id) where r.community_id = pg_temp.id('a1', 1)), 'organiser Org true, co-host Co true', 'members too');
select is(pg_temp.use(8, pg_temp.code('co2')) || ', ' || pg_temp.use(10, pg_temp.code('co3')) || ', ' || pg_temp.make('x', 'co-host', 'No', null, 1),
  'co-host at Link Readers 1, CF103 full, CF103 full', 'three at most, for a link from before and for a new one');
select is(pg_temp.states(null, 1), 'used open used used', 'the community''s list: Co, Co Three, Co Two, Org');

select pg_temp.make('team', 'team', 'New colleague');
select is(pg_temp.act(10, format('select public.role_link(%L)', pg_temp.code('team')))::jsonb -> 'place', '{"kind": "team", "id": null, "name": "Commotion"}'::jsonb, 'the team');
select is(pg_temp.use(10, pg_temp.code('team')) || ' ' || pg_temp.act(10, 'select public.is_admin()'), 'team at Commotion true', 'a new member');
select is((select added_by from public.admins where user_id = pg_temp.uid(10)), pg_temp.uid(9), 'and who brought them');
select pg_temp.make('team2', 'team', 'Nobody');
select is(pg_temp.use(10, pg_temp.code('team2')), 'CF103 already', 'on the team already');
select is(jsonb_array_length(pg_temp.act(10, 'select public.team_role_links()')::jsonb), 2, 'the team''s own list has no cafés or communities');
insert into made select 'first', private.new_role_link('team', 'First member');
select is(pg_temp.use(11, pg_temp.code('first')), 'team at Commotion', 'the first one, made in the SQL editor');

delete from auth.users where id = pg_temp.uid(7);
select is((select string_agg(name, ', ') from private.role_links where used_at is not null and used_by is null), 'Deleted account', 'no name of somebody who left');

-- Codes ----------------------------------------------------------------------------------------------------
select is((select count(distinct private.new_code(12)) from generate_series(1, 200)), 200::bigint, 'a new code every time');
select ok((select bool_and(private.new_code(8) ~ '^[2-9A-HJKMNP-Z]{8}$') from generate_series(1, 200)), 'without 0, 1, I, L and O');
select ok(not has_function_privilege('anon', f, 'execute'), 'not signed out: ' || f)
  from unnest(array['public.role_link(text)', 'public.use_role_link(text)', 'public.team_make_role_link(text, text, uuid, uuid, uuid)',
                    'public.team_role_links(uuid, uuid)', 'public.team_withdraw_role_link(uuid)']) f;
select ok(not has_table_privilege('authenticated', 'private.role_links', 'select')
      and not has_function_privilege('authenticated', 'private.new_role_link(text, text, uuid, uuid, uuid, uuid)', 'execute'), 'nobody reads the table or makes one past the check');

select * from finish();
rollback;
