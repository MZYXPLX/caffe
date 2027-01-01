// The app's first real data source (A1, A2): the customer's card code, wallet, card and reward
// code, Home, and Explore with the café page (./explore), read from the server under the row rules already in place ("read own" on cards, rewards, visits,
// punch_ledger, xp_ledger and season_totals; anyone reads live cafés and their brands). Everything
// else stays as emptySource until its own job.
import { AppState } from 'react-native';

import { ASK_LOCATION_ON_HOME } from '../../lib/firstVersion';
import { backJustNow, isOnline, NoInternet, phoneConnected } from '../../lib/connection';
import {
  accountMoved,
  ensureDeviceRegistered,
  getDeviceSecret,
  getStoredDevice,
  knownMoved,
} from '../../lib/device';
import { getSupabase, type TypedSupabaseClient } from '../../lib/supabase';
import { storedUserId } from '../../lib/savedSession';
import { dateNow, timeNow, watchTimeMoved } from '../../lib/serverClock';
import { passCode } from '../../lib/totp';
import { emptySource, type DataSource, type Topic } from '../source';
import { phonePosition, positionIfAllowed } from '../location';
import type {
  Cafe,
  CheckInPass,
  CheckInVisit,
  Explore,
  Home,
  Place,
  RedeemPass,
  RewardDigits,
  RewardEnd,
  Wallet,
} from '../types';
import { liveAccount } from './account';
import { liveCardAsks } from './cardAsks';
import { liveCheckIn } from './checkIn';
import { liveRoleLinks } from './roleLinks';
import { homeChallengeOf, liveChallenges, withChallenges } from './challenges';
import { liveChats } from './chats';
import { liveCommunities } from './communities';
import { liveDoor, ticketSignal } from './door';
import { homeAnswer, refusal } from './eventLife';
import { liveExplore } from './explore';
import { cardIn, liveSaved, savedFor } from './keptCopies';
import { homeSeasonOf, liveLeaderboard } from './leaderboard';
import {
  CAFE_COLUMNS,
  cardCheckInOf,
  checkInPassOf,
  checkInPassWith,
  checkInVisitOf,
  homeOf,
  walletCardOf,
  walletOf,
  type BrandRow,
  type CafeRow,
  type CardRow,
  type VisitRow,
  type WalletRows,
} from './map';
import { liveFriends } from './friends';
import { liveHangouts } from './hangouts';
import { livePayments } from './payments';
import { livePeople } from './people';
import { liveVerification } from './verification';
import { liveReviews, withReviews } from './reviews';

/** How often a code screen asks the server whether the barista has scanned. */
export const SCAN_POLL_MS = 2000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLACED_CAFE_COLUMNS = `${CAFE_COLUMNS}, location` as const;
const BRAND_COLUMNS = 'id, name, card_slots, reward_text';
/** A row's brand and that brand's cafés, inside the row: no request waits for the ids of another. */
const WITH_BRAND = `brands(${BRAND_COLUMNS}, cafes(${CAFE_COLUMNS}))` as const;
const CARD_COLUMNS = 'brand_id, punches, slots, created_at';
const VISIT_COLUMNS = 'id, cafe_id, created_at, drinks, method, undone_at';
const HISTORY_LIMIT = 200;

/**
 * How long the app must have been away for a return to read again. The phone's own questions
 * (location, for one) put the app away for a moment too, and must not set off a load.
 */
export const AWAY_MS = 2000;

/** The pass's QR text for one 30-second window: `caffe1:<device_id>:<code>` (verify_pass). */
export function passPayload(deviceId: string, secretBase32: string, window: number): string {
  return `caffe1:${deviceId}:${passCode(secretBase32, window)}`;
}

/** The server, or null where this build has none. Throws at once while the phone has no connection. */
function client(): TypedSupabaseClient | null {
  if (!phoneConnected()) throw new NoInternet();
  return configured();
}

function configured(): TypedSupabaseClient | null {
  try {
    return getSupabase();
  } catch {
    return null;
  }
}

async function signedInUser(db: TypedSupabaseClient): Promise<string | null> {
  const { data } = await db.auth.getSession();
  if (data.session) return data.session.user.id;
  // Signed in, but the session could not be renewed: no answer, which is not "nobody".
  if (await storedUserId()) throw new NoInternet();
  return null;
}

