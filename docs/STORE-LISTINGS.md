# Store listings and forms (drafts)

Drafts to paste into Google Play Console and App Store Connect once the accounts are ready. Nothing here has been sent anywhere. Written 24 Dec 2026 against `main`, the site drafts on `origin/web-site` and the stores' help pages as read that day. Lengths are of the text inside each box.

**Do not submit from this file as it stands.** A production build leaves out what has no working end yet (`app/src/lib/firstVersion.ts` lists each screen with its reason), and several features described here are still on other branches. Read sections 6 and 7 first.

Marks: `TO FILL` is a gap the owner or the lawyer fills. `T1` to `T15` point to "To check" at the end of section 3.

## 1. Google Play

### App name

Length: 9 of 30 characters.

```
Commotion
```

### Short description

Length: 77 of 80 characters.

```
Café punch cards, café rankings and community events in Lahore. For ages 18+.
```

### Full description

Delete the paragraph for any feature that is not in the submitted build: meeting people ("Hangouts"), friends and chat, paid events, one-time cards, verification, notifications (not named here, because pushes are switched off).

Length: 1635 of 4000 characters.

```
Commotion is an app about café culture in Lahore, for people aged 18 and over.

Punch cards
Each partner café has its own card. Show your code at the counter and the barista adds a punch for each drink. A full card gives you the reward that café has set. Unused rewards end after 90 days.

Explore
A night map of cafés drawn street by street, with the nearest first. See opening hours, your card there and the way to walk over. Your location is used on your phone only.

Reviews and rankings
Review a café only after a visit in the last 30 days. Cafés are ranked by neighbourhood and city, and a rank cannot be bought.

Leaderboard
Earn XP from coffees at partner cafés, events and challenges. Seasons run monthly. You can hide from the public boards.

Communities and events
Join book circles, run crews, game nights and other groups, and go to their events at partner cafés. Some events are for women only. Some have a price, which you pay straight to the organiser. Commotion does not take or hold the money.

Hangouts
Invite a few people to meet, or ask to join someone else. The exact place is shown only to people who have been accepted.

Friends and chat
Add a friend by scanning their code, share the punches from an order and chat one to one. Chats are not end-to-end encrypted.

Safety
Before you join or start an event or a hangout, our team checks a short video of you against your picture. The video is deleted after the decision. You can report and block people, and report reviews, messages and events. This check does not say that a person is safe.

Sign in with Google or Apple. You can delete your account in the app.
```

### Category

| Field | Value | Reason |
|---|---|---|
| App or game | App | |
| Category | **Social** (owner to confirm, D117 leaves it open) | Communities, events, hangouts and chat bring people together. The other honest choice is **Food & Drink** (punch cards and rankings come first in the first version). "Social" puts the app under Google's child safety standards; the draft page already exists. |
| Tags | Pick from Google's list in the console: cafés or coffee, events, community, loyalty | The list is shown only in the console. |

### Contact details (public on the listing)

| Field | Required | Value |
|---|---|---|
| Email | Yes | TO FILL (hello@thecommotion.app once the owner says it works) |
| Website | Recommended | `https://thecommotion.app` (not live yet) |
| Phone | No | Leave empty |
| Privacy policy | Yes | `https://thecommotion.app/privacy` (not live yet) |

### What is new in the first version

Length: 167 of 500 characters.

```
The first version of Commotion: punch cards at partner cafés in Lahore, a map and rankings of cafés, reviews, a monthly leaderboard, and communities with their events.
```

## 2. App Store

### Name

Length: 9 of 30 characters.

```
Commotion
```

### Subtitle

Length: 29 of 30 characters.

```
Café cards and events, Lahore
```

### Promotional text

Length: 122 of 170 characters.

```
Punch cards at partner cafés in Lahore, café rankings, and communities that meet over coffee. For people aged 18 and over.
```

### Description

Same rule as Google: delete what is not in the build. It names no other platform.

Length: 1635 of 4000 characters.

