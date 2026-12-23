// Boards of pages 9 (Check in) and 10 (Wallet and rewards).
import { AYESHA, HINA, HIRA, MARGIN_NOTES } from '../../invented';
import { playAsCustomer, setCounter, setLocation, setTimeOfDay } from '../actions';
import { counterScanPass, worldNow } from '../counter';
import { DAY_MS } from '../time';
import { currentWorld, loadWorld, updateWorld } from '../store';
import { tooManyTries, usedAndUndone, usedCard, customerCards } from '../printedScans';
import { cardCodeOf, cardLinkPath } from '../../../lib/printedCard';
import {
  GROVE,
  AT_GROVE,
  fresh,
  board,
  minutes,
  none,
  type Board,
  type BoardRoute,
  type BoardSection,
} from './kit';

const checkIn = (preview?: string, cafe = GROVE): BoardRoute => ({
  pathname: '/check-in',
  params: { cafe, ...(preview ? { preview } : {}) },
});

const wallet = (pathname: string): BoardRoute => ({ pathname, tab: true });

/** Records a scan of Ayesha's pass at Grove, as the check-in boards' barista does. */
async function scanAtGrove(drinks: number): Promise<string | null> {
  await setLocation(AT_GROVE);
  const result = await counterScanPass(GROVE, drinks);
  const made = result?.rewards_created;
  const first = Array.isArray(made) ? (made[0] as { id?: string } | undefined) : undefined;
  return first?.id ?? null;
}

const JUNIPER = 'juniper';

/**
 * Margin Notes' October read is on at Juniper, 9 to 11 pm, with a double punch: Ayesha is there
 * at `time`, going. Juniper closes at 10 pm. As board 9.4 draws it, she has been before: her
 * Juniper card is at 3 of 8 from a visit two weeks ago.
 */
async function atTheRead(time = minutes(21, 12)) {
  await setLocation({ kind: 'cafe', cafeId: JUNIPER });
  await setTimeOfDay(time);
  await loadWorld();
  updateWorld((world) => {
    const { loyalty } = world;
    const at = new Date(worldNow(world) - 14 * DAY_MS).toISOString();
    return {
      loyalty: {
        ...loyalty,
        cards: [
          ...loyalty.cards,
          { userId: AYESHA.id, brandId: JUNIPER, punches: 3, joinedAt: at },
        ],
        visits: [
          ...loyalty.visits,
          {
            id: 'v-board-9-4',
            userId: AYESHA.id,
            cafeId: JUNIPER,
            brandId: JUNIPER,
            staffId: null,
            drinks: 3,
            method: 'pass' as const,
            deviceId: null,
            codeWindow: null,
            at,
            undoneAt: null,
            undoneStaffId: null,
            punchesNet: 3,
            rewardIds: [],
          },
        ],
      },
    };
  });
}

/** The simulated barista scans the pass with no drinks: being there is the visit. */
const scanNoDrinks = () => setCounter({ scanDrinks: 0, scanAtEvent: true });

/** Ayesha co-hosts Margin Notes, so its events pay her no event XP. */
async function cohostMarginNotes() {
  await loadWorld();
  updateWorld(({ communities }) => ({
    communities: {
      ...communities,
      roles: [
        ...communities.roles,
        { communityId: MARGIN_NOTES, userId: AYESHA.id, role: 'cohost' as const },
      ],
    },
  }));
}

/** A printed card opened from its link, once `text` has made what it needs. */
function printedBoard(label: string, text: () => Promise<string>, who?: string): Board {
  let link = '';
  return board(
    label,
    async () => {
      if (who) await playAsCustomer(who);
      link = await text();
    },
    () => ({ pathname: cardLinkPath(cardCodeOf(link) ?? ''), params: { at: fresh() } }),
  );
}

/** A card of the customer's simulated scan, by its name there. */
const cardFor = (label: string) => () =>
  customerCards()
    .find((card) => card.label === label)!
    .read();

/** Ayesha's Lantern reward, earned before the world began. */
function lanternReward(): string {
  return (
    currentWorld()?.loyalty.rewards.find((r) => r.brandId === 'lantern' && !r.redeemedAt)?.id ?? ''
  );
}

