-- The sign-up trigger: every auth.users row gets a public.users row, with the phone in E.164.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, phone) values ('11111111-1111-4111-8111-111111111111', '923001110001');

select is((select count(*)::int from public.users where id = '11111111-1111-4111-8111-111111111111'), 1,
  'sign-up creates one users row');
select is((select phone from public.users where id = '11111111-1111-4111-8111-111111111111'), '+923001110001',
  'the phone is stored in E.164 with a leading +');
select results_eq(
  $$ select display_name, show_name, hidden_from_boards from public.users
      where id = '11111111-1111-4111-8111-111111111111' $$,
  $$ values (null::text, false, false) $$,
  'new users start with no name, name hidden in member lists, and on public boards');
select ok((select created_at is not null from public.users where id = '11111111-1111-4111-8111-111111111111'),
  'created_at is set');

-- A phone already given with a + is not doubled.
insert into auth.users (id, phone) values ('22222222-2222-4222-8222-222222222222', '+923001110002');
select is((select phone from public.users where id = '22222222-2222-4222-8222-222222222222'), '+923001110002',
  'a phone that already has a + is kept as is');

-- An account without a phone (for example an email sign-in for the admin site).
insert into auth.users (id, email) values ('33333333-3333-4333-8333-333333333333', 'team@example.test');
select is((select phone from public.users where id = '33333333-3333-4333-8333-333333333333'), null,
  'an account without a phone gets a users row with no phone');

-- A phone change through auth reaches public.users.
update auth.users set phone = '923001119999' where id = '11111111-1111-4111-8111-111111111111';
select is((select phone from public.users where id = '11111111-1111-4111-8111-111111111111'), '+923001119999',
  'a phone change in auth updates users.phone');

update auth.users set email = 'other@example.test' where id = '11111111-1111-4111-8111-111111111111';
select is((select phone from public.users where id = '11111111-1111-4111-8111-111111111111'), '+923001119999',
  'other auth changes leave users.phone alone');

-- Deleting the auth user removes the users row.
delete from auth.users where id = '11111111-1111-4111-8111-111111111111';
select is((select count(*)::int from public.users where id = '11111111-1111-4111-8111-111111111111'), 0,
  'deleting the auth user deletes the users row');

select * from finish();
rollback;
