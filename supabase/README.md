# Supabase

Database schema, row-level security, seed and tests for Caffe. Hosted dev project: `caffe-dev` (Mumbai).

## Layout

| Path | What it is |
|---|---|
| `migrations/` | Schema changes, applied in order. Never edit one that has been pushed; add a new one. |
| `seed.sql` | Invented brands and cafés for local work. Applied by `supabase db reset`, not pushed to hosted projects. |
| `tests/` | pgTAP tests, run with `supabase test db`. |
| `config.toml` | Local stack settings. |

## Local stack

Needs Docker running. From the repo root:

```
npx supabase start          # first run pulls the images
npx supabase db reset       # applies every migration from scratch, then the seed
npx supabase test db        # runs the pgTAP tests
```

The local URL and keys printed by `supabase start` are fixed local defaults, not secrets. Never commit the hosted project's keys or database password.

## Types for the app

After any migration, regenerate the app's database types with the local stack running:

```
cd app
npm run db:types
```

This writes `app/src/lib/database.types.ts`, used by the typed client in `app/src/lib/supabase.ts`. CI fails if the file does not match the migrations.

## Making a local admin or barista

No accounts are seeded, because accounts come from Supabase Auth. To make one locally, create a phone user through the local Auth admin API (the service role key comes from `npx supabase status`):

```
curl -X POST http://127.0.0.1:54321/auth/v1/admin/users \
  -H "apikey: <local service role key>" -H "Authorization: Bearer <local service role key>" \
  -H "Content-Type: application/json" \
  -d '{"phone": "+923000000001", "phone_confirm": true}'
```

The sign-up trigger creates the matching `public.users` row. Then, in the SQL editor (Studio at http://127.0.0.1:54323) or `psql`:

```
-- Caffe team member
insert into public.admins (user_id)
select id from public.users where phone = '+923000000001';

-- Barista at the seeded Grove Coffee
insert into public.cafe_staff (cafe_id, user_id, role)
select 'c0000000-0000-4000-8000-000000000001', id from public.users where phone = '+923000000002';
```

Use invented numbers such as `+92300000000x`. Never put a real person's number in the repo.

## What the schema enforces (M2a)

- `users`: one row per auth user, created by trigger. Phone is E.164 `+923XXXXXXXXX` and changes only through Auth.
- `devices`: the phones a user is signed in on. The check-in secret lives in `private.device_secrets`, which no client role can read, not even an admin through the API.
- `brands`, `cafes`, `cafe_staff`, `admins`: written only by admins (or server code with the service role).
- Helpers for policies and server functions: `is_admin()`, `is_staff_at(cafe_id)`, `staff_cafe_ids()`. Each answers only about the signed-in caller.
- Anyone, signed in or not, can read live cafés and the brands of live cafés. Staff can also read their own café when it is a draft or paused.