/** Throws on a read error, so a screen shows its error state rather than an empty wallet. */
function rows<T>(result: { data: T[] | null; error: unknown }): T[] {
  if (result.error) throw result.error;
  return result.data ?? [];
}

// Wallet and card re-read after a visit lands, and when the app comes back after a while away.
const listeners = new Map<() => void, readonly Topic[]>();
const changed = () => [...listeners.keys()].forEach((listener) => listener());
/** Only what shows notifications and their settings: Home and Explore do not read again for them. */
const noticesChanged = () =>
  [...listeners].forEach(([listener, topics]) => topics.includes('notices') && listener());
/** Only the person pages read again: a photo or a block changes nothing Home and Explore show. */
const peopleChanged = () =>
  [...listeners].forEach(([listener, topics]) => topics.includes('people') && listener());
/** Only the screens that show how the person's check stands read again. */
const verificationChanged = () =>
  [...listeners].forEach(([listener, topics]) => topics.includes('verification') && listener());
/** Only the hangouts, and the pages opened from them, read again. */
const hangoutsChanged = () =>
  [...listeners].forEach(([listener, topics]) => topics.includes('hangouts') && listener());
/** One began, ended or changed: with it the check-in it is in, and which friends are at a café. */
const nowChanged = () =>
  [...listeners].forEach(
    ([listener, topics]) =>
      (topics.includes('hangouts') || topics.includes('checkIn')) && listener(),
  );
/** Only what shows whether the person asked for a card reads again. */
const cardAsksChanged = () =>
  [...listeners].forEach(([listener, topics]) => topics.includes('cardAsks') && listener());
/** Only what shows where the person is, and the page and reviews of a café, read again: not the map. */
const checkInChanged = () =>
  [...listeners].forEach(([listener, topics]) => topics.includes('checkIn') && listener());
/** The cards, and with them the map and the cafés' pages, read again. */
const cafesChanged = () =>
  [...listeners].forEach(([listener, topics]) => topics.includes('cards') && listener());
/** The person changed their own row outside this source: their name, or hiding from the boards. */
export const personChanged = changed;
const PERSONAL_TOPICS: readonly Topic[] = ['account', 'cards'];

type CafePlace = {
  cafe: CafeRow;
  brand: BrandRow;
  /** Every café of the brand, this one too. */
  cafes: (CafeRow & { location: unknown; status: string })[];
  /** The person's card there. */
  card: CardRow | null;
};