```
Commotion is an app about café culture in Lahore, for people aged 18 and over.

Punch cards
Each partner café has its own card. Show your code at the counter and the barista adds a punch for each drink. A full card gives you the reward that café has set. Unused rewards end after 90 days.

Explore
A night map of cafés drawn street by street, with the nearest first. See opening hours, your card there and the way to walk over. Your location is used on your phone only.

Reviews and rankings
Review a café only after a visit in the last 30 days. Cafés are ranked by neighbourhood and city, and a rank cannot be bought.

Leaderboard
Earn XP from coffees at partner cafés, events and challenges. Seasons run monthly. You can hide from the public boards.

Communities and events
Join book circles, run crews, game nights and other groups, and go to their events at partner cafés. Some events are for women only. Some have a price, which you pay straight to the organiser. Commotion does not take or hold the money.

Hangouts
Invite a few people to meet, or ask to join someone else. The exact place is shown only to people who have been accepted.

Friends and chat
Add a friend by scanning their code, share the punches from an order and chat one to one. Chats are not end-to-end encrypted.

Safety
Before you join or start an event or a hangout, our team checks a short video of you against your picture. The video is deleted after the decision. You can report and block people, and report reviews, messages and events. This check does not say that a person is safe.

Sign in with Google or Apple. You can delete your account in the app.
```

### Keywords

No spaces after commas, no app name, no other companies' names.

Length: 96 of 100 bytes.

```
coffee,cafe,punch card,loyalty,reward,event,community,book club,run club,game night,meet,hangout
```

### What's New (not asked for the very first version)

Length: 31 of 4000 characters.

```
The first version of Commotion.
```

### Category, addresses and other fields

| Field | Value |
|---|---|
| Primary category | Social Networking (same reason as Google; owner to confirm) |
| Secondary category | Food & Drink |
| Support URL (required) | `https://thecommotion.app` . Apple wants real contact details behind it. The site has none until the email works: TO FILL |
| Marketing URL (optional) | `https://thecommotion.app` |
| Privacy Policy URL (required) | `https://thecommotion.app/privacy` |
| User Privacy Choices URL (optional) | `https://thecommotion.app/delete-account/` |
| Copyright (required) | `2027 TO FILL legal name` (use the year of release) |
| Price | Free, no in-app purchases |
| Devices | iPhone only (`supportsTablet: false`) |

### Apple's review rules against the app

Read on 24 Dec 2026: the App Review Guidelines as last changed on 16 Oct 2026, and Apple's page on deleting an account. "Met" means it is in the app on `main` or in pull request 258. Nothing here was tried on a real iPhone: Google's and Apple's own sign-in sheets, pushes, the camera and the verification video need one, and an Apple account.

