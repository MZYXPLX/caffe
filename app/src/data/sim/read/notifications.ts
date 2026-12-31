// What reaches the phone: the banner over the screen. Notifications (7.8) read from here too.
import {
  NOTICE_DAYS,
  type Notice,
  type NoticeKind,
  type NoticeTarget,
} from '../../types/notifications';
import { areFriends, tagOf } from '../rules/friends';
import { hangoutById, isOnNow } from '../rules/hangoutTie';
import { apart } from '../rules/pages';
import { lets } from '../rules/person';
import { shareTag } from '../rules/shares';
import { DAY_MS } from '../time';
import type { PushKind, Side, SimPush, World } from '../types';

/** What the in-app banner shows next: a message to any number, or a push or note for the phone. */
export type BannerItem = {
  kind: 'message' | 'push' | 'note';
  id: string;
  /** Who it is from or to: a WhatsApp number, "Commotion", or "Counter". */
  from: { channel: 'whatsapp' | 'sms'; to: string } | 'caffe' | 'counter';
  title: string | null;
  text: string;
  link: string | null;
};

/**
 * "Ayesha started a hangout" has the café in it: it goes when the hangout is over, and when the two are
 * not friends any more or one blocked the other.
 */
function isStillTrue(world: World, p: SimPush, now: number): boolean {
  if (p.kind !== 'friend_hangout') return true;
  const h = p.about ? hangoutById(world, p.about) : undefined;
  return h !== undefined && isOnNow(h, now) && areFriends(world, h.by, p.userId);
}

/**
 * The oldest item not yet on the banner of the phone that is showing. The counter phone shows only
 * a sign-in code it asked for (D44): everything for a customer waits until their side is back. The
 * customer's side shows every other simulated message, since the owner holds every customer's
 * phone, and pushes only to the person signed in, as a phone shows its own, where they let it (7.3).
 */
export function nextBanner(world: World, side: Side = world.settings.side): BannerItem | null {
  const userId = world.auth.session?.userId ?? null;
  const customers = side === 'customer';
  const items: (BannerItem & { at: string })[] = [
    ...world.inbox.messages
      .filter((m) => !m.bannered && m.side === side)
      .map((m) => ({
        kind: 'message' as const,
        id: m.id,
        from: { channel: m.channel, to: m.to },
        title: null,
        text: m.text,
        link: m.link,
        at: m.at,
      })),
    ...world.inbox.pushes
      .filter(
        (p) =>
          customers &&
          !p.bannered &&
          p.userId === userId &&
          lets(world.person, p.userId, p.kind) &&
          isStillTrue(world, p, Date.now() + world.clock.offsetMs),
      )
      .map((p) => ({
        kind: 'push' as const,
        id: p.id,
        from: 'caffe' as const,
        title: p.title,
        text: p.body,
        link: p.link,
        at: p.at,
      })),
    ...world.inbox.counter
      .filter((n) => customers && !n.bannered)
      .map((n) => ({
        kind: 'note' as const,
        id: n.id,
        from: 'counter' as const,
        title: null,
        text: n.text,
        link: null,
        at: n.at,
      })),
  ];
  items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const first = items[0];
  return first
    ? {
        kind: first.kind,
        id: first.id,
        from: first.from,
        title: first.title,
        text: first.text,
        link: first.link,
      }
    : null;
}

const KIND: Record<PushKind, NoticeKind> = {
  punch: 'punches',
  reward: 'reward_ready',
  expiring: 'reward_ending',
  redeemed: 'reward_used',
  undone: 'visit_undone',
  card_here: 'card_here',
  challenge: 'challenge',
  season: 'season',
  event: 'event',
  walk_in: 'walk_in',
  payment: 'payment',
  hosting: 'organiser',
  scan_now: 'organiser',
  not_scanned: 'organiser',
  community: 'community',
  review: 'review_reply',
  hangout: 'hangout',
  friend_hangout: 'friend_hangout',
};

/** What a push's link is about, as the server would name it. */
export function targetOf(link: string | null): NoticeTarget | null {
  const [path = '', query] = (link ?? '').split('?');
  const [area, first, second, third, fourth] = path
    .split('/')
    .filter(Boolean)
    .map(decodeURIComponent);
  if (area === 'wallet' && first) {
    if (!second) return { screen: 'card', cafeId: first };
    const [, rewardId] = (query ?? '').split('reward=');
    return {
      screen: 'reward',
      cafeId: first,
      ...(rewardId ? { rewardId: decodeURIComponent(rewardId) } : {}),
    };
  }
  if (area === 'chats' && first) return { screen: 'chat', chatId: first };
  if (area === 'communities' && first === 'event' && second) {
    return { screen: 'event', eventId: second };
  }
  if (area === 'hangouts' && first) {
    return { screen: second ? 'hangoutRequests' : 'hangout', hangoutId: first };
  }
  if (area === 'communities' && first === 'pay' && second) {
    return { screen: 'payment', eventId: second };
  }
  if (area === 'organiser' && first && second === 'event' && third) {
    const event = { communityId: first, eventId: third };
    if (fourth === 'payments') return { screen: 'eventPayments', ...event };
    if (fourth === 'scan') return { screen: 'scanTickets', ...event };
    if (fourth === 'mark') return { screen: 'markGuests', ...event };
    return { screen: 'organiserEvent', ...event };
  }
  if (area === 'verify') return { screen: 'verification' };
  if (area === 'communities' && first === 'request') return { screen: 'communityRequest' };
  if (area === 'communities' && first) return { screen: 'community', communityId: first };
  if (area === 'explore' && first === 'reviews' && second) {
    return { screen: 'reviews', cafeId: second };
  }
  if (area === 'explore' && first === 'cafe' && second) return { screen: 'cafe', cafeId: second };
  if (area === 'leaderboard' && first === 'result' && second) {
    return { screen: 'season', seasonId: second };
  }
  if (area === 'leaderboard') return { screen: query ? 'challenges' : 'leaderboard' };
  return null;
}

/** Who it is from. Shared punches, also those that filled the card, have a rule of their own; the others say nobody once either hid or blocked the other. */
const friendName = (world: World, me: string, from: string, kind: PushKind) =>
  (kind === 'punch' || kind === 'reward'
    ? shareTag(world, me, from)
    : apart(world, me, from)
      ? null
      : tagOf(world, from)
  )?.name ?? 'A friend';

/** 7.8: what a person was sent in the last 30 days, newest first. */
export function noticesOf(
  world: World,
  userId: string,
  now: number,
  pictureOf: (userId: string) => string | null = () => null,
): Notice[] {
  const since = now - NOTICE_DAYS * DAY_MS;
  return world.inbox.pushes
    .filter((p) => p.userId === userId && Date.parse(p.at) > since && Date.parse(p.at) <= now)
    .filter((p) => isStillTrue(world, p, now))
    .map((p, i) => ({ p, i }))
    .sort((a, b) => Date.parse(b.p.at) - Date.parse(a.p.at) || b.i - a.i)
    .map(({ p }) => ({
      id: p.id,
      kind: KIND[p.kind],
      title: p.list
        ? `${friendName(world, p.userId, p.list.from, p.kind)} ${p.list.title}`
        : p.title,
      body: p.list?.body ?? p.body,
      at: p.at,
      read: p.readAt !== null,
      target: targetOf(p.link),
      ...(p.personId ? { picture: pictureOf(p.personId) } : {}),
    }));
}
