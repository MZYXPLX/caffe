// The start of the simulated world (D63): today's invented data, made by the same rules as
// everything after it. Ayesha's cards are her past visits recorded at the counter, Hira is added
// at the Grove counter by phone a few minutes before the world begins, and the leaderboard is the
// invented field around Ayesha's 890 XP. Dates count back from the moment the world starts.
import {
  AYESHA,
  AYESHA_SEASON_XP,
  CITY,
  CITY_CAFES,
  EVENT_PLANS,
  fieldXp,
  HINA,
  HIRA,
  HIRA_ADDED_MINUTES_AGO,
  MARGIN_NOTES_EVENT,
  PAST_VISITS,
  PEOPLE,
  type EventSet,
} from '../invented';
import { registerDevice, signInAs } from './rules/auth';
import { startCounter } from './rules/counter';
import { cardInviteText, dueNotices, sendMessage, sendPush } from './rules/inbox';
import {
  recordVisitCore,
  seasonBoard,
  staffAddCustomer,
  staffAddCustomerInvited,
  type People,
} from './rules/loyalty';
import { MINUTE_MS, offsetForTimeOfDay, seasonKey, START_MINUTES } from './time';
import { base32Encode } from './totp';
import { seedReviews } from './reviews';
import type {
  AuthPart,
  CataloguePart,
  InboxPart,
  LoyaltyPart,
  Services,
  SimEvent,
  World,
} from './types';

/** The offset that starts the world at 5 pm on the phone's today. */
export const startOffset = (realNow: number) => offsetForTimeOfDay(realNow, 0, START_MINUTES);

/** A moment so many calendar days before `start`, at a time of day. */
function daysBefore(start: number, days: number, hour: number, minute: number): number {
  const d = new Date(start);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - days, hour, minute).getTime();
}

/** Invented phones for the invented people: fixed, so a pass reads the same after a reset. */
function inventedDevice(n: number, name: string) {
  const text = `${name}-invented-pass-key`.slice(0, 20).padEnd(20, '.');
  const bytes = Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff);
  return {
    id: `5eed0000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`,
    secret: base32Encode(bytes),
  };
}

/** The week's events from a board's plan, from the world's today. */
export function eventsFrom(set: EventSet, start: number): SimEvent[] {
  return EVENT_PLANS[set].map((plan) => {
    const startsAt = daysBefore(start, -plan.day, Math.floor(plan.starts / 60), plan.starts % 60);
    const endsAt = daysBefore(start, -plan.day, Math.floor(plan.ends / 60), plan.ends % 60);
    return {
      id: plan.id,
      cafeId: plan.cafeId,
      community: plan.community,
      title: typeof plan.title === 'function' ? plan.title(new Date(startsAt)) : plan.title,
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(endsAt).toISOString(),
      going: plan.going,
      capacity: plan.capacity,
    };
  });
}

const AT_GROVE = { kind: 'cafe', cafeId: 'grove-coffee' } as const;

const EMPTY_LOYALTY: LoyaltyPart = {
  visits: [],
  cards: [],
  rewards: [],
  xp: [],
  flags: [],
  results: {},
  addRequests: [],
  invites: [],
  field: { season: '', entries: [] },
  seq: 0,
};

const EMPTY_INBOX: InboxPart = { messages: [], pushes: [], counter: [], seq: 0 };

/** The link a counter invite opens: the card, through sign-in (canvas 1a). */
export const inviteLink = (inviteId: string) =>
  `/sign-in/landing?invite=${encodeURIComponent(inviteId)}`;

/**
 * The world as it starts at `start` (world time), with the clock `offsetMs` from the phone's.
 * Every sent item is marked as already shown, so no banner greets the start.
 */
