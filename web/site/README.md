# The website, thecommotion.app

**These are drafts for a lawyer. They are not legal advice, and nothing here is live.** The owner reads them first, then a lawyer who knows Pakistani law, then the gaps are filled.

| Address | File | What it is |
|---|---|---|
| `/` | `pages/index.html` | Home |
| `/privacy` | `pages/privacy.html` | Privacy policy |
| `/terms` | `pages/terms.html` | Terms |
| `/child-safety` | `pages/child-safety.html` | Child safety standards, for Google Play |
| `/get` | `pages/get.html` | Opened by a printed QR code at a café: sends an iPhone to the App Store and Android to Google Play, and shows both on a computer |
| `/c/<code>` | `pages/c.html` | A one-time card, on a phone without the app |
| `/f/<code>` | `pages/f.html` | A friend's code, the same |
| `/l/<code>` | `pages/l.html` | A one-time link from the team to an owner, organiser or team member, the same |
| `/i/<code>` | `pages/i.html` | An invite to a community, the same |
| `/delete-account/` | `../delete-account/` | Deleting an account. Another folder, with its own README |
| any other | `pages/404.html` | "There is no page here" |

Static files, no packages, no cookies, no trackers, nothing loaded from elsewhere. The fonts are in `static/fonts` with their licences (SIL Open Font License, which allows this). The picture on the home page is the app's own café drawing; `draw-street.cjs` makes it from `design/source/cafes.js`. There is no logo yet, so the name is set in Lora and the small icon is a cup.

## Read the drafts

    node web/site/build.mjs --draft
    npx serve web/site/dist

Every page then says it is a draft, gaps show as TO FILL, and search engines are told to stay away. The deletion page is there but cannot delete anything.

## Links that open the app

On a phone with the app, `/c/`, `/f/`, `/l/` and `/i/` links open it. Without the app, `static/_redirects` shows one page for each kind, with the address left as it is, so that the same link works once the app is installed.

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
| `payment-proof-time` | Owner | How long payment screenshots are kept |
| `chat-time` | Owner | How long chats are kept, and what happens to sent messages when an account is deleted |
| `region` | PM | The country of the live database. The test one is in Mumbai (ap-south-1) |
| `backup-days` | PM | How long the database's safety copies are kept. The same number goes on the deletion page |
| `photo-details` | PM | Whether hidden details in photos, such as the place, are removed on upload. No code for it was found on 23 Dec 2026 |
| `appleTeamId` | PM | The team id of the Apple Developer account, 10 letters and digits |
| `androidCertificates` | PM | For `app.thecommotion`, and for `app.thecommotion.staging` when its links should work |
| `report-time` | Lawyer | How long reports and their copies are kept |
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

### To check against the app before publishing

The policy was written from the migrations and the app's code on 23 Dec 2026, and from the owner's direction of that day for what was not built yet. When these are merged, read the page again beside them:

- Google and Apple sign-in, and any phone numbers left from testing: the page does not mention phone numbers.
- Verification: the video is deleted after a no as well as a yes, and a woman's answer is used for women-only events and hangouts only.
- Deleting: 30 days, then erased, with the files (a photo taken off a page is kept until then) and the scrambled sign-in for banned people only.
- Chat: only reported chats can be opened by the team, the read marks have a switch, a reported photo is hidden.
- Paid events: who can open a payment screenshot. The page says the host.
- Location: it stays on the phone today. If any job sends it to the server, the page is wrong.
- Sentry and PostHog are planned but not in the app. The page says no other company tracks people; add them first if they go in.
- If an outside company ever does the verification, the page must name it before it starts.

## Publish

1. Fill in `config.json`.
2. Set up `../delete-account/` as its README says (`config.js` and the address in its policy).
3. `node web/site/build.mjs`. It refuses while a gap is left or step 2 is not done, and only warns about the Apple team id and the Android certificate. It puts this site and the deletion page together in `web/site/dist`, and leaves out tests and notes.
4. `npx wrangler pages deploy web/site/dist`, or drop the `dist` folder into the Cloudflare dashboard. Do it from a computer, not from Cloudflare's own build: `config.js` is not in the repo.

On the domain in Cloudflare, leave these off, because each adds a script or a cookie and the policy says there are none: Web Analytics, Email Address Obfuscation, Rocket Loader, Bot Fight Mode. Leave Logpush off too: its logs would hold the codes in the links.

Each page has a strict content security policy in the page itself. `static/_headers` adds what only a header can say, for the deletion page too.

The app's half is another job: the domain and the four paths in `app.config.ts`, and community invites moving from `/c/` on the old, wrong domain to `/i/` here.

## Test

    node --test web/site/site.test.mjs

Every link and file resolves, no em dash, exclamation mark or emoji, nothing from elsewhere, every gap is used, publishing refuses a gap, the right phone goes to the right store, the link pages have no script, and the app link files hold the right ids. CI does not run it.
