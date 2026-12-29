// The top of the café list (boards 8.7 and 8.21), as on the map: the bar with the ticket and the bell, the
// line that says which cafés these are, and the filters the two share. Under it the search box, with the
// way back to the map beside it.
import { Bell, Map as MapIcon, Search, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Filters } from '../../lib/map/cafes';
import { borderWidth, colors, explore, logo, radii, space, tapTarget } from '../../theme';
import { LogoMark } from '../brand/LogoMark';
import { FilterChip, Icon, Text } from '../ui';
import { WalletTicket } from '../WalletTicket';
import { SEARCH_LABEL } from './SearchPanel';

export function ListTop({
  line,
  gutter,
  filters,
  events,
  onFilters,
  onNotifications,
}: {
  /** "Gulberg III · 10 cafés nearby". Null until there are cafés. */
  line: string | null;
  gutter: number;
  filters: Filters;
  /** The Events filter is there: for verified people only (D125). Null until that is known: room is kept. */
  events: boolean | null;
  onFilters: (filters: Filters) => void;
  onNotifications: () => void;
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
          <IconButton label="Notifications" onPress={onNotifications}>
            <Icon icon={Bell} />
          </IconButton>
        </View>
      </View>
      {/* Its room is kept while the cafés load, so nothing under it moves as it comes: with large text a
          line this long takes two. */}
      <Text
        testID="list-line"
        variant="small"
        color="textMuted"
        tabular
        accessibilityElementsHidden={line === null}
        importantForAccessibility={line === null ? 'no-hide-descendants' : 'auto'}
        style={[styles.line, { paddingHorizontal: gutter }, line === null ? styles.unseen : null]}
        maxFontSizeMultiplier={explore.maxLabelScale}
      >
        {line ?? 'Gulberg III · 11 cafés nearby'}
      </Text>
      {/* With large text the chips wrap onto a second line, so none is cut off. */}
      <View style={[styles.chips, { paddingHorizontal: gutter }]}>
        {chip('Open now', 'openNow')}
        {chip('My cards', 'myCards')}
        {events === null ? (
          <View
            style={styles.unseen}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {chip('Events', 'events')}
          </View>
        ) : events ? (
          chip('Events', 'events')
        ) : null}
      </View>
    </View>
  );
}

/** The closed search box, and the map beside it. */
export function SearchBox({
  place,
  gutter,
  onSearch,
  onClear,
  onMap,
}: {
  /** The area the list is of, when one was searched for. */
  place: string | null;
  gutter: number;
  onSearch: () => void;
  /** Back to every café. */
  onClear: () => void;
  onMap: () => void;
}) {
  return (
    <View style={[styles.search, { paddingLeft: gutter }]}>
      <View style={styles.box}>
        <Pressable
          testID="list-search"
          accessibilityRole="search"
          accessibilityLabel={SEARCH_LABEL}
          onPress={onSearch}
          style={({ pressed }) => [styles.boxWords, pressed ? styles.boxPressed : null]}
        >
          <Icon icon={Search} size="inline" color="textMuted" />
          <Text color={place === null ? 'textMuted' : 'text'} style={styles.grow}>
            {place ?? SEARCH_LABEL}
          </Text>
        </Pressable>
        {place === null ? null : (
          <Pressable
            testID="list-every"
            accessibilityRole="button"
            accessibilityLabel={`Show every café, not only ${place}`}
            onPress={onClear}
            style={styles.clear}
          >
            <Icon icon={X} size="inline" color="textMuted" />
          </Pressable>
        )}
      </View>
      <IconButton label="Back to the map" onPress={onMap}>
        <View style={styles.tile}>
          <Icon icon={MapIcon} size="inline" />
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
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.icon, pressed ? styles.iconPressed : null]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  unseen: {
    opacity: 0,
  },
  grow: {
    flex: 1,
    minWidth: 0,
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
  line: {
    marginTop: space[1],
  },
  chips: {
    marginTop: space[3],
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  search: {
    marginTop: space[3],
    paddingRight: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  box: {
    flex: 1,
    minWidth: 0,
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
  },
  boxWords: {
    flex: 1,
    minWidth: 0,
    minHeight: tapTarget.regular,
    paddingVertical: space[1],
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  boxPressed: {
    opacity: 0.88,
  },
  clear: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
  },
  iconPressed: {
    backgroundColor: colors.surfaceInner,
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
});