/** A café with its brand, the brand's cafés and the person's card, in one request. Null without a punch card. */
async function cafeAndBrand(
  db: TypedSupabaseClient,
  userId: string,
  cafeId: string,
): Promise<CafePlace | null> {
  if (!UUID.test(cafeId)) return null;
  const { data, error } = await db
    .from('cafes')
    .select(
      `${CAFE_COLUMNS}, brands(${BRAND_COLUMNS}, cafes(${PLACED_CAFE_COLUMNS}, status), cards(${CARD_COLUMNS}))`,
    )
    .eq('id', cafeId)
    .eq('has_card', true)
    .eq('brands.cards.user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.brands) return null;
  const { brands, ...cafe } = data;
  const { cafes, cards, ...brand } = brands;
  return { cafe, brand, cafes, card: cards[0] ?? null };
}

async function cardAt(
  db: TypedSupabaseClient,
  userId: string,
  brandId: string,
): Promise<CardRow | null> {
  const card = await db
    .from('cards')
    .select(CARD_COLUMNS)
    .eq('user_id', userId)
    .eq('brand_id', brandId)
    .maybeSingle();
  if (card.error) throw card.error;
  return card.data;
}

/**
 * This phone's device id and secret for the signed-in person, registering it if need be. Null when
 * the account is used on another phone now: the screen says so (useAccountMoved).
 */
async function thisDevice(
  db: TypedSupabaseClient,
  userId: string,
): Promise<{ id: string; secret: string } | null> {
  let stored = await getStoredDevice();
  let secret = await getDeviceSecret();
  if (!stored || stored.userId !== userId || !secret) {
    await ensureDeviceRegistered(db, userId);
    stored = await getStoredDevice();
    secret = await getDeviceSecret();
  } else if (await accountMoved(db, stored.id)) {
    return null;
  }
  return stored && stored.userId === userId && secret ? { id: stored.id, secret } : null;
}

/** Each once, by id. */
const once = <T extends { id: string }>(list: readonly T[]): T[] => [
  ...new Map(list.map((item) => [item.id, item])).values(),
];

/**
 * The person's cards and all that is on them: three requests side by side, and a fourth for who gave the punches
 * where the history shows (10.3).
 */
async function walletRows(
  db: TypedSupabaseClient,
  userId: string,
  { names = false } = {},
): Promise<WalletRows> {
  const [cards, earned, visits, baristas] = await Promise.all([
    db.from('cards').select(`${CARD_COLUMNS}, ${WITH_BRAND}`).eq('user_id', userId).then(rows),
    db
      .from('rewards')
      .select(
        `id, brand_id, cafe_id, created_at, expires_at, reward_text, redeemed_at, ${WITH_BRAND}`,
      )
      .eq('user_id', userId)
      .is('voided_at', null)
      .then(rows),
    db
      .from('visits')
      .select(`${VISIT_COLUMNS}, punch_ledger(visit_id, delta, reason)`)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(HISTORY_LIMIT)
      .then(rows),
    // Without the names a card is still whole: it does not fail for them.
    names ? db.rpc('my_visit_baristas').then(({ data }) => data ?? []) : [],
  ]);
  const rewards = earned.filter((reward) => !reward.redeemed_at);
  // The person may not read a brand with no live café any more: its card is left out.
  const brands = once([...cards, ...rewards].flatMap((row) => row.brands ?? []));
  return {
    cards,
    rewards,
    used: earned.filter((reward) => reward.redeemed_at),
    baristas,
    brands,
    cafes: once(brands.flatMap((brand) => brand.cafes)),
    visits,
    ledger: visits.flatMap((visit) => visit.punch_ledger),
  };
}

/** How long a code waits for the server before the phone makes it from what it keeps. */
export const PASS_WAIT_MS = 2500;

/** What the server says, or what the phone knows when it says nothing in time or cannot be asked. */
async function orKept<T>(
  ask: () => Promise<T | null>,
  kept: () => Promise<T | null>,
): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => resolve('late'), PASS_WAIT_MS);
  });
  const asked = ask();
  try {
    const first = await Promise.race([asked, late]);
    if (first !== 'late') return first;
    return (await kept()) ?? (await asked);
  } catch (error) {
    const own = await kept();
    if (own) return own;
    throw error;
  } finally {
    clearTimeout(timer);
    // Too late to matter.
    asked.catch(() => {});
  }
}

/**
 * The code from this phone's own secret, for the person signed in on it; null for anyone else, and
 * once this phone has heard that the account moved to another one: the screen says so instead.
 */
async function keptCode(): Promise<((window: number) => string) | null> {
  const [who, device, secret] = [
    await storedUserId(),
    await getStoredDevice(),
    await getDeviceSecret(),
  ];
  if (!who || device?.userId !== who || !secret || knownMoved(device)) return null;
  return (window) => passPayload(device.id, secret, window);
}

/** The pass with no internet (18.5): the code is real, and the words around it are the last known. */
async function keptPass(cafeId: string): Promise<CheckInPass | null> {
  const codeFor = await keptCode();
  if (!codeFor) return null;
  const [wallet, home, explore] = [
    await savedFor<Wallet>('wallet'),
    await savedFor<Home>('home'),
    cafeId ? await savedFor<Explore>('explore') : null,
  ];
  const held = cafeId ? cardIn(wallet, cafeId) : null;
  const nearby = home?.nearby?.cafe.id === cafeId ? home.nearby.cafe : null;
  const cafe =
    held?.brand.cafes.find((c) => c.id === cafeId) ??
    nearby ??
    explore?.cafes.find((c) => c.id === cafeId) ??
    null;
  return checkInPassWith({
    cafe,
    card: held && cafe && { ...held, cafe },
    customerName: home?.customer.firstName ?? null,
    codeFor,
  });
}