| Rule | What Apple wants | Met | Still missing | Who |
|---|---|---|---|---|
| 1.2 People's own content | A filter, a way to report with a timely answer, blocking, a published contact. No anonymous or random chat, no rating of people | Reports of a person, photo, hangout, message, review, community and event; blocking; a photo two people reported is hidden; answer times in the terms; people meet only after a check by hand | The word list is empty (T11) | Owner gives the words, or asks the PM for a draft |
| | | | No published contact: Help is hidden and the email does not work yet | Owner: WhatsApp number and email |
| 1.5 Contact | Easy to find in the app and behind the Support URL | | The same number and email; the support page live | Owner |
| 2.1 A complete app and a login for the reviewer | A working account that reaches everything, servers on, a sample code if one is needed | The hidden test login, explained in section 4 | The review project itself: its data and both accounts, one already verified, are ready to load (`supabase/review/load.sql`); a video of a check-in | Owner says yes to the project; PM fills it |
| 2.3.1 and 2.5.19 Nothing hidden or dormant | Every feature described to the reviewer, none asleep in the build | The test login is in the notes | Screens switched off in `firstVersion.ts` are still in the build: switch them on, or take them out of the build that is sent | App, before sending |
| 2.5.14 Recording | Consent and a clear sign while recording | The person taps "Record", and a bar runs while it records; no sound; what it is for is said before | | |
| 3.1.3(e) Things used outside the app | Not paid with in-app purchase | Paid events are places in a café, in person. Never sell an online event this way: that would need in-app purchase | The reviewer has to understand it: section 4 | |
| 4.5.4 Pushes | Never required, no advertising without a yes, nothing private in them | The app works without them, with a switch per kind | Off until a push has arrived on a real iPhone (`PUSHES_WORK`) | Owner: Apple account; then App |
| 4.8 Sign-in choices | Beside Google, one that asks for little and can hide the email | Sign in with Apple, first in the list, with Apple's own button | Its keys (T12) | Owner: Apple account |
| 5.1.1(i) Privacy policy | In the app and in the store form | Under the sign-in buttons and on Profile | The page live and its gaps filled (T7, T15) | Owner, lawyer |
| 5.1.1(ii) Permission sentences | Name every use | Camera, location (nearest cafés and check-in) and photos (profile, community, chat, proof of payment). None for the microphone, contacts, Face ID or tracking, which the app does not use | Apple's check of the first upload may still ask for a microphone sentence: the camera package names the microphone in its code, although the app records no sound. Add one only if it does | App, at the first upload |
| 5.1.1(iii) Only what is needed | Ask when it is needed | Photos are picked in the phone's own window, without access to the library; location only while the app is open | | |
| 5.1.1(v) No login where none is needed | Let people look around first | | Everything asks for a sign-in. The answer for a reviewer is in section 6 | Owner, if Apple objects |
| 5.1.1(v) Deleting an account | In the app, all of it, saying how long it takes and when it is done | Profile, "Delete my account"; the last screen says it is gone at once and erased after 30 days | A sole owner or organiser is told to message the team, and there is no contact to message (T13) | Owner: number and email |
| | | | Nothing tells the person when the 30 days are over | Owner decides: an email at the end, once email works |
| 5.1.1(v) Apple's sign-in taken back | Ended with Apple when the account is deleted | The server does it (`supabase/functions/delete-account`), and the app says where to end it by hand when it could not | Its keys (T12) | Owner: Apple account |
| 5.1.1(ix) Who sends the app | A company rather than a person, when an app needs sensitive personal information | | Commotion takes a video of a face and asks whether somebody is a woman. An individual account may be questioned | Owner and lawyer, before opening the Apple account (`docs/ACCOUNTS.md`) |
| 5.1.2(i) Sharing with others | Say who gets what, and ask first | No advertising, no tracking, no AI company | The privacy page does not name ML Kit (T7) | Lawyer, PM |
| 2.3 The app works as described | | | "Update" on an iPhone opens the App Store's front page: the app's own number there exists only once it is made in App Store Connect (`UpdateGate.tsx`) | App, once the owner has the account |
| 5.1.5 Location | Explain it in the app | The app's own screen comes before the phone's question | | |
| 2.3.6 Age rating | Honest answers | Section 3.3: 18 and over | | Owner fills it in |

## 3. Forms

Sources are short names: **privacy** = `web/site/pages/privacy.html` on `origin/web-site`; **terms** = `terms.html` there; **child** = `child-safety.html` there; `docs/contracts/...` and code paths are on `main`.

### 3.1 Google Play: Data safety

Opening questions:

| Question | Answer | Source |
|---|---|---|
| Does the app collect or share any user data types? | Yes | privacy, "What we store" |
| Is all collected data encrypted in transit? | Yes | privacy, "Where it is kept"; Supabase over HTTPS; ML Kit states HTTPS |
| Do you provide a way to request that data is deleted? | Yes | `docs/contracts/sign-in.md`, "Delete account" |
| Account creation methods | OAuth (Google, Apple). The password test login is for reviewers only | `docs/contracts/sign-in.md` |
| Delete account web address | `https://thecommotion.app/delete-account/` | `web/site/README.md` on `origin/web-site` |
| Can some data be deleted without deleting the account? | Yes: photos on the page and messages (T1) | privacy, "How long we keep it" |

"Shared" is **No** for every row. Supabase, Expo and Cloudflare act as service providers, and what other people see (names, pages, a host seeing a payment screenshot) is what the person chose to show (T2). Purposes: **F** app functionality, **A** account management, **S** fraud prevention, security and compliance, **D** developer communications, **N** analytics.

