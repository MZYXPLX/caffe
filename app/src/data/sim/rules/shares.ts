// Sharing an order's punches with friends, as the server does it (docs/contracts/friends.md). Pure.
// - One punch a drink, for 24 hours. A perk's punches stay with the payer.
// - Once for each order: after one share it is done, also when punches are left in it.
// - The running card's punches go first, then the newest full card opens and its reward goes away.
//   A punch in a card whose reward was collected stays.
// - Only the punch moves: the visit and the XP stay with the payer.
// - A barista's undo takes the order's shared punches back from the friends.
import { CITY_CAFES, type BrandTerms } from '../../invented';
import type {
  FriendTag,
  LostReward,
  PunchShare,
  ShareAnswer,
  ShareDone,
  ShareOptions,
  ShareOrder,
  SharePreview,
  ShareRefusal,
  ShareWish,
} from '../../types/friends';
import { DAY_MS } from '../time';
import type { InboxPart, LoyaltyPart, SimReward, SimShare, SimVisit, World } from '../types';
import {
  brandById,
  cardOf,
  planTake,
  punchSources,
  readyRewardsOf,
  sharesOf,
  takeFromCard,
} from './cards';
import { areFriends, friendsOf, tagOf } from './friends';
import { rewardReadyWords, sendPush, withoutRewards } from './inbox';
import { isBrandStaff, REWARD_LIFE_MS } from './loyalty';
import { hasHidden } from './pages';

export const SHARE_WITHIN_MS = DAY_MS;

const iso = (ms: number) => new Date(ms).toISOString();
const msOf = (at: string) => Date.parse(at);
const cafeOf = (cafeId: string) => ({
  id: cafeId,
  name: CITY_CAFES.find((c) => c.id === cafeId)?.name ?? 'the café',
});

/**
 * The other person of a share as `me` reads them, in the notice, the push and the history; null for
 * "A friend". Named while the two are friends, except to the one who hid the other: so nobody can
 * tell that they were hidden, or whether a friend removed them, blocked them or left.
 */
export const shareTag = (world: World, me: string, id: string): FriendTag | null =>
  areFriends(world, me, id) && !hasHidden(world, me, id) ? tagOf(world, id) : null;

/** How many punches of a visit its payer can share, whatever the time is: none after one share. */
function leftToShare(loyalty: LoyaltyPart, visit: SimVisit, brand: BrandTerms, now: number) {
  if (visit.undoneAt !== null || sharedOf(loyalty, visit.id) > 0) return 0;
  const own = punchSources(loyalty, visit.userId, brand, now).find((s) => s.visitId === visit.id);
  return Math.max(0, Math.min(visit.drinks, own ? own.held - own.collected : 0));
}

const sharedOf = (loyalty: LoyaltyPart, visitId: string) =>
  sharesOf(loyalty)
    .filter((s) => s.visitId === visitId)
    .reduce((sum, s) => sum + s.punches, 0);

/** A friend's punches onto a card: a full one becomes a reward and the rest go on a new one. */
function receive(
  before: LoyaltyPart,
  share: SimShare,
  brand: BrandTerms,
): { loyalty: LoyaltyPart; made: SimReward[] } {
  const card = cardOf(before, share.to, brand.id) ?? {
    userId: share.to,
    brandId: brand.id,
    punches: 0,
    joinedAt: share.at,
  };
  let { seq } = before;
  let punches = card.punches + share.punches;
  const made: SimReward[] = [];
  while (punches >= brand.slots) {
    seq += 1;
    made.push({
      id: `r${seq}`,
      userId: share.to,
      brandId: brand.id,
      cafeId: share.cafeId,
      // Filled by a friend's punches, so no visit of their own made it.
      visitId: share.id,
      item: brand.rewardItem,
      earnedAt: share.at,
      expiresAt: iso(msOf(share.at) + REWARD_LIFE_MS),
      redeemedAt: null,
      redeemedCafeId: null,
      redeemedStaffId: null,
      voidedAt: null,
    });
    punches -= brand.slots;
  }
  return {
    made,
    loyalty: {
      ...before,
      seq,
      cards: [
        ...before.cards.filter((c) => !(c.userId === share.to && c.brandId === brand.id)),
        { ...card, punches },
      ],
      rewards: [...before.rewards, ...made],
      shares: [...sharesOf(before), share],
    },
  };
}

// ---------------------------------------------------------------------------
// What the app reads.
// ---------------------------------------------------------------------------

function orderOf(loyalty: LoyaltyPart, visit: SimVisit, now: number): ShareOrder | null {
  const brand = brandById(visit.brandId);
  if (!brand) return null;
  const until = msOf(visit.at) + SHARE_WITHIN_MS;
  return {
    visitId: visit.id,
    cafe: cafeOf(visit.cafeId),
    brandId: brand.id,
    at: visit.at,
    until: iso(until),
    drinks: visit.drinks,
    shared: sharedOf(loyalty, visit.id),
    canShare: until > now ? leftToShare(loyalty, visit, brand, now) : 0,
  };
}