/** Everything the punch landing shows about one new visit. */
async function checkInVisit(
  db: TypedSupabaseClient,
  userId: string,
  visit: VisitRow,
  place: { cafe: CafeRow; brand: BrandRow },
): Promise<CheckInVisit> {
  // The barista's name is asked for with the rest and taken if it is there by then: the punches
  // land without waiting for it.
  const barista = { name: null as string | null };
  db.rpc('my_visit_baristas').then(
    ({ data }) => {
      barista.name = data?.find((b) => b.visit_id === visit.id)?.given_by ?? null;
    },
    () => {},
  );
  const [card, ledger, xp, board] = await Promise.all([
    cardAt(db, userId, place.brand.id),
    db
      .from('punch_ledger')
      .select('visit_id, delta, reason')
      .eq('user_id', userId)
      .eq('visit_id', visit.id)
      // The first full card is the one the punches landed on.
      .order('id', { ascending: true }),
    db
      .from('xp_ledger')
      .select('season_id, delta, source')
      .eq('user_id', userId)
      .eq('visit_id', visit.id),
    leaderboard.forOthers(db),
  ]);
  const xpRows = rows(xp);
  const seasonId = xpRows[0]?.season_id;
  let seasonTotal = 0;
  if (seasonId) {
    const total = await db
      .from('season_totals')
      .select('xp')
      .eq('user_id', userId)
      .eq('season_id', seasonId)
      .maybeSingle();
    if (total.error) throw total.error;
    seasonTotal = total.data?.xp ?? 0;
  }
  return checkInVisitOf({
    visit,
    ...place,
    card,
    by: barista.name,
    ledger: rows(ledger),
    xp: xpRows,
    seasonTotal,
    ahead: seasonId ? board?.you.ahead : null,
  });
}

/** Runs `poll` now and then every SCAN_POLL_MS, until the returned function is called. */
function every(poll: (stopped: () => boolean) => Promise<void>): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const loop = () => {
    if (stopped) return;
    poll(() => stopped)
      .catch(() => {
        // Offline or a failed read: ask again on the next tick.
      })
      .finally(() => {
        if (!stopped) timer = setTimeout(loop, SCAN_POLL_MS);
      });
  };
  loop();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}

/**
 * How long a read waits for the phone's position before it goes on without it: about what Home's
 * own reads take, so the wait adds little. Home does wait, because the nearest café goes in at the
 * top and reorders the cards: shown after, it would push everything down.
 */
export const POSITION_WAIT_MS = 800;
/**
 * How long a known position is used again. A person walks about 80 m in a minute, well inside the
 * 150 m of "Check in", so a screen opened or a return within it needs no new reading.
 */
export const POSITION_KEPT_MS = 60_000;

let askedThisLaunch = false;
let known: { place: Place; at: number } | null = null;
/** The position being taken now; every read that needs one meanwhile shares it. */
let reading: Promise<Place | null> | null = null;

/** Tests only: as on a new launch. */
export function forgetPositionForTests(): void {
  askedThisLaunch = false;
  known = null;
  reading = null;
}

/**
 * Where the phone is, or null: location off, or not known yet. The phone's own question shows once
 * a launch. A slow answer never holds Home up: the reads run again, once, when it comes.
 */
function position(): Promise<Place | null> {
  if (known && Date.now() - known.at < POSITION_KEPT_MS) return Promise.resolve(known.place);
  reading ??= takePosition();
  return reading;
}

/** One reading of the position: null once POSITION_WAIT_MS is over, for everyone who waits. */
function takePosition(): Promise<Place | null> {
  const ask = ASK_LOCATION_ON_HOME && !askedThisLaunch;
  askedThisLaunch = true;
  let late = false;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      late = true;
      resolve(null);
    }, POSITION_WAIT_MS);
    void (ask ? phonePosition() : positionIfAllowed()).then((place) => {
      clearTimeout(timer);
      reading = null;
      if (place) known = { place, at: Date.now() };
      resolve(place);
      if (place && late) changed();
    });
  });
}

/** Live cafés with a punch card, for the preview page's way to a real card's code. */
export async function liveCafes(): Promise<{ id: string; name: string }[]> {
  const db = client();
  if (!db) return [];
  return rows(await db.from('cafes').select('id, name').eq('has_card', true).order('name'));
}

/** The cafés themselves; `withReviews` puts their ratings and ranks on, `withChallenges` the challenges. */
const cafeReads = liveExplore({ client, position, changed });
const rankedReads = withReviews(cafeReads, { client, signedInUser });
const challenges = liveChallenges({ client, signedInUser, rows, city: rankedReads.explore });
const leaderboard = liveLeaderboard({ client, signedInUser });

