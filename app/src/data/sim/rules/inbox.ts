// What the simulated world sends: WhatsApp messages to numbers (sign-in codes, counter invites),
// pushes to people (canvas Notifications: punches added, reward ready, and the notice 7 days
// before a reward expires), and notes from the simulated barista, who has no screens of their own.
// Pure: each takes the inbox and returns it with the new item.
import { CITY_CAFES } from '../../invented';
import { LEADERBOARD_SHOWN } from '../../../lib/firstVersion';
import { expiryNotice, EXPIRY_NOTICE_DAYS, rewardName } from '../../../lib/wallet';
import { DAY_MS } from '../time';
import type {
  CounterNote,
  InboxPart,
  LoyaltyPart,
  PushKind,
  Side,
  SimMessage,
  SimPush,
} from '../types';
import { brandById } from './loyalty';

const iso = (ms: number) => new Date(ms).toISOString();
const cafeName = (cafeId: string) => CITY_CAFES.find((c) => c.id === cafeId)?.name ?? 'the café';

function nextId(inbox: InboxPart, prefix: string): [string, InboxPart] {
  const seq = inbox.seq + 1;
  return [`${prefix}${seq}`, { ...inbox, seq }];
}

export function sendMessage(
  inbox: InboxPart,
  message: Omit<SimMessage, 'id' | 'at' | 'bannered' | 'side'> & { side?: Side },
  now: number,
  bannered = false,
): InboxPart {
  const [id, next] = nextId(inbox, 'm');
  const made: SimMessage = { side: 'customer', ...message, id, at: iso(now), bannered };
  return { ...next, messages: [...next.messages, made] };
}

/** Meta's fixed text for the sign-in template (supabase/README.md, caffe_sign_in_code). */
export const signInCodeText = (code: string) =>
  `${code} is your verification code. For your security, do not share this code.`;

/** The counter invite (caffe_card_invite), with the link that opens the card in the app. */
export const cardInviteText = (brandName: string, link: string) =>
  `Commotion: ${brandName} gave you a punch card. Sign in to the Commotion app with this number to see it: ${link}`;

export type PushInput = {
  userId: string;
  kind: PushKind;
  title: string;
  body: string;
  link: string | null;
  about?: string | null;
  list?: SimPush['list'];
};

/** Nothing about a challenge or a season while the leaderboard is hidden, as on the server. */
export function sendPush(inbox: InboxPart, push: PushInput, now: number, bannered = false) {
  if (!LEADERBOARD_SHOWN && (push.kind === 'challenge' || push.kind === 'season')) return inbox;
  const [id, next] = nextId(inbox, 'p');
  const made: SimPush = {
    ...push,
    about: push.about ?? null,
    id,
    at: iso(now),
    readAt: null,
    bannered,
    waits: false,
  };
  return { ...next, pushes: [...next.pushes, made] };
}

/** Changes only the pushes sent since `before`: to wait for their customer, or to stay quiet. */
export function markNewPushes(
  before: InboxPart,
  after: InboxPart,
  mark: Partial<Pick<SimPush, 'bannered' | 'waits'>>,
): InboxPart {
  const known = new Set(before.pushes.map((p) => p.id));
  if (after.pushes.every((p) => known.has(p.id))) return after;
  return { ...after, pushes: after.pushes.map((p) => (known.has(p.id) ? p : { ...p, ...mark })) };
}

export function counterNote(inbox: InboxPart, text: string, now: number): InboxPart {
  const [id, next] = nextId(inbox, 'c');
  const note: CounterNote = { id, text, at: iso(now), bannered: false };
  return { ...next, counter: [...next.counter, note] };
}

const punchWord = (n: number) => (n === 1 ? 'punch' : 'punches');
const cardLink = (cafeId: string) => `/wallet/${encodeURIComponent(cafeId)}`;
const rewardLink = (cafeId: string) => `${cardLink(cafeId)}/reward`;

/** "A standard drink" from "1 standard drink". */
const aReward = (item: string) => {
  const name = rewardName(item);
  return `${/^[aeiou]/i.test(name) ? 'An' : 'A'} ${name}`;
};

/**
 * The pushes a recorded visit sends its customer (canvas Notifications): the punches, and a
 * "Reward ready" for each full card.
 */
