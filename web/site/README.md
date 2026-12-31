# The website, thecommotion.app

**These are drafts for a lawyer. They are not legal advice, and nothing here is live.** The owner reads them first, then a lawyer who knows Pakistani law, then the gaps are filled.

| Address | File | What it is |
|---|---|---|
| `/` | `pages/index.html` | Home |
| `/privacy` | `pages/privacy.html` | Privacy policy |
| `/terms` | `pages/terms.html` | Terms |
| `/child-safety` | `pages/child-safety.html` | Child safety standards, for Google Play |
| `/get` | `pages/get.html` | Opened by the printed QR at a café (`../print/`): sends an iPhone to the App Store and Android to Google Play, and shows both on a computer. **It is on printed cards, so this address can never change** |
| `/f/<code>` | `pages/f.html` | A friend's code, on a phone without the app |
| `/l/<code>` | `pages/l.html` | A one-time link from the team to an owner, organiser or team member, the same |
| `/i/<code>` | `pages/i.html` | An invite to a community, the same |
| `/delete-account/` | `../delete-account/` | Deleting an account. Another folder, with its own README |
| any other | `pages/404.html` | "There is no page here" |

Static files, no packages, no cookies, no trackers, nothing loaded from elsewhere. The fonts are in `static/fonts` with their licences (SIL Open Font License, which allows this). The picture on the home page is the app's own café drawing; `draw-street.cjs` makes it from `design/source/cafes.js`. The logo is `static/logo.svg`, a copy of `design/logo/logo-on-dark.svg`, and the small icon `static/icon.svg` of `design/logo/icon.svg`.

## Read the drafts

    node web/site/build.mjs --draft
    npx serve web/site/dist

Every page then says it is a draft, gaps show as TO FILL, and search engines are told to stay away. The deletion page is there but cannot delete anything.

## Links that open the app

On a phone with the app, `/f/`, `/l/` and `/i/` links open it. (`/c/` was for one-time cards, which are gone; the Android app still names it, `LINK_PATHS` in `app/app.config.ts`, until the next native build.) Without the app, `static/_redirects` shows one page for each kind, with the address left as it is, so that the same link works once the app is installed.

- **The code goes nowhere.** These pages have no script and their policy allows none, so they cannot read the code, send it or say whether it is good. The stores are not told which page a person came from. Cloudflare sees the address, as any host does: keep its log features off (see Publish).
- **They do not jump to the store** as `/get` does, so that people read what to do after installing.
- **The two files that let the app open them** are made by the build from `appleTeamId` and `apps` in `config.json`: `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`. They name `app.thecommotion` and `app.thecommotion.staging`. `static/_headers` gives them the right type.
- An app without its values is left out, and a file with no app in it is not made. Publishing still works, so that the home and privacy pages can go live first for Google's check of the sign-in, and prints a WARNING that links will not open the live app yet. Fill them in and publish again before the links are used.
- `androidCertificates` is a list of SHA-256 fingerprints, as `AB:CD:...`. For an app from Google Play it is the **app signing key** in Play Console, not the upload key. For a build installed another way, such as the staging build, it is the key EAS signed it with. List both when both are in use.

## Fill in

Everything is in `config.json`: put the words in `value`. The sentence around each gap is in the page.

| Gap | Who | What |
|---|---|---|
| `legal-name` | Owner | The legal name of the company or person, as shown in both stores |
| `email` | Owner | The contact address. hello@thecommotion.app does not work yet |
| `address` | Owner | A postal address, if the lawyer says one is needed |
| `date` | Owner | The date the pages start to apply |
| `answer-days` | Owner | Days to answer a question about data |
| `child-safety-contact` | Owner | Name or role, and email. Google Play asks for the same person in Play Console |
| `region` | PM | The country of the live database: India (Mumbai) is planned, `docs/PRODUCTION.md` |
| `backup-days` | PM | How long the database's safety copies are kept: 7 days on the planned plan. The same number goes on the deletion page |
| `log-days` | PM | How long Supabase keeps its list of requests, with internet addresses, on that plan |
| `admin-host` | PM | The company that hosts the team's own pages, once it is chosen |
| `appleTeamId` | PM | The team id of the Apple Developer account, 10 letters and digits |
| `androidCertificates` | PM | For `app.thecommotion`, and for `app.thecommotion.staging` when its links should work |
| `rights` | Lawyer | People's rights over their data, and where they can complain |
| `authority` | Lawyer | Who in Pakistan child abuse material is reported to, and how |
| `liability` | Lawyer | What Commotion is and is not responsible for |
| `law` | Lawyer | Which law applies and which courts decide |

`stores` holds the two store addresses. While one is empty, `/get` says the app is not there yet, and the site can still be published. A TestFlight link and a Google Play test link work too.

