Add a Communities and events module to the existing "Caffe app design" canvas. Keep every existing board, token and component. Build the new screens from the same components so they read as part of the same app, not a new section.

## Context

Caffe is a café app for Lahore with a dark isometric night map where each partner café is a glowing glass hut. Phase 1 already has punch cards (pink), café rankings and reviews (cyan) and an XP leaderboard with challenges (lime). This module adds communities: book circles, run crews, board game nights, writing and poetry groups. Each community has its own page and holds events at partner cafés. While an event is coming up, the community's mark floats above the host café's hut on the map. Communities are a main reason people install the app, so they get their own tab and equal visual weight with cafés.

## Design rules (unchanged, apply to every new board)

- Tokens: bg #090C10, surface #161C22, surface-inner #242C31, line #384048, text #F3F5F6, text-muted #8B96A0, pink #FF7ABF, cyan #74E4DF, lime #DAF77F, action #BD4B2D, caution #F2B66D, danger #FF8F8F, open #61B8B2 on #29342D.
- Pink means punch cards and rewards only. Cyan means cafés, ratings and reviews only. Lime means XP, leaderboard and challenges only. Do not use them for anything community-related unless the thing is itself a punch, a café or XP.
- Communities get no new accent colour. A community is shown by its mark inside a 2px white (text) ring on bg, circular. Until a community supplies its own mark, show its initials in Lora inside the ring.
- Lora 500 for headings (screen 34/40, name 30/36, section 20/26). Atkinson Hyperlegible Next for everything else (body 16/24, small 14/20, labels 13/18). Tabular figures for counts and times.
- Radii: cards and sheets 24, inner boxes 16, buttons 16, chips 10. Nothing pill-shaped. Cards have no border except inputs, secondary buttons, the reward-ready card, your own leaderboard row and your own community row.
- One action-coloured primary button per screen, white text. 48px tap targets, 56px in staff mode. 1.5px outline icons, Lucide style.
- Copy: British spelling, sentence case. Words: community, event, going, waitlist, organiser, host café. Never "points" or "club" in app copy; a community's own name is shown as written. No emoji, no em dashes, no exclamation marks, no hype.
- All communities, people and numbers are invented examples. Use these: Margin Notes (book circle, MN), Tuesday Boards (board games, TB), Night Shift Runners (run crew, NS), Second Draft (writing, SD), Open Verse (poetry, OV). Cafés: Juniper, Nightjar, Grove Coffee, Lantern, Oakline. Organisers: Zara Iqbal, Omar Siddiqui. Customer: Ayesha Rana. New member: Hira Javed.
- Photos are marked placeholders ("Photo supplied by the community"), never stock or generated images.

## Change to existing boards

1. Tab bar on every customer screen becomes five tabs: Home, Explore, Communities, Wallet, Leaderboard. Communities uses a "users" outline icon. Labels 12px, single line. The active tab keeps the action colour icon.
2. Explore filter row gains a third chip, "Events", after "Open now" and "My cards".
3. Leaderboard gets a three-way switch at the top: People, Communities, Challenges. The current board becomes "People".
4. Home gains a "Your next event" row, shown only when you are going to an event in the next 7 days: community mark, event name, café and time, chevron.

## New boards

### 1. Explore, Events filter on
- Same map. Above the hut of each café hosting an event this week, draw the community mark on a short white stem above the hut's label. Full opacity for tonight, 50% for later this week. Hut colours follow the existing rules (pink, lime or cyan) and do not change.
- Café labels show time instead of walk: "Juniper · tonight", "Nightjar · Tue".
- Peek sheet (about 40% of the screen, map visible above) for the tapped mark: mark, "Margin Notes at Juniper", "Book circle · tonight 9 to 11 pm", one line of description, "14 of 20 going" on the left and "Juniper · 7 min walk" in cyan on the right, a thin white capacity bar, then a primary "Going" button.
- Two more states on the same board: two events at one café (marks side by side, max two, then "+1"), and no events this week ("No events near you this week. Follow a community to hear first." with a secondary "Browse communities" button).

### 2. Communities tab
- Headline "Communities", subline "Lahore · groups that meet at partner cafés".
- Interest chips: All, Books, Running, Games, Writing, Poetry (horizontal scroll).
- "This week": rows with mark, community name, "Tonight 9 pm · Juniper", and on the right either "14 of 20", "Waitlist" or "31 going".
- "Your communities": compact horizontal cards for communities you have joined, each with its next event date.
- "Discover": cards with mark, name, "Writing · meets at Lantern", how often it meets, chevron.
- Empty state for a new user with no communities: one short sentence and the Discover list.