export function visitPushes(
  inbox: InboxPart,
  visit: { userId: string; cafeId: string; brandId: string; drinks: number; rewardIds: string[] },
  punchesAfter: number,
  now: number,
): InboxPart {
  const brand = brandById(visit.brandId);
  if (!brand) return inbox;
  const where = cafeName(visit.cafeId);
  const full = visit.rewardIds.length > 0;
  const left = brand.slots - punchesAfter;
  let next = sendPush(
    inbox,
    {
      userId: visit.userId,
      kind: 'punch',
      title: `${visit.drinks} ${punchWord(visit.drinks)} added at ${where}`,
      body: full
        ? `Your card is full. ${aReward(brand.rewardItem)} is ready.`
        : `${left} more for your reward.`,
      link: full ? rewardLink(visit.cafeId) : cardLink(visit.cafeId),
    },
    now,
  );
  for (const rewardId of visit.rewardIds) {
    next = sendPush(
      next,
      {
        userId: visit.userId,
        kind: 'reward',
        title: `Reward ready at ${where}`,
        body: `${brand.rewardItem}. Redeem at the counter.`,
        link: rewardLink(visit.cafeId),
        about: rewardId,
      },
      now,
    );
  }
  return next;
}

/** The push when a barista uses a reward. */
export function redeemedPush(
  inbox: InboxPart,
  reward: { userId: string; cafeId: string; brandId: string; item: string },
  punches: number,
  now: number,
): InboxPart {
  const slots = brandById(reward.brandId)?.slots ?? 0;
  return sendPush(
    inbox,
    {
      userId: reward.userId,
      kind: 'redeemed',
      title: `Reward used at ${cafeName(reward.cafeId)}`,
      body: `${reward.item}. Your card is at ${punches} of ${slots}.`,
      link: cardLink(reward.cafeId),
    },
    now,
  );
}

/** What an undo took, in the server's words (private.undone_words). */
const undoneWords = (drinks: number) => {
  const punches = `${drinks} ${punchWord(drinks)}`;
  if (LEADERBOARD_SHOWN) return `${punches} and the XP from that visit were taken off.`;
  if (drinks === 0) return 'No punches came with that visit, so none were taken off.';
  return `${punches} from that visit ${drinks === 1 ? 'was' : 'were'} taken off.`;
};

/** The push when a barista undoes a visit. */
export function undonePush(
  inbox: InboxPart,
  visit: { userId: string; cafeId: string; drinks: number },
  now: number,
): InboxPart {
  return sendPush(
    inbox,
    {
      userId: visit.userId,
      kind: 'undone',
      title: `Visit undone at ${cafeName(visit.cafeId)}`,
      body: undoneWords(visit.drinks),
      link: cardLink(visit.cafeId),
    },
    now,
  );
}

/**
 * The notice 7 days before a reward expires (CLAUDE.md, Rewards), once per reward, for every
 * reward that is ready and inside its last 7 days. Sent at the moment the notice fell due.
 */
export function dueNotices(
  inbox: InboxPart,
  loyalty: LoyaltyPart,
  now: number,
  bannered = false,
): InboxPart {
  const noticed = new Set(
    inbox.pushes.filter((p) => p.kind === 'expiring' && p.about).map((p) => p.about),
  );
  let next = inbox;
  for (const reward of loyalty.rewards) {
    if (reward.redeemedAt || reward.voidedAt || noticed.has(reward.id)) continue;
    const expires = Date.parse(reward.expiresAt);
    const due = expires - EXPIRY_NOTICE_DAYS * DAY_MS;
    if (now < due || now >= expires) continue;
    const brand = brandById(reward.brandId);
    const when = expiryNotice(new Date(expires), new Date(now), 'It expires');
    next = sendPush(
      next,
      {
        userId: reward.userId,
        kind: 'expiring',
        title: `Your reward at ${brand?.name ?? cafeName(reward.cafeId)} expires soon`,
        body: `${reward.item}. ${when ?? 'It expires soon'}.`,
        link: rewardLink(reward.cafeId),
        about: reward.id,
      },
      Math.min(now, Math.max(due, 0)),
      bannered,
    );
  }
  return next;
}
