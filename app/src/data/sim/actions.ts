// What the preview page's controls and the simulated sign-in do to the world (D63). Each changes
// the world through the store, so every screen reading the parts it changes reads again.
import { lahore, lahoreMoment } from '../../lib/lahore';
import { CITY_CAFES, STAFF } from '../invented';
import { worldNow } from './counter';
import type { Provider } from '../../lib/signInProblem';
import { cafeById } from './read';
import {
  accountFor,
  codeSentAt,
  sendCode,
  signInAs,
  signOut,
  verifyCode,
  type SendResult,
} from './rules/auth';
import { addCounterDevice, revokeCounterDevice } from './rules/counter';
import { doorNotices } from './rules/door';
import { dueNotices, sendMessage, signInCodeText } from './rules/inbox';
import { settled } from './rules/payments';
import { actOnWorld, currentWorld, loadWorld, updateWorld } from './store';
import { offsetForTimeOfDay, roundToWindows } from './time';
import type { InboxPart, Location, Services, SettingsPart, Side, SimPush, World } from './types';

/** Notices that fell due while the clock moved on: the reward that expires in 7 days. The hosts' are apart. */
function withDueNotices(world: World, inbox: InboxPart = world.inbox): InboxPart {
  return dueNotices(inbox, world.loyalty, worldNow(world));
}

/**
 * The pushes a person was sent before they were on this phone: never bannered now, unless the
 * counter phone sent them, which wait for this moment.
 */
function quietFor(inbox: InboxPart, userId: string): InboxPart {
  const stale = (p: SimPush) => p.userId === userId && !p.bannered && !p.waits;
  if (!inbox.pushes.some(stale)) return inbox;
  return {
    ...inbox,
    pushes: inbox.pushes.map((p) => (stale(p) ? { ...p, bannered: true } : p)),
  };
}

const withSide = (world: World, side: Side): SettingsPart =>
  world.settings.side === side ? world.settings : { ...world.settings, side };

/**
 * The test server or the simulated services. The test server has its own counter phone, so the
 * world's is put down.
 */
export async function setServices(services: Services): Promise<void> {
  await loadWorld();
  updateWorld((world) =>
    world.settings.services === services
      ? null
      : { settings: { ...world.settings, services, side: 'customer' } },
  );
}

/** Where the customer stands; turning location off keeps where it goes back to. */
export async function setLocation(location: Location): Promise<void> {
  await loadWorld();
  updateWorld((world) => ({
    place: { location, lastOn: location.kind === 'off' ? world.place.lastOn : location },
  }));
}

function moveClock(world: World, offsetMs: number): Partial<World> {
  const moved: World = { ...world, clock: { offsetMs } };
  const now = worldNow(moved);
  const noticed = { ...moved, inbox: withDueNotices(moved) };
  // Places at paid events whose time ran out meanwhile.
  const next = { ...noticed, ...settled(noticed, now) };
  const { clock, communities, payments } = next;
  return { clock, communities, payments, inbox: doorNotices(next, now) };
}

/** Puts the world's clock at a time of day, today: minutes after midnight. */
export async function setTimeOfDay(minutes: number): Promise<void> {
  await loadWorld();
  updateWorld((world) =>
    moveClock(world, offsetForTimeOfDay(Date.now(), world.clock.offsetMs, minutes)),
  );
}

/** Moves the world's clock on. */
export async function skipAhead(ms: number): Promise<void> {
  await loadWorld();
  updateWorld((world) => moveClock(world, world.clock.offsetMs + roundToWindows(ms)));
}

/**
 * Moves the world's clock to 10 am on the 1st of next month: the season ends, and its result
 * opens the next time the app is opened (11.6).
 */
export async function skipToNextMonth(): Promise<void> {
  await loadWorld();
  updateWorld((world) => {
    const now = worldNow(world);
    const { year, month } = lahore(now);
    const target = lahoreMoment(year, month + 1, 1, 10);
    return moveClock(world, world.clock.offsetMs + roundToWindows(target - now));
  });
}