### 3. Community page
- Header with back and share. Large mark (72px), name in Lora 30, "Book circle · Gulberg".
- Two to three sentences written by the organiser.
- Primary "Join" and secondary "WhatsApp group" side by side. After joining, Join becomes a secondary "Joined" with a check icon, and notification settings sit under it ("Event alerts on").
- "Hosted by Zara Iqbal and Omar Siddiqui · 86 members".
- "Next event" card: title, time, host café name in cyan, "14 of 20 going", the perk in pink if there is one ("Double punch"), capacity bar.
- "Meets at": café rows with a small cyan hut, area, walk time and the café's rating in cyan.
- "Past events": rows with date, café and "22 attended", plus a strip of marked photo placeholders.
- "Announcements": the latest one from the organiser, with date.

### 4. Event page
- Header with close and share. Small mark with community name and type.
- Title in Lora 30: "October read, open discussion".
- Detail card with icon rows: calendar "Thursday 29 Oct · 9 to 11 pm", map pin in cyan "Juniper, Gulberg III · 7 min walk", people "14 of 20 going · open to all".
- Description from the organiser.
- Perk box (surface-inner) in pink: "Double punch at Juniper. Each drink you order at this event adds 2 punches to your Juniper card."
- Who is going: up to four initials avatars and "and 10 others going". Only members who chose to show their name appear.
- Primary button states, each shown as a small variant: "Going" (default), "You are going" with secondary "Cancel" (after RSVP), "Join waitlist" (full), "You are 3rd on the waitlist", "Request to join" (approval events such as women-only or 18+, with a short line explaining why), "Request sent", "Event cancelled" (danger text, no button).
- Under the button: "At the event, show your check-in code to the barista."

### 5. Check-in success at an event
- Same success screen as a normal check-in, with the community mark next to the café hut.
- Line one: "Checked in to Margin Notes at Juniper". Then the punch card (pink) and an XP row in lime: "+40 XP · 30 for the event, 10 for your drink".
- A small line: "Counts toward Margin Notes on the community board."

### 6. Staff mode, scan during an event
- Orange staff band "Staff mode · Juniper", no tab bar, 56px targets.
- Event strip at the top with a white border: mark, "Margin Notes is on now", "9 of 14 going checked in · 2 walk-ins".
- Customer: initials, name, "Going · Juniper card 3 of 8" (or "Walk-in · 6 places left").
- Drinks stepper at 1. Summary box: "Checks Hira in to Margin Notes." then "2 punches (double punch)" in pink and "+40 XP" in lime.
- Primary "Check in, add 2 punches". Secondary "Check in without a drink".
- Variant: event full and the customer is not on the list: "Event is full. Add their drinks as a normal visit." with the usual punch button.

### 7. Staff mode, event request
- Headline "Event request", subline "Answer by Sat 24 Oct, 6 pm, or the request lapses."
- Card: mark, community name, "Book circle · 11 past events at partner cafés", event title, time, "Up to 20 people · open to all", and a note from the organiser in surface-inner.
- "Event perk for attendees (optional)": two 56px choices, "None" and "Double punch".
- Primary "Accept event", secondary "Decline".

### 8. Leaderboard, Communities
- Switch on Communities. Subline "Ranked by verified attendances at events this season."
- Rows: rank, mark, name, "4 events · Grove Coffee, Oakline", attendance count in lime on the right. Communities you belong to have the lime border and tint used for your own row on the people board, with "(yours)" after the name.
- No podium here; keep the podium for People.

### 9. Join from an invite link
- Sign-in screen variant opened from a community link: mark at the top, "Margin Notes invited you to Caffe", "Sign in with your mobile number to join." Same +92 field and "Send code" button as the existing sign-in board.
- After the code: land on the community page already joined, with the next event's "Going" button ready.

### 10. Organiser: propose an event
- Reached from the community page when the viewer is an organiser (secondary "Propose an event" button and an "Organiser" label under the name).
- Form: title, description, café (picker of partner cafés only, each with a cyan hut), date, start and end time, capacity stepper, "Who can come" (Open to all / Approval needed), "Repeats" (No / Weekly / Monthly), note to the café.
- Primary "Send to Juniper". Under it: "Juniper has 48 hours to accept. You will get a push either way."
- A small status list below for existing requests: "Waiting for Juniper", "Accepted", "Declined".

## Layout on the canvas

Add a new section titled "Communities and events" after the Explore section, with boards in this order: 1, 2, 3, 4, 5, 9, 10. Put boards 6 and 7 in the Staff mode section and board 8 in the Leaderboard section. Give every board a title and a short caption like the existing boards. Update the shared tab bar component once so every existing customer board picks up the five tabs.