export const ordersOf = ({ loyalty }: World, me: string, now: number): ShareOrder[] =>
  loyalty.visits
    .filter(
      (v) =>
        v.userId === me &&
        v.drinks > 0 &&
        v.undoneAt === null &&
        msOf(v.at) > now - SHARE_WITHIN_MS,
    )
    .flatMap((v) => orderOf(loyalty, v, now) ?? [])
    .filter((o) => o.canShare > 0 || o.shared > 0)
    .sort((a, b) => msOf(b.at) - msOf(a.at));

const mineOf = (world: World, me: string, visitId: string) =>
  world.loyalty.visits.find((v) => v.id === visitId && v.userId === me);

export function shareOptionsOf(
  world: World,
  me: string,
  visitId: string,
  now: number,
): ShareOptions | null {
  const visit = mineOf(world, me, visitId);
  const order = visit && orderOf(world.loyalty, visit, now);
  const brand = visit && brandById(visit.brandId);
  if (!order || !brand) return null;
  return {
    ...order,
    // Without those who work there: nobody is told where a friend works.
    friends: friendsOf(world, me)
      .filter((friend) => !isBrandStaff(friend.id, brand))
      .map(({ since: _since, ...friend }) => ({ ...friend, canReceive: true })),
    shares: sharesOf(world.loyalty)
      .filter((s) => s.visitId === visitId)
      .map((s) => ({ id: s.id, person: shareTag(world, me, s.to), punches: s.punches, at: s.at })),
    after: Array.from({ length: order.canShare }, (_, i) => {
      const { punches, opens } = planTake(world.loyalty, me, brand, i + 1, now);
      return {
        punches: i + 1,
        card: { slots: brand.slots, punches },
        loses: opens.map((r) => ({ id: r.id, rewardText: r.item })),
      };
    }),
  };
}

export const punchSharesOf = (world: World, me: string): PunchShare[] =>
  sharesOf(world.loyalty)
    .filter((s) => s.from === me || s.to === me)
    .map((s): PunchShare => {
      const given = s.from === me;
      return {
        id: s.id,
        way: given ? 'given' : 'received',
        person: shareTag(world, me, given ? s.to : s.from),
        punches: s.punches,
        takenBack: s.takenBack ?? 0,
        cafe: cafeOf(s.cafeId),
        brandId: s.brandId,
        at: s.at,
      };
    })
    .reverse();

// ---------------------------------------------------------------------------
// Sharing.
// ---------------------------------------------------------------------------

type Plan = { visit: SimVisit; brand: BrandTerms; preview: SharePreview };

function planShare(
  world: World,
  me: string,
  visitId: string,
  wishes: ShareWish[],
  now: number,
): ShareAnswer<Plan> {
  const no = (reason: ShareRefusal) => ({ ok: false as const, reason });
  const { loyalty } = world;
  const visit = mineOf(world, me, visitId);
  const brand = visit && brandById(visit.brandId);
  if (!visit || !brand) return no('not_found');
  const punches = wishes.reduce((sum, w) => sum + w.punches, 0);
  if (punches < 1 || wishes.some((w) => w.punches < 1 || w.personId === me)) return no('refused');
  if (visit.undoneAt !== null) return no('undone');
  if (sharedOf(loyalty, visit.id) > 0) return no('already_shared');
  if (msOf(visit.at) + SHARE_WITHIN_MS <= now) return no('too_late');
  // One refusal for both, or it would say where a friend works.
  if (wishes.some((w) => !areFriends(world, me, w.personId) || isBrandStaff(w.personId, brand)))
    return no('not_friends');
  if (punches > leftToShare(loyalty, visit, brand, now)) return no('not_enough');
  const plan = planTake(loyalty, me, brand, punches, now);
  const loses: LostReward[] = plan.opens.map(({ id, item }) => ({ id, item }));
  const card = { slots: brand.slots, punches: plan.punches };
  return {
    ok: true,
    data: { visit, brand, preview: { punches, canShareAfter: 0, card, loses } },
  };
}

export function sharePreviewOf(
  world: World,
  me: string,
  visitId: string,
  wishes: ShareWish[],
  now: number,
): ShareAnswer<SharePreview> {
  const plan = planShare(world, me, visitId, wishes, now);
  return plan.ok ? { ok: true, data: plan.data.preview } : plan;
}

const punchesText = (n: number) => `${n} ${n === 1 ? 'punch' : 'punches'}`;