### For the lawyer to look at

- Whether the terms need the clauses Apple asks for when an app has its own terms and not Apple's standard ones.
- The verification video: whether a video of a face needs its own, separate yes.
- Asking whether a person is a woman, and keeping the answer.
- Keeping a scrambled sign-in of banned people for good.
- That the police number, 15, is the right one to print.
- How long things are kept. The app does this now: reports until the account they are about is erased, the copy of chat messages in one 30 days after the answer, payment screenshots and a host's payment details 90 days after the event, and the place of a hangout 30 days.
- What must be kept for an investigation of child abuse, and for how long. The app erases on its own clock and holds nothing back (see below).
- That Google Play and Apple show the app to people of 18 and over only on their word: nobody proves an age.

- Whether a check-in counts as location in the law's sense, and whether the yes on the screen is enough for friends to see the café.
- Whether the visits of an erased account may stay together, with café and time, under an account without a name.

### Compared with the code

On 31 Dec 2026 the pages were written again for the launch app and compared, statement by statement, with `docs/WHAT-WE-KEEP.md`: every kind of thing that is kept, with the function that proves it. That file also lists **where the code and a promise disagree**. The pages say what is true today, so when one of those is repaired, its sentence here changes too.

**Written ahead of the code: check these when the tickets (piece 5b) are on `main`.** They come from `docs/LAUNCH-FLOWS.md`, flows 16 to 18.

| Page | Sentence |
|---|---|
| Privacy, "Communities and events" | The ticket's code is replaced every two minutes and works once. We store that you came, when, and whether you were scanned or marked by hand |
| Privacy, "Cafés" | Where a café gives double punches at an event, the barista sees that the host has scanned you in. (Until then the barista's scan also says whether somebody has a place there) |
| Privacy, "Hosts of events" | They see who has a place; at the door your picture and full name, also when your page is kept to fewer people; "a guest has a ticket" after a block |
| Privacy, "Other people" | A tick if a barista **or a host** has scanned you |
| Terms, "Your account" | "and your tickets" |
| Terms, "Punch cards" | Two punches for a drink once the host has scanned your ticket |
| Terms, "Communities and events" | You get a ticket at once when you walk in; the host scans it and sees picture and full name; you count when scanned or marked by hand up to 24 hours after |
| Terms, "Paid places" | One hour before the start you get your ticket although the host has not answered |
| Home, "Communities and events" | Show your ticket at the door |

Read these again before publishing:

- **Child safety: an investigation.** Nothing in the code holds evidence back. A removed message is erased after 7 days, the copy in a report 30 days after the answer, and everything about a person 30 days after they delete their account. The page says that a person copies it in time; until there is a way in the code, somebody has to.
- **ML Kit** is in the Android app only. What it sends is from Google's page, https://developers.google.com/ml-kit/android-data-disclosure, read on 24 Dec 2026.
- **Firebase** starts with the Android app, before anybody allows notifications. Read from the library, not measured. If the next native build stops that, the last two sentences about it on the privacy page go.
- **The word filter** holds only a placeholder word on the live database until the owner's words are loaded.
- **Sentry and PostHog**: Sentry is in the app and switched off, PostHog is not in it. Name them on the page before either sends anything.
- **Notifications** are switched on in the Android test app only (`PUSHES_WORK`). The pages speak of the launch.
- If an outside company ever does the verification, the page must name it before it starts.

## Publish

1. Fill in `config.json`.
2. Set up `../delete-account/` as its README says (`config.js` and the address in its policy).
3. `node web/site/build.mjs`. It refuses while a gap is left or step 2 is not done, and only warns about the Apple team id and the Android certificate. It puts this site and the deletion page together in `web/site/dist`, and leaves out tests and notes.
4. `npx wrangler pages deploy web/site/dist`, or drop the `dist` folder into the Cloudflare dashboard. Do it from a computer, not from Cloudflare's own build: `config.js` is not in the repo.

On the domain in Cloudflare, leave these off, because each adds a script or a cookie and the policy says there are none: Web Analytics, Email Address Obfuscation, Rocket Loader, Bot Fight Mode. Leave Logpush off too: its logs would hold the codes in the links.

Each page has a strict content security policy in the page itself. `static/_headers` adds what only a header can say, for the deletion page too.

The app's half is there: the domain and the paths in `app/app.config.ts`, and community invites at `/i/`.

## Test

    node --test web/site/site.test.mjs

Every link and file resolves, no em dash, exclamation mark or emoji, no word for what the launch app does not have, nothing from elsewhere, every gap is used, publishing refuses a gap, the right phone goes to the right store, the link pages have no script, and the app link files hold the right ids. CI does not run it.
