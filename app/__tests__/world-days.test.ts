// The simulated world is whole on every day of the year. The boards draw Ayesha's month half gone,
// and the preview page, the flows and a phone start the world on whatever day it is. So whatever
// the month counts has to have happened in it by then, early in a month as on its last day.
import { CHALLENGES, CITY } from '../src/data/invented';
import { challengesFor, homeChallengeOf } from '../src/data/sim/read/challenges';
import { counterInviteOf } from '../src/data/sim/read/signInHome';
import { countingCafeIds } from '../src/data/sim/rules/challenges';
import { standingOf } from '../src/data/sim/rules/loyalty';
import { FIRST_DAY, seedWorld, startOffset } from '../src/data/sim/seed';
import { dayKey, minutesOfDay, seasonKey, START_MINUTES } from '../src/data/sim/time';
import { lahore, lahoreMoment } from '../src/lib/lahore';
import { BOARD_START, HIRA_INVITE } from '../testing/world';

/** Every day of a leap year, and the turn of the year after it. */
const DAYS = Array.from({ length: 372 }, (_, i) => i + 1);
const dayOf = (n: number, hour = 9, minute = 0) => lahoreMoment(2028, 0, n, hour, minute);

/** What the month has given Ayesha by `at`, as the boards draw it. */
function monthOf(at: number) {
  const world = seedWorld(at, 0);
  const season = seasonKey(CITY, at);
  return {
    world,
    drawn: {
      challenges: challengesFor(world, 'ayesha', at).map((c) => [c.id, c.done, !!c.completedAt]),
      home: homeChallengeOf(world, 'ayesha', at)?.id,
      cafesLeft: CHALLENGES.map((c) => countingCafeIds(world.loyalty, 'ayesha', season, c)),
      standing: standingOf(world.loyalty, 'ayesha', CITY, at),
      invite: counterInviteOf(world, HIRA_INVITE)?.card.punches,
      notices: world.inbox.pushes.map((p) => p.kind),
    },
  };
}

it('starts at 5 pm today, or on the 4th while the month is younger', () => {
  for (const n of DAYS) {
    for (const now of [dayOf(n, 0, 5), dayOf(n), dayOf(n, 23, 55)]) {
      const start = now + startOffset(now);
      const today = lahore(now);
      expect(lahore(start)).toMatchObject({
        year: today.year,
        month: today.month,
        date: Math.max(FIRST_DAY, today.date),
      });
      expect(minutesOfDay(start)).toBe(START_MINUTES);
    }
  }
});

it('gives Ayesha the month the boards draw, whatever day it starts on', () => {
  const asDrawn = monthOf(BOARD_START).drawn;
  expect(asDrawn.challenges).toEqual([
    ['neighbourhoods', 3, false],
    ['three-cafes', 1, false],
    ['early-bird', 4, true],
  ]);
  for (const n of DAYS) {
    const start = dayOf(n) + startOffset(dayOf(n));
    const { world, drawn } = monthOf(start);
    expect({ day: dayKey(start), ...drawn }).toEqual({ day: dayKey(start), ...asDrawn });
    // And nothing in it has still to happen.
    const { visits, xp, seasonVisits } = world.loyalty;
    const latest = [...visits, ...xp, ...(seasonVisits ?? [])].map((row) => Date.parse(row.at));
    expect(Math.max(...latest)).toBeLessThanOrEqual(start);
  }
});
