// The world at its start: accounts, Ayesha's cards, the season's field, Hira at the counter.
import { lahore, lahoreMoment } from '../../../lib/lahore';
import { AYESHA, HINA, HIRA, HIRA_ADDED_MINUTES_AGO, PAST_VISITS, PEOPLE } from '../../invented';
import { registerDevice, signInAs } from '../rules/auth';
import { startCounter } from '../rules/counter';
import {
  cardInviteText,
  dueNotices,
  rewardReadyWords,
  sendMessage,
  sendPush,
} from '../rules/inbox';
import {
  recordVisitCore,
  staffAddCustomer,
  staffAddCustomerInvited,
  type People,
} from '../rules/loyalty';
import { DAY_MS, MINUTE_MS, offsetForTimeOfDay, START_MINUTES } from '../time';
import { base32Encode } from '../../../lib/totp';
import type { AuthPart, CataloguePart, InboxPart, LoyaltyPart, Services, World } from '../types';
import { seedOwner } from '../owner';
import { seedReviews } from '../reviews';
import { seedCommunities } from './communities';
import { seedNotifications, seedPeople } from './notifications';
import { seedChats } from './chats';
import { seedFriends } from './friends';
import { seedHangouts } from './hangouts';
import { seedPages } from './pages';
import { seedPayments } from './payments';
import { seedVerification } from './verification';
import { seedSeason } from './season';

/**
 * The first day of a month a world can start on. The boards draw a month under way, with four early
 * check-ins on four mornings of it (11.3), and no month has had four mornings before its 4th.
 */
export const FIRST_DAY = 4;

/**
 * The offset that starts the world at 5 pm on Lahore's today, or on the 4th while the month is
 * younger than that. The 1st itself is one tap away: "11.6 opens by itself on the 1st".
 */
export function startOffset(realNow: number): number {
  const early = Math.max(0, FIRST_DAY - lahore(realNow).date);
  return offsetForTimeOfDay(realNow, early * DAY_MS, START_MINUTES);
}

/** A moment so many calendar days before `start`, at a time of day. */
export function daysBefore(start: number, days: number, hour: number, minute: number): number {
  const { year, month, date } = lahore(start);
  return lahoreMoment(year, month, date - days, hour, minute);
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

const AT_GROVE = { kind: 'cafe', cafeId: 'grove-coffee' } as const;

export const EMPTY_LOYALTY: LoyaltyPart = {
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

export const EMPTY_INBOX: InboxPart = { messages: [], pushes: [], counter: [], seq: 0 };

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
      daysBefore(
        start,
        // A visit the month's challenges count stays in the month, on its 1st at the earliest.
        past.thisMonth ? Math.min(past.daysAgo, lahore(start).date - 1) : past.daysAgo,
        past.hour,
        past.minute,
      ),
    ).loyalty;
  }

  // The season's board, with Ayesha on 890 XP however much this month's visits gave her, her
  // challenges and her past seasons (N8).
  const seeded = seedSeason(loyalty, start);
  loyalty = seeded.loyalty;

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
        ...rewardReadyWords(reward.cafeId, reward.item, reward.id),
        about: reward.id,
      },
      Date.parse(reward.earnedAt),
      true,
    );
  }
  inbox = dueNotices(inbox, loyalty, start, true);
  inbox = seedNotifications(inbox, loyalty, seeded.season);

  // Ayesha is on the customer's phone.
  auth = signInAs(auth, AYESHA.id, start);

  const catalogue: CataloguePart = {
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
    communities: seedCommunities(start),
    season: seeded.season,
    owner: seedOwner(start),
    person: seedPeople(),
    pages: seedPages(),
    verification: seedVerification(),
    friends: seedFriends(start),
    chats: seedChats(start),
    hangouts: seedHangouts(start),
    payments: seedPayments(),
    checkIns: { checkIns: [] },
    door: { tickets: [] },
  };
}
