// The top of Explore (5.1): the bar with the ticket and the bell (3.13), the line saying where you are,
// then the filters and the locate button. No headline, so the map gets the room. Search and the list
// are not in the bar: they sit on the map, top right.
import { Bell, List, LocateFixed, LocateOff, Search } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { Filters } from '../../lib/map/cafes';
import { borderWidth, colors, explore, logo, radii, space, tapTarget } from '../../theme';
import { LogoMark } from '../brand/LogoMark';
import { FilterChip, Icon, PressableScale, Text } from '../ui';
import { WalletTicket } from '../WalletTicket';

/** The line is 20 tall: with these the way to turn location on is 48 tall. */
const OFF_SLOP = { top: 12, bottom: 16, left: 12, right: 24 };

export function ExploreTop({
  sub,
  gutter,
  filters,
  located,
  events,
  onFilters,
  onLocate,
  onNotifications,
  onTurnOn,
  bare = false,
}: {
  /** "Gulberg III · 10 cafés nearby". Null where there is no data. */
  sub: string | null;
  gutter: number;
  filters: Filters;
  located: boolean;
  /** Whether there is an Events filter: only for verified people (5.14). */
  events: boolean;
  onFilters: (filters: Filters) => void;
  onLocate: () => void;
  /** The bell. Left out: no bell. */
  onNotifications?: () => void;
  /** Location is off and the map has no room to say so (5.9): this line does, with the way to turn it on. */
  onTurnOn?: () => void;
  /** The bar alone: there are no cafés to filter or to go back to (18.6). */
  bare?: boolean;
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
    <View>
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

      {onTurnOn ? (
        <View style={[styles.sub, styles.off, { paddingHorizontal: gutter }]}>
          <Text variant="small" color="textMuted" maxFontSizeMultiplier={explore.maxLabelScale}>
            Location is off.
          </Text>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Turn on location"
            onPress={onTurnOn}
            hitSlop={OFF_SLOP}
            testID="location-off-turn-on"
          >
            <Text variant="small" weight="semibold" maxFontSizeMultiplier={explore.maxLabelScale}>
              Turn on
            </Text>
          </PressableScale>
        </View>
      ) : sub ? (
        <Text
          variant="small"
          color="textMuted"
          numberOfLines={1}
          style={[styles.sub, { paddingHorizontal: gutter }]}
          maxFontSizeMultiplier={explore.maxLabelScale}
        >
          {sub}
        </Text>
      ) : null}

      {bare ? null : (
        <View style={[styles.filters, { paddingLeft: gutter }]}>
          {/* With large text they do not fit side by side: the row scrolls sideways (5.11). */}
          <ScrollView
            testID="explore-filters"
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.scroller}
            contentContainerStyle={styles.chips}
          >
            {chip('Open now', 'openNow')}
            {chip('My cards', 'myCards')}
            {events ? chip('Events', 'events') : null}
          </ScrollView>
          <IconButton
            label={located ? 'Back to the nearest café' : 'Location is off. Turn on location'}
            onPress={onLocate}
          >
            <Icon icon={located ? LocateFixed : LocateOff} color={located ? 'text' : 'textMuted'} />
          </IconButton>
        </View>
      )}
    </View>
  );
}

/** Where the two buttons on the map begin: under "Location is off" while that shows, `bannerEnd` down. */
export const mapButtonsTop = (bannerEnd: number) =>
  bannerEnd > 0 ? bannerEnd + explore.buttonsUnderBanner : explore.listTop;

/** Over the map, top right: search beside the list (5.1). */
export function MapButtons({
  top,
  onSearch,
  onList,
}: {
  top: number;
  onSearch: () => void;
  onList: () => void;
}) {
  return (
    <View pointerEvents="box-none" style={[styles.list, { top }]}>
      <IconButton label="Search cafés" onPress={onSearch}>
        <View style={styles.tile}>
          <Icon icon={Search} size="inline" />
        </View>
      </IconButton>
      <IconButton label="Show as a list" onPress={onList}>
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
  sub: {
    marginTop: space[1],
  },
  off: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  filters: {
    marginTop: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingRight: space[2],
  },
  scroller: {
    flex: 1,
  },
  chips: {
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
    flexDirection: 'row',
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
