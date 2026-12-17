// The top card of Home (7.1, 7.2): the café lit up on its street. Within 150 m of it, "You are at
// Grove Coffee" with Check in, the screen's one primary button. Further away, the nearest café with
// Route, which opens Google Maps with the walk (CLAUDE.md, Check-in).
import { MapPin, Navigation, ScanLine } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { CHECK_IN_RADIUS_METRES, type Home } from '../../data';
import { daysBetween } from '../../lib/dates';
import { DIRECTIONS_ERROR, routeSpokenLabel, useWalkingDirections } from '../../lib/directions';
import { colors, radii, screenGutter, space } from '../../theme';
import { Button, Icon, MiniPunchRow, Text } from '../ui';
import { CafeOnStreet } from './CafeOnStreet';

/** The board draws the picture 136 tall across the card. */
const ART_HEIGHT = 136;

export function CheckInSection({
  nearby,
  now,
  onCheckIn,
}: {
  nearby: NonNullable<Home['nearby']>;
  now: Date;
  onCheckIn: () => void;
}) {
  const { cafe, card, distanceMetres, walkMinutes, place } = nearby;
  const { width } = useWindowDimensions();
  const cardWidth = width - 2 * screenGutter(width);
  const here = distanceMetres <= CHECK_IN_RADIUS_METRES;
  const directions = useWalkingDirections();
  // A card started today already had its punch: say what another drink does instead.
  const startedToday = card?.joinedAt ? daysBetween(new Date(card.joinedAt), now) === 0 : false;
  const walk = walkMinutes === null ? null : `${walkMinutes} min walk`;

  return (
    <View style={styles.section} testID={here ? 'home-check-in' : 'home-nearest'}>
      <CafeOnStreet
        cafe={cafe}
        width={cardWidth}
        height={ART_HEIGHT}
        iconWidth={72}
        iconTop={30}
        tone={card ? 'pink' : 'white'}
      />
      <View style={styles.body}>
        <View style={styles.where}>
          <View style={styles.pin}>
            <Icon icon={MapPin} size="inline" />
          </View>
          <View style={styles.words}>
            <Text weight="semibold">
              {here ? `You are at ${cafe.name}` : `Nearest café: ${cafe.name}`}
            </Text>
            {here && startedToday ? (
              <Text variant="small">Ordering another drink? Check in and it adds a punch.</Text>
            ) : card ? (
              <MiniPunchRow punches={card.punches} slots={card.slots} />
            ) : null}
            {!here && walk ? (
              <Text variant="small" color="textMuted">
                {walk}
              </Text>
            ) : null}
          </View>
        </View>
        {here ? (
          <Button
            label={`Check in at ${cafe.shortName}`}
            icon={ScanLine}
            onPress={onCheckIn}
            testID="check-in"
          />
        ) : (
          <>
            <Button
              label={`Route to ${cafe.shortName}`}
              icon={Navigation}
              onPress={() => directions.open(place)}
              accessibilityLabel={routeSpokenLabel(cafe.name, walkMinutes)}
              testID="route"
            />
            {directions.failed ? (
              <Text variant="small" color="danger">
                {DIRECTIONS_ERROR}
              </Text>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    overflow: 'hidden',
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  body: {
    padding: space[4],
    gap: 14,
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
