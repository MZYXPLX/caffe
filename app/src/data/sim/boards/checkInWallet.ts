// Boards of pages 9 (Check in) and 10 (Wallet and rewards).
import { AYESHA, HINA, HIRA, MARGIN_NOTES_EVENT } from '../../invented';
import { playAsCustomer, setCounter, setLocation, setTimeOfDay } from '../actions';
import { counterScanPass, worldNow } from '../counter';
import { DAY_MS } from '../time';
import { currentWorld, loadWorld, updateWorld } from '../store';
import { board, checkedIn, friendsAt } from './atCafes';
import { GROVE, AT_GROVE, explore, minutes, none, type BoardRoute, type BoardSection } from './kit';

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
 * at `time`, going. Juniper closes at 10 pm. She has been before: her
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
            id: 'v-board-event',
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

/** A host scanned Ayesha's ticket at the door: Margin Notes gives its guests a double punch here. */
async function ticketScanned() {
  await loadWorld();
  updateWorld((world) => ({
    communities: {
      ...world.communities,
      attendance: [
        ...world.communities.attendance,
        {
          eventId: MARGIN_NOTES_EVENT,
          userId: AYESHA.id,
          how: 'scan' as const,
          setBy: 'p:zara',
          tryId: null,
          at: new Date(worldNow(world)).toISOString(),
        },
      ],
    },
  }));
}

/** Ayesha's Lantern reward, earned before the world began. */
function lanternReward(): string {
  return (
    currentWorld()?.loyalty.rewards.find((r) => r.brandId === 'lantern' && !r.redeemedAt)?.id ?? ''
  );
}

const FERNHOUSE = 'fernhouse';

/** Ayesha is at a café at 2:30 pm, checked in: friends would see her until 4:30 pm. */
async function hereAt(cafeId: string, share: boolean | null, friends = 0) {
  await setLocation({ kind: 'cafe', cafeId });
  await setTimeOfDay(minutes(14, 30));
  await friendsAt(cafeId, friends);
  await checkedIn(cafeId, share);
}

