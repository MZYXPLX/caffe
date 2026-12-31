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

Delete the paragraph for any feature that is not in the submitted build: meeting people ("Hangouts"), friends and chat, paid events, verification, notifications (not named here, because pushes are switched off).

Length: 1502 of 4000 characters.

```
Commotion is an app about café culture in Lahore, for people aged 18 and over.

Punch cards
Each partner café has its own card. Show your code at the counter and the barista adds a punch for each drink. A full card gives you the reward that café has set. Unused rewards end after 90 days.

Explore
A night map of cafés drawn street by street, with the nearest first. See opening hours, your card there and the way to walk over. Your location is used on your phone only.

Reviews and rankings
Review a café only after a visit in the last 30 days. Cafés are ranked by neighbourhood and city, and a rank cannot be bought.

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

Length: 144 of 500 characters.

```
The first version of Commotion: punch cards at partner cafés in Lahore, a map and rankings of cafés, reviews, and communities with their events.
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

Length: 1502 of 4000 characters.

```
Commotion is an app about café culture in Lahore, for people aged 18 and over.

Punch cards
Each partner café has its own card. Show your code at the counter and the barista adds a punch for each drink. A full card gives you the reward that café has set. Unused rewards end after 90 days.

Explore
A night map of cafés drawn street by street, with the nearest first. See opening hours, your card there and the way to walk over. Your location is used on your phone only.

Reviews and rankings
Review a café only after a visit in the last 30 days. Cafés are ranked by neighbourhood and city, and a rank cannot be bought.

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

Read on 24 Dec 2026: the App Review Guidelines as last changed on 16 Oct 2026, and Apple's page on deleting an account. "Met" means it is in the app on `main`. Nothing here was tried on a real iPhone: Google's and Apple's own sign-in sheets, pushes, the camera and the verification video need one, and an Apple account.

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

Checked against the code on 31 Dec 2026. The facts are in [WHAT-WE-KEEP.md](WHAT-WE-KEEP.md), called **table** here: every answer below rests on a row of it. Other short names: **privacy**, **terms** and **child** are the pages in `web/site/pages/` on `origin/web-site`. Tickets are being built (piece 5b); what they change is in 3.10.

### 3.1 Google Play: Data safety

Opening questions:

| Question | Answer | Source |
|---|---|---|
| Does the app collect or share any user data types? | Yes | table |
| Is all collected data encrypted in transit? | Yes | Supabase, Expo and ML Kit over HTTPS |
| Do you provide a way to request that data is deleted? | Yes | `docs/contracts/sign-in.md`, "Delete account" |
| Account creation methods | OAuth (Google, Apple). The password test login is for reviewers only | `docs/contracts/sign-in.md` |
| Delete account web address | `https://thecommotion.app/delete-account/` | `web/site/README.md` on `origin/web-site` |
| Can some data be deleted without deleting the account? | Yes: reviews, messages, friends, communities. Not photos: taken off the page they are only hidden (T1) | table, "Reviews", "Hangouts, friends, chat" |

"Shared" is **No** for every row. Supabase, Expo, Google's and Apple's notification services, Cloudflare and the host of the team's pages act as service providers. What other people see (names, pages, friends seeing the café, a host seeing a payment screenshot) is what the person chose to show, after a screen that says so (T2). Purposes: **F** app functionality, **A** account management, **S** fraud prevention, security and compliance, **D** developer communications, **N** analytics.

