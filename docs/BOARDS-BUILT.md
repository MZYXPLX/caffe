# Which board is where

Every board on the design sheet of 31 Dec 2026 and the screen of the app that shows it, checked against `main` on 2 Jan 2027. Paths start at `app/src/`; a screen's path is its address, and `(tabs)` is not part of it. Boards of one screen in different states share a row. Every board marked "in the app" can be reached by tapping, without the preview page.

Words in the last column: **rule** is a board about colours, parts or order, with no screen of its own. **Hidden** is built and switched off for the launch. **Waits** says what for.

The boards at 360 px and with the largest text are the same screens at that size. Android flows run a job that looks at the small screens (`e2e/small-screens.mjs`).

| Board | Where in the app | |
|---|---|---|
| 1.1 to 1.5 How to read the sheet, journeys, states, questions | | Rule |
| 2.1 Colour | `theme/colors.ts` | Rule |
| 2.2 Type | `theme/typography.ts` | Rule |
| 2.3 Space, corners and edges | `theme/layout.ts` | Rule |
| 2.4 Words and formats | `lib/dates.ts` and the texts of every screen | Rule |
| 2.5 Logo | `lib/logo.ts`, `components/brand/` | Rule |
| 3.1, 3.2, 3.4 to 3.8, 3.12, 3.13 Shared parts, tab bar, cups, codes, top bar | `components/ui/` | Rule |
| 3.9, 4.1 to 4.5 Café icons | `lib/cafeIcon/` | Rule |
| 3.10, 3.11 Streets behind a screen and behind the sheet | `components/map/BlockTop.tsx`, `components/map/streets/` | Rule |
| **5 Explore map** | | |
| 5.1, 5.2, 5.4, 5.5, 5.9 to 5.11, 5.14 to 5.17 The map in its states | `app/(tabs)/explore/index.tsx` | In the app |
| 5.3 The café's sheet at its first height | `components/cafe/CafeSheet.tsx`, over the map | In the app |
| 5.6 to 5.8 Events on | `app/(tabs)/explore/index.tsx`, with the filter Events | In the app |
| 5.12, 5.13 Order, focus, labels and layers | `lib/map/cafes.ts`, `lib/map/streets.ts` | Rule. The room for cars and people waits for page 20 |
| 5.18 to 5.21 The list behind the line above the map | `components/explore/NearList.tsx`, over the map | In the app |
| **6 Sign in** | | |
| 6.1 to 6.7 Café's link, phone number, code, first card | `app/sign-in/landing.tsx`, `phone.tsx`, `code.tsx`, `welcome.tsx` | Hidden: the phone code is switched off (D120) |
| 6.8 Invite link | `app/sign-in/invite.tsx`, from `app/i/[code].tsx` | In the app |
| 6.9, 6.13 to 6.16 Sign in, working, failed, small | `app/sign-in/index.tsx` | In the app |
| 6.10 Your name | `app/sign-in/name.tsx` | In the app |
| 6.11 The terms | `app/sign-in/terms.tsx` | In the app |
| 6.12 Google's or Apple's own sheet | | Google's and Apple's, not ours |
| 6.17 Opening screen | `components/brand/OpeningScreen.tsx` | In the app. The picture Android and iPhone draw before the app runs waits for the next native build |
| **7 Home, settings, people, friends** | | |
| 7.1, 7.2, 7.35 to 7.41 Home in its states | `app/(tabs)/home.tsx` | In the app. 7.41: from 150% text on the app differs from the board on purpose, so that words stay whole |
| 7.3, 7.4 Settings, and for a café's owner | `app/profile.tsx` | In the app |
| 7.5, 7.6, 7.7, 7.33 Delete account | `app/profile/delete/index.tsx`, `confirm.tsx`, `done.tsx` | In the app |
| 7.8 Notifications | `app/notifications.tsx` | In the app |
| 7.9 Every push | Texts on the server, the same as in 7.8 | Waits: pushes reach the Android test app only, until one has arrived on an iPhone too (`PUSHES_WORK` in `lib/firstVersion.ts`) |
| 7.10 Help | `app/profile/help.tsx` | Hidden until there is a WhatsApp number (D132) |
| 7.11 Sign out: are you sure | `app/profile.tsx` | In the app |
| 7.12 to 7.19, 7.29 to 7.32 A person's page in its states | `app/person/[id]/index.tsx` | In the app |
| 7.20, 7.21 Report a person or a photo | `app/person/[id]/report.tsx` | In the app |
| 7.22, 7.27, 7.28 Your page | `app/profile/page/index.tsx` | In the app |
| 7.23 to 7.26 Edit your page, prompts, answer, photo | `app/profile/page/edit.tsx`, `prompt.tsx`, `answer.tsx`, `photo.tsx` | In the app |
| 7.34 A photo, opened | `components/people/PhotoViewer.tsx` | In the app |
| 7.42 Friends | `app/friends/index.tsx` | In the app |
| 7.43 Your friend code | `app/friends/code.tsx` | In the app |
| 7.44, 7.45 Scan a friend's code, friends now | `app/friends/scan.tsx`, `app/f/[code].tsx` | In the app |
| 7.46 Messages | `app/chats/index.tsx` | In the app |
| 7.47 Chat with a friend | `app/chats/[id].tsx` | In the app |
| **8 Café** | | |
| 8.1 to 8.5, 8.16, 8.17, 8.26, 8.27 The sheet | `components/cafe/CafeSheet.tsx`, over the map | In the app |
| 8.6, 8.14, 8.15, 8.22 to 8.25 Full café page | `app/(tabs)/explore/cafe/[id].tsx` | In the app |
| 8.7, 8.21 Café list, nearest and top rated | `app/(tabs)/explore/list.tsx` | In the app |
| 8.8, 8.9, 8.18 to 8.20 Search | `components/explore/SearchPanel.tsx`, in the list | In the app |
| 8.10 All reviews | `app/(tabs)/explore/reviews/[id].tsx` | In the app |
| 8.11 Write a review | `app/write-review/[id].tsx` | In the app |
| 8.12, 8.13 Report a review | `app/report-review/[id].tsx` | In the app |
| **9 Show my card and check in** | | |
| 9.1, 9.2 Show my card | `app/check-in.tsx` | In the app |
| 9.3, 9.4 Punch added, the card is full | `components/checkIn/SuccessView.tsx` | In the app |
| 9.5 to 9.9, 9.11 You just checked in | `components/cafe/BeingHere.tsx`, on the café's sheet and page | In the app |
| 9.10 The map a little later | `app/(tabs)/explore/index.tsx` | In the app |
| **10 Wallet** | | |
| 10.1, 10.2, 10.6 All punch cards | `app/(tabs)/wallet/index.tsx` | In the app |
| 10.3, 10.7 One punch card | `app/(tabs)/wallet/[cafe]/index.tsx` | In the app |
| 10.4 Reward ready | `app/(tabs)/wallet/[cafe]/reward.tsx` | In the app |
| 10.5 Redeem | `app/redeem.tsx` | In the app |
| 10.8 to 10.10 Share punches | `app/share-punches/[visit].tsx` | In the app |
| **11 The ticket and the door** | | |
| 11.1, 11.2, 11.9, 11.10 Your ticket | `app/communities/ticket/[id].tsx` | In the app |
| 11.3 Four more states | The ticket, and `app/communities/event/[id].tsx` | In the app |
| 11.4 to 11.6, 11.11, 11.12 The host's scanner | `app/organiser/[communityId]/event/[eventId]/scan.tsx` | In the app |
| 11.7 Marking by hand | `app/organiser/[communityId]/event/[eventId]/mark.tsx` | In the app |
| 11.8 The host's page after the event | `app/organiser/[communityId]/event/[eventId]/index.tsx` | In the app |
| **12 Communities and events** | | |
| 12.1, 12.2, 12.15, 12.16, 12.19, 12.22, 12.23, 12.27, 12.28 Communities tab | `app/(tabs)/communities/index.tsx` | In the app |
| 12.3 to 12.5, 12.8, 13.1, 13.13 Community page | `app/(tabs)/communities/[id]/index.tsx` | In the app |
| 12.6, 12.7, 12.12 to 12.14, 12.25, 12.26 Event page | `app/communities/event/[id].tsx` | In the app |
| 12.9, 12.10 Your settings for one community, leave | `app/communities/[id]/settings.tsx` | In the app |
| 12.11 Report a community or event | `app/communities/report.tsx` | In the app |
| 12.17, 12.18 Submit your community, sent | `app/communities/submit.tsx`, `submitted.tsx` | In the app |
| 12.20, 12.21 Your request, not approved | `app/communities/request.tsx` | In the app |
| 12.24 Most visited this month | `app/(tabs)/communities/most-visited.tsx` | In the app |
| **13 Organiser** | | |
| 13.2 Edit the page | `app/organiser/[communityId]/edit.tsx` | In the app |
| 13.3, 13.4 Write an announcement, posted | `app/organiser/[communityId]/announce.tsx`, `posted.tsx` | In the app |
| 13.5, 13.14 to 13.17 Post an event | `app/organiser/[communityId]/post.tsx` | In the app |
| 13.6 Your events | `app/organiser/[communityId]/index.tsx` | In the app |
| 13.7, 13.9, 13.18 Manage one event, cancel it | `app/organiser/[communityId]/event/[eventId]/index.tsx` | In the app |
| 13.8 Change an event | `app/organiser/[communityId]/event/[eventId]/change.tsx` | In the app |
| 13.10 to 13.12 Approve people | `app/organiser/[communityId]/event/[eventId]/requests.tsx` | In the app |
| **14 Café owner** | | |
| 14.1, 14.2 Manage café | `app/owner/[cafeId]/index.tsx` | In the app |
| 14.3 Event request | `app/owner/[cafeId]/request/[eventId].tsx` | In the app |
| 14.4 Your café's reviews | `app/owner/[cafeId]/reviews/index.tsx` | In the app |
| 14.5 Reply to a review | `app/owner/[cafeId]/reviews/[reviewId]/reply.tsx` | In the app |
| 14.6, 14.7 Report a review | `app/owner/[cafeId]/reviews/[reviewId]/report.tsx` | In the app |
| 14.8, 14.9 Icon and colour | `app/owner/[cafeId]/look.tsx` | In the app |
| 14.10 Counter phone | `app/owner/[cafeId]/counter.tsx` | In the app |
| **15 to 17 Counter phone** | | |
| 15.1, 15.12 Set up this phone | `app/counter-setup.tsx` | In the app |
| 15.2 to 15.5 Turn off counter mode | `components/counter/TurnOff.tsx` | In the app |
| 15.6 to 15.8, 15.10 Tap your name, locked, shift ended | `components/counter/NameList.tsx` | In the app |
| 15.9, 15.11 Enter your PIN | `components/counter/PinStep.tsx` | In the app |
| 16.1 to 16.11 Scanner, drinks, reward, problems, undo | `app/counter.tsx`, `components/staff/` | In the app |
| 16.12 to 16.14 Add a customer | `components/staff/AddCustomer.tsx` | Hidden: adding by phone number is switched off (D131) |
| 17.1 Event request | `components/staff/`, from the counter's start | In the app |
| 17.2 Scan: somebody at the event | `components/staff/`, where the café gives a double punch | In the app |
| **18 Permissions, offline and errors** | | |
| 18.1, 18.2 Ask for location, location blocked | `app/ask-location.tsx` | In the app |
| 18.3 Ask for notifications | `app/ask-notifications.tsx` | Waits with 7.9: never shown where pushes do not arrive |
| 18.4, 18.6, 18.7, 18.9 Saved cards, nothing saved, loading, something broke | `components/states/`, `components/outlines/` | In the app |
| 18.5 Show my card: no internet | `app/check-in.tsx` | In the app |
| 18.8 Loading: the map | `app/(tabs)/explore/index.tsx` | In the app |
| 18.10 Update Commotion | `components/states/UpdateGate.tsx` | In the app |
| **19 and 20** | | |
| 19.1 Motion | `lib/motion.ts`, `theme/motion.ts` | Rule |
| 20.1 to 20.3 People and cars | | After the launch |
| **21 Hangouts** | | |
| 21.1, 21.2, 21.21, 21.22, 21.40, 21.41 Hangouts tab | `app/(tabs)/hangouts.tsx` | In the app |
| 21.3 to 21.5 Plan a hangout, pick the place, planned | `app/hangouts/start.tsx` | In the app |
| 21.6, 21.7, 21.9, 21.10, 21.17, 21.18, 21.23, 21.24 Hangout page, cancel, leave | `app/hangouts/[id]/index.tsx` | In the app |
| 21.8 Ask to join, with a note | | Dropped on the sheet: asking is one tap |
| 21.11 to 21.13 Requests | `app/hangouts/[id]/requests.tsx` | In the app |
| 21.14, 21.15, 21.25, 21.26, 21.39, 21.43 Chat and its menu | `app/chats/[id].tsx` | In the app |
| 21.16 Change a hangout | `app/hangouts/[id]/change.tsx` | In the app |
| 21.19, 21.20 Report | `app/hangouts/[id]/report.tsx`, `app/chats/report/[message].tsx` | In the app |
| 21.27, 21.44, 21.45 Start a hangout now | `components/hangouts/now/useStartForm.tsx`, on the café's sheet | In the app |
| 21.28, 21.30, 21.31 Your hangout is on, somebody asks, you accepted | `app/hangouts/now.tsx` | In the app |
| 21.29, 21.33 On the map, for you and for others | `app/(tabs)/explore/index.tsx` | In the app |
| 21.32 The push a friend gets | Text on the server | Waits with 7.9. The same news is in 7.8 |
| 21.34 The list behind the line, one on now | `components/explore/NearList.tsx` | In the app |
| 21.35 to 21.38, 21.42 Somebody else's hangout that is on | `app/hangouts/[id]/index.tsx` | In the app |
