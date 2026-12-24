// Search on the ranked list (canvas 5b and 5c): the field with Clear and Cancel, then the
// neighbourhoods found with their café counts, the cafés in the first of them, and cafés found by
// name elsewhere. With nothing typed it lists the city and every neighbourhood, so Change can pick
// one. When nothing matches, it says so and offers Clear search (5c).
import { Check, Map as MapIcon, Search, X, ZoomOut } from 'lucide-react-native';
import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { CafeSearch, MapCafe, Neighbourhood } from '../../data';
import { hoursStatus } from '../../lib/cafe';
import { cafesWord, hutTone } from '../../lib/map/cafes';
import { listMeta, searchRank, spokenRow } from '../../lib/rankedList';
import { foundNothing, matchParts } from '../../lib/search';
import { borderWidth, colors, radii, space, tapTarget, typeScale } from '../../theme';
import { Body, CafeIcon, Heading, Icon, Label, PressableScale, Text } from '../ui';
import { rowEntering, rowExiting } from './listMotion';

/** The words on the field, for a screen reader and as its hint while it is empty. */
export const SEARCH_LABEL = 'Search cafés or neighbourhoods';

/** A neighbourhood row (canvas 5b: 56) and a café row (64). */
const HOOD_ROW = 56;
const CAFE_ROW = 64;
export const SEARCH_ICON = 40;

/** What is picked now, so Change can mark it: a neighbourhood's name, or null for the city. */
export type Picked = { area: string | null };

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
  useEffect(() => {
    if (autoFocus) field.current?.focus();
  }, [autoFocus]);

  return (
    <View style={styles.bar}>
      <View style={styles.field}>
        <Icon icon={Search} size="inline" color="textMuted" />
        <TextInput
          ref={field}
          testID="search-field"
          accessibilityLabel={SEARCH_LABEL}
          placeholder={SEARCH_LABEL}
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
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={4}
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
        accessibilityRole="button"
        accessibilityLabel="Cancel"
        onPress={onCancel}
        style={({ pressed }) => [styles.cancel, pressed ? styles.pressed : null]}
      >
        <Text variant="small" weight="semibold">
          Cancel
        </Text>
      </Pressable>
    </View>
  );
}

export function SearchResults({
  search,
  picked,
  reduceMotion,
  onPick,
  onCafe,
  onClear,
}: {
  search: CafeSearch;
  picked: Picked;
  reduceMotion: boolean;
  /** A neighbourhood picked: its ranked list; null for the whole city. */
  onPick: (area: string | null) => void;
  onCafe: (cafe: MapCafe) => void;
  onClear: () => void;
}) {
  if (foundNothing(search)) {
    return <NoResults query={search.query} onClear={onClear} />;
  }
  const hoods: (Neighbourhood & { city: boolean })[] = [
    ...(search.city ? [{ ...search.city, city: true }] : []),
    ...search.neighbourhoods.map((hood) => ({ ...hood, city: false })),
  ];
  const rows = (cafes: MapCafe[], withArea: boolean) =>
    cafes.map((cafe) => (
      <Animated.View
        key={cafe.id}
        entering={rowEntering(reduceMotion)}
        exiting={rowExiting(reduceMotion)}
      >
        <CafeRow cafe={cafe} now={search.clock} withArea={withArea} onPress={onCafe} />
      </Animated.View>
    ));

  return (
    <ScrollView
      testID="search-results"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="on-drag"
      contentContainerStyle={styles.results}
    >
      {hoods.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle>Neighbourhoods</SectionTitle>
          {hoods.map((hood) => {
            const area = hood.city ? null : hood.name;
            return (
              <Animated.View
                key={hood.city ? '(city)' : hood.name}
                entering={rowEntering(reduceMotion)}
                exiting={rowExiting(reduceMotion)}
              >
                <HoodRow
                  name={hood.city ? `All of ${hood.name}` : hood.name}
                  cafes={hood.cafes}
                  query={search.query}
                  picked={picked.area === area}
                  onPress={() => onPick(area)}
                />
              </Animated.View>
            );
          })}
        </View>
      ) : null}

      {search.inArea ? (
        <View style={styles.section}>
          <SectionTitle>{`Cafés in ${search.inArea.area}`}</SectionTitle>
          {rows(search.inArea.cafes, false)}
        </View>
      ) : null}

      {search.named.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle>{search.inArea ? 'Other cafés' : 'Cafés'}</SectionTitle>
          {rows(search.named, true)}
        </View>
      ) : null}
    </ScrollView>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Label weight="semibold" color="textMuted" accessibilityRole="header">
      {children}
    </Label>
  );
}

