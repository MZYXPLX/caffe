// Pieces the café sheet and the full café page share (canvas 4a to 4f).
import type { LucideIcon } from 'lucide-react-native';
import { MapPin, Navigation, ScanLine } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { MapCafe } from '../../data';
import { mainActionLabel, statusChips, type MainAction } from '../../lib/cafe';
import { DIRECTIONS_ERROR, routeSpokenLabel, useWalkingDirections } from '../../lib/directions';
import { ErrorLine } from '../ErrorLine';
import { space, type ColorToken } from '../../theme';
import { Button, Icon, StatusChip, Text } from '../ui';

/** Open, Closing soon or Closed, and New until the café is ranked. */
export function CafeChips({ cafe, now }: { cafe: MapCafe; now: number }) {
  return (
    <View style={styles.chips}>
      {statusChips(cafe, now).map((status) => (
        <StatusChip key={status} status={status} testID={`chip-${status}`} />
      ))}
    </View>
  );
}

/** A line of small text after an 18px icon: hours, rating, address. */
export function DetailLine({
  icon,
  iconColor = 'white',
  color = 'text',
  text,
  testID,
}: {
  icon: LucideIcon;
  iconColor?: ColorToken;
  color?: ColorToken;
  text: string;
  testID?: string;
}) {
  return (
    <View style={styles.line}>
      <Icon icon={icon} size="detail" color={iconColor} />
      <Text variant="small" color={color} tabular style={styles.words} testID={testID}>
        {text}
      </Text>
    </View>
  );
}

/** "You are at Grove Coffee", over the check-in button (canvas 4f). */
export function HereLine({ name }: { name: string }) {
  return (
    <View style={styles.here}>
      <Icon icon={MapPin} size="detail" />
      <Text variant="small" style={styles.words}>{`You are at ${name}`}</Text>
    </View>
  );
}

const ICONS: Record<MainAction, LucideIcon | undefined> = {
  checkIn: ScanLine,
  checkInLater: undefined,
  route: Navigation,
  turnOnLocation: undefined,
};

/**
 * The screen's one primary button: "Check in" within 150 m of the café, "Route" elsewhere. At a
 * closed café, check-in waits for opening time and the button is off. Route opens Google Maps
 * with the walk here, and says so in the danger colour if it could not; the other actions go to
 * `onPress`.
 */
export function MainActionButton({
  action,
  cafe,
  onPress,
}: {
  action: MainAction;
  cafe: MapCafe;
  onPress: (action: MainAction) => void;
}) {
  const directions = useWalkingDirections();
  const route = action === 'route';
  return (
    <>
      {route && directions.failed ? (
        <ErrorLine text={DIRECTIONS_ERROR} testID="route-error" />
      ) : null}
      <Button
        label={mainActionLabel(action, cafe)}
        accessibilityLabel={route ? routeSpokenLabel(cafe.name, cafe.walkMinutes) : undefined}
        icon={ICONS[action]}
        disabled={action === 'checkInLater'}
        onPress={() => (route ? directions.open(cafe) : onPress(action))}
        testID="cafe-main-action"
        // Less side padding, so "Route in Google Maps · 4 min" keeps to one line at 360 (8.1).
        style={styles.mainAction}
      />
    </>
  );
}

export const styles = StyleSheet.create({
  mainAction: {
    paddingHorizontal: space[3],
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  here: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  words: {
    flexShrink: 1,
  },
});
