# Contract: following a community, its pictures and its page

Migrations `20270115100000_community_follows.sql`, `20270115110000_community_pictures.sql` and `20270115120000_community_page.sql`, the edge function `community-photo`, tests 173 to 176. Who sees an event is in `events-access.md`; the words of notices are in `pushes.md`.

**The rule for notices.** Nobody reads more in a notice than on the page: the day and the neighbourhood for who is not verified, nothing of a women-only event for who may not see it, nothing at all from a community the team has hidden.

## Member, follower or neither

A person is one of three things in a community, and never two at once: `none`, `follower` or `member`. A follower hears of new events and announcements and is not counted. A member is counted and hears the same. Joining is a row of one's own in `community_members`, as before; it ends the follow and keeps the alerts as they were.

| Function | Who | Does |
|---|---|---|
| `follow_community(p_community_id uuid)` | signed in | Follows. For a member or a follower it changes nothing |
| `leave_community(p_community_id uuid)` | signed in | Leaves or stops following, also a hidden community, also twice. Places at events stay |
| `set_community_alerts(p_community_id uuid, p_events boolean, p_announcements boolean)` | member or follower | Null leaves one as it is |

All three answer `{ "kind": "none" | "member" | "follower", "events": true, "announcements": true }`.

- **Alerts** are both on until the person changes them (`community_alerts` holds only what was changed). Off is off everywhere: no notice in the app and no push. Leaving forgets them. A change or cancellation of an event one is going to always comes: the switches do not touch it.
- **Per community:** following and the two alerts. **One answer for every community:** showing one's name (`users.show_name`), as `CLAUDE.md` says.
- `community_followers` and `community_alerts` give a person their own rows only. Organisers read a number: `announcement_reach` and `post_announcement` answer with `followers`, those who will hear it.
- 60 new follows in 24 hours. Deleting an account ends its follows; `my_data()` has them until then.

## Photos and the mark

Up to six photos in an order the organisers set, and one mark. `communities.photos` and `communities.mark` hold paths in the private bucket `community-pictures`. Nobody but the server writes there.

1. The app makes the picture small, and a mark square, and sends it: `POST community-photo?community=<id>&kind=photo|mark`, `Content-Type: image/jpeg`, with the person's token. The function asks `start_community_picture` as that person, so only who runs the community gets a path. It takes every hidden detail out of the file (place, time, phone) and stores what is left.
2. `save_community_page(p_community_id, p_kind, p_about, p_whatsapp, p_photos, p_had, p_mark)` puts it on the page, with the words, in one go. Null leaves a part as it is; `p_mark` empty takes the mark off. `p_had` is the list of photos as the organiser saw it when they began.

| Answer of `community-photo` | Meaning |
|---|---|
| 200 `{ "path": "..." }` | Stored, not on the page yet |
| 400 | The database's refusal, with `code` and `details` |
| 401, 403 | Not signed in; does not run this community |
| 413 | Over 5 MB, or over 4,096 pixels on a side |
| 415 | Not a JPEG |
| 422 `square`, `small` | A mark that is not square, or under 256 pixels |

- **Who sees them:** whoever is signed in and may open the page, through links the app asks for itself (60 seconds for photos, 10 minutes for marks). Nobody lists a folder. A picture that is not on the page, was taken off, or belongs to a hidden community: the team only.
- **Marks in one go:** the app reads the paths of all marks once and signs them in one request, for every list and the map. Without one, or while it loads, the initials show.
- **Old files:** one that leaves the page is deleted that night. One sent and never saved goes after a day. One the team took off is kept for 30 days.
- 30 pictures per person in 24 hours.
- **The team:** `team_community_pictures(p_community_id)` lists them, and `team_remove_community_picture(p_path, p_reason)` takes one off at once. Everybody who runs the community gets the reason as a notice, and that picture cannot be put back.
- `edit_community_page` still works for older app versions. It changes words only.

## The page