async function livePass(cafeId: string): Promise<CheckInPass | null> {
  const db = client();
  const userId = db && (await signedInUser(db));
  if (!db || !userId) return null;
  if (!cafeId) {
    const device = await thisDevice(db, userId);
    const home = await savedFor<Home>('home');
    return (
      device &&
      checkInPassWith({
        cafe: null,
        card: null,
        customerName: home?.customer.firstName ?? null,
        codeFor: (window) => passPayload(device.id, device.secret, window),
      })
    );
  }
  const [place, device, user] = await Promise.all([
    cafeAndBrand(db, userId, cafeId),
    thisDevice(db, userId),
    db.from('users').select('display_name').eq('id', userId).maybeSingle(),
  ]);
  if (!place || !device) return null;
  return checkInPassOf({
    cafe: place.cafe,
    brand: place.brand,
    card: place.card,
    customerName: user.data?.display_name ?? null,
    codeFor: (window) => passPayload(device.id, device.secret, window),
  });
}

/** The person's card at a café's brand, with whether they hold one there at all. */
async function cardAtCafe(
  db: TypedSupabaseClient,
  userId: string,
  cafeId: string,
  also?: { names: boolean },
) {
  const held = await walletRows(db, userId, also);
  const brandId = held.cafes.find((cafe) => cafe.id === cafeId)?.brand_id;
  return brandId ? walletCardOf(brandId, held, dateNow()) : null;
}

async function liveRedeemPass(cafeId: string, rewardId: string): Promise<RedeemPass | null> {
  const db = client();
  const userId = db && (await signedInUser(db));
  if (!db || !userId || !UUID.test(cafeId)) return null;
  // The wallet's own reads: only a ready reward of this person at this brand is on the card.
  const [card, device] = await Promise.all([
    cardAtCafe(db, userId, cafeId),
    thisDevice(db, userId),
  ]);
  const reward = card?.rewards.find((r) => r.id === rewardId);
  if (!card || !reward || !device) return null;
  // The check-in pass's text: staff_redeem_reward verifies it the same way.
  return { card, reward, codeFor: (window) => passPayload(device.id, device.secret, window) };
}

