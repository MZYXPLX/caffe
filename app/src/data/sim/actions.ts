// What the preview page's controls and the simulated sign-in do to the world (D63). Each changes
// the world through the store, so every screen reading the parts it changes reads again.
import { STAFF } from '../invented';
import { worldNow } from './counter';
import { cafeById } from './read';
import { sendCode, signInAs, signOut, verifyCode, codeSentAt, type SendResult } from './rules/auth';
import { dueNotices, sendMessage, signInCodeText } from './rules/inbox';
import { actOnWorld, currentWorld, loadWorld, updateWorld } from './store';
import { offsetForTimeOfDay, roundToWindows } from './time';
import type { InboxPart, Location, Services, SettingsPart, World } from './types';

/** Notices that fell due while the clock moved on: the reward that expires in 7 days. */
function withDueNotices(world: World, inbox: InboxPart = world.inbox): InboxPart {
  return dueNotices(inbox, world.loyalty, worldNow(world));
}

/** The pushes a person was sent before they were on this phone: never bannered now. */
function quietFor(inbox: InboxPart, userId: string): InboxPart {
  if (!inbox.pushes.some((p) => p.userId === userId && !p.bannered)) return inbox;
  return {
    ...inbox,
    pushes: inbox.pushes.map((p) =>
      p.userId === userId && !p.bannered ? { ...p, bannered: true } : p,
    ),
  };
}

export async function setServices(services: Services): Promise<void> {
  await loadWorld();
  updateWorld((world) =>
    world.settings.services === services ? null : { settings: { ...world.settings, services } },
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
  return { clock: moved.clock, inbox: withDueNotices(moved) };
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
    settings: { ...world.settings, playAs: { side: 'customer' } },
  }));
}

/** Puts a staff member at their café's counter: the simulated scans there are theirs. */
export async function playAsStaff(staffId: string): Promise<void> {
  if (!STAFF.some((s) => s.id === staffId)) return;
  await loadWorld();
  updateWorld((world) => ({
    settings: { ...world.settings, playAs: { side: 'staff', staffId } },
  }));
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
// Sign-in, simulated: the code comes as a WhatsApp message on the banner.
// ---------------------------------------------------------------------------

export function simSendCode(phone: string): Promise<SendResult> {
  return actOnWorld<SendResult>((world) => {
    const now = worldNow(world);
    const { auth, result } = sendCode(world.auth, phone, now);
    if (!result.ok) return { patch: null, result };
    const inbox = sendMessage(
      world.inbox,
      { channel: 'whatsapp', to: phone, text: signInCodeText(result.code), link: null },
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

export function simVerifyCode(phone: string, code: string): Promise<Verified> {
  return actOnWorld<Verified>((world) => {
    const { auth, result } = verifyCode(world.auth, phone, code, worldNow(world));
    if (!result.ok) return { patch: { auth }, result };
    return {
      patch: {
        auth,
        inbox: quietFor(world.inbox, result.userId),
        settings: { ...world.settings, playAs: { side: 'customer' } },
      },
      result: { ok: true as const },
    };
  });
}

/** Signs out and revokes this phone, as the server does. */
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

/** The named staff the preview page can play: "Bilal, barista at Grove". */
export const PLAYABLE_STAFF: { id: string; cafeId: string; label: string }[] = STAFF.filter(
  (s) => !s.id.endsWith('-barista'),
).map((s) => ({
  id: s.id,
  cafeId: s.cafeId,
  label: `${s.name}, ${s.role} at ${cafeById(s.cafeId)?.shortName ?? s.cafeId}`,
}));