export async function setCounter(change: Partial<SettingsPart['counter']>): Promise<void> {
  await loadWorld();
  updateWorld((world) => ({
    settings: { ...world.settings, counter: { ...world.settings.counter, ...change } },
  }));
}

/** Puts a customer on the phone, signed in, as if it were theirs. */
export async function playAsCustomer(userId: string): Promise<void> {
  await loadWorld();
  updateWorld((world) => ({
    auth: signInAs(world.auth, userId, worldNow(world)),
    inbox: quietFor(world.inbox, userId),
    settings: withSide(world, 'customer'),
  }));
}

/** The customer's phone with nobody signed in. */
export async function playSignedOut(): Promise<void> {
  await loadWorld();
  updateWorld((world) => ({
    auth: signOut(world.auth, worldNow(world)),
    settings: withSide(world, 'customer'),
  }));
}

/**
 * Picks up a café's counter phone: the one this phone was already, or a new one, set up as its
 * owner would have. A shift that is open there stays open, and the customer stays signed in.
 */
export async function playAsCounter(cafeId: string): Promise<void> {
  const cafeName = cafeById(cafeId)?.name;
  if (!cafeName) return;
  await loadWorld();
  updateWorld((world) => {
    const settings = withSide(world, 'counter');
    const { phone, devices } = world.counter;
    const live = devices.some((d) => d.id === phone?.deviceId && d.revokedAt === null);
    if (live && phone?.cafeId === cafeId) return { settings };
    const now = worldNow(world);
    // One phone is one café's counter: the café it was for loses it.
    const left =
      live && phone
        ? revokeCounterDevice(world.counter, 'caffe', phone.deviceId, now)
        : world.counter;
    const { counter, device } = addCounterDevice(left, cafeId, null, now);
    const config = { deviceId: device.id, secret: device.secret, cafeId, cafeName };
    return { settings, counter: { ...counter, phone: config } };
  });
}

/** The Commotion team turns the counter phone off from the admin: the phone finds out when it asks. */
export async function turnOffCounterAsCommotion(): Promise<void> {
  await loadWorld();
  updateWorld((world) => {
    const { phone } = world.counter;
    if (!phone) return null;
    const now = worldNow(world);
    return { counter: revokeCounterDevice(world.counter, 'caffe', phone.deviceId, now) };
  });
}

export type Shown = { kind: 'message' | 'push' | 'note'; id: string };

/** The banner has shown an item: it does not show again. */
export function markShown({ kind, id }: Shown): void {
  if (!currentWorld()) return;
  updateWorld((world) => {
    const { inbox } = world;
    const done = <T extends { id: string; bannered: boolean }>(items: T[]) =>
      items.map((item) => (item.id === id ? { ...item, bannered: true } : item));
    if (kind === 'message') return { inbox: { ...inbox, messages: done(inbox.messages) } };
    if (kind === 'push') return { inbox: { ...inbox, pushes: done(inbox.pushes) } };
    return { inbox: { ...inbox, counter: done(inbox.counter) } };
  });
}

// ---------------------------------------------------------------------------
// Sign-in, simulated: Google and Apple at once; a phone code comes as a WhatsApp message on the
// banner, while phone codes are on.
// ---------------------------------------------------------------------------

/** Continue with Google or Apple. `created`: a new account; `named`: it has a name already. */
export function simSignInWith(provider: Provider): Promise<{ named: boolean; created: boolean }> {
  return actOnWorld((world) => {
    const now = worldNow(world);
    const { auth, account, created } = accountFor(world.auth, provider, now);
    return {
      patch: { auth: signInAs(auth, account.id, now), inbox: quietFor(world.inbox, account.id) },
      result: { named: account.name !== null, created },
    };
  });
}

