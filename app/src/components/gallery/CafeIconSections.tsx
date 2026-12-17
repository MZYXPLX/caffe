// Gallery: the café icon (boards 3.9, 4.1 and 4.2). Every building in every paint, and the
// statuses, which change only the cup sign, the ring and the sparkle.
import { ScrollView, StyleSheet, View } from 'react-native';

import { BUILDING_NAME, BUILDINGS, type Building, type CafeIconStatus } from '../../lib/cafeIcon';
import { PAINT_NAME, PAINTS, space, type Paint } from '../../theme';
import { Label } from '../ui';
import { CafeIcon } from '../ui/CafeIcon';
import { Section, StateLabel } from './shared';

const cafe = (building: Building, paint: Paint) => ({
  id: `${building}-${paint}`,
  name: `${BUILDING_NAME[building]}, ${PAINT_NAME[paint]}`,
  look: { building, paint },
});

/** Board 4.2's rows, each with the paints the board gives the eight buildings. */
const STATUS_ROWS: { name: string; status: CafeIconStatus; paints: Paint[] }[] = [
  {
    name: 'Your card',
    status: { tone: 'pink' },
    paints: ['brick', 'mustard', 'olive', 'bottle', 'denim', 'cream', 'brick', 'mustard'],
  },
  {
    name: 'Other cafés',
    status: { tone: 'white' },
    paints: ['mustard', 'olive', 'bottle', 'denim', 'cream', 'brick', 'mustard', 'olive'],
  },
  {
    name: 'Challenge café',
    status: { tone: 'cyan' },
    paints: ['olive', 'bottle', 'denim', 'cream', 'brick', 'mustard', 'olive', 'bottle'],
  },
  {
    name: 'In focus, reward ready',
    status: { tone: 'pink', focused: true, rewardReady: true },
    paints: ['bottle', 'denim', 'cream', 'brick', 'mustard', 'olive', 'bottle', 'denim'],
  },
  {
    name: 'Closed',
    status: { tone: 'white', closed: true },
    paints: ['denim', 'cream', 'brick', 'mustard', 'olive', 'bottle', 'denim', 'cream'],
  },
];

export function CafeIconStatuses() {
  return (
    <Section
      title="Café icon: status"
      note="Status changes only the cup sign, the ring and the sparkle: pink where you hold a card, cyan where the café counts toward a challenge, white for the rest. The building keeps its own colour. Closed dims the café and turns its lights off."
    >
      {STATUS_ROWS.map((row) => (
        <View key={row.name} style={styles.group}>
          <StateLabel>{row.name}</StateLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.row}>
              {BUILDINGS.map((building, k) => (
                <CafeIcon
                  key={building}
                  cafe={cafe(building, row.paints[k]!)}
                  width={72}
                  labelled
                  {...row.status}
                />
              ))}
            </View>
          </ScrollView>
        </View>
      ))}
    </Section>
  );
}

export function CafeIconBuildings() {
  return (
    <Section
      title="Café icon: eight buildings in six colours"
      note="All 48 looks. The team picks a free building and colour when a café is added; the owner can change both later. Paints are only ever on the building."
    >
      {BUILDINGS.map((building) => (
        <View key={building} style={styles.group}>
          <StateLabel>{BUILDING_NAME[building]}</StateLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.row}>
              {PAINTS.map((paint) => (
                <View key={paint} style={styles.cell}>
                  <CafeIcon cafe={cafe(building, paint)} tone="white" width={64} />
                  <Label color="textMuted">{PAINT_NAME[paint]}</Label>
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: space[2],
  },
  row: {
    flexDirection: 'row',
    gap: space[2],
  },
  cell: {
    alignItems: 'center',
    gap: space[1],
  },
});
