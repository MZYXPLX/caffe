// The simulated world as the app's data source (D63). Reads load the world and answer from it;
// `watch` tells screens when the parts they read change, so they read again. Dev and staging only:
// src/data hands this out only outside production.
import { AppState } from 'react-native';

import { cardCheckInAt } from '../../lib/cafe';
import { normalise } from '../../lib/search';
import { brandOfCafe } from '../invented/people';
import { phoneLocationState, phonePosition, positionIfAllowed, turnOnLocation } from '../location';
import { withConnection } from './connection';
import type { DataSource, Topic } from '../source';
import type { Place } from '../types';
import {
  codeWasUsed,
  COUNTER_DELAY_MS,
  counterRedeem,
  counterScanPass,
  untilNextCode,
  worldNow,
} from './counter';
import {
  cafePageOf,
  checkInPassOf,
  checkInVisitOf,
  counterInviteOf,
  exploreOf,
  homeOf,
  placeOf,
  rankedOf,
  searchOf,
  walletCardAt,
  walletOf,
  type View,
} from './read';
import { simAccount } from './accountSource';
import { simCardAsks } from './cardAsksSource';
import { simCheckIn } from './checkInSource';
import { simRoleLinks } from './roleLinks';
import { simCommunities } from './communitySource';
import { simDoor } from './doorSource';
import { simOwner, withSavedLooks } from './ownerSource';
import { simChats } from './chatsSource';
import { simPayments } from './paymentSource';
import { simFriends } from './friendsSource';
import { simHangouts } from './hangoutsSource';
import { simPeople } from './peopleSource';
import { simReviews } from './reviewSource';
import { simSeason } from './seasonSource';
import { simVerification } from './verificationSource';
import { passPayload } from './rules/loyalty';
import { giveDigits } from './rules/rewardDigits';
import { actOnWorld, currentWorld, loadWorld, updateWorld, watchWorld } from './store';
import { WINDOW_MS } from './time';
import type { PartName, World } from './types';
import { cafeById } from './read/view';

/** The parts of the world each topic reads. */
const PARTS: Record<Topic, PartName[]> = {
  account: ['auth', 'person'],
  cards: ['loyalty'],
  location: ['place'],
  clock: ['clock'],
  // A café's saved look (14.8) is in the owner part: the map and lists read it again.
  events: ['catalogue', 'communities', 'owner', 'payments'],
  inbox: ['inbox'],
  notices: ['inbox', 'auth', 'person', 'hangouts'],
  reviews: ['reviews'],
  season: ['season'],
  people: ['pages', 'friends'],
  verification: ['verification'],
  hangouts: ['hangouts', 'friends'],
  cardAsks: ['person'],
  // A hangout that is on now is in a check-in, and shows friends where its starter is.
  checkIn: ['checkIns', 'hangouts'],
};

/** The last time the phone was asked where it is, and for which setting of the world. */
let asked: { place: World['place']; answer: Promise<Place | null> } | null = null;

/**
 * Where the customer stands. With "The phone's own" picked, the phone's prompt shows once, not at
 * every read: after that the phone answers only if it was allowed to.
 */
async function positionOf(world: World): Promise<Place | null> {
  const { place } = world;
  if (place.location.kind !== 'phone') return placeOf(place.location);
  if (asked?.place === place) {
    await asked.answer;
    return positionIfAllowed();
  }
  asked = { place, answer: phonePosition() };
  return asked.answer;
}

async function viewNow(): Promise<View> {
  const world = await loadWorld();
  return { world, now: worldNow(world), position: await positionOf(world) };
}

/** A pass that belongs to no phone, for a moment with nobody signed in. */
const NO_PASS = 'caffe1:00000000-0000-4000-8000-000000000000:000000';

/**
 * The pass's text for a code window on the phone's clock. The world's clock is the phone's moved
 * by whole windows, so the window is moved the same; the device is read at each call, so a pass
 * on screen always belongs to whoever is signed in.
 */
function passCodeFor(window: number): string {
  const world = currentWorld();
  const session = world?.auth.session;
  const device = session && world.auth.devices.find((d) => d.id === session.deviceId);
  if (!world || !device) return NO_PASS;
  return passPayload(device, window + Math.round(world.clock.offsetMs / WINDOW_MS));
}

/** After a delay, unless stopped first. */
function later(run: () => void, ms = COUNTER_DELAY_MS): () => void {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
}

