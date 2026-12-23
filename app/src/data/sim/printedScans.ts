// The printed cards to scan where there is no second phone and no printed card (D63): at the counter,
// the café's own cards and the ones it must turn away; on the customer's phone, the cards the counter
// switched on and one for every answer. What each needs to have happened is done through the same
// rules as for real. Dev and staging only.
import type { SimulatedCode } from '../../lib/counterSource';
import { drinkCount } from '../../lib/staffCards';
import { CITY_CAFES } from '../invented';
import type { SimulatedCard } from '../types';
import { shiftAt, undoAt, worldNow } from './counter';
import { beforeNext, type Meanwhile } from './meanwhile';
import {
  printedLink,
  staffCard,
  staffCards,
  staffSwitchOnCard,
  takeCard,
  withdrawPrinted,
} from './printedCards';
import { cardCodeOf } from '../../lib/printedCard';
import { isBrandStaff, brandOfCafe, type Shift } from './rules/loyalty';
import { actOnWorld, currentWorld } from './store';
import { DAY_MS } from './time';
import type { World } from './types';

const GROVE = 'grove-coffee';
/** Cards 1 and 2 of every café are left for the counter to play with. The others show the answers. */
const PLAYED = [1, 2];
const SHOWN = { on: 3, used: 4, over: 5, withdrawn: 6 } as const;
/** Someone with an account who plays no part in the boards' cards. */
const SOMEBODY_ELSE = 'hira';

const codeAt = (cafeId: string, number: number) => cardCodeOf(printedLink(cafeId, number))!;

type CardJson = { id: string; number: number; state: string; drinks: number | null };
const cardAt = (world: World, shift: Shift, number: number, now: number) =>
  staffCard(world, shift, codeAt(shift.cafeId, number), now).card as unknown as CardJson;

const merged = (world: World, patch: Partial<World> | null): World => ({ ...world, ...patch });

/** Switches a card on, unless something happened to it already. */
function on(world: World, shift: Shift, number: number, drinks: number, now: number): World {
  if (cardAt(world, shift, number, now).state === 'on') return world;
  const code = codeAt(shift.cafeId, number);
  return merged(world, staffSwitchOnCard(world, shift, code, drinks, now).patch);
}

function usedBy(world: World, shift: Shift, number: number, who: string, now: number): World {
  const ready = on(world, shift, number, 2, now);
  return merged(ready, takeCard(ready, who, codeAt(shift.cafeId, number), now).patch);
}

/** The card's text, once the world has what it needs. */
const read =
  (cafeId: string, number: number, set?: (world: World, shift: Shift, now: number) => World) =>
  () =>
    actOnWorld((world) => {
      const shift = shiftAt(cafeId);
      const after = set && shift ? set(world, shift, worldNow(world)) : world;
      const patch = after === world ? null : { loyalty: after.loyalty, inbox: after.inbox };
      return { patch, result: printedLink(cafeId, number) };
    });

const asUsed = (who: string) => (world: World, shift: Shift, now: number) =>
  usedBy(world, shift, SHOWN.used, who, now);
const asOver = (world: World, shift: Shift, now: number) =>
  on(world, shift, SHOWN.over, 2, now - 2 * DAY_MS);
const asWithdrawn = (world: World, shift: Shift) =>
  withdrawPrinted(world, codeAt(shift.cafeId, SHOWN.withdrawn));

/** The printed cards the counter's scanner can be handed, after the customers' codes. */
export function counterCards(cafeId: string): SimulatedCode[] {
  const world = currentWorld();
  const shift = shiftAt(cafeId);
  if (!world || !shift) return [];
  const now = worldNow(world);
  const elsewhere = CITY_CAFES.find((c) => !brandOfCafe(cafeId).cafeIds.includes(c.id))!;
  return [
    ...PLAYED.map((number): SimulatedCode => {
      const { state, drinks } = cardAt(world, shift, number, now);
      const how = state === 'on' && drinks ? `On for ${drinkCount(drinks)}` : `Now: ${state}`;
      return {
        label: `Printed card ${number}`,
        note: how,
        problem: false,
        read: read(cafeId, number),
      };
    }),
    {
      label: 'Printed card, used',
      note: 'A customer was here first',
      problem: true,
      read: read(cafeId, SHOWN.used, asUsed(SOMEBODY_ELSE)),
    },
    {
      label: 'Printed card, out of date',
      note: 'Switched on two days ago',
      problem: true,
      read: read(cafeId, SHOWN.over, asOver),
    },
    {
      label: 'Printed card, withdrawn',
      note: 'The team stopped its batch',
      problem: true,
      read: read(cafeId, SHOWN.withdrawn, asWithdrawn),
    },
    {
      label: "Printed card, another café's",
      note: `From ${elsewhere.name}`,
      problem: true,
      read: read(elsewhere.id, 1),
    },
    {
      label: 'Printed card, no connection',
      note: 'The next answer never comes. Try again works',
      problem: true,
      read: async () => {
        beforeNext('staff_card', 'offline');
        return printedLink(cafeId, 1);
      },
    },
  ];
}

