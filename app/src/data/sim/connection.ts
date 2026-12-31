// The preview page's Connection switch: the simulated world as the app sees it with no internet, or
// with the server down. The world itself goes on. What needs the server fails, as it would on real
// data; what the phone does alone (the code, the clock, location) does not.
import {
  isOnline,
  NoInternet,
  onBackOnline,
  setWorldConnection,
  watchConnection,
} from '../../lib/connection';
import type { CounterSource } from '../../lib/counterSource';
import { setOldestVersion } from '../../lib/updateNeeded';
import { realDataOn } from '../realData';
import type { DataSource } from '../source';
import { worldNow } from './counter';
import { currentWorld, loadWorld, updateWorld, watchWorld, worldAllowed } from './store';
import type { Connection, World } from './types';

const connectionOf = (world: World | null): Connection => world?.settings.connection ?? 'online';
const down = () => ['offline', 'nothingSaved', 'down'].includes(connectionOf(currentWorld()));
/** Long enough on a slow connection to look at what shows meanwhile. */
export const SLOW_ANSWER_MS = 3000;
const answerWait = async () => {
  if (!connectionOf(currentWorld()).startsWith('slow')) return;
  await new Promise((resolve) => setTimeout(resolve, SLOW_ANSWER_MS));
};

/** For what is read beside the source: it waits on a first open only. */
export const simFirstAnswer = async () => {
  if (connectionOf(await loadWorld()) === 'slowFirst') await answerWait();
};

/** Tells the app's one connection hook what the world says. */
function sync() {
  if (!worldAllowed() || realDataOn()) return;
  const connection = connectionOf(currentWorld());
  setWorldConnection(connection !== 'offline' && connection !== 'nothingSaved');
  setOldestVersion(currentWorld()?.settings.oldVersion ? '999.0.0' : null);
}

export async function setConnection(connection: Connection): Promise<void> {
  await loadWorld();
  updateWorld((world) => ({
    settings: { ...world.settings, connection, connectionAt: worldNow(world) },
  }));
  sync();
}

/** This version is too old for the server (18.10), or is not. */
export async function setOldVersion(oldVersion: boolean): Promise<void> {
  await loadWorld();
  updateWorld((world) => ({ settings: { ...world.settings, oldVersion } }));
  sync();
}

type Group = Record<string, unknown>;
/** Every read and change of a group fails while the server cannot be reached; `slow`: it waits as well. */
function switched<T extends object>(group: T, alone: readonly string[] = [], slow = true): T {
  const out: Group = {};
  for (const [name, value] of Object.entries(group as Group)) {
    out[name] =
      typeof value === 'function' && !alone.includes(name)
        ? async (...args: unknown[]) => {
            await loadWorld();
            if (down()) throw new NoInternet();
            if (slow) await answerWait();
            return (value as (...a: unknown[]) => unknown)(...args);
          }
        : value;
  }
  return out as T;
}

const PHONE_ALONE = [
  'checkInPass',
  'redeemPass',
  'cardCheckIn',
  'watchCheckIns',
  'watchRedeem',
  'watch',
  'turnOnLocation',
  'locationState',
  'now',
  'simulatedCards',
];

/** A barista's scan reaches the phone only once it is back online. */
function onceOnline(begin: () => () => void): () => void {
  if (isOnline()) return begin();
  let stop = () => {};
  const wait = onBackOnline(() => {
    wait();
    stop = begin();
  });
  return () => {
    wait();
    stop();
  };
}

/** The code of a reward may be up as the internet goes: a scan is heard while there is one, and as it is back. */
function whileOnline(begin: () => () => void): () => void {
  let stop = () => {};
  const turn = () => {
    stop();
    stop = isOnline() ? begin() : () => {};
  };
  turn();
  const end = watchConnection(turn);
  return () => {
    end();
    stop();
  };
}

export function withConnection(world: DataSource): DataSource {
  watchWorld(['settings'], sync);
  /** What a phone that had opened the app before has kept: what it showed as the internet went. */
  const kept: Record<string, () => Promise<unknown>> = {
    home: () => world.home(),
    wallet: () => world.wallet(),
    explore: () => world.explore(),
    communities: () => world.communities.tab(),
    mostVisited: () => world.door.mostVisited(),
    people: () => world.season.people(),
    challenges: () => world.season.challenges(),
    ownPage: () => world.people.own(),
    myPage: () => world.people.myPage(),
    punchShares: () => world.friends.history(),
    hangouts: () => world.hangouts.tab(),
    cardAsks: () => world.cardAsks.mine(),
  };
  /** The code needs nobody, once the phone has its secret: only the very first one is waited for. */
  const firstCode = simFirstAnswer;
  return {
    ...switched(world, PHONE_ALONE),
    checkInPass: (cafeId) => firstCode().then(() => world.checkInPass(cafeId)),
    redeemPass: (cafeId, rewardId) => firstCode().then(() => world.redeemPass(cafeId, rewardId)),
    communities: switched(world.communities),
    door: switched(world.door, ['me', 'watchTicket', 'simulatedCodes']),
    season: switched(world.season),
    reviews: switched(world.reviews),
    owner: switched(world.owner),
    account: switched(world.account),
    roleLinks: switched(world.roleLinks),
    people: switched(world.people),
    verification: switched(world.verification, ['refresh', 'camera']),
    friends: switched(world.friends),
    cardAsks: switched(world.cardAsks),
    chats: switched(world.chats, ['listen', 'photoFile', 'personPicture']),
    hangouts: switched(world.hangouts, ['refresh']),
    checkIn: switched(world.checkIn, [], false),
    payments: switched(world.payments),
    watch(topics, onChange) {
      // A world left offline is still offline when the app starts again.
      void loadWorld()
        .then(sync)
        .catch(() => {});
      const stops = [world.watch(topics, onChange), watchWorld(['settings'], sync)];
      return () => stops.forEach((stop) => stop());
    },
    watchCheckIns: (cafeId, onScan) => onceOnline(() => world.watchCheckIns(cafeId, onScan)),
    watchRedeem: (cafeId, rewardId) => whileOnline(() => world.watchRedeem(cafeId, rewardId)),
    saved: {
      ticket: async () => null,
      async read(key) {
        const now = await loadWorld();
        const connection = connectionOf(now);
        if (connection !== 'offline' && connection !== 'slow') return null;
        const [name, id] = key.split(':');
        const data = await (name === 'card'
          ? world.walletCard(id!)
          : name === 'cafe'
            ? world.cafePage(id!)
            : name === 'community'
              ? world.communities.community(id!)
              : kept[name!]?.());
        return data ? { data, at: now.settings.connectionAt ?? worldNow(now) } : null;
      },
      write: async () => {},
    },
  };
}

/** The counter phone: no answer at all, as a dropped connection gives. */
export function counterWithConnection(source: CounterSource): CounterSource {
  const NO_ANSWER = { data: null, error: { code: '' } };
  return {
    ...source,
    rpc: (async (name, args) => {
      if (down()) return NO_ANSWER;
      // The read that a page waits for; the other calls are a barista at work.
      if (name === 'counter_staff') await answerWait();
      return source.rpc(name, args);
    }) as CounterSource['rpc'],
    addCustomer: async (request) => (down() ? NO_ANSWER : source.addCustomer(request)),
  };
}
