Add hangouts, a way to submit a community, a faster way in for organisers, and a new place for the wallet, on the design sheet "Caffe map directions" (https://claude.ai/artifact/PpXCR7DbrSm1WXsY5hvLEY). Keep every other board, colour, part and rule as it is. Do not renumber existing screens.

## Context

The owner decided these changes on 19 Dec 2026. Helping people meet is the main goal of Caffe; cafés bring the first visits. Two things follow from that.

- **Communities are the edge.** They are recognised groups, approved one by one, and the tab must stay about them. Organisers are the people the feature depends on, so their way in must be the shortest in the app.
- **Hangouts are new.** Any person can invite a few others to meet, for example "Coffee on Sunday". They are not communities and get a tab of their own.

Follow the sheet's own habits: a note beside every screen (When it shows, What is on it, What each tap does, Rules, Edge cases), board links between screens so they can be tapped through, and the 360px and largest-font checks. Tag every new screen "New screen" and every changed screen "Changed" until the owner approves. Tag anything below marked (proposed) as Proposed.

## Part 1: Tab bar and wallet

### Tab bar (3.2)
- The tabs become: Home, Explore, Communities, Hangouts, Leaderboard.
- The Wallet tab goes. Hangouts takes its slot.
- Draw three options for the Hangouts tab icon, in the same 1.5px outline style, for the owner to pick. It must not be confused with the Communities icon (a group of people) or with a punch-card cup.

### Wallet in the top bar
- The wallet becomes an icon only, at the top right, to the left of the notifications bell.
- **Icon:** a ticket, Lucide "ticket" style, 22px in a 48px tap target, in `text` white like the bell.
- **Reward ready:** a small pink dot on the icon. Pink already means cards and rewards, so this needs no new rule.
- **Spoken label:** "Wallet", or "Wallet, reward ready".
- It shows on every screen that has the bell today: Home, the map and the list in Explore, Communities, Hangouts, the three Leaderboard views, and the offline and loading versions of these.
- Check the top bar at 360px and at the largest font, with the title and every icon it can hold.

### Wallet screens (page 10)
- 10.1 and 10.2 open as a page: a back arrow, the title "Wallet", no tab bar.
- Back returns to the screen you came from.
- 18.4 "Saved cards still show" changes the same way.
- Nothing else on page 10 changes.

## Part 2: Organisers go straight to their community

### Opening the tab
- A person who organises one community opens the Communities tab and lands on that community's page in the organiser view (13.1). No list first.
- The back button on that page reads "View all communities" and leads to the Communities tab (12.1).
- A person who organises two or more lands on the Communities tab, with the new section below at the top (proposed).

### "Managed by you"
- A new section at the top of the Communities tab, above "This week", only for people who organise at least one community.
- One row per community they organise: the mark, the name, and the one thing that needs them, for example "2 people waiting for your answer", "Juniper has not answered yet", or the next event when nothing is waiting.
- Tapping a row opens 13.1.
- A community listed here is not repeated under "Your communities".
- The rest of the tab stays exactly as it is.

### Words
- The role is still "organiser" everywhere. "Managed by you" is only this section's title.

### Boards
- 12.1 with "Managed by you", for one community and for two.
- 13.1 with the "View all communities" back button, and its note updated: it now shows when you open the tab.
- A board link from the "Managed by you" row to 13.1. Today no screen links into 13.1 from the tab.

## Part 3: Submit a community

People who organise no community get a way to ask for one. The Caffe team still approves every community one by one; only the asking moves into the app.

### The + button
- A + button in the top bar of the Communities tab (12.1 and 12.2), only for people who organise none (proposed: organisers ask the team for a second community).
- Spoken label: "Submit your community".
- A bare + is easy to misread. On 12.2, where nothing is joined, also add one plain line that leads to the same screen, such as "Run a community? Submit it".

### Screens
1. **Submit your community.** A short form:
   - community name;
   - what kind, picked from the kinds already used on Discover;
   - about, up to 400 characters, as on 13.2;
   - Instagram or WhatsApp group link;
   - roughly how many people;
   - how often you meet.
   - The main button: "Send for approval".
2. **Sent.** What happens next, and that the team answers within 7 days (proposed).
3. **Waiting.** On the Communities tab the + is replaced by one row: the name and "We are looking at it". One request at a time per person. Tapping it shows what was sent, with a way to withdraw it.
4. **Approved.** A push, then 13.1 for the new community in a first-time state: nothing filled in yet, with three prompts (add your mark, write About, propose your first event). From now on Part 2 applies to this person.
5. **Not approved.** A push, then a screen with the team's reason and "Send again" once it is changed.

### Rules for the notes
- The team approves or declines every request. Nothing is listed until then.
- The person who sends it becomes the first organiser. The team adds co-organisers, up to three.
- The name is fixed once approved, as on 13.2.
- Listing is never paid for.
- The form's edge cases: a name already taken, a link that is not Instagram or a WhatsApp group, no internet.

## Part 4: Hangouts

Add a new page, "21 Hangouts", before "Old, do not build", with an intro board like the other pages.

### What a hangout is
- Any signed-in person can start one. It has a title, a day and time, a place and a number of people.
- The place can be anywhere. Partner cafés are offered first.
- People ask to join. The starter accepts or declines each one.
- Accepted people and the starter share a group chat for that hangout.
- No new accent colour. Use `text` white and the neutral tokens; pink, white and cyan keep their meanings.

### Rules for the intro board
- **Size:** 2 to 8 people, not counting the starter (proposed).
- **One at a time:** a person can have one open hangout of their own (proposed).
- **How far ahead:** up to 14 days (proposed).
- **The exact place is hidden until the starter accepts you.** Before that, everyone sees only the area and the time. This matters because a place can be a home.
- **Women only** is a label the starter can set. The starter still accepts each person (proposed).
- **What people see of each other:** first name, photo or initials, how long they have been on Caffe, and the communities they chose to show. Never a phone number.
- **No XP and no punches from a hangout itself** (proposed). Drinks bought at a partner café are scanned as usual.
- **Not on the map.** Hangouts never show on Explore (proposed). The map stays about cafés and community events.
- **Chat:**
  - it opens when the first person is accepted;
  - text only (proposed);
  - it shows the exact place at the top;
  - it closes 24 hours after the hangout starts;
  - the starter can remove someone, and anyone can leave.
- **Reporting:** a person, a hangout or a message can be reported, and a person can be hidden for yourself, as on 8.12 and 8.13.
- **This is the only chat in the app.** Communities still have none and still link their WhatsApp group. Update the rule line on the page 12 intro to say so.

### Screens
1. **Hangouts tab.**
   - "Yours" at the top: hangouts you started or are going to. Your own shows how many people are waiting for an answer.
   - Open hangouts below, soonest first. Each row: title, day and time, area, places left, and "Started by" with the first name.
   - Chips: Today, This week, Women only.
   - The one main button: "Start a hangout".
   - Leave room above "Yours" for one more row later. Do not draw it.
2. **Hangouts tab: nothing open.** What a hangout is in two lines, and "Start a hangout".
3. **Start a hangout.** What (one line, up to 60 characters), when, where, how many people, who can ask (everyone, or women only). A quiet line under "where": "Pick a public place".
4. **Pick the place.** Partner cafés first, nearest at the top, then "Somewhere else" with a place name and an area.
5. **Hangout posted.** What people will see, and that the place stays hidden until you accept them.
6. **Hangout page.** Title, day and time, area, places left, who started it, who is going (first names). The button below.
7. **The states of the hangout button,** on one board like 12.7:
   - Ask to join;
   - Request sent (Withdraw);
   - You are going (Leave);
   - Full;
   - Hangout cancelled;
   - Hangout over.
8. **Ask to join.** An optional one-line note to the starter, up to 120 characters (proposed).
9. **Hangout page: you are going.** The exact place, "Open chat", who else is going, and "Route" when the place is a partner café.
10. **Hangout page: yours.** People waiting, people going, "Open chat", Change, Cancel.
11. **Requests.** One row per person with what the starter may see, the note if there is one, Accept and Decline.
12. **Requests: full,** and **Requests: nobody waiting.**
13. **Chat.** Open, with the place at the top.
14. **Chat: closed.** Read only, with the reason.
15. **Change a hangout** and **Cancel a hangout.** Everyone going gets a push. A change of place or time asks each person to confirm (proposed).
16. **Leave: are you sure.**
17. **Report,** for a hangout, a person or a message, and **Report sent** with "Hide everything from this person".

Show 1, 6 and 13 at 360px and at the largest font.

### Pushes
Add these to 7.9 and to the notifications list (7.8):
- someone asked to join your hangout;
- you were accepted, with the place;
- you were not accepted (plain and kind, no reason needed);
- the hangout changed or was cancelled;
- a reminder 2 hours before (proposed);
- a new chat message, grouped per hangout.

## Part 5: The sheet's own records

- **1.2 Journeys:** add "Start a hangout", "Join a hangout" and "Submit a community". Change the organiser journey to start from the Communities tab. Change any step that says "Wallet tab".
- **1.3 Every screen:** add the new and changed screens with their status.
- **1.4 Questions and decisions:** add the questions below.
- **3.2 Tab bar,** and every screen that draws the tab bar or the top bar icons.

### Questions for the owner (board 1.4)
Each has a suggested answer, already used above.
1. Which of the three Hangouts tab icons.
2. Two or more communities: land on the tab with "Managed by you" on top.
3. Can an organiser submit a second community in the app, or only through the team.
4. How fast the team answers a submitted community: 7 days.
5. Hangout size: 2 to 8, not counting the starter.
6. One open hangout per person at a time.
7. Women only as a label the starter sets.
8. No XP or punches from a hangout itself.
9. Hangouts stay off the Explore map.
10. Chat is text only and closes after 24 hours.
11. Should Home show your next hangout.

## Never
The sheet's rules still hold: no new accent colour, no pill shapes, no gradients except the halo under buildings, no emoji, em dashes or exclamation marks, British spelling, sentence case. All people, cafés and communities in examples are invented. No swiping through people, no ratings of people, and nothing paid to meet people.

## After the owner approves
The PM session records the decisions in `docs/DECISIONS.md` and changes the rules in `CLAUDE.md` and `spec/index.html` in one commit: the five tabs, the wallet icon, communities submitted in the app, and "no chat except inside a hangout".
