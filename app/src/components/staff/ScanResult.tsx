// What the barista sees after a scan (canvas 13, and 23 when a reward cannot be used): who it is,
// their card with this order previewed on it, the drinks stepper and one button that adds the
// punches. Scan to done is two taps: the scan, then Add. With a reward ready the main button
// redeems it, and the order's drinks can be added instead, which keeps the reward.
import { Check, CircleAlert } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  cardCups,
  cardLine,
  customerLine,
  previewLine,
  punchCount,
  rewardLine,
  xpLine,
  xpPreview,
} from '../../lib/staffCopy';
import type { CardReward, CardState, ScanOk } from '../../lib/staffVisits';
import { colors, radii, space } from '../../theme';
import { InitialsCircle } from '../counter/InitialsCircle';
import { useCounterBack } from '../counter/useCounterBack';
import { PHONE_CODES } from '../../lib/phoneCodes';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, Card, Heading, Icon, PunchCups, Sparkle, Stepper, Text } from '../ui';
import { FadeIn, NoteBox, StaffPage, type StaffScreen } from './StaffFrame';

/** Why the barista stays on this screen after Add, and the café's limit if that was why. */
export type AddOutcome = { message: string; maxDrinks?: number };

export type RedeemOutcome =
  /** Used: the card as it is now, or null when it is the one on screen without that reward. */
  | { redeemed: CardState | null }
  /** It cannot be used, and why: it goes, and the order can still be added. */
  | { refused: string }
  /** No answer. Trying again is safe. */
  | { message: string };

export type ScanResultProps = StaffScreen & {
  scan: ScanOk;
  /** Drinks to start on, for a board of the preview page. */
  startDrinks?: number;
  /** What redeeming the first reward already said, for a board of the preview page. */
  startRedeem?: RedeemOutcome;
  /** Records the visit. Returns something only when the barista should stay and try again. */
  onAdd: (drinks: number) => Promise<AddOutcome | undefined>;
  /** Uses a reward. Returns nothing when this screen is no longer the one to say what happened. */
  onRedeem: (reward: CardReward, retry: boolean) => Promise<RedeemOutcome | undefined>;
  /** The same customer again, for the drinks of the order a reward was used in. */
  onAddDrinks: () => void;
  onDone: () => void;
};

/** The card once the server has answered a redeem: without that reward, used or refused. */
function cardAfter(card: CardState, reward: CardReward, outcome: RedeemOutcome): CardState {
  if ('message' in outcome) return card;
  if ('redeemed' in outcome && outcome.redeemed) return outcome.redeemed;
  return { ...card, rewards: card.rewards.filter((r) => r.id !== reward.id) };
}