/** The server's words for the digits of a reward (my_reward_digits). */
/** A reward that was redeemed or taken back, with when. */
async function rewardEnd(rewardId: string): Promise<RewardEnd | null> {
  const db = client();
  const userId = db && (await signedInUser(db));
  if (!db || !userId || !UUID.test(rewardId)) return null;
  const { data, error } = await db
    .from('rewards')
    .select('redeemed_at, voided_at')
    .eq('id', rewardId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (data?.redeemed_at) return { how: 'used', at: data.redeemed_at };
  return data?.voided_at ? { how: 'takenBack', at: data.voided_at } : null;
}

function rewardDigitsOf(data: unknown): RewardDigits | null {
  const {
    digits,
    good_for: goodFor,
    ask_again_in: askAgainIn,
  } = (data ?? {}) as Record<string, unknown>;
  return typeof digits === 'string' && typeof goodFor === 'number' && typeof askAgainIn === 'number'
    ? { digits, goodFor, askAgainIn }
    : null;
}

async function liveCardCheckIn(cafeId: string): Promise<Cafe | null> {
  const db = client();
  const userId = db && (await signedInUser(db));
  if (!db || !userId) return null;
  const [brand, place] = await Promise.all([cafeAndBrand(db, userId, cafeId), position()]);
  if (!brand) return null;
  const live = brand.cafes.filter((cafe) => cafe.status === 'live');
  return cardCheckInOf(
    live.sort((a, b) => a.name.localeCompare(b.name)),
    place,
  );
}

const chats = liveChats({
  client,
  configured,
  signedInUser,
  onTicket(eventId) {
    ticketSignal(eventId);
    // The event's page and Home say whether the person is in, too.
    changed();
  },
});

export const liveSource: DataSource = {
  ...emptySource,
  ...withChallenges(rankedReads, challenges.counting),
  async tellMissingCafe(name, area) {
    const db = client();
    if (!db) return { ok: false, reason: 'not_saved' };
    const { error } = await db.rpc('tell_missing_cafe', {
      p_name: name,
      ...(area?.trim() ? { p_area: area } : {}),
    });
    return error ? refusal(error) : { ok: true };
  },
  account: liveAccount({
    client,
    signedInUser,
    noticesChanged,
    hangoutsChanged: nowChanged,
    changed,
  }),
  roleLinks: liveRoleLinks({ client, changed }),
  communities: liveCommunities({ client, signedInUser, rows, position, changed }),
  door: liveDoor({ client, signedInUser, changed }),
  people: livePeople({ client, signedInUser, peopleChanged }),
  verification: liveVerification({ client, signedInUser, changed, verificationChanged }),
  friends: liveFriends({ client, signedInUser, peopleChanged, changed }),
  chats: {
    ...chats,
    // Somebody is in or out of a group, or it closed: the hangout it belongs to is another one now.
    listen: (onSignal) =>
      chats.listen((signal) => {
        if (signal.what === 'chat') hangoutsChanged();
        onSignal(signal);
      }),
  },
  hangouts: liveHangouts({ client, signedInUser, hangoutsChanged, nowChanged }),
  payments: livePayments({ client, signedInUser, changed }),
  cardAsks: liveCardAsks({ client, signedInUser, cardAsksChanged, cafesChanged }),
  checkIn: liveCheckIn({ client, signedInUser, checkInChanged, nowChanged, cafesChanged }),
  season: { ...leaderboard.season, ...challenges.season },

  ...liveReviews({ client, signedInUser, changed, cafePage: cafeReads.cafePage }),

  checkInPass: (cafeId) =>
    orKept(
      () => livePass(cafeId),
      () => keptPass(cafeId),
    ),

  watchCheckIns(cafeId, onScan) {
    let seen: Set<string> | null = null;
    // A chain's branches share one card, so a scan at any of them lands (D48).
    let shared: CafePlace | null = null;
    // Opened with no internet, the first answer comes later: a scan since then still lands.
    const openedAt = Date.now();
    const openedOffline = !isOnline();

    return every(async (stopped) => {
      const db = client();
      const userId = db && (await signedInUser(db));
      if (!db || !userId || (cafeId && !UUID.test(cafeId))) return;
      if (cafeId && !shared) {
        shared = await cafeAndBrand(db, userId, cafeId);
        if (!shared) return;
      }
      const device = await getStoredDevice();
      let query = db
        .from('visits')
        .select(VISIT_COLUMNS)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(10);
      if (shared) {
        query = query.in(
          'cafe_id',
          shared.cafes.map((c) => c.id),
        );
      }
      if (device?.userId === userId) query = query.eq('device_id', device.id);
      const latest = rows(await query);
      // The first answer is what was there before the code showed: nothing to land.
      if (!seen) {
        // Its clock may have been put right by this very answer, so the opening is counted back from now.
        const opened = timeNow() - (Date.now() - openedAt);
        const before = (v: VisitRow) => !openedOffline || Date.parse(v.created_at) < opened;
        seen = new Set(latest.filter(before).map((v) => v.id));
        if (seen.size === latest.length) return;
      }
      const fresh = latest.filter((v) => !seen!.has(v.id) && !v.undone_at).reverse();
      for (const v of latest) seen.add(v.id);
      if (fresh.length === 0) return;
      for (const v of fresh) {
        const cafe = shared?.cafes.find((c) => c.id === v.cafe_id);
        // The code with no café named lands at whichever scanned it.
        const place =
          shared && cafe
            ? { cafe, brand: shared.brand }
            : await cafeAndBrand(db, userId, v.cafe_id);
        if (!place) continue;
        const visit = await checkInVisit(db, userId, v, place);
        if (stopped()) return;
        onScan(visit);
      }
      changed();
    });
  },

  redeemPass: (cafeId, rewardId) =>
    orKept(
      () => liveRedeemPass(cafeId, rewardId),
      async () => {
        const [codeFor, card] = [
          await keptCode(),
          cardIn(await savedFor<Wallet>('wallet'), cafeId),
        ];
        const rewards = card?.rewards ?? [];
        const reward = rewards.find(
          (r) => r.id === rewardId && Date.parse(r.expiresAt) > timeNow(),
        );
        return codeFor && card && reward ? { card: { ...card, rewards }, reward, codeFor } : null;
      },
    ),

  async rewardDigits(rewardId) {
    const db = client();
    const userId = db && (await signedInUser(db));
    const device = userId && UUID.test(rewardId) ? await thisDevice(db, userId) : null;
    if (!db || !device) return null;
    const { data, error } = await db.rpc('my_reward_digits', {
      p_reward_id: rewardId,
      p_device_id: device.id,
    });
    if (error) throw error;
    return rewardDigitsOf(data);
  },

  rewardEnd,

  watchRedeem(_cafeId, rewardId) {
    let done = false;
    return every(async (stopped) => {
      // Taken back counts too: the counter would refuse the code that shows.
      if (done || !(await rewardEnd(rewardId)) || stopped()) return;
      done = true;
      // The card reads again without it, and the screen says what became of it.
      changed();
    });
  },

  async wallet() {
    const db = client();
    const userId = db && (await signedInUser(db));
    if (!db || !userId) return null;
    // The page of a card opens from this one's copy, with its history.
    return walletOf(await walletRows(db, userId, { names: true }), dateNow());
  },

  async home() {
    const db = client();
    const userId = db && (await signedInUser(db));
    if (!db || !userId) return null;
    // Every café with a punch card the person may read; the live ones are for the nearest.
    const allCafes = Promise.resolve(
      db.from('cafes').select(`${PLACED_CAFE_COLUMNS}, status`).eq('has_card', true).then(rows),
    );
    const [user, cards, cafes, place, board, mine, theirs] = await Promise.all([
      db.from('users').select('display_name').eq('id', userId).maybeSingle(),
      walletRows(db, userId),
      allCafes,
      position(),
      leaderboard.forOthers(db),
      challenges.forHome(db),
      homeAnswer(db),
    ]);
    if (user.error) throw user.error;
    const home = homeOf({
      displayName: user.data?.display_name ?? null,
      rows: cards,
      cafes: cafes.filter((cafe) => cafe.status === 'live'),
      position: place,
      now: dateNow(),
    });
    return {
      ...home,
      customer: { ...home.customer, area: theirs.area },
      event: theirs.event,
      newOnes: theirs.newOnes,
      season: homeSeasonOf(board, cards.visits),
      ...(mine ? homeChallengeOf(mine, cards.visits) : {}),
    };
  },

  // Without internet: the brand's first café. The code is the same at each.
  cardCheckIn: (cafeId) =>
    orKept(
      () => liveCardCheckIn(cafeId),
      async () => cardIn(await savedFor<Wallet>('wallet'), cafeId)?.brand.cafes[0] ?? null,
    ),

  async walletCard(cafeId) {
    const db = client();
    const userId = db && (await signedInUser(db));
    return db && userId && UUID.test(cafeId)
      ? cardAtCafe(db, userId, cafeId, { names: true })
      : null;
  },

  watch(topics, onChange) {
    // A phone whose clock is wrong has just heard the right time: what is on and what is over is asked again.
    const stopTime = topics.includes('clock') ? watchTimeMoved(onChange) : () => {};
    if (!topics.some((topic) => PERSONAL_TOPICS.includes(topic))) return stopTime;
    listeners.set(onChange, topics);
    // Back at the front: read again, unless the app was away for less than AWAY_MS.
    let leftAt = AppState.currentState === 'background' ? Date.now() : null;
    const front = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        leftAt ??= Date.now();
        return;
      }
      const away = leftAt === null ? 0 : Date.now() - leftAt;
      leftAt = null;
      // With no internet the read waits for it; just back online, it has already run.
      if (away >= AWAY_MS && isOnline() && !backJustNow(AWAY_MS)) onChange();
    });
    // As the app starts, the auth client says SIGNED_IN for the session it finds on the phone, and
    // INITIAL_SESSION after it. The first read waits for that session, so it needs no second one.
    let who: string | null | undefined;
    const auth = configured()?.auth.onAuthStateChange((event, session) => {
      const before = who;
      const now = session?.user.id ?? null;
      if (event === 'INITIAL_SESSION' || before !== undefined) who = now;
      const signedIn = event === 'SIGNED_IN' && before !== undefined && before !== now;
      // Read again after the callback returns: the auth client holds a lock while it runs.
      if (signedIn || event === 'SIGNED_OUT') setTimeout(onChange, 0);
    });
    return () => {
      stopTime();
      listeners.delete(onChange);
      front.remove();
      auth?.data.subscription.unsubscribe();
    };
  },

  saved: liveSaved,

  now: dateNow,
};
