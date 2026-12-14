// Wallet's invented punch cards and rewards (canvas 8a to 8d). Ayesha holds the four cards the
// boards draw: Lantern, a chain of two cafés, with a reward that expires in 5 days; Grove Coffee
// at 4 of 6, its history as board 8b lists it; Oakline at 3 of 10; and Ferrow, started at the
// counter with nothing since. Hira, on her first day, holds only the Grove card the counter
// started. Every card is built by replaying its visits, so the punches and rewards add up, and
// the dates follow the phone's clock, like Home's. Every café, barista and number is invented.
import { inventedCode } from './checkIn';
import { ferrow, groveCoffee, lantern, lanternModelTown, oakline } from './cafes';
import { inventedExplore } from './explore';
import { punchCard, readyRewards, type Visit } from '../../lib/wallet';
import type { Brand, Cafe, RedeemPass, Wallet, WalletCard, WalletScenario } from '../types';

const brand = (id: string, name: string, shortName: string, cafes: Cafe[]): Brand => ({
  id,
  name,
  shortName,
  cafes,
});

const GROVE = brand('grove', 'Grove Coffee', 'Grove', [groveCoffee]);
const LANTERN = brand('lantern', 'Lantern', 'Lantern', [lantern, lanternModelTown]);
const OAKLINE = brand('oakline', 'Oakline', 'Oakline', [oakline]);
const FERROW = brand('ferrow', 'Ferrow', 'Ferrow', [ferrow]);

/** A moment so many calendar days before `now`, at a time of day. */
function ago(now: Date, days: number, hour: number, minute = 0): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hour, minute);
}

/** The brand's nearest café on the Explore map, with the invented customer's walk to it. */
function nearest(of: Brand): Pick<WalletCard, 'walkMinutes' | 'place'> {
  const near = of.cafes[0];
  const onMap = inventedExplore('default').cafes.find((c) => c.id === near?.id);
  return {
    walkMinutes: onMap?.walkMinutes ?? null,
    place: onMap ? { lat: onMap.lat, lon: onMap.lon } : null,
  };
}

type Terms = { slots: number; item: string; note?: string };

/** A card started by its first visit, at the counter, with every later visit put on it. */
function replay(of: Brand, terms: Terms, visits: Omit<Visit, 'id'>[]): WalletCard {
  const [first, ...later] = visits;
  if (!first) throw new Error(`${of.name}: a card starts with a visit`);
  const start: WalletCard = {
    brand: of,
    slots: terms.slots,
    punches: 0,
    rewardText: `${terms.slots} punches = ${terms.item}`,
    rewardItem: terms.item,
    rewardNote: terms.note ?? null,
    joinedAt: first.at.toISOString(),
    rewards: [],
    history: [],
    ...nearest(of),
  };
  return [{ ...first, joined: true }, ...later].reduce(
    (card, visit, i) => punchCard(card, { ...visit, id: `${of.id}-${i + 1}` }),
    start,
  );
}

const STANDARD = '1 standard drink';
const GROVE_TERMS: Terms = {
  slots: 6,
  item: STANDARD,
  // The canvas's own words (board 8c).
  note: "A standard drink is any regular hot or iced drink on Grove's menu. Extras like a large size or syrup cost more.",
};

/** Ayesha's Grove card at 4 of 6, as board 8b lists it: since 3 Sep when it is 15 Dec. */
function groveCard(now: Date): WalletCard {
  return replay(GROVE, GROVE_TERMS, [
    { at: ago(now, 103, 16, 30), drinks: 1, by: null, cafe: groveCoffee },
    { at: ago(now, 64, 8, 5), drinks: 2, by: 'Hamza', cafe: groveCoffee },
    { at: ago(now, 52, 8, 40), drinks: 1, by: 'Bilal', cafe: groveCoffee },
  ]);
}

/**
 * Lantern, a chain: its card filled across both cafés 85 days ago, so the reward expires in 5
 * days. "1 free drink" is Lantern's own wording, as Home shows it.
 */
function lanternCard(now: Date): WalletCard {
  return replay(LANTERN, { slots: 8, item: '1 free drink' }, [
    { at: ago(now, 150, 17, 20), drinks: 1, by: null, cafe: lanternModelTown },
    { at: ago(now, 130, 9, 10), drinks: 3, by: 'Sana', cafe: lantern },
    { at: ago(now, 110, 18, 45), drinks: 2, by: 'Usman', cafe: lanternModelTown },
    { at: ago(now, 85, 18, 10), drinks: 2, by: 'Sana', cafe: lantern },
  ]);
}

function oaklineCard(now: Date): WalletCard {
  return replay(OAKLINE, { slots: 10, item: STANDARD }, [
    { at: ago(now, 40, 12, 15), drinks: 2, by: null, cafe: oakline },
    { at: ago(now, 9, 15, 40), drinks: 1, by: 'Zoya', cafe: oakline },
  ]);
}

/** Started at the counter six days ago, with nothing since. */
function ferrowCard(now: Date): WalletCard {
  return replay(FERROW, { slots: 6, item: STANDARD }, [
    { at: ago(now, 6, 11, 20), drinks: 1, by: null, cafe: ferrow },
  ]);
}

/** The check-in boards' scan at Grove (7b): Bilal records two drinks, or three. */
function afterScan(card: WalletCard, drinks: number, now: Date): WalletCard {
  return punchCard(card, { id: 'grove-scan', at: now, drinks, by: 'Bilal', cafe: groveCoffee });
}

function cards(scenario: WalletScenario, now: Date): WalletCard[] {
  if (scenario === 'firstDay') {
    // Hira's card, started at the counter a moment ago (canvas 1d and 2b).
    return [replay(GROVE, GROVE_TERMS, [{ at: now, drinks: 1, by: null, cafe: groveCoffee }])];
  }
  const grove = groveCard(now);
  const shown =
    scenario === 'filled'
      ? afterScan(grove, 2, now)
      : scenario === 'filledAndNew'
        ? afterScan(grove, 3, now)
        : grove;
  // Stored as the server might send them, in no particular order: the screen sorts them.
  return [ferrowCard(now), shown, lanternCard(now), oaklineCard(now)].map((card) => ({
    ...card,
    rewards: readyRewards(card.rewards, now),
  }));
}

export function inventedWallet(scenario: WalletScenario, now: Date): Wallet {
  return { cards: cards(scenario, now) };
}

/** The card of the brand a café belongs to; null if the customer holds none there. */
export function inventedWalletCard(
  cafeId: string,
  scenario: WalletScenario,
  now: Date,
): WalletCard | null {
  return (
    cards(scenario, now).find((card) => card.brand.cafes.some((cafe) => cafe.id === cafeId)) ?? null
  );
}

/** Four digits that change with each window, keeping leading zeros. */
function inventedReadOut(window: number): string {
  return String(Math.abs((window * 6271 + 4821) % 10_000)).padStart(4, '0');
}

/**
 * The redeem code for one reward. Invented like the check-in pass: the barista's redeem in M3
 * reads the customer's pass and is given the reward, so the QR is the pass's code here too.
 */
export function inventedRedeemPass(
  cafeId: string,
  rewardId: string,
  scenario: WalletScenario,
  now: Date,
): RedeemPass | null {
  const card = inventedWalletCard(cafeId, scenario, now);
  const reward = card?.rewards.find((r) => r.id === rewardId);
  if (!card || !reward) return null;
  return { card, reward, codeFor: inventedCode, readOutFor: inventedReadOut };
}