export function ScanResult({
  scan,
  startDrinks = 1,
  startRedeem,
  onAdd,
  onRedeem,
  onAddDrinks,
  onDone,
  ...screen
}: ScanResultProps) {
  const [drinks, setDrinks] = useState(startDrinks);
  const [max, setMax] = useState(scan.maxDrinks);
  const [first] = scan.card.rewards;
  const [card, setCard] = useState(() =>
    startRedeem && first ? cardAfter(scan.card, first, startRedeem) : scan.card,
  );
  const [working, setWorking] = useState<'add' | 'redeem' | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Why a reward went without being used (canvas 23). */
  const [refused, setRefused] = useState(
    startRedeem && 'refused' in startRedeem ? startRedeem.refused : null,
  );
  const [used, setUsed] = useState((startRedeem && 'redeemed' in startRedeem && first) || null);
  const busy = useRef(false);
  const retrying = useRef(false);
  const reward = used ? undefined : card.rewards[0];
  const cups = cardCups(card, used ? 0 : drinks);
  const xp = xpPreview(drinks, scan.xpDrinksLeft, scan.firstVisit);

  // Once Add or Redeem is sent it cannot be taken back here, so Back waits too.
  useCounterBack(working ? () => {} : null);

  /** One call at a time, however fast the taps. */
  async function send<T>(what: 'add' | 'redeem', call: () => Promise<T>): Promise<T | undefined> {
    if (busy.current) return undefined;
    busy.current = true;
    setWorking(what);
    setError(null);
    const outcome = await call();
    busy.current = false;
    setWorking(null);
    return outcome;
  }

  async function add() {
    const outcome = await send('add', () => onAdd(drinks));
    if (!outcome) return;
    const { maxDrinks } = outcome;
    if (maxDrinks) {
      setMax(maxDrinks);
      setDrinks((value) => Math.min(value, maxDrinks));
    }
    setError(outcome.message);
  }

  async function redeem(which: CardReward) {
    const outcome = await send('redeem', () => onRedeem(which, retrying.current));
    if (!outcome) return;
    retrying.current = 'message' in outcome;
    setCard((now) => cardAfter(now, which, outcome));
    if ('message' in outcome) setError(outcome.message);
    else setRefused('refused' in outcome ? outcome.refused : null);
    if ('redeemed' in outcome) setUsed(which);
  }

  const addLabel = working === 'add' ? 'Adding' : `Add ${punchCount(drinks)}`;

  return (
    <StaffPage
      {...screen}
      arrive="rise"
      top={space[5]}
      gap={space[4]}
      testID="scan-result"
      close={{
        label: used ? 'Close' : 'Cancel and scan again',
        disabled: working !== null,
        onPress: onDone,
        testID: 'scan-close',
      }}
      footer={
        used ? (
          <>
            <Button testID="redeem-next" size="staff" label="Scan next customer" onPress={onDone} />
            <Button
              testID="redeem-add-drinks"
              variant="secondary"
              label="Add drinks from this order"
              onPress={onAddDrinks}
            />
          </>
        ) : (
          <>
            {refused ? (
              <View
                style={styles.refused}
                accessible
                accessibilityRole="alert"
                accessibilityLabel={refused}
                testID="reward-problem"
              >
                <Icon icon={CircleAlert} color="caution" />
                <Text weight="semibold" color="caution" tabular style={styles.flex}>
                  {refused}
                </Text>
              </View>
            ) : null}
            {error ? <ErrorLine text={error} testID="scan-error" /> : null}
            {reward ? (
              <Button
                testID="scan-redeem"
                size="staff"
                label={working === 'redeem' ? 'Redeeming' : 'Redeem reward'}
                disabled={working !== null}
                onPress={() => redeem(reward)}
              />
            ) : null}
            <Button
              testID="scan-add"
              variant={reward ? 'secondary' : 'primary'}
              size={reward ? 'regular' : 'staff'}
              label={reward && working !== 'add' ? `${addLabel} instead` : addLabel}
              disabled={working !== null}
              onPress={add}
            />
            {reward ? null : (
              <Button
                testID="scan-cancel"
                variant="quiet"
                size="regular"
                label="Cancel"
                disabled={working !== null}
                onPress={onDone}
              />
            )}
          </>
        )
      }
    >
      <Card bordered padding="compact" style={styles.customer}>
        <View style={styles.who}>
          <InitialsCircle name={scan.customerName} size={56} />
          <View style={styles.flex}>
            <Heading level="cafeName">{scan.customerName}</Heading>
            <Body small color="textMuted" tabular>
              {customerLine(PHONE_CODES ? scan.phoneMasked : null, scan.memberSince)}
            </Body>
          </View>
        </View>
        <PunchCups {...cups} total={card.slots} tile={32} next={false} />
        <Text weight="semibold" color="pink" tabular testID="scan-card-line">
          {cardLine(card)}
        </Text>
      </Card>

      {used ? (
        <FadeIn moves={screen.moves} testID="reward-redeemed">
          <NoteBox icon={Check} tone="pink" text={`Reward redeemed: ${used.item}`} />
        </FadeIn>
      ) : (
        <>
          {reward ? (
            <View style={styles.reward} accessible testID="reward-bar">
              <Sparkle size={22} color="bg" />
              <Text weight="semibold" color="bg" style={styles.flex}>
                {rewardLine(card.rewards)}
              </Text>
            </View>
          ) : null}
          <View style={styles.drinks}>
            <Text weight="semibold">Drinks in this order</Text>
            <Stepper
              testID="drinks"
              size="large"
              value={drinks}
              max={max}
              onChange={(next) => {
                if (busy.current) return;
                setDrinks(next);
                setError(null);
              }}
            />
            <Body small color="textMuted" tabular testID="scan-preview">
              {previewLine(card, drinks)}{' '}
              <Text variant="small" color="cyan" tabular>
                {xpLine(scan.customerName, xp)}
              </Text>
            </Body>
          </View>
        </>
      )}
    </StaffPage>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  customer: {
    gap: 14,
  },
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  reward: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: 14,
    paddingHorizontal: space[4],
    borderRadius: radii.inner,
    backgroundColor: colors.pink,
  },
  refused: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: space[1],
  },
  drinks: {
    gap: 10,
  },
});
