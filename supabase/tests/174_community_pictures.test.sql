-- The photos and the mark of a community (13.2): who adds, who sees, who takes off.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.uid(n integer) returns uuid language sql immutable as $$
  select ('74000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.id(kind text, n integer) returns uuid language sql immutable as $$
  select (kind || '7400000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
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
  perform set_config('request.jwt.claims', '', true);
  return r;
end $$;

-- 1 not verified, 2 a verified man, 3 a verified woman, 4 the organiser, 5 the co-host, 6 who runs the other
-- community, 7 nobody in particular, 9 on the team. Every name is invented.
insert into auth.users (id, phone) select pg_temp.uid(n), '923001740' || lpad(n::text, 3, '0') from generate_series(1, 12) n;
update public.users set display_name = 'Person ' || right(id::text, 2) where id in (select pg_temp.uid(n) from generate_series(1, 12) n);
insert into private.verification_tries (user_id, turns, expires_at, state, says_woman, seconds, sent_at, decided_at, woman)
select pg_temp.uid(n), array['straight', 'left', 'right'], now(), 'approved', w, 8, now(), now(), w
  from (values (2, false), (3, true), (4, true), (5, false), (6, false)) x(n, w);
insert into public.admins (user_id) values (pg_temp.uid(9));
insert into public.brands (id, name, card_slots, reward_text) values (pg_temp.id('b', 1), 'Lantern Roasters', 8, '8 punches = 1 free drink');
insert into public.cafes (has_card, id, brand_id, name, short_name, location, area, city, status) values
  (true, pg_temp.id('c', 1), pg_temp.id('b', 1), 'Lantern Coffee House', 'Lantern', extensions.st_point(74.34, 31.51, 4326)::extensions.geography, 'Test Area', 'Testville', 'live'),
  (true, pg_temp.id('c', 2), pg_temp.id('b', 1), 'Quince Corner', null, extensions.st_point(74.35, 31.52, 4326)::extensions.geography, 'Test Area', 'Testville', 'live');
insert into public.cafe_staff (id, cafe_id, display_name, role) values (pg_temp.id('f', 1), pg_temp.id('c', 1), 'Bilal', 'barista');
insert into public.communities (id, name, slug, kind, tag, area, often) values
  (pg_temp.id('a', 1), 'Page Turners', 'page-turners-1740', 'Book circle', 'Books', 'Test Area', 'Every Thursday'),
  (pg_temp.id('a', 2), 'Lamp Runners', 'lamp-runners-1740', 'Run crew', 'Running', 'Test Area', 'Every Sunday');
insert into public.community_roles (community_id, user_id, role, display_name) values
  (pg_temp.id('a', 1), pg_temp.uid(4), 'organiser', 'Four'), (pg_temp.id('a', 1), pg_temp.uid(5), 'co-host', 'Five'),
  (pg_temp.id('a', 2), pg_temp.uid(6), 'organiser', 'Six');
insert into public.community_members (community_id, user_id) values
  (pg_temp.id('a', 1), pg_temp.uid(4)), (pg_temp.id('a', 1), pg_temp.uid(5)), (pg_temp.id('a', 2), pg_temp.uid(6));

create function pg_temp.start(n integer, kind text default 'photo', c integer default 1) returns text language sql as $$
  select pg_temp.act(n, format('select public.start_community_picture(%L, %L) ->> ''path''', pg_temp.id('a', c), kind))
$$;
-- As the edge function: the service role says that the file is there.
create function pg_temp.finish_it(p text) returns text language plpgsql as $$
declare
  v_state text;
  v_detail text;
begin
  if to_regclass('storage.objects') is not null then
    insert into storage.objects (bucket_id, name) values ('community-pictures', p) on conflict do nothing;
  end if;
  perform set_config('request.jwt.claims', '{"role": "service_role"}', true);
  perform public.finish_community_picture(p);
  perform set_config('request.jwt.claims', '', true);
  return 'done';
exception when others then
  get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
  return btrim(v_state || ' ' || coalesce(v_detail, ''));
end $$;
create table private.test_paths (k text primary key, path text);
create function pg_temp.add_it(k text, n integer, kind text default 'photo', c integer default 1) returns text language plpgsql as $$
declare
  v text := pg_temp.start(n, kind, c);
begin
  insert into private.test_paths values (k, v);
  return pg_temp.finish_it(v);
end $$;
-- Not stable, and the two below: they are asked after a save in the same statement.
create function pg_temp.p(variadic keys text[]) returns text[] language sql as $$
  select coalesce(array_agg(t.path order by k.o), '{}') from unnest(keys) with ordinality k(k, o) join private.test_paths t on t.k = k.k
$$;
-- Saves the photos (and the mark, by its key; '' takes it off) as person n, who saw `had`.
create function pg_temp.save(n integer, photos text[], had text[], mark text default null, about text default null) returns text language sql as $$
  select pg_temp.act(n, format('select ''saved '' || jsonb_array_length(p -> ''photos'') || case when p ->> ''mark'' is null then '''' else '' mark'' end
      from public.save_community_page(%L, p_about => %L, p_photos => %L, p_had => %L, p_mark => %L) p',
    pg_temp.id('a', 1), about, photos, had, case when mark = '' then '' else (pg_temp.p(mark))[1] end))
$$;
create function pg_temp.on_page() returns text language sql as $$
  select concat_ws(' ', (select string_agg(t.k, '' order by u.o) from unnest(c.photos) with ordinality u(path, o) join private.test_paths t on t.path = u.path),
           (select 'mark ' || t.k from private.test_paths t where t.path = c.mark))
    from public.communities c where c.id = pg_temp.id('a', 1)
$$;
create function pg_temp.waits_to_go(k text) returns boolean language sql as $$
  select exists (select 1 from private.files_to_erase f where f.bucket_id = 'community-pictures' and f.path = (pg_temp.p(k))[1])
$$;

-- Who may add --------------------------------------------------------------------------------------------
select is_empty($$
  select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('start_community_picture', 'finish_community_picture', 'save_community_page', 'team_community_pictures', 'team_remove_community_picture')
     and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') = (p.proname = 'finish_community_picture'))
$$, 'signed-in people, and only the server says that a file is there');
select ok(not has_table_privilege(r::name, 'private.community_pictures', 'select, insert, update, delete'), r || ' does not touch the list')
  from unnest(array['anon', 'authenticated']) r;
insert into public.community_members (community_id, user_id) values (pg_temp.id('a', 1), pg_temp.uid(1));
select is(pg_temp.start(1), '42501 not_organiser', 'a member cannot');
select is(pg_temp.start(7), '42501 not_organiser', 'a stranger cannot');
select is(pg_temp.start(6), '42501 not_organiser', 'who runs another community cannot');
select is(pg_temp.start(4, 'banner'), '22023 kind', 'a photo or a mark');
select ok(pg_temp.start(4) ~ ('^' || pg_temp.id('a', 1) || '/[0-9a-f-]{36}\.jpg$') and pg_temp.start(4) <> pg_temp.start(4), 'a path of its own each time');
select is(pg_temp.act(4, format('select public.finish_community_picture(%L)', pg_temp.start(4))), '42501', 'an organiser cannot say that it is there');
select is(pg_temp.finish_it('x/y.jpg'), '22023 picture', 'nor a path the server did not give');

-- On the page -----------------------------------------------------------------------------------------------
select is(pg_temp.add_it('a', 4) || pg_temp.add_it('b', 5) || pg_temp.add_it('c', 4) || pg_temp.add_it('m', 5, 'mark'), 'donedonedonedone', 'organiser and co-host send pictures');
select is(pg_temp.on_page(), '', 'nothing shows before the page is saved');
select is(pg_temp.save(4, pg_temp.p('b', 'a'), '{}', 'm', 'We read.'), 'saved 2 mark', 'photos, mark and words in one go');
select is(pg_temp.on_page(), 'ba mark m', 'in the order they set');
select is(pg_temp.save(5, pg_temp.p('a', 'b', 'c'), pg_temp.p('b', 'a')), 'saved 3 mark', 'another order, and one more');
select is(pg_temp.save(4, pg_temp.p('b'), pg_temp.p('b', 'a')), 'CF210 changed', 'whoever began before that is told, and undoes nothing');
select is(pg_temp.on_page(), 'abc mark m', 'as the co-host left it');
select is(pg_temp.save(4, pg_temp.p('a', 'a'), pg_temp.p('a', 'b', 'c')), '22023 photos', 'one photo once');
select is(pg_temp.save(4, array['x/y.jpg'], pg_temp.p('a', 'b', 'c')), '22023 picture', 'not a path from anywhere');
select is(pg_temp.save(4, pg_temp.p('m'), pg_temp.p('a', 'b', 'c')), '22023 picture', 'a mark is no photo');
select is(pg_temp.save(4, null, null, null, repeat('x', 401)), '22023 about', 'the words have their rules here too');
select is(pg_temp.save(4, pg_temp.p('b'), pg_temp.p('a', 'b', 'c'), null, repeat('x', 401)) || ' ' || pg_temp.on_page(), '22023 about abc mark m', 'and a refusal of them changes no photo');
select is(pg_temp.save(1, '{}', pg_temp.p('a', 'b', 'c')) || ' / ' || pg_temp.save(6, '{}', pg_temp.p('a', 'b', 'c')), '42501 not_organiser / 42501 not_organiser', 'nobody else saves it');
select is(pg_temp.add_it('other', 6, 'photo', 2), 'done', 'the other community has one of its own');
select is(pg_temp.save(4, pg_temp.p('a', 'b', 'c', 'other'), pg_temp.p('a', 'b', 'c')), '22023 picture', 'which this page cannot take');
insert into private.community_pictures (path, community_id, kind, added_by, stored_at)
select pg_temp.id('a', 1) || '/s' || n || '.jpg', pg_temp.id('a', 1), 'photo', pg_temp.uid(4), now() from generate_series(1, 4) n;
insert into private.test_paths select 's' || n, pg_temp.id('a', 1) || '/s' || n || '.jpg' from generate_series(1, 4) n;
select is(pg_temp.save(4, pg_temp.p('a', 'b', 'c', 's1', 's2', 's3', 's4'), pg_temp.p('a', 'b', 'c')), '22023 photos', 'not seven');
select is(pg_temp.save(4, pg_temp.p('a', 'b', 'c', 's1', 's2', 's3'), pg_temp.p('a', 'b', 'c')), 'saved 6 mark', 'six');
select is(pg_temp.save(4, pg_temp.p('a', 'c'), pg_temp.p('a', 'b', 'c', 's1', 's2', 's3')) || ' ' || pg_temp.on_page(), 'saved 2 mark ac mark m', 'four taken off');
select is(pg_temp.waits_to_go('b')::text || pg_temp.waits_to_go('a')::text, 'truefalse', 'and their files go tonight');
select is(pg_temp.save(4, pg_temp.p('a', 'c', 'b'), pg_temp.p('a', 'c')), '22023 picture', 'what was taken off does not come back');
select is(pg_temp.act(4, format('select (p ->> ''mark'' is not null and jsonb_array_length(p -> ''photos'') = 2)::text from public.save_community_page(%L, p_kind => ''Reading circle'') p', pg_temp.id('a', 1))), 'true', 'words alone leave the pictures');
select is(pg_temp.add_it('m2', 4, 'mark') || pg_temp.save(4, null, null, 'm2') || pg_temp.waits_to_go('m')::text, 'donesaved 2 marktrue', 'another mark takes the place of the first');
select is(pg_temp.save(4, null, null, '') || ' ' || pg_temp.on_page(), 'saved 2 ac', 'without a mark there are the initials again');
select is(pg_temp.add_it('m3', 4, 'mark') || pg_temp.save(4, null, null, 'm3'), 'donesaved 2 mark', 'and a mark once more');

-- Somebody who does not run it any more --------------------------------------------------------------------------
insert into private.test_paths values ('late', pg_temp.start(5));
insert into private.test_paths select 'held', pg_temp.start(5);
select is(pg_temp.finish_it((pg_temp.p('held'))[1]), 'done', 'the co-host has sent one');
delete from public.community_roles where community_id = pg_temp.id('a', 1) and user_id = pg_temp.uid(5);
select is(pg_temp.finish_it((pg_temp.p('late'))[1]), '22023 picture', 'one on its way when they stopped does not arrive');
select is(pg_temp.start(5) || ' / ' || pg_temp.save(5, pg_temp.p('a', 'c', 'held'), pg_temp.p('a', 'c')), '42501 not_organiser / 42501 not_organiser', 'a removed organiser adds nothing');

-- Who sees the files ------------------------------------------------------------------------------------------------
create function pg_temp.reads(n integer, k text) returns text language sql as $$
  select pg_temp.act(n, format('select count(*) from storage.objects o where o.bucket_id = ''community-pictures'' and o.name = %L', (pg_temp.p(k))[1]))
$$;
create function pg_temp.storage_checks() returns setof text language plpgsql as $$
begin
  if to_regclass('storage.objects') is null then
    return next extensions.skip('no storage in this database', 1);
    return;
  end if;
  return next extensions.is((select format('%s %s %s', b.public, b.file_size_limit, b.allowed_mime_types) from storage.buckets b where b.id = 'community-pictures'),
    'f 5242880 {image/jpeg}', 'a private bucket, 5 MB, JPEG only');
  return next extensions.is(pg_temp.reads(7, 'a') || pg_temp.reads(1, 'm3') || pg_temp.reads(6, 'c'), '111', 'whoever may open the page sees its pictures');
  return next extensions.is(pg_temp.reads(0, 'a'), '0', 'signed out: nothing');
  return next extensions.is(pg_temp.reads(7, 'held') || pg_temp.reads(4, 'held') || pg_temp.reads(9, 'held'), '001', 'what is not on the page: the team only');
  return next extensions.is(pg_temp.reads(7, 'b'), '0', 'nor what was taken off');
  perform set_config('storage.operation', 'storage.object.list', true);
  return next extensions.is(pg_temp.reads(7, 'a') || pg_temp.reads(4, 'a'), '00', 'nobody lists the bucket');
  perform set_config('storage.operation', '', true);
  return next extensions.is(pg_temp.act(4, format('insert into storage.objects (bucket_id, name) values (''community-pictures'', %L)', pg_temp.id('a', 1) || '/mine.jpg')), '42501', 'no upload past the server, not by an organiser either');
  perform pg_temp.act(4, format('update storage.objects set metadata = ''{}'' where name = %L returning name', (pg_temp.p('a'))[1]));
  return next extensions.is((select count(*) from storage.objects o where o.name = (pg_temp.p('a'))[1] and o.metadata is null), 1::bigint, 'and nobody writes over one');
  return next extensions.is((select string_agg(p.cmd, ' ') from pg_policies p where p.schemaname = 'storage' and p.policyname like 'community-pictures:%'), 'SELECT', 'one policy, to read');
end $$;
select * from pg_temp.storage_checks();

-- The team takes one off ----------------------------------------------------------------------------------------------
delete from public.notifications;
select is(pg_temp.act(4, format('select public.team_remove_community_picture(%L, ''No'')', (pg_temp.p('a'))[1])), '42501', 'an organiser is not the team');
select is(pg_temp.act(4, format('select public.team_community_pictures(%L)', pg_temp.id('a', 1))), '42501', 'and does not read its list');
select is(pg_temp.act(9, format('select public.team_remove_community_picture(%L, '' '')', (pg_temp.p('a'))[1])), '22023 reason', 'a reason is needed');
select is(coalesce(pg_temp.act(9, format('select public.team_remove_community_picture(%L, ''Somebody in it asked us.'')', (pg_temp.p('a'))[1])), ''), '', 'the team takes a photo off');
select is(pg_temp.on_page(), 'c mark m3', 'it is gone at once');
select is(pg_temp.act(9, format('select public.team_remove_community_picture(%L, ''Again'')', (pg_temp.p('a'))[1])), '55000 removed', 'once');
select is(coalesce(pg_temp.act(9, format('select public.team_remove_community_picture(%L, ''Not your own mark.'')', (pg_temp.p('m3'))[1])), ''), '', 'and the mark');
select is((select string_agg(right(n.user_id::text, 2) || ' ' || n.title || ' / ' || n.body, ' + ' order by n.id) from public.notifications n),
  '04 The Commotion team removed a photo from Page Turners / Somebody in it asked us. + 04 The Commotion team removed the mark of Page Turners / Not your own mark.', 'whoever runs it reads the reason, and nobody else');
select is(pg_temp.save(4, pg_temp.p('c', 'a'), pg_temp.p('c')) || ' / ' || pg_temp.save(4, null, null, 'm3'), 'CF213 removed / CF213 removed', 'and cannot put it back');
select is(pg_temp.act(9, format('select string_agg(concat_ws('' '', x ->> ''kind'', x ->> ''reason''), '' + '' order by x ->> ''removed_at'' nulls first) from jsonb_array_elements(public.team_community_pictures(%L)) x', pg_temp.id('a', 1))),
  'photo + photo Somebody in it asked us. + mark Not your own mark.', 'the admin page has what is there and what was taken off');

-- Hidden, the limit, and the night -----------------------------------------------------------------------------------------
select is(pg_temp.act(9, format('select public.team_hide_community(%L)', pg_temp.id('a', 1))), '0', 'the team hides it');
select is(pg_temp.start(4), '42501 not_organiser', 'nobody runs a hidden one');
select is(case when to_regclass('storage.objects') is null then '01' else pg_temp.reads(7, 'c') || pg_temp.reads(9, 'c') end, '01', 'and only the team sees its pictures');
select is((select count(*) from (select pg_temp.start(6, 'photo', 2) as r from generate_series(1, 29) n) t where t.r like '%.jpg'), 29::bigint, '30 in a day');
select is(pg_temp.start(6, 'photo', 2), 'CF122 day', 'not 31');
delete from private.files_to_erase;
update private.community_pictures p set created_at = now() - interval '2 days';
select private.clean_community_pictures();
select is(pg_temp.waits_to_go('held')::text || pg_temp.waits_to_go('late')::text || pg_temp.waits_to_go('c')::text || pg_temp.waits_to_go('a')::text, 'truetruefalsefalse', 'what was never saved goes after a day; what is on the page and what the team took off stay');
update private.community_pictures p set removed_at = now() - interval '31 days' where p.removed_at is not null;
select private.clean_community_pictures();
select is(pg_temp.waits_to_go('a')::text || pg_temp.waits_to_go('c')::text, 'truefalse', 'that goes after 30 days');
select is((select l.error from private.clean_community_pictures_job() l), null, 'the nightly job runs');
select ok(exists (select 1 from cron.job j where j.jobname = 'commotion-community-pictures' and j.active), 'and is on the clock');
delete from public.communities where id = pg_temp.id('a', 1);
select ok(pg_temp.waits_to_go('c'), 'a community that is deleted takes its files along');

select * from finish();
rollback;
