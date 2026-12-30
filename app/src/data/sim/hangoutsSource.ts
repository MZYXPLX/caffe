// The hangouts in the simulated world, for the data source. The invented people ask and answer by
// themselves, so one can be played from start to end on one phone. Hira does not: she can be played on
// this phone, and her answers are for whoever plays her.
import { AYESHA, HIRA, MAHAM_PAGE, OMAR_PAGE, ZAIN_PAGE } from '../invented';
import type { HangoutAnswer, HangoutsSource } from '../types/hangouts';
import { tellChat } from './chatsSource';
import { worldNow } from './counter';
import {
  answerRequest,
  askHangout,
  cancelHangout,
  changeHangout,
  hangoutById,
  hangoutPageFor,
  leaveHangout,
  nearOf,
  removeGuest,
  reportHangout,
  requestsFor,
  startHangout,
  startNow,
  tabOf,
  tell,
  withdrawRequest,
  withHangout,
  type HangoutAct,
} from './rules/hangouts';
import { isOpen } from './rules/hangoutTie';
import { apart } from './rules/pages';
import { actOnWorld, currentWorld, loadWorld, updateWorld } from './store';
import type { World } from './types';

async function forMe<T>(read: (world: World, me: string, now: number) => T): Promise<T | null> {
  const world = await loadWorld();
  const me = world.auth.session?.userId;
  return me ? read(world, me, worldNow(world)) : null;
}

/** Runs a rule as the signed-in person, and tells the chat's line that somebody is in or out. */
const act = async <T>(
  id: string | null,
  rule: (world: World, me: string, now: number) => HangoutAct<T>,
): Promise<HangoutAnswer<T>> => {
  const result = await actOnWorld<HangoutAnswer<T>>((world) => {
    const me = world.auth.session?.userId;
    if (!me) return { patch: null, result: { ok: false, reason: 'signed_out' } };
    return rule(world, me, worldNow(world));
  });
  if (result.ok) tellChatOf(id);
  return result;
};
const tellChatOf = (id: string | null) => {
  const world = currentWorld();
  const chatId = world && id && hangoutById(world, id)?.chatId;
  if (chatId) tellChat(chatId);
};

// The other people.

export const ASKS_MS = 3500;
export const ANSWERS_MS = 6000;
const played = (id: string) => id === HIRA.id || id === AYESHA.id;

/** After a moment, when nothing about the hangout stands in the way any more. */
const later = (ms: number, id: string, then: (world: World, now: number) => void) =>
  setTimeout(() => {
    const world = currentWorld();
    const h = world && hangoutById(world, id);
    if (!world || !h || world.hangouts.quiet) return;
    if (isOpen(h, worldNow(world))) then(world, worldNow(world));
  }, ms);

/** Somebody asks to join the hangout this person started. */
function theyAsk(id: string, personId: string, ms: number) {
  later(ms, id, () =>
    updateWorld((world) => {
      const h = hangoutById(world, id)!;
      const known = [...h.guests, ...h.waiting, ...h.declined].includes(personId);
      if (known || h.guests.length >= h.people || apart(world, personId, h.by)) return null;
      const next = { ...h, waiting: [...h.waiting, personId] };
      return {
        hangouts: withHangout(world, next),
        inbox: tell(
          world.inbox,
          h,
          [h.by],
          {
            title: 'Someone asks to join your hangout',
            path: '/requests',
            from: personId,
            list: 'asks to join',
          },
          worldNow(world),
        ),
      };
    }),
  );
}

/** One after the other, men first where they can: a second try of the same start asks nobody twice. */
const theyAllAsk = (id: string, women: string[], men: string[]) =>
  [...men, ...women].forEach((personId, i) => theyAsk(id, personId, ASKS_MS * (i + 1)));

/** The starter of an invented hangout says yes. */
function theyAccept(id: string, me: string) {
  later(ANSWERS_MS, id, (world, now) => {
    const { by, now: isNow, guests } = hangoutById(world, id)!;
    if (played(by)) return;
    // Somebody they have a block with is in it: nobody is told, and no answer comes.
    if (isNow && guests.some((guest) => apart(world, me, guest))) return;
    const { patch, result } = answerRequest(world, by, id, me, true, now);
    if (!result.ok || !patch) return;
    updateWorld(() => patch);
    tellChatOf(id);
  });
}

export const simHangouts: HangoutsSource = {
  tab: () => forMe(tabOf),
  page: (id) => forMe((world, me, now) => hangoutPageFor(world, me, id, now)),
  requests: (id) => forMe((world, me, now) => requestsFor(world, me, id, now)),

  near: () => forMe(nearOf),

  async start(draft) {
    const made = await act(null, (world, me, now) => startHangout(world, me, draft, now));
    if (made.ok) theyAllAsk(made.data.id, [MAHAM_PAGE], draft.womenOnly ? [] : [OMAR_PAGE]);
    return made;
  },
  // Omar has one of his own on now, so somebody else asks.
  async startNow(start) {
    const made = await act(null, (world, me, now) => startNow(world, me, start, now));
    if (made.ok) theyAllAsk(made.data.id, [MAHAM_PAGE], start.womenOnly ? [] : [ZAIN_PAGE]);
    return made;
  },
  change: (id, changes) => act(id, (world, me, now) => changeHangout(world, me, id, changes, now)),
  cancel: (id) => act(id, (world, me, now) => cancelHangout(world, me, id, now)),

  async ask(id) {
    const asked = await act(id, (world, me, now) => askHangout(world, me, id, now));
    const me = currentWorld()?.auth.session?.userId;
    if (asked.ok && asked.data.mine === 'asked' && me) theyAccept(id, me);
    return asked;
  },
  withdraw: (id) => act(id, (world, me, now) => withdrawRequest(world, me, id, now)),
  leave: (id) => act(id, (world, me, now) => leaveHangout(world, me, id, now)),
  answer: (id, personId, accept) =>
    act(id, (world, me, now) => answerRequest(world, me, id, personId, accept, now)),
  remove: (id, personId) => act(id, (world, me, now) => removeGuest(world, me, id, personId, now)),

  report: (id, reason, note) =>
    act(null, (world, me) =>
      reportHangout(world, me, { hangoutId: id, personId: null, reason, note }),
    ),
  reportPerson: (id, personId, reason, note) =>
    act(null, (world, me) => reportHangout(world, me, { hangoutId: id, personId, reason, note })),
  /** Time has passed: one that was on may be over, and another began. */
  refresh: () => updateWorld(({ hangouts }) => ({ hangouts: { ...hangouts } })),
};