export const CHECK_IN_WALLET_SECTIONS: BoardSection[] = [
  {
    title: 'Check in',
    note: 'Fernhouse, which has no punch card, at 2:30 pm: Ayesha is there and has checked in. Nobody sees her before "Allow friends to see you\'re here". To see 9.11 for real, turn the connection off and tap Check in on 8.17.',
    boards: [
      board(
        '9.5 You just checked in',
        () => hereAt(FERNHOUSE, null),
        () => explore('selected', FERNHOUSE),
      ),
      board(
        '9.5 You just checked in, no friends yet',
        async () => {
          await hereAt(FERNHOUSE, null);
          updateWorld(({ friends }) => ({ friends: { ...friends, friendships: [] } }));
        },
        () => explore('selected', FERNHOUSE),
      ),
      board(
        '9.6 Friends can see you',
        () => hereAt(FERNHOUSE, true),
        () => explore('seen', FERNHOUSE),
      ),
      board(
        '9.7 The sheet opened again',
        () => hereAt(FERNHOUSE, true),
        () => explore('selected', FERNHOUSE),
      ),
      board(
        '9.8 You tapped Not now',
        () => hereAt(FERNHOUSE, false),
        () => explore('selected', FERNHOUSE),
      ),
      board(
        '9.9 A friend is there too',
        () => hereAt(GROVE, true, 1),
        () => explore('selected'),
      ),
      board(
        '9.9 Three friends are there too',
        () => hereAt(GROVE, true, 3),
        () => explore('selected'),
      ),
      board(
        '9.10 A little later, on the map',
        () => hereAt(FERNHOUSE, true),
        () => explore('default', FERNHOUSE),
      ),
      board(
        '9.10 On the map, not seen by friends',
        () => hereAt(FERNHOUSE, false),
        () => explore('default', FERNHOUSE),
      ),
      board(
        '9.11 No internet',
        async () => {
          await setLocation({ kind: 'cafe', cafeId: FERNHOUSE });
          await setTimeOfDay(minutes(14, 30));
        },
        () => explore('notIn', FERNHOUSE),
      ),
    ],
  },
  {
    title: 'Show my card',
    note: 'At Grove, where Ayesha holds a card at 4 of 6. The code renews every 30 seconds. In the 9.3 and 9.4 boards the barista scans the pass 2.5 seconds after it opens. To see 9.2 for real, open 9.1, lock the phone and unlock it after the code has changed.',
    boards: [
      board(
        '9.1 Show my card',
        () => setCounter({ scanDrinks: 0 }),
        () => checkIn(),
      ),
      board(
        '9.4 The card is full (2 drinks)',
        () => setCounter({ scanDrinks: 2 }),
        () => checkIn(),
      ),
      board(
        '9.3 Punch added, one drink',
        () => setCounter({ scanDrinks: 1 }),
        () => checkIn(),
      ),
      board(
        '9.4 The card is full, and a new one (3 drinks)',
        () => setCounter({ scanDrinks: 3 }),
        () => checkIn(),
      ),
      board(
        '9.4 The card is full, two rewards (9 drinks)',
        () => setCounter({ scanDrinks: 9 }),
        () => checkIn(),
      ),
      board(
        '9.2 Show my card, the code ran out',
        () => setCounter({ scanDrinks: 0 }),
        () => checkIn('expired'),
      ),
    ],
  },
  {
    title: 'At the counter during an event',
    note: 'Margin Notes at Juniper, 9 to 11 pm, with a double punch for guests whose ticket was scanned; Juniper closes at 10 pm. Ayesha is going and holds a Juniper card at 3 of 8. The barista scans the pass 2.5 seconds after it opens. After 10 pm the café shows closed and its page still offers Show my card.',
    boards: [
      board(
        '9.3 A double punch, one drink',
        async () => {
          await atTheRead();
          await ticketScanned();
          await setCounter({ scanDrinks: 1 });
        },
        () => checkIn(undefined, JUNIPER),
      ),
      board(
        '9.4 A double punch fills the card (5 drinks)',
        async () => {
          await atTheRead();
          await ticketScanned();
          await setCounter({ scanDrinks: 5 });
        },
        () => checkIn(undefined, JUNIPER),
      ),
      board(
        '9.3 No double punch, the ticket was not scanned',
        async () => {
          await atTheRead();
          await setCounter({ scanDrinks: 1 });
        },
        () => checkIn(undefined, JUNIPER),
      ),
      board(
        '12.6 Juniper closed, the event still on',
        async () => {
          await atTheRead(minutes(22, 15));
          await setCounter({ scanDrinks: 0 });
        },
        // Juniper's page: closed, and Show my card all the same (D73).
        () => ({ pathname: `/explore/cafe/${JUNIPER}`, tab: true }),
      ),
    ],
  },
  {
    title: 'Wallet and rewards',
    note: 'Ayesha holds four cards and is at Grove. Lantern is a chain of two cafés, so its reward works at either; that reward ends in 5 days. Ferrow was started at the counter, with nothing since. In the 10.5 boards nobody scans the code; with the counter redeeming, the barista redeems it after 2.5 seconds. For 18.4, open 10.1, then turn the connection off.',
    boards: [
      board('10.1 Wallet, all punch cards', none, () => wallet('/wallet')),
      board(
        '10.1 Wallet, location off',
        () => setLocation({ kind: 'off' }),
        () => wallet('/wallet'),
      ),
      board(
        '10.1 Wallet, no reward: the card closest to one',
        () => playAsCustomer(HIRA.id),
        () => wallet('/wallet'),
      ),
      board(
        '10.6 Wallet, a card just filled',
        () => scanAtGrove(2),
        () => wallet('/wallet'),
      ),
      board(
        '10.6 Wallet, two rewards from one order',
        () => scanAtGrove(9),
        () => wallet('/wallet'),
      ),
      board(
        '10.2 Wallet, no cards yet',
        () => playAsCustomer(HINA.id),
        () => wallet('/wallet'),
      ),
      board(
        '10.2 Wallet, no cards yet, location off',
        async () => {
          await playAsCustomer(HINA.id);
          await setLocation({ kind: 'off' });
        },
        () => wallet('/wallet'),
      ),
      // Route while they are on their way; at the café it is Show my card.
      board(
        '10.3 Card, Grove Coffee',
        () => setLocation({ kind: 'away' }),
        () => wallet('/wallet/grove-coffee'),
      ),
      board('10.3 Card, at Grove Coffee', none, () => wallet('/wallet/grove-coffee')),
      board('10.3 Card, a chain with a reward (Lantern)', none, () => wallet('/wallet/lantern')),
      board('10.3 Card, joined at the counter (Ferrow)', none, () => wallet('/wallet/ferrow')),
      board(
        '10.7 Card, just started again',
        () => scanAtGrove(2),
        () => wallet('/wallet/grove-coffee'),
      ),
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
      board(
        '10.4 Reward ready, the café closed',
        () => setTimeOfDay(minutes(23, 45)),
        () => wallet('/wallet/lantern/reward'),
      ),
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
