// Boards of pages 9 (Check in) and 10 (Wallet and rewards).
import { HINA, HIRA } from '../../invented';
import { playAsCustomer, setCounter, setLocation } from '../actions';
import { counterScanPass } from '../counter';
import { currentWorld } from '../store';
import { GROVE, AT_GROVE, board, none, type BoardRoute, type BoardSection } from './kit';

const checkIn = (preview?: string): BoardRoute => ({
  pathname: '/check-in',
  params: { cafe: GROVE, ...(preview ? { preview } : {}) },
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
