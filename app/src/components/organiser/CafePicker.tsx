// Which café an event is at (13.5): every café in the app, the ones the community has met at before on top
// and the rest nearest first, with a search over them. One with a punch card and one without look the
// same. A city has some hundreds: only the rows near the screen are drawn, and the search runs here.
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MapCafe } from '../../data';
import { walkText } from '../../lib/cafe';
import { hutTone } from '../../lib/map/cafes';
import { matchOf } from '../../lib/search';
import { borderWidth, colors, screenGutter, space, tapTarget } from '../../theme';
import { AboveKeyboard } from '../AboveKeyboard';
import { MissingSent, TellUs } from '../explore/MissingCafe';
import { LONG_LIST } from '../explore/RankedRows';
import { SearchField, TELL_US } from '../explore/SearchPanel';
import { CafeIcon, Heading, Label, PartsText, PressableScale, Text } from '../ui';
import { Radio, useStepBack } from './parts';

/** The cafés the community has met at, in the order given, then the rest, nearest first. */
export function cafeOrder<T extends Pick<MapCafe, 'id' | 'walkMinutes'>>(
  cafes: readonly T[],
  theirs: readonly string[],
): T[] {
  const walk = (c: T) => c.walkMinutes ?? Number.MAX_SAFE_INTEGER;
  const byId = new Map(cafes.map((c) => [c.id, c]));
  const own = [...new Set(theirs)].flatMap((id) => byId.get(id) ?? []);
  const ownIds = new Set(own.map((c) => c.id));
  return [...own, ...cafes.filter((c) => !ownIds.has(c.id)).sort((a, b) => walk(a) - walk(b))];
}

const AREA_FITS = 3;

/** What fits the search by its name or its area, the best first; equals stay in their order. */
export function findCafes(cafes: readonly MapCafe[], query: string): MapCafe[] {
  return cafes
    .map((cafe) => {
      const names = [matchOf(cafe.name, query), matchOf(cafe.shortName, query)];
      const fits = [...names, matchOf(cafe.area, query) === null ? null : AREA_FITS];
      return { cafe, fit: Math.min(...fits.map((one) => one ?? Infinity)) };
    })
    .filter(({ fit }) => fit < Infinity)
    .sort((a, b) => a.fit - b.fit)
    .map(({ cafe }) => cafe);
}

type Item =
  | { kind: 'title'; key: string; text: string }
  | { kind: 'cafe'; key: string; cafe: MapCafe; first: boolean }
  | { kind: 'tell'; key: string };

/** The list as it stands: two parts, or what was found. */
export function pickerItems(cafes: readonly MapCafe[], theirs: number, query: string): Item[] {
  const rows = (some: readonly MapCafe[]) =>
    some.map((cafe, i): Item => ({ kind: 'cafe', key: cafe.id, cafe, first: i === 0 }));
  if (query) {
    const found = findCafes(cafes, query);
    return found.length > 0 ? [...rows(found), { kind: 'tell', key: 'tell' }] : [];
  }
  const own = cafes.slice(0, theirs);
  const rest = cafes.slice(theirs);
  const near = rest.some((c) => c.walkMinutes !== null);
  return [
    ...(own.length > 0
      ? [{ kind: 'title', key: 'own', text: 'Where you have met' } as const, ...rows(own)]
      : []),
    ...(rest.length > 0
      ? [
          { kind: 'title', key: 'rest', text: near ? 'Nearest first' : 'All cafés' } as const,
          ...rows(rest),
        ]
      : []),
  ];
}

function CafeRow({
  cafe,
  on,
  first,
  onPick,
}: {
  cafe: MapCafe;
  on: boolean;
  first: boolean;
  onPick: (cafe: MapCafe) => void;
}) {
  const line = [cafe.area, walkText(cafe.walkMinutes)].filter(Boolean).join(' · ');
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${cafe.name}, ${line}`}
      onPress={() => onPick(cafe)}
      style={[styles.row, first ? null : styles.divider]}
      testID={`cafe-${cafe.id}`}
    >
      <CafeIcon cafe={cafe} tone={hutTone(cafe)} width={60} />
      <View style={styles.words}>
        <Heading level="section">{cafe.name}</Heading>
        <PartsText beside={80} variant="small" color="textMuted" tabular>
          {line}
        </PartsText>
      </View>
      <Radio on={on} />
    </PressableScale>
  );
}

const keyOf = (item: Item) => item.key;

export function CafePicker({
  cafes,
  theirs,
  value,
  onBack,
  onPick,
}: {
  /** In the order they show (`cafeOrder`). */
  cafes: readonly MapCafe[];
  /** How many of them, from the first, the community has met at. */
  theirs: number;
  value: string | null;
  onBack: () => void;
  onPick: (cafe: MapCafe) => void;
}) {
  const insets = useSafeAreaInsets();
  const gutter = screenGutter(useWindowDimensions().width);
  const [query, setQuery] = useState('');
  /** "Tell us" was tapped under names like the one typed. */
  const [telling, setTelling] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const typed = query.trim();
  const items = useMemo(() => pickerItems(cafes, theirs, typed), [cafes, theirs, typed]);
  const list = useCallback(() => {
    setSent(null);
    setTelling(false);
    setQuery('');
  }, []);
  useStepBack(sent !== null || telling ? list : onBack);
  const search = (next: string) => {
    setTelling(false);
    setQuery(next);
  };
  const renderItem = useCallback(
    ({ item }: { item: Item }) => {
      switch (item.kind) {
        case 'title':
          return (
            <Label
              weight="semibold"
              color="textMuted"
              accessibilityRole="header"
              style={styles.title}
            >
              {item.text}
            </Label>
          );
        case 'cafe':
          return (
            <CafeRow
              cafe={item.cafe}
              on={item.cafe.id === value}
              first={item.first}
              onPick={onPick}
            />
          );
        case 'tell':
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={TELL_US}
              onPress={() => setTelling(true)}
              style={styles.tell}
              testID="picker-tell"
            >
              <Text weight="semibold">{TELL_US}</Text>
            </Pressable>
          );
      }
    },
    [value, onPick],
  );

  if (sent !== null) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]} testID="cafe-picker">
        <MissingSent name={sent} back="Back to the cafés" onMap={list} />
      </View>
    );
  }
  return (
    <AboveKeyboard
      style={[styles.screen, { paddingTop: insets.top + space[2] }]}
      testID="cafe-picker"
    >
      <View style={{ paddingHorizontal: gutter }}>
        <SearchField query={query} autoFocus={false} onQuery={search} onCancel={onBack} />
      </View>
      {typed && (telling || items.length === 0) ? (
        // They are signed in: nobody else gets here.
        <TellUs key={typed} query={typed} onSent={setSent} onSignIn={() => {}} />
      ) : (
        <FlatList
          {...LONG_LIST}
          style={styles.list}
          contentContainerStyle={{
            paddingHorizontal: gutter,
            paddingBottom: insets.bottom + space[4],
          }}
          data={items}
          renderItem={renderItem}
          keyExtractor={keyOf}
          testID="picker-list"
        />
      )}
    </AboveKeyboard>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  list: {
    flex: 1,
  },
  title: {
    paddingTop: space[4],
    paddingBottom: space[1],
  },
  row: {
    minHeight: 80,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  divider: {
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  words: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  tell: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
});
