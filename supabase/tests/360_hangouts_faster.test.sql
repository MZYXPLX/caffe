-- Hangouts asked once who looks (20270219100000): what a person may see is the same whether it is asked with their id or with
-- everything known about them, for friends too, where the short way is taken. Who sees what is in 241_hangout_now_who.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
\ir hangouts_world.inc

-- Asked for every row on a screen. Written in sql, Postgres plans it again each time (185_load_fixes).
create temporary table per_row as select unnest(array['hangout_viewer_of', 'hangout_viewer_for', 'hangout_access', 'hangout_access_of', 'hangout_place',
  'hangout_place_of', 'hangout_tie', 'hangout_tie_of', 'may_open_page', 'may_open_page_of', 'person_tag', 'person_tag_of', 'hangout_person', 'hangout_person_of',
  'hangout_item', 'hangout_item_of', 'hangout_joinable', 'add_cafe_day']) as name;
select is((select string_agg(p.name, ', ') from per_row p where not exists (
    select 1 from pg_proc f join pg_language l on l.oid = f.prolang
     where f.proname = p.name and f.pronamespace = 'private'::regnamespace group by f.proname having bool_and(l.lanname = 'plpgsql'))),
  null, 'what is asked for every row keeps its plan');
select is((select string_agg(f.oid::regprocedure::text, ', ') from pg_proc f where f.pronamespace = 'private'::regnamespace
    and f.proname in ('hangout_viewer_of', 'hangout_viewer_for', 'hangout_access_of', 'hangout_place_of', 'hangout_tie_of', 'may_open_page_of', 'person_tag_of', 'hangout_person_of', 'hangout_item_of')
    and (has_function_privilege('anon', f.oid, 'execute') or has_function_privilege('authenticated', f.oid, 'execute'))),
  null, 'nobody asks them from outside, where they could say who they are themselves');

-- The people of 241: 1 starts them, a verified woman; 2, 3, 9 and 15 to 18 are her friends. With blocks, hidden people, somebody
-- suspended, 19 who is banned and 20 whose account is stopped; and pages for everybody, for people of a hangout, and for nobody.
select pg_temp.verify(n, n in (1, 2, 5)) from unnest(array[1, 2, 3, 4, 5, 6, 7, 12, 13, 14, 15, 16, 17, 18, 19, 20]) n;
select pg_temp.befriend(1, 2, 3, 9, 15, 16, 17, 18), pg_temp.befriend(12, 13, 18);
select is(pg_temp.plan(1, 1), 'ok', 'a planned one');
select is(pg_temp.plan(2, 2, now() + interval '2 days', 'For women', 4, true), 'ok', 'one for women');
select is(pg_temp.let_in(1, pg_temp.p(1), 12, 19) || ' ' || pg_temp.do_(13, 'ask_hangout', pg_temp.p(1)) || ' ' || pg_temp.do_(5, 'ask_hangout', pg_temp.p(2)), 'ok ok ok', 'two go, two ask');
select is(pg_temp.go(3, 3, 1, true) || ' ' || pg_temp.short(pg_temp.start(3, 1, 1)), 'ok ok', 'and one on now');
insert into private.person_blocks (user_id, blocked_user_id)
select pg_temp.uid(a), pg_temp.uid(b) from (values (1, 6), (7, 1), (18, 12)) v(a, b);
insert into public.hidden_people (user_id, hidden_user_id) select pg_temp.uid(a), pg_temp.uid(b) from (values (15, 1), (1, 16)) v(a, b);
insert into private.people_suspensions (user_id, reason) values (pg_temp.uid(17), 'Rude messages');
insert into private.account_bans (user_id, reason) values (pg_temp.uid(19), 'Rude messages');
update auth.users set banned_until = now() + interval '1 day' where id = pg_temp.uid(20);
insert into private.page_settings (user_id, visibility) values (pg_temp.uid(2), 'hangouts'), (pg_temp.uid(3), 'private'), (pg_temp.uid(12), 'hangouts'), (pg_temp.uid(13), 'private')
on conflict (user_id) do update set visibility = excluded.visibility;

create temporary table pairs as
  select a.id as viewer, b.id as person, private.hangout_viewer_of(a.id) as v
    from (select pg_temp.uid(n) as id from generate_series(1, 20) n union all select null) a, (select pg_temp.uid(n) as id from generate_series(1, 20) n) b;
select is((select count(*) from pairs p where private.hangout_tie(p.viewer, p.person) is distinct from private.hangout_tie_of(p.v, p.person)
      or private.may_open_page(p.viewer, p.person) is distinct from private.may_open_page_of(p.v, p.person)
      or private.person_tag(p.viewer, p.person) is distinct from private.person_tag_of(p.v, p.person)
      or private.hangout_person(p.viewer, p.person) is distinct from private.hangout_person_of(p.v, p.person)), 0::bigint, 'the short way for friends says the same');
select is((select count(distinct private.may_open_page(p.viewer, p.person) || coalesce(private.hangout_tie(p.viewer, p.person), '-')) from pairs p) >= 5, true, 'and there is something to compare');
select is((select count(*) from pairs p, private.hangouts h where private.hangout_access(p.viewer, h) is distinct from private.hangout_access_of(p.v, h)
      or private.hangout_place(p.viewer, h) is distinct from private.hangout_place_of(p.v, private.hangout_access(p.viewer, h), h)
      or private.hangout_item(p.viewer, h) is distinct from private.hangout_item_of(p.v, h)), 0::bigint, 'a hangout looks the same both ways');
-- In a list the starter's name is in front of the person, so whether they may see the picture is not looked for again.
create temporary table starters as
  select private.hangout_item(p.viewer, h) -> 'starter' as shown, private.hangout_person(p.viewer, h.starter_id) as asked from pairs p join private.hangouts h on true where p.person = pg_temp.uid(1);
select is((select count(*) from starters s where s.shown <> 'null' and s.shown is distinct from s.asked), 0::bigint, 'the starter in a list is the same person, with the same picture');
select is((select count(*) filter (where s.shown ->> 'picture' is not null) >= 10 and count(*) filter (where s.shown <> 'null' and s.shown ->> 'picture' is null) >= 1 from starters s), true, 'some with a picture and some without');
select is((select string_agg(pg_temp.n(p.viewer), ' ' order by p.viewer) from pairs p where p.person = pg_temp.uid(1) and (p.v).apart), '1 6 7 12 15 16 18', 'who has somebody they are kept apart from');
select * from finish();
rollback;
