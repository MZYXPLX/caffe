// What the simulated world sends: WhatsApp messages to numbers (sign-in codes, counter invites),
// pushes to people (canvas Notifications: punches added, reward ready, and the notice 7 days
// before a reward expires), and notes from the simulated barista, who has no screens of their own.
// Pure: each takes the inbox and returns it with the new item.
import { CITY_CAFES } from '../../invented';
import { daysBetween } from '../../../lib/dates';
import { LEADERBOARD_SHOWN } from '../../../lib/firstVersion';
import { cardHref, EXPIRY_NOTICE_DAYS, rewardHref, rewardName } from '../../../lib/wallet';
import { DAY_MS } from '../time';
import type {
  CounterNote,
  InboxPart,
  LoyaltyPart,
  PushKind,
  SimVisit,
  Side,
  SimMessage,
  SimPush,
  SimReward,
} from '../types';
import { punchesOf } from './cards';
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

/** "A free drink" from "1 free drink". */
export const aReward = (item: string) => {
  const name = rewardName(item);
  return `${/^[aeiou]/i.test(name) ? 'An' : 'A'} ${name}`;
};

const AT_COUNTER = 'Get it at the counter.';
export const timesText = (n: number) => (n === 2 ? 'twice' : `${n} times`);
export const rewardsEach = (item: string) => `${item} each. Get them at the counter.`;

/** "Your reward is ready at Lantern", which opens it. */
export const rewardReadyWords = (cafeId: string, item: string, rewardId: string) => ({
  title: `Your reward is ready at ${cafeName(cafeId)}`,
  body: `${item}. ${AT_COUNTER}`,
  link: rewardHref(cafeId, rewardId),
});

/** Without what was said of rewards that an undo took back: "Your reward is ready" is not true any more. */
const withoutRewards = (inbox: InboxPart, rewardIds: readonly string[]): InboxPart => ({
  ...inbox,
  pushes: inbox.pushes.filter(
    (p) =>
      !((p.kind === 'reward' || p.kind === 'expiring') && p.about && rewardIds.includes(p.about)),
  ),
});

/** The one push of a recorded visit (7.9): the punches, or what is ready when they filled the card. */
export function visitPush(
  inbox: InboxPart,
  visit: Pick<SimVisit, 'userId' | 'cafeId' | 'brandId' | 'drinks' | 'doubled' | 'rewardIds'>,
  punchesAfter: number,
  now: number,
): InboxPart {
  const brand = brandById(visit.brandId);
  if (!brand) return inbox;
  const where = cafeName(visit.cafeId);
  const count = visit.rewardIds.length;
  const punches = `${punchesOf(visit)} ${punchWord(punchesOf(visit))}`;
  if (!count) {
    return sendPush(
      inbox,
      {
        userId: visit.userId,
        kind: 'punch',
        title: `${punches} at ${where}`,
        body: `${brand.slots - punchesAfter} more for your reward.`,
        link: cardHref(visit.cafeId),
      },
      now,
    );
  }
  const filled = `${punches} filled your card`;
  return sendPush(
    inbox,
    {
      userId: visit.userId,
      kind: 'reward',
      ...(count === 1
        ? {
            title: `Your reward is ready at ${where}`,
            body: `${filled}. ${brand.rewardItem}. ${AT_COUNTER}`,
            link: rewardHref(visit.cafeId, visit.rewardIds[0]!),
          }
        : {
            title: `Your ${count} rewards are ready at ${where}`,
            body: `${filled} ${timesText(count)}. ${rewardsEach(brand.rewardItem)}`,
            link: rewardHref(visit.cafeId),
          }),
      about: visit.rewardIds[0],
    },
    now,
  );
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
      title: `You used your reward at ${cafeName(reward.cafeId)}`,
      body: `${reward.item}. Your card is at ${punches} of ${slots}.`,
      link: cardHref(reward.cafeId),
    },
    now,
  );
}

/** What an undo took, in the server's words (private.undone_words). */
export const undoneWords = (drinks: number) => {
  const punches = `${drinks} ${punchWord(drinks)}`;
  if (LEADERBOARD_SHOWN) return `${punches} and the XP from that visit were taken off.`;
  if (drinks === 0) return 'No punches came with that visit, so none were taken off.';
  return `${punches} from that visit ${drinks === 1 ? 'was' : 'were'} taken off.`;
};

/**
 * The push when a barista undoes a visit, to the customer and to a friend whose punches went back. `took` is what went off
 * their card and `went` the rewards that the undo took back, of anybody: those of this person leave their list, and the
 * push says that they went.
 */
export function undonePush(
  inbox: InboxPart,
  { userId, cafeId, took }: { userId: string; cafeId: string; took: string },
  went: readonly SimReward[],
  now: number,
): InboxPart {
  const ids = went.filter((r) => r.userId === userId).map((r) => r.id);
  const reward = ids.length ? ` Your ${ids.length === 1 ? 'reward' : 'rewards'} went with it.` : '';
  return sendPush(
    withoutRewards(inbox, ids),
    {
      userId,
      kind: 'undone',
      title: `A visit was undone at ${cafeName(cafeId)}`,
      body: `${took}${reward}`,
      link: cardHref(cafeId),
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
    const days = daysBetween(new Date(now), new Date(expires));
    const when = days < 1 ? 'today' : days === 1 ? 'in 1 day' : `in ${days} days`;
    next = sendPush(
      next,
      {
        userId: reward.userId,
        kind: 'expiring',
        title: `Your reward at ${brand?.name ?? cafeName(reward.cafeId)} ends ${when}`,
        body: `${reward.item}. Get it at the counter.`,
        link: rewardHref(reward.cafeId, reward.id),
        about: reward.id,
      },
      Math.min(now, Math.max(due, 0)),
      bannered,
    );
  }
  return next;
}