export const CHECK_IN_WALLET_SECTIONS: BoardSection[] = [
  {
    title: 'Check in',
    note: 'At Grove, where Ayesha holds a card at 4 of 6. The code renews every 30 seconds. In the 9.3 boards the barista scans the pass 2.5 seconds after it opens. To see 9.2 for real, open 9.1, lock the phone and unlock it after the code has changed.',
    boards: [
      board(
        '9.1 Check-in pass',
        () => setCounter({ scanDrinks: 0 }),
        () => checkIn(),
      ),
      board(
        '9.3 Success, the card fills (2 drinks)',
        () => setCounter({ scanDrinks: 2 }),
        () => checkIn(),
      ),
      board(
        '9.3 Success, one drink',
        () => setCounter({ scanDrinks: 1 }),
        () => checkIn(),
      ),
      board(
        '9.3 Success, a new card (3 drinks)',
        () => setCounter({ scanDrinks: 3 }),
        () => checkIn(),
      ),
      board(
        '9.2 Expired code',
        () => setCounter({ scanDrinks: 0 }),
        () => checkIn('expired'),
      ),
    ],
  },
  {
    title: 'Check in at an event',
    note: 'Margin Notes at Juniper, 9 to 11 pm, with a double punch; Juniper closes at 10 pm. Ayesha is going and holds a Juniper card at 3 of 8. The barista scans the pass 2.5 seconds after it opens. After 10 pm the café shows closed and its page still offers Check in while the event is on.',
    boards: [
      board(
        '9.4 At an event, one drink',
        async () => {
          await atTheRead();
          await setCounter({ scanDrinks: 1 });
        },
        () => checkIn(undefined, JUNIPER),
      ),
      board(
        '9.4 At an event, no drinks',
        async () => {
          await atTheRead();
          await scanNoDrinks();
        },
        () => checkIn(undefined, JUNIPER),
      ),
      board(
        '9.4 At an event, as its co-host',
        async () => {
          await atTheRead();
          await cohostMarginNotes();
          await setCounter({ scanDrinks: 1 });
        },
        () => checkIn(undefined, JUNIPER),
      ),
      board(
        '9.4 Juniper closed, the event still on',
        async () => {
          await atTheRead(minutes(22, 15));
          await setCounter({ scanDrinks: 0 });
        },
        // Juniper's page: closed, and Check in while the event is on (D73).
        () => ({ pathname: `/explore/cafe/${JUNIPER}`, tab: true }),
      ),
    ],
  },
  {
    title: 'Printed cards, the customer',
    note: 'Not on the design sheet. A printed card comes with a bill paid at the table: the staff switch it on, and one customer scans it. The first board opens the scanner; the others open the card itself, as its link does.',
    boards: [
      board('9.10 Scan a printed card', none, () => ({ pathname: '/scan-card' })),
      printedBoard('9.11 Printed card, 2 punches and a reward', cardFor('A card for 2 drinks')),
      printedBoard('9.12 Printed card, not switched on', cardFor('Not switched on')),
      printedBoard('9.12 Printed card, already used', cardFor('Used by somebody')),
      printedBoard('9.12 Printed card, out of date', cardFor('Out of date')),
      printedBoard('9.12 Printed card, withdrawn', cardFor('Withdrawn')),
      printedBoard('9.12 Printed card, taken back', () => usedAndUndone(GROVE, AYESHA.id)),
      printedBoard('9.12 Printed card, you work here', cardFor('Where you work'), HINA.id),
      printedBoard('9.12 Printed card, a wrong code', cardFor('A wrong code')),
      printedBoard('9.12 Printed card, too many tries', () => tooManyTries(AYESHA.id)),
      printedBoard('9.12 Printed card, no answer', cardFor('No connection')),
      printedBoard('9.12 Printed card, the answer is lost', cardFor('The answer is lost')),
      board(
        '9.13 A printed card in the history',
        () => usedCard(GROVE, AYESHA.id),
        () => wallet('/wallet/grove-coffee'),
      ),
    ],
  },
  {
    title: 'Wallet and rewards',
    note: 'Ayesha holds four cards. Lantern is a chain of two cafés, so its reward works at either; that reward expires in 5 days. Ferrow was started at the counter, with nothing since. In the 10.5 boards nobody scans the code; with the counter redeeming, the barista redeems it after 2.5 seconds.',
    boards: [
      board('10.1 Wallet, all punch cards', none, () => wallet('/wallet')),
      board(
        '10.2 Wallet, the first day',
        () => playAsCustomer(HIRA.id),
        () => wallet('/wallet'),
      ),
      board(
        '10.2 Wallet, no cards yet',
        () => playAsCustomer(HINA.id),
        () => wallet('/wallet'),
      ),
      board('10.3 Card, Grove Coffee', none, () => wallet('/wallet/grove-coffee')),
      board('10.3 Card, a chain with a reward (Lantern)', none, () => wallet('/wallet/lantern')),
      board('10.3 Card, joined at the counter (Ferrow)', none, () => wallet('/wallet/ferrow')),
      board(
        '10.4 Reward ready, card full today',
        () => scanAtGrove(2),
        () => wallet('/wallet/grove-coffee/reward'),
      ),
      board(
        '10.4 Reward kept, a new card (3 drinks)',
        () => scanAtGrove(3),
        () => wallet('/wallet/grove-coffee/reward'),
      ),
      board('10.4 Reward ready at a chain, expiring', none, () => wallet('/wallet/lantern/reward')),
      (() => {
        let reward: string | null = null;
        return board(
          '10.5 Redeem at Grove',
          async () => {
            reward = await scanAtGrove(2);
            await setCounter({ redeem: false });
          },
          () => ({ pathname: '/redeem', params: { cafe: GROVE, reward: reward ?? '' } }),
        );
      })(),
      board(
        '10.5 Redeem at a chain (Lantern)',
        () => setCounter({ redeem: false }),
        () => ({ pathname: '/redeem', params: { cafe: 'lantern', reward: lanternReward() } }),
      ),
    ],
  },
];