export function sharePunches(
  world: World,
  me: string,
  visitId: string,
  wishes: ShareWish[],
  loses: readonly string[],
  requestId: string,
  now: number,
): { patch: Pick<World, 'loyalty' | 'inbox'> | null; result: ShareAnswer<ShareDone> } {
  const done = (loyalty: LoyaltyPart, brand: BrandTerms): ShareAnswer<ShareDone> => {
    const made = sharesOf(loyalty).filter((s) => s.requestId === requestId && s.from === me);
    return {
      ok: true,
      data: {
        punches: made.reduce((sum, s) => sum + s.punches, 0),
        shares: made.map((s) => ({
          id: s.id,
          person: shareTag(world, me, s.to),
          punches: s.punches,
          at: s.at,
        })),
        card: {
          slots: brand.slots,
          punches: cardOf(loyalty, me, brand.id)?.punches ?? 0,
          rewardsReady: readyRewardsOf(loyalty, me, brand.id, now).length,
        },
      },
    };
  };
  const repeat = sharesOf(world.loyalty).find((s) => s.requestId === requestId && s.from === me);
  if (repeat) return { patch: null, result: done(world.loyalty, brandById(repeat.brandId)!) };

  const plan = planShare(world, me, visitId, wishes, now);
  if (!plan.ok) return { patch: null, result: plan };
  const { visit, brand, preview } = plan.data;
  const goes = preview.loses.map((r) => r.id);
  if (goes.length !== loses.length || goes.some((id) => !loses.includes(id))) {
    return { patch: null, result: { ok: false, reason: 'changed' } };
  }
  let { loyalty, inbox } = world;
  for (const { personId, punches } of wishes) {
    ({ loyalty } = takeFromCard(loyalty, me, brand, punches, now));
    const seq = loyalty.seq + 1;
    const share: SimShare = {
      id: `s${seq}`,
      requestId,
      visitId: visit.id,
      brandId: brand.id,
      cafeId: visit.cafeId,
      from: me,
      to: personId,
      punches,
      at: iso(now),
      takenBack: null,
    };
    const got = receive({ ...loyalty, seq }, share, brand);
    loyalty = got.loyalty;
    const after = cardOf(loyalty, personId, brand.id)!.punches;
    inbox = sharePushes(inbox, share, payerFor(world, share), got.made, after, now);
  }
  return { patch: { loyalty, inbox }, result: done(loyalty, brand) };
}

/** Who the friend reads it is from. */
const payerFor = (world: World, { from, to }: SimShare) =>
  shareTag(world, to, from)?.name ?? 'A friend';

/** What the friend is told, in the list and on a locked screen. */
function sharePushes(
  inbox: InboxPart,
  share: SimShare,
  payer: string,
  made: readonly SimReward[],
  punches: number,
  now: number,
): InboxPart {
  const brand = brandById(share.brandId)!;
  const where = cafeOf(share.cafeId).name;
  const line = made.length
    ? 'Your card is full. Your reward is ready.'
    : `${brand.slots - punches} more for your reward.`;
  const sent = `sent you ${punchesText(share.punches)} at ${where}`;
  let next = sendPush(
    inbox,
    {
      userId: share.to,
      kind: 'punch',
      title: `${payer} ${sent}`,
      body: line,
      list: { from: share.from, title: sent, body: line },
      link: `/wallet/${encodeURIComponent(share.cafeId)}`,
    },
    now,
  );
  for (const reward of made) {
    next = sendPush(
      next,
      {
        userId: share.to,
        kind: 'reward',
        ...rewardReadyWords(share.cafeId, brand.rewardItem, reward.id),
        about: reward.id,
      },
      now,
    );
  }
  return next;
}

// ---------------------------------------------------------------------------
// The barista's undo.
// ---------------------------------------------------------------------------

/** What the friends of an undone order are told: also that a reward went, which then is not "ready". */
export function sharesUndonePushes(
  inbox: InboxPart,
  loyalty: LoyaltyPart,
  visitId: string,
  now: number,
): InboxPart {
  return sharesOf(loyalty)
    .filter((s) => s.visitId === visitId && (s.takenBack ?? 0) > 0)
    .reduce((next, s) => {
      const went = loyalty.rewards
        .filter((r) => r.userId === s.to && r.brandId === s.brandId && r.voidedAt === iso(now))
        .map((r) => r.id);
      const reward = went.length
        ? ` Your ${went.length === 1 ? 'reward' : 'rewards'} went with it.`
        : '';
      return sendPush(
        withoutRewards(next, went),
        {
          userId: s.to,
          kind: 'undone',
          title: `A visit was undone at ${cafeOf(s.cafeId).name}`,
          body: `${punchesText(s.takenBack!)} from a friend went off your card, because the order was undone at the counter.${reward}`,
          link: `/wallet/${encodeURIComponent(s.cafeId)}`,
        },
        now,
      );
    }, inbox);
}
