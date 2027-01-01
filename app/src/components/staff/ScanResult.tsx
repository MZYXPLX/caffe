// What the barista sees after a scan (16.3, 16.4, and 16.6 when a reward cannot be used): who it is,
// their card with this order previewed on it, the drinks stepper and one button that adds the
// punches. Two taps: the number of drinks, then Add. With a reward ready the main button redeems it,
// and the order's drinks can be added instead, which keeps the reward. For a guest whose ticket the host
// scanned at an event here a line says what counts double (17.2): the barista does nothing more.
import { Check, CircleAlert, Info } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  cardCups,
  cardLine,
  customerLine,
  eventLine,
  previewLine,
  punchCount,
  punchesFor,
  redeemLabel,
  rewardLine,
  type RewardProblem,
  type Settled,
} from '../../lib/staffCopy';
import type { CardReward, CardState, ScanOk } from '../../lib/staffVisits';
import { borderWidth, colors, radii, space } from '../../theme';
import { InitialsCircle } from '../counter/InitialsCircle';
import { ROOMY_HEIGHT } from '../counter/PinnedActions';
import { useCounterBack } from '../counter/useCounterBack';
import { PHONE_CODES } from '../../lib/phoneCodes';
import { ErrorLine } from '../ErrorLine';
import {
  Body,
  Button,
  Card,
  CommunityMark,
  Heading,
  Icon,
  PartsText,
  PunchCups,
  Sparkle,
  Stepper,
  Text,
} from '../ui';
import { FadeIn, NoteBox, StaffPage, type StaffScreen } from './StaffFrame';

/** Why the barista stays on this screen after Add, and the café's limit if that was why. */
export type AddOutcome = { message: string; maxDrinks?: number };

export type RedeemOutcome =
  /** Used: the card as it is now, or null when it is the one on screen without that reward. */
  | { redeemed: CardState | null }
  /** It cannot be used, and why: it goes, and the order can still be added. */
  | { refused: RewardProblem }
  /** No answer. Trying again is safe. */
  | { message: string };

export type ScanResultProps = StaffScreen & {
  scan: ScanOk;
  /** Drinks to start on, for a board of the preview page. */
  startDrinks?: number;
  /** What became of an earlier try for this person that got no answer. */
  earlier?: Settled | null;
  /** What Add or Redeem already said, for a board of the preview page. */
  startSaid?: AddOutcome | RedeemOutcome;
  /** Records the visit. Returns something only when the barista should stay and try again. */
  onAdd: (drinks: number) => Promise<AddOutcome | undefined>;
  /** Uses a reward. Returns nothing when this screen is no longer the one to say what happened. */
  onRedeem: (reward: CardReward) => Promise<RedeemOutcome | undefined>;
  /** The same customer again, for the drinks of the order a reward was used in. */
  onAddDrinks: () => void;
  onDone: () => void;
};

/** The card once the server has answered a redeem: without that reward, used or refused. */
function cardAfter(
  card: CardState,
  reward: CardReward,
  outcome: AddOutcome | RedeemOutcome,
): CardState {
  if ('message' in outcome) return card;
  if ('redeemed' in outcome && outcome.redeemed) return outcome.redeemed;
  return { ...card, rewards: card.rewards.filter((r) => r.id !== reward.id) };
}

export function ScanResult({
  scan,
  startDrinks = 1,
  earlier,
  startSaid,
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
    startSaid && first ? cardAfter(scan.card, first, startSaid) : scan.card,
  );
  const [working, setWorking] = useState<'add' | 'redeem' | null>(null);
  const [error, setError] = useState(
    startSaid && 'message' in startSaid ? startSaid.message : null,
  );
  /** Why a reward went without being used (16.6). */
  const [refused, setRefused] = useState(
    startSaid && 'refused' in startSaid ? startSaid.refused : null,
  );
  const [used, setUsed] = useState((startSaid && 'redeemed' in startSaid && first) || null);
  const busy = useRef(false);
  const reward = used ? undefined : card.rewards[0];
  const { event } = scan;
  const punches = punchesFor(drinks, event);
  const cups = cardCups(card, used ? 0 : punches);
  // On a low phone the line that says what will be added has to stand above Add, not under it. Cancel
  // makes the room: the cross in the band does the same.
  const roomy = useWindowDimensions().height >= ROOMY_HEIGHT;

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
    const outcome = await send('redeem', () => onRedeem(which));
    if (!outcome) return;
    setCard((now) => cardAfter(now, which, outcome));
    if ('message' in outcome) setError(outcome.message);
    else setRefused('refused' in outcome ? outcome.refused : null);
    if ('redeemed' in outcome) setUsed(which);
  }

  const addLabel = working === 'add' ? 'Adding' : `Add ${punchCount(punches)}`;

  return (
    <StaffPage
      {...screen}
      arrive="rise"
      top={roomy ? space[5] : space[2]}
      gap={roomy ? space[4] : space[3]}
      pinned
      testID="scan-result"
      close={{
        label: used ? 'Close' : 'Cancel and scan again',
        disabled: working !== null,
        onPress: onDone,
        testID: 'scan-close',
      }}
      said={
        refused || error ? (
          <>
            {refused ? (
              <View
                style={styles.refused}
                accessible
                accessibilityRole="alert"
                accessibilityLabel={`${refused.title}. ${refused.message}`}
                testID="reward-problem"
              >
                <Icon icon={CircleAlert} color="caution" />
                <View style={styles.flex}>
                  <Text weight="semibold" color="caution" tabular>
                    {refused.title}
                  </Text>
                  <Body small color="textMuted">
                    {refused.message}
                  </Body>
                </View>
              </View>
            ) : null}
            {error ? <ErrorLine text={error} testID="scan-error" /> : null}
          </>
        ) : null
      }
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
            {reward ? (
              <Button
                testID="scan-redeem"
                size="staff"
                label={working === 'redeem' ? 'Redeeming' : redeemLabel(reward.item)}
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
            {reward || !roomy ? null : (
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
      <Card bordered padding="compact" style={[styles.customer, roomy ? null : styles.close]}>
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
        <PartsText
          weight="semibold"
          color="pink"
          tabular
          testID="scan-card-line"
          beside={2 * space[4]}
        >
          {cardLine(card)}
        </PartsText>
        {event ? (
          <View
            style={styles.event}
            accessible
            accessibilityLabel={`${event.communityName}. ${eventLine(event, used ? 1 : drinks).replace('\n', ' ')}`}
            testID="scan-event"
          >
            <CommunityMark id={event.communityId} name={event.communityName} size="counter" />
            <Text weight="semibold" tabular style={styles.flex}>
              {eventLine(event, used ? 1 : drinks)}
            </Text>
          </View>
        ) : null}
      </Card>

      {earlier && !used ? (
        <NoteBox
          icon={earlier.tone === 'pink' ? Check : Info}
          tone={earlier.tone}
          text={earlier.text}
          testID="scan-earlier"
        />
      ) : null}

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
              {previewLine(card, punches)}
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
  // A low phone has to hold the line of 17.2 as well.
  close: {
    gap: 10,
  },
  event: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: space[3],
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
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
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: space[1],
  },
  drinks: {
    gap: 10,
  },
});
