# Commotion

A mobile app for café culture in Lahore. Phase 1 has four parts:

- **Punch cards:** every partner café runs its own digital punch card.
- **Café rankings:** built only from reviews by verified visitors.
- **Leaderboard:** a monthly XP leaderboard from coffees and challenges.
- **Communities:** book circles, run crews and game nights, whose events at partner cafés show up on the map.

The app is Android first, with iOS from the same code, and has a staff mode for the café counter.

**Status:** planning and design are done; development has not started. See [docs/STATUS.md](docs/STATUS.md).

## Start here

1. [CLAUDE.md](CLAUDE.md): the full brief covering product, rules, architecture and design rules. Claude Code loads it automatically.
2. [docs/STATUS.md](docs/STATUS.md): where things stand and what is next.
3. `spec/index.html`: the build spec with screen mockups and flows. Download or clone the repo and open the file in a browser; GitHub shows only its source.

## Layout

```
CLAUDE.md                  brief for Claude Code and for people
docs/
  STATUS.md                current state, next steps, known issues
  MILESTONES.md            the plan, with exit checks and progress
  DECISIONS.md             confirmed decisions and open defaults
  SESSIONS.md              log of working sessions
app/                       the Expo app (customer and staff modes)
admin/                     the internal admin website for the Commotion team (Next.js)
supabase/                  database migrations, tests and edge functions
spec/index.html            build spec (open in a browser)
design/
  BOARDS.md                every board on the approved design sheet, by number
  canvas/, images/         the boards and a picture of each
  source/                  drawing code for the café icons and streets
archive/                   superseded material, kept for history
```

## Working on it

- Read `CLAUDE.md` and `docs/STATUS.md` first.
- At the end of a session, update `docs/STATUS.md`, add to `docs/SESSIONS.md`, and record any decision in `docs/DECISIONS.md`.
- All example cafés, communities and people in the designs are invented. Do not commit real customer or café data.
