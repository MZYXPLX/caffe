// The top of Explore: the bar, the headline and where you are, then the filters and the list and
// locate buttons (canvas 3a). With a café's sheet up, only the bar (canvas 4a).
import { Bell, Coffee, List, LocateFixed, LocateOff } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { Filters } from '../../lib/map/cafes';
import { colors, explore, space, tapTarget } from '../../theme';
import { FilterChip, Heading, Icon, Text } from '../ui';

export function ExploreTop({
  sub,
  showHeadline,
  compact = false,
  gutter,
  filters,
  located,
  onFilters,
  onList,
  onLocate,
  onNotifications,
}: {
  /** "Gulberg III · 3 cafés nearby". Null where there is no data. */
  sub: string | null;
  /** The largest text leaves the headline out, so the map keeps some room. */
  showHeadline: boolean;
  /** Only the bar: the headline and filters make way for the café sheet. */
  compact?: boolean;
  gutter: number;
  filters: Filters;
  located: boolean;
  onFilters: (filters: Filters) => void;
  onList: () => void;
  onLocate: () => void;
  onNotifications: () => void;
}) {
  const bar = (
    <View style={[styles.bar, { paddingLeft: gutter }]}>
      <View style={styles.title}>
        <Icon icon={Coffee} />
        <Text variant="topBar" weight="regular" maxFontSizeMultiplier={explore.maxLabelScale}>
          Explore cafés
        </Text>
      </View>
      <IconButton label="Notifications" onPress={onNotifications}>
        <Icon icon={Bell} />
      </IconButton>
    </View>
  );
  if (compact) return <View style={styles.top}>{bar}</View>;

  return (
    <View style={styles.top}>
      {bar}

      <View style={[styles.headline, { paddingHorizontal: gutter }]}>
        {showHeadline ? <Heading style={styles.words}>Find your kind of coffee.</Heading> : null}
        {sub ? (
          <Text variant="small" color="textMuted">
            {sub}
          </Text>
        ) : null}
      </View>

      <View style={[styles.filters, { paddingLeft: gutter }]}>
        {/* The chips scroll sideways when large text makes them wider than the screen. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chips}
          contentContainerStyle={styles.chipRow}
        >
          <FilterChip
            compact
            label="Open now"
            selected={filters.openNow}
            onPress={() => onFilters({ ...filters, openNow: !filters.openNow })}
          />
          <FilterChip
            compact
            label="My cards"
            selected={filters.myCards}
            onPress={() => onFilters({ ...filters, myCards: !filters.myCards })}
          />
          {/* Drawn as the board has it; events on the map come in S3. */}
          <FilterChip
            compact
            label="Events"
            selected={false}
            accessibilityHint="Events on the map are not built yet."
          />
        </ScrollView>
        <IconButton label="Show as a ranked list" onPress={onList}>
          <Icon icon={List} />
        </IconButton>
        <IconButton
          label={located ? 'Centre on my location' : 'Location is off. Turn on location'}
          onPress={onLocate}
        >
          <Icon icon={located ? LocateFixed : LocateOff} color={located ? 'text' : 'textMuted'} />
        </IconButton>
      </View>
    </View>
  );
}

function IconButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.icon, pressed ? styles.pressed : null]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: {
    gap: space[2],
    paddingBottom: 6,
  },
  bar: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: space[2],
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  headline: {
    gap: space[2],
    paddingTop: space[1],
  },
  words: {
    maxWidth: 280,
  },
  filters: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: space[1],
  },
  chips: {
    flex: 1,
  },
  chipRow: {
    gap: space[2],
  },
  icon: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
  pressed: {
    backgroundColor: colors.surfaceInner,
  },
});
