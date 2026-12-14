// The card over the bottom of the map: what you are looking at, and what to do when nothing is
// open or location is off (canvas 3a and 3c to 3e). A selected café's sheet comes in step 4.
import { MapPinOff, Moon, type LucideIcon } from 'lucide-react-native';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { colors, explore, radii, sheet, sheetShadow, space } from '../../theme';
import { Button, Heading, Icon, Text } from '../ui';

export type MapCardContent = {
  title: string;
  body: string;
  icon?: LucideIcon;
  action?: { label: string; onPress: () => void; primary?: boolean };
};

export const CLUSTER_BODY =
  'Nearby cafés are grouped at this zoom. Pinch in, or tap a group to zoom to it.';
export const TAP_BODY =
  'Tap a café on the map to see its punch card, hours and route. Pink means you already hold a punch card there.';
export const LOCATION_OFF_BODY =
  'Turn it on to see walk times and the route to each café. Until then, you are browsing Gulberg III.';

export const locationOffContent = (onTurnOn: () => void): MapCardContent => ({
  icon: MapPinOff,
  title: 'Location is off',
  body: LOCATION_OFF_BODY,
  action: { label: 'Turn on location', onPress: onTurnOn, primary: true },
});

export const nothingOpenContent = (
  first: { name: string; time: string },
  onShowAll: () => void,
): MapCardContent => ({
  icon: Moon,
  title: 'Nothing is open nearby',
  body: `Every café within a 20 min walk has closed for the night. ${first.name} opens first, at ${first.time}.`,
  action: { label: 'Show open cafés across Lahore', onPress: onShowAll },
});

export function MapCard({
  content,
  maxHeight,
  onLayout,
}: {
  content: MapCardContent;
  maxHeight: number;
  onLayout: (event: LayoutChangeEvent) => void;
}) {
  const { title, body, icon, action } = content;
  return (
    <View testID="map-card" style={[styles.card, { maxHeight }]} onLayout={onLayout}>
      <View style={styles.handle} />
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        <View style={styles.title}>
          {icon ? <Icon icon={icon} color="textMuted" /> : null}
          <Heading level="section" style={styles.words}>
            {title}
          </Heading>
        </View>
        <Text variant="small" color="textMuted">
          {body}
        </Text>
        {action ? (
          <View style={styles.action}>
            <Button
              label={action.label}
              onPress={action.onPress}
              variant={action.primary ? 'primary' : 'secondary'}
              size={action.primary ? 'regular' : 'compact'}
            />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    bottom: space[4],
    paddingTop: 10,
    paddingHorizontal: space[5],
    paddingBottom: 18,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    boxShadow: sheetShadow,
  },
  handle: {
    alignSelf: 'center',
    width: sheet.handleWidth,
    height: sheet.handleHeight,
    marginBottom: space[3],
    borderRadius: radii.barThin,
    backgroundColor: colors.line,
  },
  content: {
    gap: 6,
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  words: {
    flexShrink: 1,
  },
  action: {
    marginTop: space[2],
  },
});

/** How much of the map a card of this height covers, with the gap under it. */
export const coveredBy = (height: number) => height + space[4];

/** The card never takes more than this share of the map. */
export const cardMaxHeight = (mapHeight: number) => Math.round(mapHeight * explore.cardMaxShare);
