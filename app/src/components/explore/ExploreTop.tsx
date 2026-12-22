// The top of Explore (canvas 3a to 3f): the bar with the list and notifications buttons, the line
// saying where you are, then the filters and the locate button. No headline, so the map gets the
// room. At 360px wide it is the same, with the chips scrolling sideways if large text needs it.
import { Bell, Coffee, List, LocateFixed, LocateOff } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Filters } from '../../lib/map/cafes';
import { colors, explore, radii, space, tapTarget } from '../../theme';
import { FilterChip, Icon, Text } from '../ui';
import { WalletTicket } from '../WalletTicket';

export function ExploreTop({
  sub,
  gutter,
  filters,
  located,
  onFilters,
  onList,
  onLocate,
  onNotifications,
}: {
  /** "Gulberg III · 10 cafés nearby". Null where there is no data. */
  sub: string | null;
  gutter: number;
  filters: Filters;
  located: boolean;
  onFilters: (filters: Filters) => void;
  onList: () => void;
  onLocate: () => void;
  /** Left out in the first version, which has no notifications. */
  onNotifications?: () => void;
}) {
  const chip = (label: string, key: keyof Filters) => (
    <FilterChip
      compact
      label={label}
      selected={filters[key]}
      onPress={() => onFilters({ ...filters, [key]: !filters[key] })}
    />
  );
  return (
    <View style={styles.top}>
      <View style={[styles.bar, { paddingLeft: gutter }]}>
        <View style={styles.title}>
          <Icon icon={Coffee} />
          <Text variant="topBar" weight="regular" maxFontSizeMultiplier={explore.maxLabelScale}>
            Explore cafés
          </Text>
        </View>
        <View style={styles.buttons}>
          <IconButton
            label={filters.events ? 'Show events as a list' : 'Show as a ranked list'}
            onPress={onList}
          >
            <Icon icon={List} />
          </IconButton>
          <WalletTicket />
          {onNotifications ? (
            <IconButton label="Notifications" onPress={onNotifications}>
              <Icon icon={Bell} />
            </IconButton>
          ) : null}
        </View>
      </View>

      {sub ? (
        <Text
          variant="small"
          color="textMuted"
          style={{ paddingHorizontal: gutter }}
          maxFontSizeMultiplier={explore.maxLabelScale}
        >
          {sub}
        </Text>
      ) : null}

      <View style={[styles.filters, { paddingLeft: gutter }]}>
        {/* With large text the chips wrap onto a second line, so none is cut off (5.11). */}
        <View style={styles.chips}>
          {chip('Open now', 'openNow')}
          {chip('My cards', 'myCards')}
          {chip('Events', 'events')}
        </View>
        <IconButton
          label={located ? 'Back to the nearest café' : 'Location is off. Turn on location'}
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
    paddingBottom: space[2],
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
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  filters: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: space[2],
  },
  chips: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  icon: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
  },
  pressed: {
    backgroundColor: colors.surfaceInner,
  },
});
