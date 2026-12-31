// Notifications at the start of the world (7.8), beside the reward pushes world.ts seeds: the
// challenges Ayesha has completed this month and how her last season ended, from the world's own
// numbers. And who lets the phone show them: Hira is on her first day and has not been asked.
import { AYESHA, CHALLENGES, HINA } from '../../invented';
import { monthName } from '../../../lib/dates';
import { LEADERBOARD_SHOWN } from '../../../lib/firstVersion';
import { lahoreMoment } from '../../../lib/lahore';
import { sendPush } from '../rules/inbox';
import { FIRST_PERSON } from '../rules/person';
import type { InboxPart, LoyaltyPart, PersonPart, SeasonPart } from '../types';

export function seedNotifications(
  before: InboxPart,
  loyalty: LoyaltyPart,
  season: SeasonPart,
): InboxPart {
  if (!LEADERBOARD_SHOWN) return before;
  let inbox = before;
  const add = (
    kind: 'challenge' | 'season',
    at: number,
    title: string,
    body: string,
    link: string,
  ) => {
    inbox = sendPush(inbox, { userId: AYESHA.id, kind, title, body, link }, at, true);
    // Read long ago: only what the phone gets from now on is new.
    inbox = {
      ...inbox,
      pushes: inbox.pushes.map((p, i, all) => (i === all.length - 1 ? { ...p, readAt: p.at } : p)),
    };
  };
  for (const past of season.history.filter((h) => h.userId === AYESHA.id)) {
    const [year, month] = past.season.split(':')[1]!.split('-').map(Number);
    // The morning after the season ended (7.9).
    const at = lahoreMoment(year!, month!, 1, 9);
    const name = monthName(new Date(lahoreMoment(year!, month! - 1, 1)));
    add(
      'season',
      at,
      `${name} is done. You finished #${past.rank}`,
      `${past.xp.toLocaleString('en-GB')} XP. A new season has started.`,
      `/leaderboard/result/${past.season.split(':')[1]}`,
    );
  }
  for (const row of loyalty.xp) {
    if (row.source !== 'challenge' || row.userId !== AYESHA.id) continue;
    const challenge = CHALLENGES.find((c) => c.id === row.challenge);
    if (!challenge) continue;
    add(
      'challenge',
      Date.parse(row.at),
      'Challenge complete',
      `${challenge.title}. +${row.delta} XP added.`,
      '/leaderboard?show=challenges',
    );
  }
  return inbox;
}

export const seedPeople = (): PersonPart => ({
  people: {
    [AYESHA.id]: { ...FIRST_PERSON, permission: 'on' },
    [HINA.id]: { ...FIRST_PERSON, permission: 'on' },
  },
});
