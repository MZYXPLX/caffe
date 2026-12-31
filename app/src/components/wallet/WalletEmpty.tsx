// No cards yet (10.2): a real café with a punch card on its street, one line on how a card works, and the way
// there, which stays in view. No sample card. It goes for good after the first punch, because from then on there is a card.
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { MapCafe } from '../../data';
import { hoursLine, hoursStatus, walkText } from '../../lib/cafe';
import { hutTone } from '../../lib/map/cafes';
import { aReward, itemOf } from '../../lib/wallet';
import { space } from '../../theme';
import { PunchPin } from '../checkIn/PunchPin';
import { HomeScene, sceneAt, SceneLine, sceneOn, ScenePicture } from '../home/HomeScene';
import { Body, Button, PunchCups, Text } from '../ui';

/** The first punch, faint at the café's door until it is there: from the café's picture on the board, 144 wide. */
const PIN = { left: 109 / 144, top: 51 / 144, wide: 46.8 / 144 };
const STARTS_HERE = 'Your first card starts here';

/** How a card works, with what this café gives: "a free drink", or in its own words. */
export const howItWorks = (cafe: MapCafe | null): string =>
  `Show your card at the counter. Every drink is a punch, and a full card is ${aReward(
    itemOf(cafe?.rewardText) || '1 free drink',
  )}.`;

export function WalletEmpty({
  cafe,
  clock,
  onCafe,
}: {
  /** Null: no café with a punch card is known, as before the map ever loaded. */
  cafe: MapCafe | null;
  /** Minutes after midnight. */
  clock: number;
  onCafe: (cafe: MapCafe) => void;
}) {
  const slots = cafe?.slots ?? 6;
  const { width, height } = useWindowDimensions();
  const { icon } = sceneAt(width, sceneOn(height, 'empty'));
  return (
    <View style={styles.page} testID="wallet-empty">
      {cafe ? (
        <View style={styles.street}>
          <HomeScene
            size="empty"
            cafe={cafe}
            tone={hutTone(cafe)}
            closed={hoursStatus(cafe, clock) === 'closed'}
            pin={
              <View
                style={[
                  styles.pin,
                  {
                    left: icon.left + PIN.left * icon.width,
                    top: icon.top + PIN.top * icon.width,
                  },
                ]}
                testID="wallet-empty-pin"
              >
                <PunchPin kind="cup" wide={PIN.wide * icon.width} />
              </View>
            }
            title={STARTS_HERE}
            label={[
              `${STARTS_HERE}, at ${cafe.name}`,
              walkText(cafe.walkMinutes),
              hoursLine(cafe, clock),
            ]
              .filter(Boolean)
              .join(', ')}
            onPress={() => onCafe(cafe)}
            testID="wallet-empty-cafe"
          >
            <SceneLine parts={[walkText(cafe.walkMinutes), hoursLine(cafe, clock)]} />
          </HomeScene>
        </View>
      ) : (
        <View style={styles.none}>
          <ScenePicture size="wallet" cafe={null} tone="white" />
          <Text variant="code" style={styles.centred}>
            {STARTS_HERE}
          </Text>
        </View>
      )}
      <View style={styles.how}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <PunchCups have={0} total={slots} cols={6} tile={48} />
        </View>
        <Body>{howItWorks(cafe)}</Body>
      </View>
    </View>
  );
}

/** The way to that café, or to the map: at the bottom of the screen, however short that is. */
export function WalletEmptyAction({
  cafe,
  onCafe,
  onFindCafe,
}: {
  cafe: MapCafe | null;
  onCafe: (cafe: MapCafe) => void;
  onFindCafe: () => void;
}) {
  return cafe ? (
    <Button label={`See ${cafe.name}`} onPress={() => onCafe(cafe)} testID="wallet-see-cafe" />
  ) : (
    <Button label="Find a café" onPress={onFindCafe} testID="wallet-find-cafe" />
  );
}

const styles = StyleSheet.create({
  page: {
    gap: space[5],
  },
  street: {
    marginTop: space[3],
  },
  pin: {
    position: 'absolute',
    opacity: 0.75,
  },
  none: {
    height: 240,
    justifyContent: 'flex-end',
  },
  centred: {
    textAlign: 'center',
  },
  how: {
    gap: space[3],
  },
});