function HoodRow({
  name,
  cafes,
  query,
  picked,
  onPress,
}: {
  name: string;
  cafes: number;
  query: string;
  picked: boolean;
  onPress: () => void;
}) {
  const count = `${cafes} ${cafesWord(cafes)}`;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${count}`}
      accessibilityState={{ selected: picked }}
      accessibilityHint="Shows its cafés, best ranked first"
      onPress={onPress}
      style={styles.hood}
    >
      <Icon icon={MapIcon} size="inline" color="white" />
      <Text style={styles.grow}>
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
      {picked ? <Icon icon={Check} size="small" /> : null}
      <Body small color="textMuted" tabular>
        {count}
      </Body>
    </PressableScale>
  );
}

function CafeRow({
  cafe,
  now,
  withArea,
  onPress,
}: {
  cafe: MapCafe;
  now: number;
  withArea: boolean;
  onPress: (cafe: MapCafe) => void;
}) {
  return (
    <PressableScale
      testID={`search-row-${cafe.id}`}
      accessibilityRole="button"
      accessibilityLabel={spokenRow(cafe, now, { scale: 'area', withArea, card: false })}
      accessibilityHint="Opens the café page"
      onPress={() => onPress(cafe)}
      style={styles.cafe}
    >
      <CafeIcon
        cafe={cafe}
        width={SEARCH_ICON}
        tone={hutTone(cafe)}
        closed={hoursStatus(cafe, now) === 'closed'}
      />
      <View style={styles.grow}>
        <Text weight="semibold">{cafe.name}</Text>
        <Body small color="textMuted">
          {listMeta(cafe, now, withArea)}
        </Body>
      </View>
      <Body small color="white" tabular>
        {searchRank(cafe)}
      </Body>
    </PressableScale>
  );
}

/** Canvas 5c: nothing matches. */
function NoResults({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <ScrollView
      testID="search-empty"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={styles.empty}
    >
      <View style={styles.emptyIcon}>
        <Icon icon={ZoomOut} size="regular" color="textMuted" />
      </View>
      <Heading level="section" accessibilityRole="header" style={styles.centred}>
        {`No cafés match "${query.trim()}"`}
      </Heading>
      <Body color="textMuted" style={styles.centred}>
        Check the spelling, or search by neighbourhood. Commotion adds partner cafés one at a time,
        so yours may not be here yet.
      </Body>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Clear search"
        onPress={onClear}
        style={({ pressed }) => [styles.clearSearch, pressed ? styles.pressed : null]}
      >
        <Text weight="semibold">Clear search</Text>
      </Pressable>
    </ScrollView>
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
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 14,
    paddingRight: space[1],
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
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.iconTile,
  },
  cancel: {
    minHeight: tapTarget.regular,
    paddingLeft: space[2],
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.88,
  },
  results: {
    gap: space[5],
    paddingBottom: space[6],
  },
  section: {
    gap: space[2],
  },
  grow: {
    flex: 1,
    minWidth: 0,
  },
  hood: {
    minHeight: HOOD_ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: 14,
    paddingVertical: space[2],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  cafe: {
    minHeight: CAFE_ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  empty: {
    marginTop: 72,
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: space[3],
    paddingBottom: space[6],
  },
  emptyIcon: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  centred: {
    textAlign: 'center',
  },
  clearSearch: {
    marginTop: space[2],
    minHeight: tapTarget.regular,
    paddingHorizontal: space[5],
    justifyContent: 'center',
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
});
