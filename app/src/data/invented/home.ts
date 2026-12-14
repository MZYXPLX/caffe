// Home for the two invented customers on the canvas: Ayesha, who has been a while (board 2),
// and Hira on their first day (board 2b). Dates follow the phone's clock, so the season, the
// event and "days left" read true on any day.
import { monthName } from '../../lib/dates';
import type { Home, HomeScenario, PunchCard } from '../types';
import { ferrow, groveCoffee, juniper, lantern, oakline } from './cafes';

const card = (cafe: PunchCard['cafe'], punches: number, slots: number): PunchCard => ({
  cafe,
  punches,
  slots,
  rewardText: `${slots} punches = 1 standard drink`,
});

/** Midnight at the end of the month `now` is in. */
function endOfMonth(now: Date): string {
  return new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59).toISOString();
}

/** Tonight at nine, or tomorrow's once tonight's has started. */
function nextNinePm(now: Date): string {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 21, 0);
  if (now >= at) at.setDate(at.getDate() + 1);
  return at.toISOString();
}

function returning(now: Date): Home {
  const grove = card(groveCoffee, 4, 6);
  return {
    customer: { firstName: 'Ayesha', initials: 'AR', area: 'Gulberg III', newNotifications: 2 },
    nearby: { cafe: groveCoffee, distanceMetres: 40, card: grove },
    rewards: [{ id: 'lantern-1', cafe: lantern, item: '1 free drink', walkMinutes: 9 }],
    nextEvent: {
      id: 'margin-notes-read',
      title: `${monthName(now)} read, open discussion`,
      community: 'Margin Notes',
      cafe: juniper,
      startsAt: nextNinePm(now),
    },
    cards: [grove, card(lantern, 8, 8), card(oakline, 3, 10), card(ferrow, 1, 6)],
    firstReward: null,
    challenge: {
      id: 'five-neighbourhoods',
      title: 'Visit cafés in 5 neighbourhoods this month',
      xp: 150,
      done: 3,
      goal: 5,
      unit: 'neighbourhoods',
      endsAt: endOfMonth(now),
    },
    challengeCount: 3,
    suggestion: null,
    season: {
      city: 'Lahore',
      endsAt: endOfMonth(now),
      standing: { rank: 47, xp: 890, ahead: { rank: 46, xp: 30 } },
    },
  };
}

function firstDay(now: Date): Home {
  const grove: PunchCard = { ...card(groveCoffee, 1, 6), joinedAt: now.toISOString() };
  return {
    customer: { firstName: 'Hira', initials: 'HJ', area: 'Gulberg III', newNotifications: 0 },
    nearby: { cafe: groveCoffee, distanceMetres: 40, card: grove },
    rewards: [],
    nextEvent: null,
    cards: [grove],
    firstReward: { cafeName: groveCoffee.name, punchesAway: 5 },
    challenge: null,
    challengeCount: 0,
    suggestion: {
      id: 'three-cafes',
      title: 'Try 3 partner cafés this month',
      note: 'Juniper and Lantern are both within a 10 min walk.',
      xp: 100,
    },
    season: { city: 'Lahore', endsAt: endOfMonth(now), standing: null },
  };
}

export function inventedHome(scenario: HomeScenario, now: Date): Home {
  if (scenario === 'firstDay') return firstDay(now);
  const home = returning(now);
  // The same customer out of reach of any café: there is nothing to check in to.
  if (scenario === 'away' && home.nearby) home.nearby.distanceMetres = 420;
  return home;
}
