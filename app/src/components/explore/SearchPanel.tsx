// Search (boards 8.8, 8.18 and 8.20): the field with Clear and Cancel; then the areas found, the cafés in
// the best of them and the cafés found by name elsewhere. Without internet, a line that says so over the
// last list. When nothing matches: MissingCafe.tsx.
import { CircleAlert, MapPin, Search, WifiOff, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { FlatList, Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { CafeSearch, MapCafe } from '../../data';
import { countWords } from '../../lib/rankedList';
import { matchParts } from '../../lib/search';
import { borderWidth, colors, duration, radii, space, tapTarget, typeScale } from '../../theme';
import { Body, Icon, Label, PressableScale, Text } from '../ui';
import { useTightText } from '../ui/textScale';
import { LONG_LIST, ROW_ICON, rowOf, styles as list, type RowsOf } from './RankedRows';

/** The words on the field, for a screen reader and as its hint while it is empty. */
export const SEARCH_LABEL = 'Search cafés or areas';
/** The way to 8.9 when only names like the one typed were found. */
export const TELL_US = "Can't find your café? Tell us";

/** An area picked, by its name, with the neighbourhoods in it and the cafés the search brought of them. */
export type Area = { name: string; areas: string[]; found: MapCafe[] };

export function SearchField({
  query,
  autoFocus,
  onQuery,
  onCancel,
}: {
  query: string;
  autoFocus: boolean;
  onQuery: (query: string) => void;
  onCancel: () => void;
}) {
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  // Beside Cancel there is room for all the words at normal text only: larger, they would end in dots.
  const tight = useTightText();
  useEffect(() => {
    if (!autoFocus) return;
    field.current?.focus();
    // Android gives no keyboard to a field on a screen that is still coming in: asked again once it is there.
    const again = setTimeout(() => {
      if (Keyboard.isVisible()) return;
      field.current?.blur();
      field.current?.focus();
    }, duration.slow);
    return () => clearTimeout(again);
  }, [autoFocus]);

  return (
    <View style={styles.bar}>
      <View style={styles.field}>
        <Icon icon={Search} size="inline" />
        <TextInput
          ref={field}
          testID="search-field"
          accessibilityLabel={SEARCH_LABEL}
          placeholder={tight ? 'Search' : SEARCH_LABEL}
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={onQuery}
          autoCapitalize="none"
          autoCorrect={false}
          inputMode="search"
          returnKeyType="search"
          selectionColor={colors.text}
          style={styles.input}
        />
        {query.length > 0 ? (
          <Pressable
            testID="search-clear"
            accessibilityRole="button"
            accessibilityLabel="Clear the search"
            onPress={() => {
              onQuery('');
              field.current?.focus();
            }}
            style={styles.clear}
          >
            <Icon icon={X} size="inline" color="textMuted" />
          </Pressable>
        ) : null}
      </View>
      <Pressable
        testID="search-cancel"
        accessibilityRole="button"
        accessibilityLabel="Cancel"
        onPress={onCancel}
        style={({ pressed }) => [styles.cancel, pressed ? list.pressed : null]}
      >
        <Text variant="small" weight="semibold">
          Cancel
        </Text>
      </Pressable>
    </View>
  );
}

type Item =
  | { kind: 'title'; key: string; text: string; later: boolean }
  | { kind: 'area'; key: string; area: Area; cafes: number; whole: boolean; first: boolean }
  | { kind: 'cafe'; key: string; cafe: MapCafe; own: boolean; first: boolean }
  | { kind: 'more'; key: string; text: string }
  | { kind: 'tell'; key: string };

/** Everything found, in the order it stands on the board. */
export function foundItems(
  search: CafeSearch,
  /** Every café of the area found, in the list's order: the search itself brings the first 100. */
  inArea: readonly MapCafe[],
  tell: boolean,
): Item[] {
  const items: Item[] = [];
  const title = (text: string) =>
    items.push({ kind: 'title', key: `title ${text}`, text, later: items.length > 0 });
  const areaOf = (name: string, areas: string[]): Area => ({
    name,
    areas,
    found: search.inArea?.cafes.filter((cafe) => areas.includes(cafe.area)) ?? [],
  });
  const places: { area: Area; cafes: number; whole: boolean }[] = [
    ...(search.city
      ? [{ area: areaOf(search.city.name, []), cafes: search.city.cafes, whole: true }]
      : []),
    ...search.groups.map(({ name, areas, cafes }) => ({
      area: areaOf(name, areas),
      cafes,
      whole: false,
    })),
    ...search.neighbourhoods.map(({ name, cafes }) => ({
      area: areaOf(name, [name]),
      cafes,
      whole: false,
    })),
  ];
  if (places.length > 0) title('Areas');
  places.forEach((place, i) =>
    items.push({ kind: 'area', key: `area ${i} ${place.area.name}`, first: i === 0, ...place }),
  );
  if (search.inArea) {
    title(`Cafés in ${search.inArea.area}`);
    const own = search.inArea.areas.length === 1;
    inArea.forEach((cafe, i) =>
      items.push({ kind: 'cafe', key: cafe.id, cafe, own, first: i === 0 }),
    );
  }
  if (search.named.length > 0) {
    title(search.inArea ? 'Other cafés' : 'Cafés');
    search.named.forEach((cafe, i) =>
      items.push({ kind: 'cafe', key: cafe.id, cafe, own: false, first: i === 0 }),
    );
    if (search.namedTotal > search.named.length)
      items.push({
        kind: 'more',
        key: 'more',
        text: `These are the first ${search.named.length} of ${countWords(search.namedTotal)}. Type more of the name to find yours.`,
      });
  }
  if (tell) items.push({ kind: 'tell', key: 'tell' });
  return items;
}

const keyOf = (item: Item) => item.key;

export function SearchResults({
  search,
  inArea,
  rows,
  gutter,
  onArea,
  onTell,
}: {
  search: CafeSearch;
  inArea: readonly MapCafe[];
  /** `home`: the area you are in, which a café in it does not say. */
  rows: Pick<RowsOf, 'now' | 'home' | 'onOpen'>;
  gutter: number;
  /** An area picked: its list; null for the whole city. */
  onArea: (area: Area | null) => void;
  /** Only names like the one typed were found: the way to say that theirs is missing. */
  onTell?: () => void;
}) {
  const tell = onTell !== undefined;
  const items = useMemo(() => foundItems(search, inArea, tell), [search, inArea, tell]);
  const { now, home, onOpen } = rows;
  const { query } = search;
  const renderItem = useCallback(
    ({ item }: { item: Item }) => {
      switch (item.kind) {
        case 'title':
          return (
            <Label
              weight="semibold"
              color="textMuted"
              accessibilityRole="header"
              style={item.later ? styles.later : null}
            >
              {item.text}
            </Label>
          );
        case 'area':
          return (
            <AreaRow
              name={item.area.name}
              cafes={item.cafes}
              query={query}
              first={item.first}
              onPress={() => onArea(item.whole ? null : item.area)}
            />
          );
        case 'cafe':
          // Under the name of its one area a café does not say it again.
          return rowOf(
            { now, home: item.own ? item.cafe.area : home, onOpen },
            item.cafe,
            item.first,
          );
        case 'more':
          return (
            <Body small color="textMuted" testID="search-more" style={styles.more}>
              {item.text}
            </Body>
          );
        case 'tell':
          return (
            <Pressable
              testID="search-tell"
              accessibilityRole="button"
              accessibilityLabel={TELL_US}
              onPress={onTell}
              style={({ pressed }) => [list.showAll, styles.tell, pressed ? list.pressed : null]}
            >
              <Text weight="semibold">{TELL_US}</Text>
            </Pressable>
          );
      }
    },
    [now, home, onOpen, query, onArea, onTell],
  );
  return (
    <FlatList
      {...LONG_LIST}
      testID="search-results"
      style={list.scroll}
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[list.content, { paddingHorizontal: gutter }]}
      data={items}
      renderItem={renderItem}
      keyExtractor={keyOf}
    />
  );
}

function AreaRow({
  name,
  cafes,
  query,
  first,
  onPress,
}: {
  name: string;
  cafes: number;
  query: string;
  first: boolean;
  onPress: () => void;
}) {
  const count = countWords(cafes);
  return (
    <PressableScale
      testID={`search-area-${name}`}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${count}`}
      accessibilityHint="Shows its cafés"
      onPress={onPress}
      style={[styles.area, first ? list.rowFirst : null]}
    >
      <View style={styles.areaIcon}>
        <Icon icon={MapPin} size="inline" />
      </View>
      <Text style={list.grow}>
        {matchParts(name, query).map((part, k) =>
          part.match ? (
            <Text key={k} weight="semibold">
              {part.text}
            </Text>
          ) : (
            part.text
          ),
        )}
      </Text>
      <Body small color="textMuted" tabular>
        {count}
      </Body>
    </PressableScale>
  );
}

/** Over the last list when search has no answer: without internet (8.20), or from our side. */
export function SearchDown({ offline, saved }: { offline: boolean; saved: boolean }) {
  const strong = offline ? 'No connection.' : 'Search did not load.';
  const text = offline ? 'Search needs the internet.' : 'The problem is on our side.';
  return (
    <View>
      <View
        testID="search-down"
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${strong} ${text}`}
        style={styles.down}
      >
        <Icon icon={offline ? WifiOff : CircleAlert} size="inline" color="caution" />
        <View style={list.grow}>
          <Text weight="semibold">{strong}</Text>
          <Body small>{text}</Body>
        </View>
      </View>
      {saved ? (
        <Label weight="semibold" color="textMuted" accessibilityRole="header">
          Saved list
        </Label>
      ) : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  field: {
    flex: 1,
    minWidth: 0,
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 14,
    borderRadius: radii.inner,
    borderWidth: borderWidth.strong,
    borderColor: colors.text,
    backgroundColor: colors.surfaceInner,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: space[2],
    color: colors.text,
    ...typeScale.body,
  },
  clear: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    marginVertical: -borderWidth.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancel: {
    minWidth: 60,
    minHeight: tapTarget.regular,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  later: {
    marginTop: space[4],
  },
  area: {
    minHeight: 56,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  // As wide as a café's icon, so the names stand under each other.
  areaIcon: {
    width: ROW_ICON,
    alignItems: 'center',
  },
  more: {
    paddingVertical: space[3],
  },
  tell: {
    marginTop: space[4],
  },
  down: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingBottom: space[3],
  },
});