/** Every printed card the customer's scanner can be handed: the ones that are on, then the answers. */
export function customerCards(): SimulatedCard[] {
  const world = currentWorld();
  if (!world) return [];
  const now = worldNow(world);
  const me = world.auth.session?.userId;
  const live = CITY_CAFES.flatMap((cafe): SimulatedCard[] => {
    const shift = shiftAt(cafe.id);
    if (!shift) return [];
    const cards = staffCards(world, shift, now).on as unknown as CardJson[];
    return cards
      .filter((card) => PLAYED.includes(card.number))
      .map((card) => ({
        label: `Card ${card.number} of ${cafe.name}`,
        note: `Switched on at the counter for ${drinkCount(card.drinks ?? 1)}`,
        read: read(cafe.id, card.number),
      }));
  });
  const lost = (happens: Meanwhile) => async () => {
    const link = await read(GROVE, SHOWN.on, (w, shift, at) => on(w, shift, SHOWN.on, 2, at))();
    beforeNext('use_card', happens);
    return link;
  };
  const mine = CITY_CAFES.find((cafe) => me && isBrandStaff(me, brandOfCafe(cafe.id)));
  return [
    ...live,
    {
      label: 'A card for 2 drinks',
      note: 'Grove Coffee, switched on just now',
      read: read(GROVE, SHOWN.on, (w, shift, at) => on(w, shift, SHOWN.on, 2, at)),
    },
    { label: 'Not switched on', note: 'Grove Coffee', read: read(GROVE, PLAYED[1]!) },
    {
      label: 'Used by somebody',
      note: 'Grove Coffee',
      read: read(GROVE, SHOWN.used, asUsed(SOMEBODY_ELSE)),
    },
    { label: 'Out of date', note: 'Grove Coffee', read: read(GROVE, SHOWN.over, asOver) },
    { label: 'Withdrawn', note: 'Grove Coffee', read: read(GROVE, SHOWN.withdrawn, asWithdrawn) },
    {
      label: 'A wrong code',
      note: 'The right kind of link, for no card there is',
      read: async () => `https://thecommotion.app/c/${'0'.repeat(32)}`,
    },
    { label: 'Not a printed card', note: 'A menu', read: async () => 'https://example.com/menu' },
    ...(mine
      ? [
          {
            label: 'Where you work',
            note: mine.name,
            read: read(mine.id, SHOWN.on, (w, shift, at) => on(w, shift, SHOWN.on, 2, at)),
          },
        ]
      : []),
    {
      label: 'No connection',
      note: 'The card never reaches the server. Try again works',
      read: lost('offline'),
    },
    {
      label: 'The answer is lost',
      note: 'The punches are added, and the phone does not hear it',
      read: lost('answerLost'),
    },
  ];
}

/** The boards: a card somebody used and took back, and too many wrong codes. */
export const usedAndUndone = (cafeId: string, who: string) =>
  read(cafeId, SHOWN.used, (world, shift, now) => {
    const used = usedBy(world, shift, SHOWN.used, who, now);
    const log = used.loyalty.printed?.[codeAt(cafeId, SHOWN.used)];
    return log?.visitId ? merged(used, undoAt(used, shift, log.visitId, now).patch) : used;
  })();

export const usedCard = (cafeId: string, who: string) => read(cafeId, SHOWN.used, asUsed(who))();

export const tooManyTries = (who: string) =>
  read(GROVE, SHOWN.on, (world, _shift, now) => {
    let after = world;
    for (let i = 0; i < 10; i += 1) {
      after = merged(after, takeCard(after, who, '0'.repeat(32), now).patch);
    }
    return after;
  })();
