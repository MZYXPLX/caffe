// The top of Explore (canvas 3a to 3f): the bar with the ticket and the bell (3.13), the line saying
// where you are, then the filters and the locate button. No headline, so the map gets the room. The
// list button is not in the bar: it sits on the map, top right (5.1).
import { Bell, List, LocateFixed, LocateOff } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Filters } from '../../lib/map/cafes';
import { borderWidth, colors, explore, logo, radii, space, tapTarget } from '../../theme';
import { LogoMark } from '../brand/LogoMark';
import { FilterChip, Icon, Text } from '../ui';
import { WalletTicket } from '../WalletTicket';

export function ExploreTop({
  sub,
  gutter,
  filters,
  located,
  onFilters,
  onLocate,
  onNotifications,
}: {
  /** "Gulberg III · 10 cafés nearby". Null where there is no data. */
  sub: string | null;
  gutter: number;
  filters: Filters;
  located: boolean;
  onFilters: (filters: Filters) => void;
  onLocate: () => void;
  /** The bell. Left out: no bell. */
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
          <LogoMark />
          <Text
            variant="topBar"
            weight="regular"
            numberOfLines={1}
            maxFontSizeMultiplier={explore.maxLabelScale}
            style={styles.titleText}
          >
            Explore cafés
          </Text>
        </View>
        <View style={styles.buttons}>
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

/** Over the map, top right, in line with the bell: under "Location is off" while that shows. */
export function ListButton({
  events,
  bannerEnd,
  onPress,
}: {
  /** The Events filter is on: the list is of events. */
  events: boolean;
  /** How far down the map "Location is off" reaches. 0: it does not show. */
  bannerEnd: number;
  onPress: () => void;
}) {
  return (
    <View style={[styles.list, { top: bannerEnd + explore.listTop }]}>
      <IconButton
        label={events ? 'Show events as a list' : 'Show as a ranked list'}
        onPress={onPress}
      >
        <View style={styles.tile}>
          <Icon icon={List} size="inline" />
        </View>
      </IconButton>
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
    gap: logo.markGap,
    flexShrink: 1,
  },
  titleText: {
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
  list: {
    position: 'absolute',
    right: space[2],
  },
  tile: {
    width: explore.listTile,
    height: explore.listTile,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.iconTile,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  pressed: {
    backgroundColor: colors.surfaceInner,
  },
});
