# Putting the admin online

For the owner. The admin is the team's own website: verifications, reports, cafés, communities, events. It is not online today, and nothing here happens before you say so. Once you do, it takes about half an hour. Prices were read on the hosts' own pages on 31 December 2026.

## Which way

| Way | Costs | Good for |
|---|---|---|
| **On your own computer** | Nothing | Today, for trying it. Only you can use it, only on that computer, while it runs. |
| **Vercel, plan Pro (recommended)** | US$20 a month for one person who manages the site. The team that only uses the admin costs nothing extra. | Launch. It runs the admin as it is, and everything below can be done with clicks. |
| **Cloudflare Workers, Free (the free way online)** | Nothing, or US$5 a month | Later, if US$20 is too much. It allows 10 milliseconds of computing for each page, which is tight; US$5 lifts that. It needs a small job by the PM first: an adapter that Cloudflare still calls beta, and a new test round. |

Vercel's free plan, Hobby, is only for personal, non-commercial use, so it is not for Commotion. Netlify's free plan is labelled for individuals, and we found neither a ban nor a permission for a company.

People send a new verification every day and you promised an answer the same day, so the admin has to be online before launch. The computer is enough until then.

## On your own computer

Ask the PM: "Start the admin on my computer". It opens at `http://localhost:3000`. The two values below go into the file `admin/.env.local`, and Google already knows this address (`SETUP-KEYS.md`, step C4).

## On Vercel, step by step

1. **Account.** Go to vercel.com, press Sign Up and choose Continue with GitHub, with the GitHub account that holds Commotion. Make a team called Commotion on the plan **Pro**.
2. **Second factor.** Account Settings, Authentication: add an authenticator app. Do the same on GitHub, on Supabase and on the Google account you sign in to the admin with. Whoever gets into one of these four gets into the admin.
3. **New project.** Add New, Project, choose the repository `caffe`. Before you press Deploy:
   - **Root Directory:** Edit, choose `admin`.
   - **Environment Variables:** add these two, for **Production** only.

   | Name | Value | Where it is |
   |---|---|---|
   | `SUPABASE_URL` | `https://<project>.supabase.co` | Supabase, the project, Project Settings, Data API |
   | `SUPABASE_ANON_KEY` | the **publishable** key, `sb_publishable_...` | Supabase, Project Settings, API Keys |

   Nothing else is needed. These two also decide which database the admin works on: take them from the production project. Never use a **secret** key: the admin refuses to start with one.
4. **Deploy.** After two or three minutes the site has an address that ends in `vercel.app`.
5. **Your own address.** Settings, Domains, add `admin.thecommotion.app`. Vercel shows one line to add where the domain was bought.
6. **No public previews.** Settings, Deployment Protection: **Vercel Authentication** on, with **Standard Protection**. Then only your Vercel account can open any address but the real one. The repository also tells Vercel to build only what is finished (`admin/vercel.json`), so test versions never get an address.
7. **Tell Supabase the address.** Supabase, Authentication, URL Configuration, Redirect URLs: add `https://admin.thecommotion.app/auth/callback`, to the letter. Take `http://localhost:3000/auth/callback` off the production project.
8. **Google.** Nothing new, if the app's sign-in works: Google only knows Supabase's address, `https://<project>.supabase.co/auth/v1/callback`.
9. **You, as the first of the team.** `SETUP-KEYS.md`, step C8. Everybody after you gets a link from the page Team.

## Check that it works

- You sign in with Google and see the cafés.
- Another Google account reads "This account is not on the Commotion team. You are signed out."
- `https://admin.thecommotion.app/verification` in a private window asks you to sign in.
- Open one request under Verification: the picture shows, and the video plays beside it.
- In Vercel, Deployments, copy the long address of the last one into a private window: it asks for a Vercel account.

When Google brings you to `thecommotion.app` instead of the admin, the address of step 7 is missing or has a typing mistake.

## Afterwards

- **It follows the repository.** Each change the PM merges is online a few minutes later. A change that needs something new on the server goes to the server first.
- **What the host sees.** The pictures, videos and reports stay in Supabase and go through links that stop working after minutes. Vercel keeps a log of the addresses that were opened for a short time; a name typed into a search is part of the address.
- **Taking it offline.** Vercel, the project, Settings, at the bottom: Delete Project. The site is gone at once and nothing in the database changes; steps 3 to 7 bring it back. To shut out one person only, use Take off the team on the page Team.