| Function | Who | Answer |
|---|---|---|
| `community_by_invite(p_code text)` | anyone, signed out too | `{ id, name, kind }` for `https://thecommotion.app/i/<code>`, or null. The code is `communities.slug` |
| `community_more(p_community_id uuid)` | signed in | `meets_at`: up to three cafés, the usual one first, of the last 90 days and to come. `past`: the last three events and how many came, never who. Only events the person may see in full, so both are empty for who is not verified |
| `communities_meet_at()` | signed in | The usual café of every community, by its id, under the same rule |

`event_page` has four more keys for whoever may see the event in full. `there`: once it is over, for who had a place, `yes` when a host recorded them and `missed` when not, else null. `attended`: how many guests came, without the hosts, null until it is over; the hosts read it at any time. `staff`: the person works at the host café, which has a card, so it gives no XP. `next`: the community's next event once this one is over, in the usual shape, or null. For who runs the event `button` is null (`events-access.md`, "Hosts"). `cancelled` is `{ "by", "at", "reason" }`: when the team cancelled it `by` is "Commotion", and only the hosts get the reason. `community_more` counts `attended` the same way.

## Most visited this month

`most_visited(p_city text default 'Lahore')`, signed in. Migration `20270302110000_most_visited.sql`, test 310. The same numbers for everybody.

```json
{ "month": "2026-10",
  "communities": [
    { "id": "uuid", "name": "Lantern Readers", "kind": "Book circle", "mark": "path or null", "events": 3, "guests": 41, "yours": false } ] }
```

The first place first, every community of the city with a guest this month: the app shows three and the rest behind "See all". `communities` is empty until three of them have guests, and then the section is not there. `yours`: the person is a member of it.

- **A guest** is somebody a host recorded, by a scan or by hand, once for each event. Hosts of the community count as nobody.
- **From when:** the first 6 am in Lahore after both the end of the event and the moment of the record. Without that wait the list would say who is at an event tonight. A women-only event counts from the first Monday, 6 am, after both.
- **In which month:** that of this morning. So an event on the last evening of a month belongs to the next one, and a new month begins empty.
- **`events`** has only those with a guest that counts, so the two numbers move together.
- **A mark that a host takes back** leaves at once.
- **Ties** go to who had that many guests first, by the morning the last of them counted from, and on the same morning by when that guest was recorded. For a women-only event that moment is the Monday, so a tie tells no day either.
- **Never here:** cancelled events, and communities the team has hidden. A hidden one that is shown again has its guests back.

It took the place of `community_board`, which ranked communities by a season. That function, its results of past seasons and `community_season_results` are gone.

## Refusals

| Code | Word | From |
|---|---|---|
| `CF210` | `changed` | `save_community_page`: another organiser changed the photos meanwhile |
| `CF211` | `organiser` | `leave_community`: whoever runs it cannot leave |
| `CF212` | `not_in` | `set_community_alerts`: join or follow first |
| `CF213` | `removed` | `save_community_page`: the team took this picture off |
| `CF122` | `day` | Follows and pictures |
| `CF074` | `contact` | `submit_community_request`: the name has no phone number and no link. What else a name cannot be is in `people.md`, "Names" (`CF073` `words`) |
| `22023` | `kind`, `photos`, `picture` | A picture is a photo or a mark; more than six, or one twice; not one of this community's |
| `42501` | none, `not_organiser` | Signed out; does not run it |
| `P0002` | `not_found` | No such community, or it is hidden |
| `55000` | `removed` | For the team: taken off before |

`member_count` answers 0 for a community the team has hidden, as for one that does not exist; the team still reads the number (test 375).

## Not there yet

- **The web page behind an invite link.** The link opens the community in the app. For somebody without the app, `https://thecommotion.app/i/<code>` has to lead to the store and then back to the community, which needs the domain.
- **Pushes.** Follows and alerts decide the notices in the app now, and the pushes the day they work.
- **"If you were there, tell us"** on an event that is over, with a button to get help, needs the help number.