export function seedWorld(
  start: number,
  offsetMs: number,
  services: Services = 'simulated',
): World {
  const earliest = daysBefore(start, 200, 9, 0);
  let auth: AuthPart = {
    accounts: PEOPLE.map((p) => ({
      id: p.id,
      phone: p.phone,
      name: p.name,
      area: p.area,
      showName: true,
      hiddenFromBoards: false,
      createdAt: new Date(earliest).toISOString(),
    })),
    devices: [],
    session: null,
    codes: [],
    seq: 0,
  };
  auth = registerDevice(auth, AYESHA.id, earliest, inventedDevice(1, AYESHA.id)).auth;
  auth = registerDevice(auth, HINA.id, earliest, inventedDevice(3, HINA.id)).auth;
  const people = (): People => ({ accounts: auth.accounts, devices: auth.devices });

  // Ayesha's cards, visit by visit.
  let loyalty = EMPTY_LOYALTY;
  for (const past of PAST_VISITS) {
    loyalty = recordVisitCore(
      loyalty,
      people(),
      {
        cafeId: past.cafeId,
        staffId: past.staffId,
        userId: past.userId,
        method: past.method,
        deviceId: null,
        codeWindow: null,
        drinks: past.drinks,
      },
      daysBefore(start, past.daysAgo, past.hour, past.minute),
    ).loyalty;
  }

  // The season's board, with Ayesha on 890 XP however much this month's visits gave her.
  const season = seasonKey(CITY, start);
  const monthStart = new Date(
    new Date(start).getFullYear(),
    new Date(start).getMonth(),
    1,
  ).getTime();
  const field = fieldXp().map((xp, i): [string, number, number] => [
    `field-${i + 1}`,
    xp,
    monthStart + i * MINUTE_MS,
  ]);
  const hers = seasonBoard(loyalty, season).find((t) => t.userId === AYESHA.id)?.xp ?? 0;
  loyalty = {
    ...loyalty,
    field: { season, entries: field },
    seq: loyalty.seq + 1,
    xp: [
      ...loyalty.xp,
      {
        id: `x${loyalty.seq + 1}`,
        userId: AYESHA.id,
        season,
        delta: AYESHA_SEASON_XP - hers,
        source: 'seed',
        cafeId: null,
        visitId: null,
        at: new Date(Math.max(monthStart, start - 60 * MINUTE_MS)).toISOString(),
        reverses: null,
      },
    ],
  };

  // Hira, added at the Grove counter by Bilal a few minutes ago, then signed in on her phone.
  let inbox = EMPTY_INBOX;
  const addedAt = start - HIRA_ADDED_MINUTES_AGO * MINUTE_MS;
  const added = staffAddCustomer(
    loyalty,
    people(),
    { cafeId: 'grove-coffee', staffId: 'bilal' },
    HIRA.phone,
    1,
    'seed-hira',
    addedAt,
  );
  loyalty = added.loyalty;
  const hiraVisit = added.result.result.visit_id as string;
  const invite = loyalty.invites.find((i) => i.visitId === hiraVisit);
  if (invite) {
    inbox = sendMessage(
      inbox,
      {
        channel: 'whatsapp',
        to: HIRA.phone,
        text: cardInviteText(added.result.brand_name ?? 'Grove Coffee', inviteLink(invite.id)),
        link: inviteLink(invite.id),
      },
      addedAt,
      true,
    );
    loyalty = staffAddCustomerInvited(loyalty, hiraVisit, true, 'whatsapp').loyalty;
  }
  auth = registerDevice(auth, HIRA.id, start - MINUTE_MS, inventedDevice(2, HIRA.id)).auth;

  // Ayesha's notifications: her Lantern reward, and the notice that it expires soon.
  for (const reward of loyalty.rewards) {
    inbox = sendPush(
      inbox,
      {
        userId: reward.userId,
        kind: 'reward',
        title: `Reward ready at ${CITY_CAFES.find((c) => c.id === reward.cafeId)?.name ?? 'the café'}`,
        body: `${reward.item} is waiting for you.`,
        link: `/wallet/${reward.cafeId}/reward`,
        about: reward.id,
      },
      Date.parse(reward.earnedAt),
      true,
    );
  }
  inbox = dueNotices(inbox, loyalty, start, true);

  // Ayesha is on the customer's phone.
  auth = signInAs(auth, AYESHA.id, start);

  const catalogue: CataloguePart = {
    events: eventsFrom('week', start),
    going: { [AYESHA.id]: [MARGIN_NOTES_EVENT] },
    newCafes: [],
  };

  return {
    settings: {
      services,
      side: 'customer',
      counter: { scanDrinks: 1, redeem: true },
    },
    clock: { offsetMs },
    // At Grove, as Home's board has it (canvas 2), so Check in works from the start.
    place: { location: AT_GROVE, lastOn: AT_GROVE },
    auth,
    // No phone is a café's counter yet: an owner sets one up, or the preview page does.
    counter: startCounter(start),
    loyalty,
    inbox,
    catalogue,
    reviews: seedReviews(start),
  };
}