| Google data type | What it is here | Collected | Optional or required | Purposes | Source |
|---|---|---|---|---|---|
| Name | Name from Google, Apple or typed | Yes | Required | F, A | privacy, "Signing in" |
| Email address | From Google or Apple (may be Apple's relay) | Yes | Required | A, S | privacy, "Signing in" |
| User IDs | Account id, sign-in provider id | Yes | Required | F, A, S | privacy; `docs/contracts/sign-in.md` |
| Address | A hangout place a person types, which may be a home | Yes (T3) | Optional | F | privacy, "Hangouts and friends" |
| Phone number | A host's JazzCash or Easypaisa number | Yes | Optional | F | `docs/contracts/paid-events.md`, `set_event_price` |
| Other info | "Are you a woman", neighbourhood, prompt answers, 18+ confirmation | Yes (T4) | Optional, except the 18+ confirmation | F, S | privacy, "Your profile", "Whether you are a woman" |
| User payment info | A host's account name and bank account number | Yes | Optional | F | `docs/contracts/paid-events.md` |
| Purchase history | Paid places, price, host's answer, refunds | Yes | Optional | F, S | privacy, "Paid events" |
| Other in-app messages | Friend and hangout chat | Yes | Optional | F, S | privacy, "Chats" |
| Photos | Profile, page, community (its photos and mark) and chat photos, payment screenshots | Yes | Optional | F, S | privacy |
| Videos | Verification video, no sound | Yes | Optional | S, F | `docs/contracts/verification.md` |
| Contacts | Who your friends are (the list inside the app; the phone's contacts are never read) | Yes (T5) | Optional | F | privacy, "Hangouts and friends" |
| In-app search history | Café search text, used to answer and not kept | Yes, processed ephemerally (T6) | Optional | F | `app/src/data/live/explore.ts`, `search_cafes` |
| Other user-generated content | Reviews, replies, community requests, hangout titles, reports | Yes | Optional | F, S | privacy |
| Other actions | Visits, punches, XP, events joined, communities joined or followed and what they may notify about, blocks, when the app was last used | Yes | Required | F, S | privacy, "Cafés, punches and XP", "Your phone" |
| Other app performance data and Diagnostics | Sent by Google ML Kit, the face finder that guides the verification video | Yes (T7) | Required | N | ML Kit's own data disclosure page |
| Device or other IDs | Push address, phone type, ML Kit per-installation id, Firebase installation id | Yes (T7) | Required | F, D, N | privacy, "Your phone"; `app/src/lib/push.ts` |

Not collected: approximate and precise location (see 3.7, T3), race, religion, politics, sexual orientation, health, fitness, emails, SMS, audio, files, calendar, web browsing, installed apps, crash logs (Sentry is in the app but switched off, so nothing is sent; switching it on changes this answer to crash logs collected, not linked to a person, see `docs/contracts/native.md`; PostHog is planned and changes it too).

### 3.2 Apple: App Privacy

"Do you or your third-party partners collect data?" **Yes.** **Tracking: No** for every type (no advertising, no data broker; `NSPrivacyTracking: false` in `app/app.config.ts`). All linked to the person, except Diagnostics.

| Apple data type | Linked | Purposes | Note |
|---|---|---|---|
| Contact info: Name, Email address | Yes | App functionality | |
| Contact info: Phone number | Yes | App functionality | Hosts only |
| Contact info: Physical address | Yes | App functionality | Hangout place (T3) |
| Financial info: Payment info | Yes | App functionality | Host's bank or wallet number |
| Purchases: Purchase history | Yes | App functionality | Paid events |
| Contacts | Yes | App functionality | Friends list (T5) |
| User content: Emails or text messages | Yes | App functionality | In-app chat |
| User content: Photos or videos | Yes | App functionality | Includes the verification video |
| User content: Other user content | Yes | App functionality | Reviews, prompts, hangouts, reports, requests |
| Identifiers: User ID, Device ID | Yes | App functionality | Account id, push address |
| Usage data: Product interaction, Other usage data | Yes | App functionality | Visits, punches, XP, attendance |
| Diagnostics: Performance data, Other diagnostic data | No | Analytics | ML Kit (T7) |
| Other data types | Yes | App functionality | Woman yes or no, phone type |

Not collected: location (3.7), sensitive info (T4), health, fitness, credit info, browsing history, search history, audio, customer support (help is on WhatsApp, outside the app), advertising data, crash data, surroundings, body.

### 3.3 Content rating (Google, IARC) and age rating (Apple)

Google's help page does not list the IARC questions. Pick the category for social or communication apps if offered, else "all other app types", and answer on these facts.

| Topic | Answer | Source |
|---|---|---|
| Violence, fear, sexual content, bad language by the app, drugs, alcohol, tobacco | None | The app's own content; terms forbid sexual pictures |
| Gambling, simulated gambling, loot boxes | None | XP "cannot be spent or sold" (terms) |
| Users can talk to each other | Yes: chat between friends and in hangouts | D129 |
| Users' content is shown to others | Yes: reviews, photos, pages, communities, events | |
| Shares the person's current location with others | No (T8) | 3.7 |
| Digital purchases | No | `docs/ACCOUNTS.md` |
| Web browser or unrestricted web | No (links open in the phone's browser or Maps) | |

Apple's age rating questionnaire:

| Question | Answer |
|---|---|
| Parental controls; Age assurance | No; No (18+ is self-declared, and the video check is not proof of age) |
| Unrestricted web access | No |
| User-generated content | Yes |
| Social media (feed that spreads content) | No (T9) |
| Messaging and chat | Yes |
| Advertising | No |
| Contests (rankings, rewards) | Frequent |
| Dating and relationships | No: nothing is for dating or romance |
| All mature, sexual, violent, medical and chance-based items | None |
| Age categories and override | **Override to higher age rating: 18+**, because the terms require 18 |

### 3.4 Target audience, ads and other declarations (Google)

| Declaration | Answer | Source |
|---|---|---|
| Target age | **18 and over only** | CLAUDE.md, "The product" |
| Restrict minor access | Yes, tick it | Play help, target audience |
| Appeals to children | No | |
| Ads | No ads | privacy, "What we use it for" |
| Financial features | None. The app does not move or hold money | D127 |
| Health, government, news | No to each | |
| App access | "All or some functionality is restricted": paste section 4 | |
| Photo and video permissions | Nothing to declare: `READ_MEDIA_IMAGES` and `READ_MEDIA_VIDEO` are blocked and the system photo picker is used | `app/app.config.ts`, `blockedPermissions` |
| Permissions the app does ask for | Camera, location while in use, notifications. No microphone, contacts or storage | `app/app.config.ts` |

### 3.5 User content and child safety

| Point | Answer | Source |
|---|---|---|
| Terms accepted before posting | At sign-in; again before a first review, and before a first hangout, photo or message | D110, D117; `docs/contracts/sign-in.md` |
| Rules against objectionable content | terms, "What is not allowed" | terms |
| Report | A person or a photo, a hangout, a chat message, a review, a community or event (T10) | `report_*` functions in `supabase/migrations` |
| Block | A person (both then see nothing of each other); hide one person's reviews | `block_person`, `hide_review_author` |
| Filter | A private word list checks names, reviews and replies, community pages, announcements, events, prompt answers, chat, hangout title and place; phone numbers and links are refused in prompts (T11) | `private.check_words`, `private.check_contact` |
| Photos | Hidden after two different people report one; a reported chat photo is hidden. The team can take a community's photo or mark off its page, and its organisers read why | D117, D129, `docs/contracts/communities.md` |
| Answer times | Person, photo, hangout, message: 24 hours. Review: 3 days | terms, "Reports, blocks and bans" |
| Published contact | TO FILL (email). Help screen's WhatsApp number: TO FILL | |
| Child safety standards address | `https://thecommotion.app/child-safety` | child |
| Child safety contact (name and email, also asked in Play Console) | TO FILL | `web/site/config.json` |
| Certify an in-app way to report | Yes, once the report screens are in the build | child |
| Certify action on child abuse material and compliance with child safety law | Yes only after the lawyer fills in who it is reported to | child, `{{authority}}` |

### 3.6 The verification video (face data)

Use this for Apple's questions about face data, and for any "sensitive data" question.

Length: 793 of 4000 characters.

```
Before joining or starting an event or a hangout, a person gives a profile picture and records a short live video in the app, without sound, looking straight and then left and right. A face finder on the phone (Google ML Kit) only guides the head turns. It does not recognise who the person is, and no face template is made or stored by us. A person on the Commotion team compares the picture with the video and approves or declines. The video is deleted after the decision, whether yes or no; an unfinished try is deleted within the hour. It is not used for advertising, analytics or training, and is not given to anyone outside the team. The database, the file storage and sign-in are run for us by Supabase. An approved profile picture is kept until it is replaced or the account is erased.
```

Sources: privacy, "Checking that it is you"; `docs/contracts/verification.md`, "Files, and that they really go".

### 3.7 Location

The position is read while the app is open and used on the phone: nearest first, walking time, the 150 m "Check in". It is not sent to the server and not stored.

| Check | Result |
|---|---|
| `app/src/data/location.ts` | Returns the position to the app only. Foreground only |
| `app/src/data/live/explore.ts` | `explore_cafes` is sent at most a neighbourhood (`p_area`), never coordinates |
| `app/src/data/live/source.ts` | The position is used to compare distances locally |
| `app/src/lib/directions.ts` | "Route" opens Google Maps with the café's coordinates, not the person's |
| Server functions with coordinates | `start_hangout` and `change_hangout` take `p_lat`, `p_lon`: the meeting point the person chooses (T3) |
| `app/app.config.ts` | No background location |

### 3.8 Account deletion

| Point | Answer | Source |
|---|---|---|
| In the app | Profile, "Delete my account", then a fresh sign-in | `app/src/app/profile.tsx`, `profile/delete/` |
| On the web | `https://thecommotion.app/delete-account/` (not live yet) | `web/delete-account/` |
| What happens | Out of sight at once; erased for good after 30 days; the team can restore within that time | D121 |
| What stays | Visits in café totals without a name; payment amounts, answers and refunds; for a banned person a scrambled sign-in id | privacy, "Deleting your account" |
| Apple sign-in | The link with Apple is ended (needs Apple's keys, T12) | `docs/contracts/sign-in.md` |
| Blocked case | The only owner of a café or only organiser of a community must hand over first (T13) | terms, "Leaving" |

### 3.9 Payments between people for events

| Point | Answer |
|---|---|
| Who is paid | The community's organiser, straight, by JazzCash, Easypaisa or bank |
| Commotion | Never receives or holds money, takes no fee, cannot refund |
| What the app stores | Price, the screenshot, the host's answer, refunds owed, when payment details were opened |
| Store payment systems | Not used: the event is attended in person (Apple 3.1.3(e): goods or services used outside the app must not use in-app purchase) |
| Sources | D127; terms, "Paid events"; `docs/contracts/paid-events.md` |

### To check

Not decided here. Each needs the PM, the owner or the lawyer.

| No. | Question |
|---|---|
| T1 | Google's "delete some data without the account" question: confirm which in-app removals count, or answer No. |
| T2 | "Shared: No" rests on Google's exemptions for service providers and for what the person chooses to show. Names are seen by baristas and hosts; confirm the sign-up wording is clear enough. |
| T3 | A hangout's meeting point is typed and pinned by the person, not read from the phone. The hangout screens are on `main` and do not offer "use where I am": only `app/src/data/location.ts` reads the phone's place, for cafés. Declare precise location if that changes. |
| T4 | "Are you a woman" is declared as other personal data, not as sensitive or gender identity data. Lawyer to confirm. |
| T5 | Whether a friends list made inside the app counts as "Contacts". Declared, to be safe. |
| T6 | Search text is not stored by any function. Confirm the database's request logs do not keep it. |
| T7 | ML Kit sends device, app, performance and per-installation data to Google. The privacy page names Google only for sign-in, pushes and the stores, and says "no tracking by other companies": add a line about ML Kit. Check the iPhone build too, and Firebase's disclosure once the push file is in. |
| T8 | A hangout shows accepted people a chosen place. Judged not to be sharing the person's location. |
| T9 | Whether the leaderboard and person pages make Apple or Google see "social media". Judged no: there is no feed. |
| T10 | Closed on 24 Dec 2026: a community and an event can be reported in a production build too. |
| T11 | The blocked word list holds only the placeholder `blockedwordexample` until the owner fills it (part C7 of `docs/SETUP-KEYS.md`). Every text strangers read is checked against it; photos are not. Privacy says "a filter checks messages". |
| T12 | `docs/contracts/sign-in.md` says Apple's keys are not there yet, so Apple access is not revoked on deletion. |
| T13 | Apple and Google expect deletion to be possible from the app. The hand-over rule for a sole owner or organiser needs a way to ask the team, and there is no published contact yet. |
| T14 | The privacy page says the person can delete "under Profile" and names the web page; the site's README says the deletion page does not yet mention messages, hangouts or payment screenshots. |
| T15 | The privacy and terms pages still have gaps (legal name, address, date, region, backup days, rights, law, liability). |
| T16 | An invite link to a community opens the app. For somebody without the app the page `https://thecommotion.app/i/<code>` has to lead to the store, and it is not there yet: hand out no links or QR codes to the public before it is. |

## 4. Notes for the reviewers

Paste into Apple's "Notes" (limit 4000 bytes) and Google's "App access", and attach the pictures of the six printed cards. Fill the gaps in the console, never in this file. The review database must be filled first (`supabase/README.md`, "The review database").

```
Commotion: café culture in Lahore, Pakistan, for people 18 and over. Punch cards, café reviews, a monthly leaderboard, communities and events.
SIGN IN: tap the name "Commotion" on the sign-in screen seven times, then use the address and password given in the console. You are then on a separate review database: invented cafés and people only, marked "Sample data". Sign out returns to the live service. This account is verified; a second one, also in the console, is not.
TRY, IN THIS ORDER
1. Home and Explore: the map, the list, a café page, its ranking and reviews.
2. Wallet (ticket icon): cards in progress and one reward ready. "Scan a printed card", then scan an attached picture: a punch arrives. In a café a barista does this; these pictures work once each, for the review.
3. Communities: join Dog Ear Readers, go to an event tonight. You run Tuesday Boards: answer the request on Strategy night. Leave a community from its page.
4. Friends and chat: Sana has written to you. Hangouts: ask to join one, answer the two requests on your own, open the group chat of the one you are in.
5. Review a café you visited. Leaderboard: your XP, rank and challenges.
REPORT, BLOCK, DELETE: Report is on a review, a community, an event, a hangout and a message (in the chat). Tap a name in a hangout to report or block that person. Blocked people and Delete my account are in Profile, also https://thecommotion.app/delete-account/ . Please try deletion with the second account, so the first stays usable.
CHECK-IN AT THE COUNTER needs a barista in a café in Lahore. A video: given in the console.
VERIFICATION: before an event or hangout our team compares a profile picture with a short live video, then deletes the video. The second account shows these screens.
PAYMENTS: some events have a price, for a place at a real event in a café. The person pays the organiser directly, outside the app, and uploads a screenshot. Commotion holds no money and sells no digital goods.
CAMERA: scanning codes and printed cards, photos, the verification video (no sound). LOCATION, only while the app is open: nearest cafés first, and check-in at the café; it stays on the phone. Notifications are optional.
CONTACT: given in the console
```

Before pasting, remove every line about a feature the submitted build does not have. Apple also needs "Sign-in required" ticked with the same address and password in its own fields, and a contact name and phone number, typed in the console only.

## 5. Screenshots

Use the review database or the seed's invented places (Grove Coffee, Juniper, Oakline, the Dog Ear Readers book circle). Never the test database (D105). Choose cafés that show "New", or crop ratings out, so no invented rating reads as real. Take them from the submitted build (Apple 2.3.3: show the app in use).

| Order | Screen | Line of words |
|---|---|---|
| 1 | Explore map | Cafés near you, drawn street by street |
| 2 | Check-in code | Show your code at the counter |
| 3 | Punch card in the wallet | One card for each café |
| 4 | Café page | Hours, your card and the way there |
| 5 | Communities tab | Find a group that meets over coffee |
| 6 | Event page | Go to events at partner cafés |
| 7 | Leaderboard, People | A new season every month |
| 8 | Reward ready, or Hangouts once built | A full card, a reward (or: Meet over coffee) |

| Store | What to make | Size |
|---|---|---|
| App Store | 1 to 10 iPhone shots, JPEG or PNG. One large set is scaled down for the rest | 6.9 inch portrait: 1320 x 2868 or 1290 x 2796 |
| Google Play | 2 to 8 phone shots, JPEG or 24-bit PNG, up to 8 MB, each side 320 to 3840 px | 1080 x 1920 (9:16) |
| Google Play | Feature graphic (required), JPEG or 24-bit PNG without transparency | 1024 x 500 |
| Google Play | Icon, 32-bit PNG, up to 1024 KB | 512 x 512, from `design/logo/` |

## 6. What may be refused

| Risk, most serious first | What the app does | What is missing |
|---|---|---|
| The submitted build does not match the listing (Apple 2.1, 2.3) | Features are built in separate jobs | A production build leaves out Help (no WhatsApp number yet) and the push switches and question (`firstVersion.ts`). It has following a community, its two notification switches (for the notices inside the app), and the photos and mark its organisers add. Submit only when the listing and the build agree |
| Hidden or dormant features (Apple 2.3.1, 2.5.19) | The test login is explained in the review notes | Screens switched off by `firstVersion.ts` are still inside the build |
| User content rules (Apple 1.2, Google UGC) | Terms, report, block, answer times, photo hiding | The word list is empty until the owner fills it (T11); no published contact |
| Privacy policy easy to find in the app (Apple 5.1.1(i)) | Link under the sign-in buttons, and "Terms and privacy policy" on Profile | None known |
| Pages and contact not live | Drafts exist | Domain pages, support email, legal name, child safety contact and authority |
| Reviewer cannot try the app (Apple 2.1, Google app access) | Hidden test login on a review database, filled by `supabase/review/load.sql`, with printed cards for punches | The review project does not exist yet; no video of check-in yet |
| Account deletion (Apple 5.1.1(v), Google) | In the app and on the web | Apple keys (T12), the web page live, the sole owner or organiser case (T13) |
| Sign-in needed before anything shows (Apple 5.1.1(v)) | Cards, events and reviews need an account | A reviewer may ask for the map without signing in. The answer: the app is built around the person's card |
| Read as a dating or meet-strangers app (Apple 1.2, 4.3) | No swiping, no rating of people, no paying to meet, verification by hand | Keep dating words out of every text and picture |
| Face video (Apple privacy questions) | Deleted after the decision, checked by a person | The privacy page should name ML Kit (T7) |
| Payment by screenshot | Events are in person, outside store payments | A reviewer may read the upload as a way round in-app purchase; the notes explain it. Lawyer's view on money in personal accounts (D127) |
| Notifications promised but off | Listing texts do not promise them | `PUSHES_WORK` is `false`; the review notes mention them only if switched on |
| Google's closed test | | A new personal account needs 12 testers opted in for 14 days in a row, then an application with questions about the test |
| The name | | Trademark and logo checks are still open (`docs/ACCOUNTS.md`, D137) |

## 7. What the owner must do or decide, in order

1. Decide the category: Social and Social Networking (suggested), or Food & Drink.
2. Decide what the first submitted version contains. Suggestion: submit only once reporting, blocking, Help and the privacy row are reachable in the production build.
3. Set up email on `thecommotion.app` and say when it works. Give the help WhatsApp number.
4. Give the legal name, the child safety contact, and an address if the lawyer says one is needed.
5. Ask the lawyer: who child abuse material is reported to, the privacy and terms gaps, T4, payments between people, the name.
6. Say yes to the pages on the domain, so they can go live.
7. Give the words for the blocked word list, or ask the PM to draft it.
8. Say yes to a review database (a second Supabase project; the PM gives any cost first), make its two accounts, make the six card links into QR pictures, and record a short video of a check-in at a café or a staged counter.
9. Ask the lawyer whether Apple needs a company account for an app that takes a video of a face (5.1.1(ix)) before opening it. Open the Play and Apple accounts, then paste sections 1 to 4. Line up 12 or more Android testers (20 to be safe).
10. Approve the eight screenshots, the icon and the feature graphic.

## Help pages read (24 Dec 2026)

- Google: answers 9859152 (listing), 10787469 (Data safety), 13327111 (account deletion), 14747720 (child safety), 9876937 (user content), 14115180 (photo and video), 14151465 (closed test), 9859655 (content ratings), 9867159 (target audience), 9866151 (preview assets), at `support.google.com/googleplay/android-developer/answer/`.
- Apple: the App Review Guidelines, "App privacy details", and App Store Connect help for age ratings, app information, version information and screenshot sizes.
- Google ML Kit's and Firebase's data disclosure pages.
- Not available: the list of IARC content rating questions (shown only inside Play Console).