| Google data type | What it is here | Collected | Optional or required | Purposes | Table |
|---|---|---|---|---|---|
| Precise location | **The café somebody checks in at, and when.** Not where the phone is: that never leaves it. A café's address is known, so the careful answer is yes (T8). Not ephemeral: kept 30 days | Yes | Optional: the person taps "Check in" | F, S | Checking in |
| Name | Name from Google, Apple or typed | Yes | Required | F, A | Signing in |
| Email address | From Google or Apple (may be Apple's relay) | Yes | Required | A, S | Signing in |
| User IDs | Account id, sign-in provider id | Yes | Required | F, A, S | Signing in |
| Address | A hangout place a person types, which may be a home | Yes (T3) | Optional | F | Hangouts, friends, chat |
| Phone number | A host's JazzCash or Easypaisa number. Nobody else is asked for one | Yes | Optional | F | Paid events |
| Other info | "Are you a woman", home area, answers on the page, 18 or over | Yes (T4) | Optional, except 18 or over | F, S | Signing in, The person's page, Verification |
| User payment info | A host's account name and bank account number | Yes | Optional | F | Paid events |
| Purchase history | The number of drinks at each scan, rewards used; places paid for, the price, the host's answer, refunds | Yes | Optional | F, S | Cafés and punch cards, Paid events |
| Other in-app messages | Friend and hangout chat | Yes | Optional | F, S | Hangouts, friends, chat |
| Photos | Profile, page, community (its photos and mark) and chat photos, payment screenshots | Yes | Optional | F, S | by part |
| Videos | Verification video, no sound | Yes | Optional | S, F | Verification |
| Contacts | Who your friends are (the list inside the app; the phone's contacts are never read) | Yes (T5) | Optional | F | Hangouts, friends, chat |
| In-app search history | Café search text, used to answer and not kept | Yes, processed ephemerally (T6) | Optional | F | Cafés and punch cards |
| Other user-generated content | Reviews, replies, community requests, cafés named as missing, hangout titles, reports | Yes | Optional | F, S | by part |
| Other actions | Visits, punches, events and whether somebody was there, communities joined or followed, cafés asked for a punch card, blocks, when a sign-in was used | Yes | Required | F, S | by part |
| Other app performance data and Diagnostics | Sent by Google ML Kit on Android: it reads codes and finds the face for the verification video | Yes (T7) | Required | N | Other companies |
| Device or other IDs | Address for notifications, iPhone or Android, internet address at sign-in, ML Kit's and Firebase's number for the installation | Yes (T7) | Required | F, S, D, N | The phone, Other companies |

Not collected: approximate location, race, religion, politics, sexual orientation, health, fitness, credit score, emails, SMS, audio, files, calendar, web browsing, installed apps, crash logs (Sentry is in the app but switched off, so nothing is sent; switching it on changes this answer to crash logs collected, not linked to a person, see `docs/contracts/native.md`; PostHog is planned and changes it too).

### 3.2 Apple: App Privacy

"Do you or your third-party partners collect data?" **Yes.** **Tracking: No** for every type (no advertising, no data broker; `NSPrivacyTracking: false` in `app/app.config.ts`). Everything is linked to the person.

| Apple data type | Linked | Purposes | Note |
|---|---|---|---|
| Location: Precise location | Yes | App functionality | The café of a check-in (T8) |
| Contact info: Name, Email address | Yes | App functionality | |
| Contact info: Phone number | Yes | App functionality | Hosts of paid events only |
| Contact info: Physical address | Yes | App functionality | Hangout place (T3) |
| Financial info: Payment info | Yes | App functionality | A host's bank or wallet number |
| Purchases: Purchase history | Yes | App functionality | Drinks at a scan, rewards, paid places |
| Contacts | Yes | App functionality | Friends list (T5) |
| User content: Emails or text messages | Yes | App functionality | In-app chat |
| User content: Photos or videos | Yes | App functionality | Includes the verification video |
| User content: Other user content | Yes | App functionality | Reviews, answers on the page, hangouts, reports, requests |
| Identifiers: User ID, Device ID | Yes | App functionality | Account id, address for notifications |
| Usage data: Product interaction, Other usage data | Yes | App functionality | Visits, punches, events, communities |
| Other data types | Yes | App functionality | Woman yes or no, iPhone or Android |

Not collected: diagnostics (ML Kit is not in the iPhone app, and crash reports are off, T7), coarse location, sensitive info (T4), health, fitness, credit info, browsing history, search history, audio, customer support (help is on WhatsApp, outside the app), advertising data, surroundings, body.

Before sending: make Xcode's privacy report of the finished build and compare it with this list. It shows what the packages themselves declare, Google's sign-in among them.

### 3.3 Content rating (Google, IARC) and age rating (Apple)

Google's help page does not list the IARC questions. Pick the category for social or communication apps if offered, else "all other app types", and answer on these facts.

| Topic | Answer | Source |
|---|---|---|
| Violence, fear, sexual content, bad language by the app, drugs, alcohol, tobacco | None | The app's own content; terms forbid sexual pictures |
| Gambling, simulated gambling, loot boxes | None. A reward comes from counted drinks, never from chance | table, "Cafés and punch cards" |
| Users can talk to each other | Yes: chat between friends and in hangouts | D129 |
| Users' content is shown to others | Yes: reviews, photos, pages, communities, events | |
| Shares the person's current location with others | **Yes** (T8): the café, with friends and with people they accept into a hangout, after a yes each time | 3.7 |
| Digital purchases | No | `docs/ACCOUNTS.md` |
| Web browser or unrestricted web | No (links open in the phone's browser or Maps) | |

A yes about location can put a line such as "Shares location" on the listing. The app is for people of 18 or over, so it keeps nobody out.

Apple's age rating questionnaire:

| Question | Answer |
|---|---|
| Parental controls; Age assurance | No; No (18 or over is the person's word, and the video check is not proof of age) |
| Unrestricted web access | No |
| User-generated content | Yes |
| Social media (feed that spreads content) | No (T9) |
| Messaging and chat | Yes |
| Anything about people seeing each other's place | The same answer as above |
| Advertising | No |
| Contests | None: people are not ranked and win nothing. Cafés have a rank from reviews, communities a count of guests |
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
| Advertising ID | Not used. No package in the app asks for it | the packages' own files, read 31 Dec 2026 |
| Financial features | None. The app does not move or hold money | D127 |
| Health, government, news | No to each | |
| App access | "All or some functionality is restricted": paste section 4 | |
| Photo and video permissions | Nothing to declare: `READ_MEDIA_IMAGES` and `READ_MEDIA_VIDEO` are blocked and the system photo picker is used | `app/app.config.ts`, `UNUSED_PERMISSIONS` |
| Location permission | Only while the app is open, so there is no form for the background | `app/app.config.ts` |
| Permissions the app does ask for | Camera, location while in use, notifications. No microphone, contacts or storage | `docs/contracts/native.md`, "Permissions on Android" |

### 3.5 User content and child safety

| Point | Answer | Source |
|---|---|---|
| Terms accepted before posting | At sign-in; again before a first review, and before a first hangout, photo or message | D110, D117; `docs/contracts/sign-in.md` |
| Rules against objectionable content | terms, "What is not allowed" | terms |
| Report | A person or a photo, a hangout, a chat message, a review, a community, an event, a payment (T10) | `report_*` functions |
| Block | A person (both then see nothing of each other, also at cafés); hide one person's reviews | `block_person`, `hide_review_author` |
| Filter | A private word list checks names, reviews and replies, community pages and requests, announcements, events, answers on the page, chat, hangout title and place; phone numbers and links are refused in answers (T11) | `private.check_words`, `private.check_contact` |
| Photos | Hidden after two different people report one; a reported chat photo is hidden after one. The team can take a community's photo or mark off its page, and its organisers read why. Photos are not checked by a machine | D117, D129, `docs/contracts/communities.md` |
| Answer times | Person, photo, hangout, message, payment: 24 hours. Review, community, event: 3 days | terms, "Reports, blocks and bans"; `docs/contracts/people.md` |
| Published contact | TO FILL (email). Help screen's WhatsApp number: TO FILL | |
| Child safety standards address | `https://thecommotion.app/child-safety` | child |
| Child safety contact (name and email, also asked in Play Console) | TO FILL | `web/site/config.json` |
| Certify an in-app way to report | Yes: the report screens open in the first version | `app/src/lib/firstVersion.ts`, `ROOT_SCREENS` |
| Certify action on child abuse material and compliance with child safety law | Yes only after the lawyer fills in who it is reported to, and the team has a way to hold what an investigation needs (table, disagreement 9) | child, `{{authority}}` |

### 3.6 The verification video (face data)

Use this for Apple's questions about face data, and for any "sensitive data" question.

Length: 1025 of 4000 characters.

```
Before joining or starting an event or a hangout, a person gives a profile picture and records a short live video in the app, without sound, looking straight and then left and right. A face finder on the phone (the iPhone's own camera, or Google ML Kit on Android) only guides the head turns. It does not recognise who the person is, and no face template is made or stored. A person on the Commotion team compares the picture with the video and approves or declines; each opening of a video is written down. The video is deleted right after the decision, whether yes or no; one that is not sent is deleted within the hour. It is not used for advertising, analytics or training, and is not given to anyone outside the team. The database, the file storage and sign-in are run for us by Supabase. An approved profile picture is kept until it is replaced or the account is erased, and is shown to people who may open the person's page and to the hosts of events they take a place at. The video is not proof of age or of identity.
```

Sources: table, "Verification"; `docs/contracts/verification.md`, "Files, and that they really go".

### 3.7 Location

Where the phone is stays on the phone: it is read only while the app is open, for the nearest cafés, the walking time and whether the person is within 150 m of a café when they tap "Check in". The server is told which café, and when. Friends see it only after the person says yes at that check-in, or while a hangout that they start there is on.

| Check | Result |
|---|---|
| `app/src/data/location.ts` | Returns the position to the app only. Only while the app is open |
| `check_in` | Gets a café's id. No function of the server takes where a phone is, and no table has it |
| `friends_at_cafes` | The one place that says who is at a café: friends only, 2 hours, 4 at most with a hangout. The café and the team are not told |
| `private.delete_old_check_ins` | A check-in goes the night after its day is 30 days back. A number and the names of the cafés stay for the person alone |
| `app/src/data/live/explore.ts` | `explore_cafes` is sent at most an area, never coordinates |
| `app/src/lib/directions.ts` | "Route" opens Google Maps with the café's name and coordinates, not the person's |
| Server functions with coordinates | `start_hangout` and `change_hangout`: the meeting point the person chooses (T3) |
| `app/app.config.ts` | Nothing in the background |

### 3.8 Account deletion

| Point | Answer | Source |
|---|---|---|
| In the app | Settings, "Delete my data and account", then a fresh sign-in | `app/src/app/profile.tsx`, `profile/delete/` |
| On the web | `https://thecommotion.app/delete-account/` (not live yet) | `web/delete-account/` |
| What happens | Out of sight at once; erased for good after 30 days; the team can restore within that time. Copies of the database last some days longer (7 on the planned plan) | D121; `private.archive_account`, `private.erase_archive` |
| What stays | Visits, punches, rewards and coming to events, under an account without a name; payment amounts, answers and refunds; that a hangout took place; reports they made, without their words; for a banned person a scrambled sign-in | table |
| Apple sign-in | The link with Apple is ended (needs Apple's keys, T12) | `docs/contracts/sign-in.md` |
| Blocked case | The only owner of a café or only organiser of a community must hand over first (T13) | terms, "Leaving" |

### 3.9 Payments between people for events

| Point | Answer |
|---|---|
| Who is paid | The event's host, straight, by JazzCash, Easypaisa or bank |
| Commotion | Never receives or holds money, takes no fee, cannot refund |
| What the app stores | Price, the screenshot (90 days after the event), the host's answer, refunds owed, when payment details were opened |
| Store payment systems | Not used: the event is attended in person (Apple 3.1.3(e): goods or services used outside the app must not use in-app purchase) |
| Sources | D127; terms, "Paid events"; `docs/contracts/paid-events.md` |

### 3.10 When the tickets are on `main` (piece 5b)

No new data type: a ticket's code is a "User ID" in use, and coming to an event is "Other actions" already. Check three things then: that a code is kept no longer than it is good for; that the host sees the picture and full name, and nothing after a block; and that the barista's scan no longer says who has a place at an event. Then take the ticket line out of this section.

### To check

"Closed" means the code answers it. The others need the PM, the owner or the lawyer.

| No. | Question |
|---|---|
| T1 | Closed 31 Dec 2026: yes, with reviews, messages, friends and communities. A photo taken off a page is only hidden until the account is erased; say photos too once that is repaired (table, disagreement 1). |
| T2 | "Shared: No" rests on Google's exemptions for service providers and for what the person chooses to show. The privacy page, linked under the sign-in buttons, now says who sees what, part by part. **Lawyer** to confirm. |
| T3 | Closed 31 Dec 2026: a hangout's meeting point is a café, or typed and pinned by the person. No hangout screen reads the phone's place. |
| T4 | "Are you a woman" is declared as other personal data, not as sensitive or gender identity data; the face video as a video, not as biometric data, since no template is made. **Lawyer** to confirm both. |
| T5 | Whether a friends list made inside the app counts as "Contacts". Declared, to be safe. |
| T6 | Closed for our own code 31 Dec 2026: the text goes in the body of the call and no function writes it down. **PM**, once, on the live project: look in Supabase's logs that no body is there. |
| T7 | Closed 31 Dec 2026 for ML Kit: the privacy page names it, and it is not in the iPhone app. Open: on Android Firebase makes its number when the app opens, before anybody allows notifications. Declared as required for that reason; "optional" becomes true after a small change in the one native build (table, disagreement 3). **PM.** |
| T8 | Answered with yes, the careful way, in 3.1, 3.2 and 3.3: a check-in tells friends which café somebody is at. **Lawyer** to confirm that it is the same in both stores (`docs/PRIVACY-CHECK-IN.md`). |
| T9 | Whether person pages make Apple or Google see "social media". Judged no: there is no feed. |
| T10 | Closed on 24 Dec 2026: a community and an event can be reported in a production build too. |
| T11 | The word list of the live database holds only the placeholder `blockedwordexample` until the owner's words are loaded (part C7 of `docs/SETUP-KEYS.md`). The privacy page says that a filter checks words, so **the list has to be in before the first person is**. |
| T12 | `docs/contracts/sign-in.md` says Apple's keys are not there yet, so Apple access is not revoked on deletion. **Owner**, with the Apple account. |
| T13 | Apple and Google expect deletion to be possible from the app. The hand-over rule for a sole owner or organiser needs a way to ask the team, and there is no published contact yet. **Owner.** |
| T14 | Closed 31 Dec 2026 on `web-site`: the privacy page says "in Settings", and the deletion page names messages, hangouts and payment screenshots. |
| T15 | The privacy and terms pages still have gaps: legal name, address, contact, date, days to answer, region, days of copies and logs, host of the team's pages, rights, law, liability. **Owner, PM, lawyer**, by name in `web/site/config.json`. |
| T16 | An invite link to a community opens the app. The page for somebody without the app is drafted (`/i/`), and not live: hand out no links or QR codes to the public before it is. |

## 4. Notes for the reviewers

Paste into Apple's "Notes" (limit 4000 bytes) and Google's "App access". Fill the gaps in the console, never in this file. The review database must be filled first (`supabase/README.md`, "The review database").

```
Commotion: café culture in Lahore, Pakistan, for people 18 and over. Punch cards, café reviews and rankings, communities and events.
SIGN IN: tap the name "Commotion" on the sign-in screen seven times, then use the address and password given in the console. You are then on a separate review database: invented cafés and people only, marked "Sample data". Sign out returns to the live service. This account is verified; a second one, also in the console, is not.
TRY, IN THIS ORDER
1. Home and Explore: the map, the list, a café page, its ranking and reviews.
2. Wallet (ticket icon): cards in progress and one reward ready. "Check in" on a café shows the code a barista scans to add punches; the video below shows a scan.
3. Communities: join Dog Ear Readers, go to an event tonight. You run Tuesday Boards: answer the request on Strategy night. Leave a community from its page.
4. Friends and chat: Sana has written to you. Hangouts: ask to join one, answer the two requests on your own, open the group chat of the one you are in.
5. Review a café you visited.
REPORT, BLOCK, DELETE: Report is on a review, a community, an event, a hangout and a message (in the chat). Tap a name in a hangout to report or block that person. Blocked people and Delete my account are in Profile, also https://thecommotion.app/delete-account/ . Please try deletion with the second account, so the first stays usable.
CHECK-IN AT THE COUNTER needs a barista in a café in Lahore. A video: given in the console.
VERIFICATION: before an event or hangout our team compares a profile picture with a short live video, then deletes the video. The second account shows these screens.
PAYMENTS: some events have a price, for a place at a real event in a café. The person pays the organiser directly, outside the app, and uploads a screenshot. Commotion holds no money and sells no digital goods.
CAMERA: scanning codes, photos, the verification video (no sound). LOCATION, only while the app is open: nearest cafés first, and check-in at the café; it stays on the phone. Notifications are optional.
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
| 7 | Reward ready, or Hangouts once built | A full card, a reward (or: Meet over coffee) |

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
| Reviewer cannot try the app (Apple 2.1, Google app access) | Hidden test login on a review database, filled by `supabase/review/load.sql`, with punch cards under way and a reward ready | The review project does not exist yet; no video of check-in yet |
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
8. Say yes to a review database (a second Supabase project; the PM gives any cost first), make its two accounts, and record a short video of a check-in at a café or a staged counter.
9. Ask the lawyer whether Apple needs a company account for an app that takes a video of a face (5.1.1(ix)) before opening it. Open the Play and Apple accounts, then paste sections 1 to 4. Line up 12 or more Android testers (20 to be safe).
10. Approve the seven screenshots, the icon and the feature graphic.

## Help pages read (24 Dec 2026)

- Google: answers 9859152 (listing), 10787469 (Data safety), 13327111 (account deletion), 14747720 (child safety), 9876937 (user content), 14115180 (photo and video), 14151465 (closed test), 9859655 (content ratings), 9867159 (target audience), 9866151 (preview assets), at `support.google.com/googleplay/android-developer/answer/`.
- Apple: the App Review Guidelines, "App privacy details", and App Store Connect help for age ratings, app information, version information and screenshot sizes.
- Google ML Kit's and Firebase's data disclosure pages.
- Not available: the list of IARC content rating questions (shown only inside Play Console).
