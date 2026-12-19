Add a person page, a profile that other people can open, to the design sheet "Caffe map directions" (https://claude.ai/artifact/PpXCR7DbrSm1WXsY5hvLEY). Keep every other board, colour, part and rule as it is. Do not renumber existing screens, and leave the status of the 19 December changes as they are until the owner approves them.

## Context

The sheet has a private "Profile and settings" (7.3) and nothing else about a person. Nobody can be tapped anywhere in the app. That was enough for cafés and community events. Hangouts (page 21) now ask strangers to decide whether to meet, and a starter choosing who to accept sees only a first name, a small photo or initials, time on Caffe and communities.

The owner decided on 19 Dec 2026 to add a small profile page, laid out like a reference picture they supplied: one large photo first with the name over its lower part, then a card in the person's own words, then more photos. Their choices:

- the full name is shown;
- no age;
- up to 6 photos;
- a tick beside the name means a barista has scanned this person at a partner café or event.

It is a way to judge a meeting. It is not a feed and not a dating profile.

Follow the sheet's habits: a note beside every screen (When it shows, What is on it, What each tap does, Rules, Edge cases), board links so the screens can be tapped through, and 360px and largest-text versions. Tag new screens "New screen" and changed ones "Changed". Tag anything below marked (proposed) as Proposed.

## Part 1: The person page

Put the new screens on page 7, "Home, profile and notifications", from 7.12 on.

### Layout, top to bottom
1. **Main photo.** One large photo in a card with 24px corners, the full width inside the screen gutter, about 4 wide to 5 tall.
2. **Name band.** Over the lower part of the photo, on a flat band of `bg` at part strength so the text always passes 4.5:1. No gradient.
   - The full name, in Lora at the café name size.
   - The tick, straight after the name.
   - Under it, the home neighbourhood with a small pin, for example "Gulberg, Lahore". It is the neighbourhood already kept in 7.3, never an address.
3. **Prompt card.** A `surface` card: the prompt in `text-muted`, the person's answer below it in `text`, larger.
4. **Shared line.** Only when it is true: "You are both in Margin Notes".
5. **Communities they show.** Each with its mark in the white ring (3.6) and its name. Tapping one opens its community page.
6. **Trust line.** Three plain facts: on Caffe since Oct 2026, 14 café visits, 3 hangouts.
7. **More photos and prompts.** Up to five more photos, each in the same card shape, with up to two more prompt cards between them (proposed).

### The top bar
- A back arrow on the left.
- A menu on the right with "Report" and "Hide this person".
- No ticket or bell here: it is a page, not a tab.

### What the page never has
- No age, phone number, XP, rank, punch cards or rewards (proposed for XP and rank).
- No follow, like, message or rating. The only actions are in the menu, and the two buttons in Part 3.
- No count of friends, followers or views.

### The tick
- White, in the 1.5px outline style. Blue would be a new accent colour.
- A person gets it after one barista scan at a partner café or at an event. It cannot be bought or asked for.
- Tapping it shows one line: "A barista has scanned Hira at a partner café".
- Spoken label: "Scanned at a café".
- Without a scan there is no tick and nothing in its place.

### Prompts
- The person picks from a fixed list and writes an answer of up to 80 characters (proposed).
- Keep them about coffee and meeting up, never romance. A starting list (proposed):
  - My usual order
  - Talk to me about
  - On a Sunday you will find me
  - The café I keep going back to
  - I am reading
  - Ask me about
  - I will happily come along to
- A page can have none. Then the card is left out, not shown empty.

### Photos
- Up to 6. The first is the main photo.
- Your own photos only. The first should show your face, so people can recognise you when they meet (proposed).
- Any photo can be reported. Only the Caffe team removes one, and the person gets a push with the reason.
- No photo yet: the main card shows the initials in Lora on `surface`, as a community without a mark does.

## Part 2: Your own page

### Getting there
- 7.3 "Profile and settings" gains one row near the top: "Your page", with a line under it such as "What people see before they meet you".

### Screens
1. **Your page, as others see it.** The page from Part 1 with "Done" and "Edit" in the top bar, and one quiet line: "The shared line depends on who is looking".
2. **Edit your page.**
   - Photos: add, remove, and drag to reorder. The first is marked as the main photo.
   - Prompts: add, change, remove.
   - Home neighbourhood: shown, with a link to where it is set in 7.3.
   - Communities: shown, with a link to each community's settings (12.9), where showing your name is already decided.
   - Who can see your page: everyone on Caffe, or only people in your hangouts (proposed). "People in your hangouts" means people going to the same hangout, people who asked to join yours, and the starter of one you asked to join.
3. **Pick a prompt** and **Write your answer.**
4. **Add a photo.** The phone's own picker, then a crop to the card shape. The line under it: "Your own photos only. The first should show your face."
5. **Your page: nothing added yet.** Name and initials only, with three prompts to act: add a photo, answer a prompt, show a community.

### A nudge, once
- The first time a person starts a hangout or asks to join one with no photo, a sheet says "Add a photo so people can recognise you", with "Add a photo" and "Not now" (proposed). It never shows again.

## Part 3: Where a person can be tapped

- **Hangouts, everywhere a person shows:** the starter and the people going on the hangout page (21.6, 21.9, 21.10), each row in Requests (21.11 to 21.13), and a name in the chat (21.14, 21.15).
- **Nowhere else for now (proposed):** leaderboard rows and review names stay as they are.
- **From Requests,** the person page carries "Accept" and "Decline" at the bottom, so the starter can decide without going back.
- Rows and chat keep showing first names. The full name is only on the person page.

## Part 4: States to draw

- Someone else's page, full: six photos, three prompts, shared line, communities, tick.
- Someone else's page, sparse: one photo, no prompt, no communities, no tick.
- No photo: initials.
- Opened from Requests, with Accept and Decline.
- Private: the page is set to "only people in your hangouts" and you are not one. Name and initials, and one line: "This page is private".
- The person has left Caffe: "This person has left Caffe", nothing else.
- Report, with "a photo" added to what can be reported, and Report sent with "Hide everything from this person", as on 21.19 and 21.20.
- Loading and no internet, as page 18 does for other pages.
- The full page at 360px, and at 360px with the largest text.

## Part 5: Rules for the notes

- Everyone signed in has a page. It starts with the name and initials.
- A shared community shows only when both people show their name in that community (12.9). Member lists stay hidden.
- "Café visits" counts barista scans at partner cafés and events. "Hangouts" counts hangouts the person was going to when they started (proposed).
- Hiding a person hides their page from you and your page from them, along with what 8.13 already hides.
- "Hide me from the leaderboard" in 7.3 is separate and does not hide the page.
- Staff get the tick like anyone else, from a scan at a café that is not their own.
- Edge cases: a reported main photo is removed and the next photo takes its place; a name longer than two lines on the band; no neighbourhood set.

## Part 6: The sheet's own records

- **Page 21 intro:** the line "People see of each other: first name, photo or initials..." gains "Tapping a person opens their page".
- **21.11 note:** it says the starter never sees a surname. Change it to: never a phone number or a rating; the full name is on the person page.
- **21.19:** a photo can be reported.
- **7.3 and its note:** the "Your page" row.
- **7.9 Every push:** "A photo was removed from your page", with the reason.
- **1.2 Journeys:** add "Set up your page" and add the person page to "Join a hangout" and to the starter's steps.
- **1.3 Every screen** and **1.4 Questions and decisions.**

### Questions for the owner (board 1.4)
Each has a suggested answer, already used above.
1. Where a person can be tapped: only in hangouts for now.
2. Who can see a page: everyone, with a switch for "only people in my hangouts".
3. The first photo should show your face.
4. Up to three prompts, 80 characters each, from the list above.
5. No XP or rank on the page.
6. A line for where you study or work, as the reference picture has: left out.
7. "Hangouts" on the trust line counts hangouts you were going to when they started.
8. The one-time nudge to add a photo.

## Never
The sheet's rules still hold: no new accent colour, no gradients except the halo under buildings, no pill shapes, no emoji, em dashes or exclamation marks, British spelling, sentence case. Every person, photo and community in the examples is invented: use marked placeholder photos, never stock or generated ones, and never the owner's reference picture or anything from it. No swiping through people, no ratings of people, and nothing paid to meet people.

## After the owner approves
The PM session records the decisions in `docs/DECISIONS.md` and adds to `CLAUDE.md` and `spec/index.html` in one commit: the person page and what it shows, the tick, photo reporting, and the new fields in the data model (photos, prompts, page visibility).