const world: DataSource = withSavedLooks({
  counterInvite: async (id) => counterInviteOf(await loadWorld(), id),
  home: async () => homeOf(await viewNow()),
  explore: async () => exploreOf(await viewNow()),
  rankedCafes: async (scope) => rankedOf(await viewNow(), scope),
  searchCafes: async (query) => searchOf(await viewNow(), query),
  // Nobody reads it here, so nothing is kept.
  async tellMissingCafe(name, area) {
    const { auth } = await loadWorld();
    if (!auth.session) return { ok: false, reason: 'signed_out' };
    if (!normalise(name) || name.trim().length > 80) return { ok: false, reason: 'name' };
    if ((area ?? '').trim().length > 60) return { ok: false, reason: 'area' };
    return { ok: true };
  },
  cafePage: async (id) => cafePageOf(await viewNow(), id),
  async cardCheckIn(cafeId) {
    const view = await viewNow();
    const cafes = walletCardAt(view, cafeId)?.brand.cafes ?? [];
    const placed = cafes.map((cafe) => ({ cafe, place: cafeById(cafe.id) ?? null }));
    return cardCheckInAt(placed, view.position)?.cafe ?? null;
  },
  async checkInPass(cafeId) {
    if (cafeId) return checkInPassOf(await viewNow(), cafeId, passCodeFor);
    // The code with no café named.
    const any = checkInPassOf(await viewNow(), 'grove-coffee', passCodeFor);
    return any && { ...any, cafe: null, card: null };
  },

  watchCheckIns(cafeId, onScan) {
    // The code with no café named works everywhere, so whoever scans it, it lands. In this world the
    // phone is at Grove Coffee, and so is the barista.
    const scansAt = cafeId || 'grove-coffee';
    let stopped = false;
    let stopWatch = () => {};
    let stopScan = () => {};
    void loadWorld().then((world) => {
      if (stopped) return;
      const seen = new Set(world.loyalty.visits.map((v) => v.id));
      stopWatch = watchWorld(['loyalty'], () => {
        const now = currentWorld();
        const deviceId = now?.auth.session?.deviceId;
        if (!now || !deviceId) return;
        // A chain's branches share one card, so a scan at any of them lands (D48).
        const brandId = brandOfCafe(cafeId)?.id;
        const fresh = now.loyalty.visits.find(
          (v) => !seen.has(v.id) && (!cafeId || v.brandId === brandId) && v.deviceId === deviceId,
        );
        for (const v of now.loyalty.visits) seen.add(v.id);
        const visit = fresh && checkInVisitOf(now, fresh, worldNow(now));
        if (visit) onScan(visit);
      });
      // The simulated barista scans, unless the preview page says nobody does (canvas 7a) or the
      // owner is at the counter themselves. A code that was used already adds nothing, so they
      // wait for the next one while the pass shows.
      const scan = async () => {
        const settings = currentWorld()?.settings;
        const drinks = settings?.counter.scanDrinks ?? 0;
        const atEvent = drinks <= 0 && settings?.counter.scanAtEvent === true;
        if ((drinks <= 0 && !atEvent) || settings?.side !== 'customer') return;
        const result = await counterScanPass(scansAt, drinks);
        const now = currentWorld();
        if (stopped || !now || !result || !codeWasUsed(result)) return;
        stopScan = later(() => void scan(), untilNextCode(worldNow(now)));
      };
      stopScan = later(() => void scan());
    });
    return () => {
      stopped = true;
      stopWatch();
      stopScan();
    };
  },

  wallet: async () => walletOf(await viewNow()),
  walletCard: async (cafeId) => walletCardAt(await viewNow(), cafeId),
  redeemPass: async (cafeId, rewardId) => {
    const card = walletCardAt(await viewNow(), cafeId);
    const reward = card?.rewards.find((r) => r.id === rewardId);
    return card && reward ? { card, reward, codeFor: passCodeFor } : null;
  },
  rewardDigits: (rewardId) =>
    actOnWorld((world) => {
      const { session } = world.auth;
      return session
        ? giveDigits(world, session, rewardId, worldNow(world))
        : { patch: null, result: null };
    }),

  rewardEnd: async (rewardId) => {
    const { auth, loyalty } = await loadWorld();
    const reward = loyalty.rewards.find(
      (r) => r.id === rewardId && r.userId === auth.session?.userId,
    );
    const at = reward?.redeemedAt ?? reward?.voidedAt;
    return at ? { how: reward?.redeemedAt ? 'used' : 'takenBack', at } : null;
  },

  watchRedeem(cafeId, rewardId) {
    return later(() => {
      const settings = currentWorld()?.settings;
      if (settings?.counter.redeem && settings.side === 'customer') {
        void counterRedeem(cafeId, rewardId);
      }
    });
  },

  watch(topics, onChange) {
    const stop = watchWorld(
      topics.flatMap((topic) => PARTS[topic]),
      onChange,
    );
    if (!topics.includes('location')) return stop;
    // Back from the phone's settings, or from a walk: the phone may have a new answer.
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active' && currentWorld()?.place.location.kind === 'phone') onChange();
    });
    return () => {
      stop();
      front.remove();
    };
  },

  async locationState() {
    const { location } = (await loadWorld()).place;
    return location.kind === 'phone' ? phoneLocationState() : 'allowed';
  },

  async turnOnLocation() {
    const { location } = (await loadWorld()).place;
    if (location.kind === 'off') {
      updateWorld(({ place }) => ({ place: { ...place, location: place.lastOn } }));
    } else if (location.kind === 'phone') {
      const answer = Promise.resolve(await turnOnLocation());
      updateWorld((world) => {
        const place = { ...world.place };
        asked = { place, answer };
        return { place };
      });
    }
  },

  reviews: simReviews,
  communities: simCommunities,
  door: simDoor,
  season: simSeason,
  owner: simOwner,
  account: simAccount,
  roleLinks: simRoleLinks,
  people: simPeople,
  verification: simVerification,
  friends: simFriends,
  chats: simChats,
  hangouts: simHangouts,
  payments: simPayments,
  cardAsks: simCardAsks,
  checkIn: simCheckIn,

  now: () => {
    const world = currentWorld();
    return new Date(world ? worldNow(world) : Date.now());
  },
});

export const simSource: DataSource = withConnection(world);
