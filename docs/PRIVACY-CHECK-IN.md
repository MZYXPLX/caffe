# Check in: the privacy text and the store answers that change (draft)

**A draft. Nothing here is published, and nothing in a store form was changed.** Flow 7, point 11, of `docs/LAUNCH-FLOWS.md`. For the owner and the lawyer to read before the first build with "Check in" goes to anybody outside the team.

## What is true

1. When a person taps "Check in", the phone looks whether it is within 150 m of the café. Where the phone is stays on the phone.
2. The server is told which café, and when. That is all it keeps.
3. Only after "Allow friends to see you're here" can the person's friends see that they are at that café. Off until they say yes, and asked at each check-in.
4. It ends after two hours, or before with "I've left", a check-in at another café, signing out (with internet), removing the friend, a block, or deleting the account.
5. Nobody else sees it: no other user, no café, no organiser. The team sees a warning when somebody checks in at very many cafés, without which cafés.
6. A check-in is deleted after 30 days: the night after its day is 30 days back, so at most 31 days after it was made (one night more for somebody who is checking in or deleting their account at that second). At a café without a punch card it is counted as one visit, without a name, and it gives the right to a review.
   What stays with the person, until they delete the account: how many visits their old check-ins were, as one number, and which cafés they were at. No day and no time. For somebody with one old café the two together say how often they were there. It is for the numbers on their own page. It is in "Export my data", it goes at once when the account is deleted, and nobody else can read it: others see only the totals on the page.
   A warning for the team (point 5) stays too: how many cafés, on how many days, without which cafés.
7. A review from a check-in says "Checked in" and the day, not the hour. No review gives other people an hour, of the visit or of the writing. That a new review is there can be seen at once.
8. The number of visits a café shows is that up to yesterday, and only from 10. So nobody can tell from it that one person has just come in. A café shows as busy from ten people within an hour, without saying how many.
9. The numbers on a person's page (visits, cafés, events, hangouts) name no café and no day. The person sees their own up to yesterday. Everybody else sees them move once a week: up to the end of Sunday, from Monday at 6 in the morning. So nobody reads the same day or the next that somebody was out. Somebody who looks every week can tell that there was a visit in the week before, also when the person said "Not now", but not which day or where.

## The privacy page

The page is `web/site/pages/privacy.html` on the branch `web-site`. Four places change.

### In short

Now: "Your location is used on your phone and is not sent to us."

New:

> Where your phone is stays on your phone. When you check in at a café, we store which café and when. Your friends see it only if you allow it, for two hours at most.

### What we store, after "Cafés, punches and XP"

> **Checking in**
> When you tap Check in, we store the café and the time, and whether you allowed your friends to see it. We do not store where your phone is. If you write a review after a check-in, the review says "Checked in" and the day.

### Location, camera and photos

New text for "Location":

> **Location.** If you allow it, the app reads where your phone is while you use the app, never in the background. It uses this on your phone to put the nearest cafés first, show how long the walk is, and see whether you are at a café when you tap Check in. We do not send it to our servers or store it. The check-in itself tells us which café you are at. If you say no, the app still works, with the cafés in order of rank, but you cannot check in.

### Who sees what, under "Other people on Commotion"

> The café you are checked in at, only for your friends, and only if you allow it at that check-in. They see it for two hours at most, or until you tap I've left, check in somewhere else, sign out, or remove or block them. They do not see where you were before.

And at the end of "Cafés":

> A café is not told who checked in. The number of visits on its page counts whole days, up to yesterday, without names.

And under "Other people on Commotion", after the text about the café you are checked in at:

> Your page shows how many cafés, visits, events and hangouts you have been to. Other people see these numbers change once a week, on Monday, for the week before. They do not see which cafés or which days. A check-in you did not share with friends counts too.

### How long we keep it

> Your check-ins: 30 days. After that we keep how many visits a café had, without names, and for your own page how many visits you made and which cafés you have been to, without days or times. That goes when you delete your account.

## Google Play, Data safety

`docs/STORE-LISTINGS.md` answers "Not collected" for location today, because nothing about it left the phone. A check-in says that a person is at one known address at that moment. The careful answer is to declare it.

| Question | Now | Proposed |
|---|---|---|
| Approximate location | Not collected | Not collected |
| Precise location | Not collected | **Collected** |
| Processed ephemerally | | No: kept for 30 days |
| Optional or required | | Optional: the person taps "Check in" |
| Purposes | | App functionality |
| Shared | | No. Friends see it because the person chose that, after a question that says so |

## App Store, app privacy

| Question | Now | Proposed |
|---|---|---|
| Precise location | Not collected | **Collected** |
| Linked to the person | | Yes |
| Used for tracking | | No |
| Purposes | | App functionality |

## Age ratings

| Question | Now | Proposed |
|---|---|---|
| Google (IARC): shares the person's current location with other users | No | **Yes**: with friends, after the person allows it, by café |
| Apple: anything the questionnaire asks about people seeing each other's place | No | The same answer |

A yes can add a line such as "Shares location" to the listing. The app is for people of 18 or over, so the rating itself should not matter to who may use it.

## Sentences in the app and the listing

- The phone's question for location, on both platforms, has to name checking in as well as the nearest cafés. It does today (`docs/STORE-LISTINGS.md`, 5.1.1(ii)).
- The listing says "Your location is used on your phone only." It stays true of the map. Proposed, so that nobody reads it as a promise about check-ins: "Where your phone is stays on your phone. Check in to let your friends see which café you're at, if you want."

## To decide before it is published

1. Whether the lawyer agrees that a check-in is precise location in both forms. If one form is answered and the other is not, they contradict each other.
2. The questions above are in this file's words. Read each form's own words while filling it in, because the stores change them.
3. `docs/STORE-LISTINGS.md`, sections 3.7, T3 and T8, is rewritten when this is approved. It was not changed here.
