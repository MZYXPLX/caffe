// Under the scene while a person is checked in (7.1, 7.37 to 7.39): until when, "I've left", their card here if
// the café has one, and the two buttons of the café's own sheet. A café without a card has only no card.
import { MapPinCheck } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { MapCafe } from '../../data';
import { hangoutOf, isSeen, untilText, type AtCafe } from '../../lib/beingHere';
import { hasCard } from '../../lib/cafe';
import { space } from '../../theme';
import { ALLOW, FriendsHere, HangoutOn, HereProblemLine, Left } from '../cafe/BeingHere';
import { CafeButtons, CardHere } from '../cafe/parts';
import { useCafeActions } from '../cafe/useCafeActions';
import type { BeingHere } from '../checkIn/useBeingHere';
import { Icon, PressableScale, Text, useLargeText } from '../ui';

const nothing = () => {};

/** A line of small text is 20 tall: a tap on it counts over 48. */
const SLOP = { top: 14, bottom: 14 };

export function HereSection({
  at,
  cafe,
  here,
  onCard,
}: {
  at: AtCafe;
  /** The café as the map has it; null when the map did not come: who and until when still show. */
  cafe: MapCafe | null;
  here: BeingHere;
  onCard: (cafeId: string) => void;
}) {
  return (
    <View style={styles.section}>
      <Until at={at} here={here} />
      {cafe ? (
        <CardAndButtons cafe={cafe} here={here} onCard={onCard} />
      ) : (
        <HereProblemLine problem={here.problem} cafeId={at.mine!.cafe.id} />
      )}
    </View>
  );
}

function Until({ at, here }: { at: AtCafe; here: BeingHere }) {
  const large = useLargeText();
  const seen = isSeen(at);
  const until = untilText(at.mine!.until);
  const together = seen && at.friends.length > 0;
  if (hangoutOf(at)) {
    return (
      <View style={styles.lines}>
        <HangoutOn at={at} here={here} testID="home-here" />
        {at.friends.length > 0 ? <FriendsHere at={at} /> : null}
      </View>
    );
  }
  return (
    <View style={styles.lines}>
      <View style={[styles.row, large ? styles.wraps : null]} testID="home-here">
        <View style={large ? styles.whole : styles.grow}>
          {together ? (
            <FriendsHere at={at} />
          ) : (
            <View style={styles.line}>
              <Icon icon={MapPinCheck} size="detail" />
              <Text variant="small" weight="semibold" tabular style={styles.shrink}>
                {`You're here · ${until}`}
              </Text>
            </View>
          )}
        </View>
        <Left at={at} here={here} />
      </View>
      {together ? (
        <Text variant="small" color="textMuted" tabular style={styles.under}>
          {`Friends can see you ${until}`}
        </Text>
      ) : null}
      {seen ? null : (
        <View style={[styles.wraps, styles.under]}>
          <Text variant="small" color="textMuted">
            {"Friends don't see you ·"}
          </Text>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={ALLOW}
            hitSlop={SLOP}
            onPress={() => void here.answer(true)}
            testID="let-friends-see"
          >
            <Text variant="small" weight="semibold">
              Let friends see you
            </Text>
          </PressableScale>
        </View>
      )}
      {!seen && at.friends.length > 0 ? <FriendsHere at={at} /> : null}
    </View>
  );
}

function CardAndButtons({
  cafe,
  here,
  onCard,
}: {
  cafe: MapCafe;
  here: BeingHere;
  onCard: (cafeId: string) => void;
}) {
  const actions = useCafeActions(cafe);
  // A full card starts again at 0 at once, and its reward is a row of its own (7.38).
  const punches = cafe.punches === cafe.slots ? 0 : cafe.punches;
  const card = { ...cafe, punches, rewardReady: cafe.rewardReady === null ? null : false };
  return (
    <>
      {hasCard(card) ? <CardHere cafe={card} roomy onCard={() => onCard(cafe.id)} /> : null}
      <CafeButtons
        cafe={cafe}
        position={null}
        actions={actions}
        here={here}
        onCheckIn={nothing}
        onTurnOnLocation={nothing}
      />
      {actions.sheets}
    </>
  );
}

const styles = StyleSheet.create({
  // Close to the name in the scene.
  section: {
    marginTop: -space[2],
    gap: 14,
  },
  lines: {
    gap: space[2],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  grow: {
    flex: 1,
  },
  // So that long words go on under themselves, beside their icon.
  whole: {
    width: '100%',
  },
  shrink: {
    flexShrink: 1,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  wraps: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 5,
    rowGap: space[1],
  },
  // Level with the words of the line over it.
  under: {
    marginLeft: 28,
  },
});
