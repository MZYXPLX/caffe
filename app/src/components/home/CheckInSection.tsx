// "You are at Grove Coffee": shown only within reach of a café, with the screen's one primary
// button.
import { MapPin, ScanLine } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Home } from '../../data';
import { daysBetween } from '../../lib/dates';
import { colors, radii, space } from '../../theme';
import { Button, Icon, MiniPunchRow, Text } from '../ui';

export function CheckInSection({
  nearby,
  now,
  onCheckIn,
}: {
  nearby: NonNullable<Home['nearby']>;
  now: Date;
  onCheckIn: () => void;
}) {
  const { cafe, card } = nearby;
  // A card started today already had its punch: say what another drink does instead.
  const startedToday = card?.joinedAt ? daysBetween(new Date(card.joinedAt), now) === 0 : false;
  return (
    <View style={styles.section} testID="home-check-in">
      <View style={styles.where}>
        <View style={styles.pin}>
          <Icon icon={MapPin} size="inline" />
        </View>
        <View style={styles.words}>
          <Text weight="semibold">{`You are at ${cafe.name}`}</Text>
          {startedToday ? (
            <Text variant="small">Ordering another drink? Check in and it adds a punch.</Text>
          ) : card ? (
            <MiniPunchRow punches={card.punches} slots={card.slots} />
          ) : null}
        </View>
      </View>
      <Button
        label={`Check in at ${cafe.shortName}`}
        icon={ScanLine}
        onPress={onCheckIn}
        testID="check-in"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    padding: space[4],
    gap: 14,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  where: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
  },
  pin: {
    marginTop: 2,
  },
  words: {
    flex: 1,
    gap: 6,
  },
});