export function simSendCode(phone: string): Promise<SendResult> {
  return actOnWorld<SendResult>((world) => {
    const now = worldNow(world);
    const { auth, result } = sendCode(world.auth, phone, now);
    if (!result.ok) return { patch: null, result };
    const inbox = sendMessage(
      world.inbox,
      {
        channel: 'whatsapp',
        to: phone,
        text: signInCodeText(result.code),
        link: null,
        side: world.settings.side,
      },
      now,
    );
    return { patch: { auth, inbox }, result };
  });
}

/** When the last code went to a number, on the phone's clock, while it is too soon for another. */
export function simCodeSentAt(phone: string): number | null {
  const world = currentWorld();
  if (!world) return null;
  const at = codeSentAt(world.auth, phone, worldNow(world));
  return at === null ? null : at - world.clock.offsetMs;
}

type Verified = { ok: true } | { ok: false; reason: 'wrong' | 'tooMany' };

/** Signs in on the customer's phone. */
export function simVerifyCode(phone: string, code: string): Promise<Verified> {
  return actOnWorld<Verified>((world) => {
    const now = worldNow(world);
    const { auth, result } = verifyCode(world.auth, phone, code, now);
    if (!result.ok) return { patch: { auth }, result };
    const patch = {
      auth: signInAs(auth, result.userId, now),
      inbox: quietFor(world.inbox, result.userId),
    };
    return { patch, result: { ok: true as const } };
  });
}

/** Signs out of the customer's phone and revokes it, as the server does. */
export async function simSignOut(): Promise<void> {
  await loadWorld();
  updateWorld((world) => ({ auth: signOut(world.auth, worldNow(world)) }));
}

// ---------------------------------------------------------------------------
// The profile: the account's name and its two privacy switches, as users holds them.
// ---------------------------------------------------------------------------

export type SimProfile = {
  display_name: string | null;
  show_name: boolean;
  hidden_from_boards: boolean;
};

export async function simProfile(userId: string): Promise<SimProfile | null> {
  const world = await loadWorld();
  const account = world.auth.accounts.find((a) => a.id === userId);
  return account
    ? {
        display_name: account.name,
        show_name: account.showName,
        hidden_from_boards: account.hiddenFromBoards,
      }
    : null;
}

export async function simSaveProfile(
  userId: string,
  patch: Partial<SimProfile>,
): Promise<SimProfile | null> {
  await loadWorld();
  updateWorld((world) => ({
    auth: {
      ...world.auth,
      accounts: world.auth.accounts.map((a) =>
        a.id === userId
          ? {
              ...a,
              name: patch.display_name !== undefined ? patch.display_name : a.name,
              showName: patch.show_name ?? a.showName,
              hiddenFromBoards: patch.hidden_from_boards ?? a.hiddenFromBoards,
            }
          : a,
      ),
    },
  }));
  return simProfile(userId);
}

/** The cafés whose counter the preview page can be: the ones with staff of their own names. */
export const PLAYABLE_COUNTERS: { cafeId: string; cafeName: string }[] = CITY_CAFES.filter((cafe) =>
  STAFF.some((s) => s.cafeId === cafe.id && !s.id.endsWith('-barista')),
).map((cafe) => ({ cafeId: cafe.id, cafeName: cafe.name }));

/** A café's owner with an account of their own, who can turn its counter off. */
export const ownerAt = (world: World, cafeId: string): string | null =>
  STAFF.find(
    (s) =>
      s.cafeId === cafeId &&
      s.role === 'owner' &&
      world.auth.accounts.some((a) => a.id === s.userId),
  )?.name ?? null;

/** Whether the world's counter phone is still some café's counter. */
export const counterIsLive = (world: World): boolean =>
  world.counter.devices.some((d) => d.id === world.counter.phone?.deviceId && d.revokedAt === null);

/** The invented PINs at a café, owner first: "Hina Saleem 1111". */
export const pinsAt = (world: World, cafeId: string): string[] =>
  STAFF.filter((s) => s.cafeId === cafeId && world.counter.staff[s.id]?.removedAt === null)
    .sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner'))
    .map((s) => `${s.name} ${world.counter.staff[s.id]?.pin ?? 'has no PIN'}`);
