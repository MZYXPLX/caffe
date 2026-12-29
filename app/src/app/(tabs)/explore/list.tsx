// Explore as a ranked list (canvas 5a), reached from the map's list button: search, the Map and
// List switch, the filters the map shares, the mini map, and the cafés of a neighbourhood (or the
// whole city) best ranked first. Tapping the search box turns the screen into search (5b, 5c);
// Change opens the same, listing every neighbourhood. A row opens the café's full page, where
// Check in and Route are. Rank is never paid for: it comes from verified visitors' reviews.
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Bell, CircleAlert, Search, WifiOff } from 'lucide-react-native';
import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, { FadeIn, LayoutAnimationConfig } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LogoMark } from '../../../components/brand/LogoMark';
import { rowEntering } from '../../../components/explore/listMotion';
import { MiniMap } from '../../../components/explore/MiniMap';
import { ListHeading, NewLine, NoneShown, RankedRow } from '../../../components/explore/RankedRows';
import {
  SEARCH_LABEL,
  SearchField,
  SearchResults,
  type Picked,
} from '../../../components/explore/SearchPanel';
import { useExploreState } from '../../../components/explore/selection';
import { ViewSwitch } from '../../../components/explore/ViewSwitch';
import {
  ListHeadingOutline,
  RankedListOutline,
  SearchOutline,
} from '../../../components/outlines/explore';
import { NoticeBox, ReadFailed } from '../../../components/states';
import { Body, FilterChip, Icon, Text } from '../../../components/ui';
import {
  dataNow,
  useCafeSearch,
  useRankedCafes,
  type ListScope,
  type MapCafe,
} from '../../../data';
import { WalletTicket } from '../../../components/WalletTicket';
import { useNoInternet } from '../../../lib/connection';
import { haptics } from '../../../lib/haptics';
import { NO_FILTERS, type Filters } from '../../../lib/map/cafes';
import { previewOpenNow } from '../../../lib/preview';
import { placeIn, scaleOf, shownInList } from '../../../lib/rankedList';
import { useReduceMotion } from '../../../lib/useReduceMotion';
import {
  borderWidth,
  colors,
  duration,
  explore,
  logo,
  radii,
  screenGutter,
  space,
  tapTarget,
} from '../../../theme';

/** Above this text size, or on a short screen, the top scrolls with the list to leave it room. */
const FIXED_TOP_MAX_FONT_SCALE = 1.3;
const FIXED_TOP_MIN_HEIGHT = 640;
/**
 * A whole city can be a hundred cafés. The list opens with more rows than the tallest phone shows,
 * and as many again come each time the end is less than two screens away.
 */
const ROWS_AT_ONCE = 12;

type Params = {
  /** A neighbourhood to rank; the customer's own when absent. */
  area?: string;
  /** `city`: the whole city. */
  scope?: string;
  /** Opens in search with this typed. */
  search?: string;
  /** Preview only: opens in search, with nothing typed yet. */
  typing?: string;
  /** Preview only: Open now on to begin with, as board 5a draws it. */
  open?: string;
  /** Preview only: start afresh each time. */
  at?: string;
};

function startScope({ area, scope }: Params): ListScope {
  if (scope === 'city') return { kind: 'city' };
  return area ? { kind: 'area', area } : { kind: 'nearby' };
}

export default function CafeListScreen() {
  const params = useLocalSearchParams<Params>();
  // A state chosen on the preview page starts afresh each time.
  return (
    <CafeList
      key={[params.at, params.area, params.scope, params.search, params.typing].join(' ')}
      params={params}
    />
  );
}

function CafeList({ params }: { params: Params }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const gutter = screenGutter(window.width);
  const motion = useReduceMotion();
  // Until the phone says, keep still.
  const reduceMotion = motion !== false;
  const { filters, setFilters, select, setFocusOn } = useExploreState();

  const [scope, setScope] = useState<ListScope>(() => startScope(params));
  const [searching, setSearching] = useState((params.search ?? params.typing) !== undefined);
  const [query, setQuery] = useState(params.search ?? '');
  const [typeAtOnce, setTypeAtOnce] = useState(false);

  // The preview page opens the list as the board draws it: no café picked, Open now on.
  useEffect(() => {
    if (params.at === undefined) return;
    select(null);
    setFilters({ ...NO_FILTERS, openNow: previewOpenNow(params.open) });
    // Only a new preview starts over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.at]);

  const loaded = useRankedCafes(scope);
  const list = loaded.status === 'ready' ? loaded.data : null;
  const shown = useMemo(() => (list ? shownInList(list, filters) : []), [list, filters]);
  const scale = list ? scaleOf(list) : 'area';
  // 8.7, odd case: with some cafés ranked, the new ones go on under a line.
  const firstNew = shown.findIndex((cafe) => placeIn(cafe, scale) === null);

  // Rows from `scrolledTo` on came by scrolling: they are simply there, where a filter's fade in.
  const [drawn, setDrawn] = useState({ rows: ROWS_AT_ONCE, scrolledTo: ROWS_AT_ONCE });
  const count = shown.length;
  const onScroll = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
      const left = contentSize.height - contentOffset.y - layoutMeasurement.height;
      if (left > 2 * layoutMeasurement.height) return;
      setDrawn((now) =>
        now.rows >= count ? now : { rows: now.rows + ROWS_AT_ONCE, scrolledTo: now.rows },
      );
    },
    [count],
  );

  const changeFilters = useCallback(
    (next: Filters) => {
      haptics.light();
      setDrawn(({ rows }) => ({ rows, scrolledTo: rows }));
      setFilters(next);
    },
    [setFilters],
  );

  // Cast: typed routes are generated by the dev server and are absent in CI.
  const toMap = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/explore' as Href);
  }, [router]);

  const openCafe = useCallback(
    (cafe: MapCafe) => {
      router.push({ pathname: '/explore/cafe/[id]', params: { id: cafe.id } } as unknown as Href);
    },
    [router],
  );

  function search(typing: boolean) {
    setQuery('');
    setTypeAtOnce(typing);
    setSearching(true);
  }

  const leaveSearch = useCallback(() => {
    setSearching(false);
    setQuery('');
  }, []);

  function pick(area: string | null) {
    setScope(area === null ? { kind: 'city' } : { kind: 'area', area });
    setDrawn({ rows: ROWS_AT_ONCE, scrolledTo: ROWS_AT_ONCE });
    leaveSearch();
  }

  // Android back leaves search before it leaves the list.
  useFocusEffect(
    useCallback(() => {
      if (!searching) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        leaveSearch();
        return true;
      });
      return () => sub.remove();
    }, [searching, leaveSearch]),
  );

  const picked: Picked = {
    area: scope.kind === 'area' ? scope.area : scope.kind === 'city' ? null : (list?.area ?? null),
  };

  if (searching) {
    return (
      <View testID="cafe-search" style={[styles.screen, { paddingTop: insets.top + space[2] }]}>
        <Animated.View
          entering={FadeIn.duration(duration.fast)}
          style={[styles.search, { paddingHorizontal: gutter }]}
        >
          <SearchField
            query={query}
            autoFocus={typeAtOnce}
            onQuery={setQuery}
            onCancel={leaveSearch}
          />
          <SearchBody
            query={query}
            picked={picked}
            reduceMotion={reduceMotion}
            onPick={pick}
            onCafe={openCafe}
            onClear={() => setQuery('')}
            lastList={shown}
          />
        </Animated.View>
      </View>
    );
  }

  const first = shown[0] ?? null;
  const top = (
    <View style={styles.top}>
      <Pressable
        accessibilityRole="search"
        accessibilityLabel={SEARCH_LABEL}
        onPress={() => search(true)}
        style={({ pressed }) => [styles.searchBox, pressed ? styles.pressed : null]}
      >
        <Icon icon={Search} size="inline" color="textMuted" />
        <Body color="textMuted" style={styles.grow}>
          {SEARCH_LABEL}
        </Body>
      </Pressable>

      <View style={styles.controls}>
        <ViewSwitch
          current="list"
          reduceMotion={reduceMotion}
          onChange={(view) => view === 'map' && toMap()}
        />
        {/* The chips scroll sideways when large text makes them wider than the screen. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.grow}
          contentContainerStyle={styles.chips}
        >
          <FilterChip
            compact
            label="Open now"
            selected={filters.openNow}
            onPress={() => changeFilters({ ...filters, openNow: !filters.openNow })}
          />
          <FilterChip
            compact
            label="My cards"
            selected={filters.myCards}
            onPress={() => changeFilters({ ...filters, myCards: !filters.myCards })}
          />
        </ScrollView>
      </View>

      <MiniMap
        cafes={shown}
        rank={first ? placeIn(first, scale) : null}
        now={list?.clock ?? 0}
        onOpen={() => {
          if (first) setFocusOn(first.id);
          toMap();
        }}
      />

      {list ? (
        <ListHeading list={list} onChange={() => search(false)} />
      ) : loaded.status === 'loading' ? (
        <ListHeadingOutline />
      ) : null}
    </View>
  );

  const rows: ReactNode =
    loaded.status === 'loading' ? (
      <RankedListOutline />
    ) : loaded.status === 'error' ? (
      <ReadFailed />
    ) : !list ? (
      <Body color="textMuted">No partner cafés here yet.</Body>
    ) : shown.length === 0 ? (
      <NoneShown onShowAll={() => changeFilters(NO_FILTERS)} />
    ) : (
      // A new list arrives as it is; only a filter moves rows.
      <LayoutAnimationConfig skipEntering key={`${list.area ?? ''} ${list.city}`}>
        <View testID="ranked-list" accessibilityRole="list" style={styles.rows}>
          {shown.slice(0, drawn.rows).map((cafe, i) => (
            <Fragment key={cafe.id}>
              {i > 0 && i === firstNew ? <NewLine /> : null}
              <RankedRow
                cafe={cafe}
                now={list.clock}
                scale={scale}
                reduceMotion={reduceMotion}
                fadesIn={i < drawn.scrolledTo}
                onOpen={openCafe}
              />
            </Fragment>
          ))}
        </View>
      </LayoutAnimationConfig>
    );

  // The top stays in view while the list scrolls (canvas 5a), unless large text or a short screen
  // needs the room: then it scrolls too.
  const fixedTop =
    window.fontScale <= FIXED_TOP_MAX_FONT_SCALE && window.height >= FIXED_TOP_MIN_HEIGHT;
  const bar = (
    <TopBar gutter={gutter} onNotifications={() => router.navigate('/notifications' as Href)} />
  );

  return (
    <View testID="cafe-list" style={[styles.screen, { paddingTop: insets.top }]}>
      <Animated.View entering={FadeIn.duration(duration.fast)} style={styles.grow}>
        {fixedTop ? (
          <>
            {bar}
            <View style={{ paddingHorizontal: gutter }}>{top}</View>
            <ScrollView
              testID="list-scroll"
              style={styles.grow}
              onScroll={onScroll}
              scrollEventThrottle={100}
              contentContainerStyle={[styles.scroll, { paddingHorizontal: gutter }]}
            >
              {rows}
            </ScrollView>
          </>
        ) : (
          <ScrollView
            testID="list-scroll"
            style={styles.grow}
            onScroll={onScroll}
            scrollEventThrottle={100}
          >
            {bar}
            <View style={[styles.scroll, { paddingHorizontal: gutter }]}>
              {top}
              {rows}
            </View>
          </ScrollView>
        )}
      </Animated.View>
    </View>
  );
}

/** Search's results, read as the customer types. */
function SearchBody({
  query,
  picked,
  reduceMotion,
  onPick,
  onCafe,
  onClear,
  lastList,
}: {
  query: string;
  picked: Picked;
  reduceMotion: boolean;
  onPick: (area: string | null) => void;
  onCafe: (cafe: MapCafe) => void;
  onClear: () => void;
  /** The ranked list that was open, for a search that cannot run (8.8). */
  lastList: MapCafe[];
}) {
  const found = useCafeSearch(query);
  const offline = useNoInternet();
  const now = dataNow();
  if (found.status === 'loading') return <SearchOutline />;
  if (found.status === 'error') {
    return (
      <ScrollView testID="search-failed" keyboardShouldPersistTaps="handled">
        <View style={styles.rows}>
          {offline ? (
            <NoticeBox icon={WifiOff} strong="No internet." text="Search needs the internet." />
          ) : (
            <NoticeBox
              icon={CircleAlert}
              strong="Search did not load."
              text="The problem is on our side."
            />
          )}
          {lastList.map((cafe) => (
            <RankedRow
              key={cafe.id}
              cafe={cafe}
              now={now.getHours() * 60 + now.getMinutes()}
              scale="area"
              reduceMotion={reduceMotion}
              onOpen={onCafe}
            />
          ))}
        </View>
      </ScrollView>
    );
  }
  if (!found.data) return <Body color="textMuted">No partner cafés here yet.</Body>;
  return (
    <Animated.View entering={rowEntering(reduceMotion)} style={styles.grow}>
      <SearchResults
        search={found.data}
        picked={picked}
        reduceMotion={reduceMotion}
        onPick={onPick}
        onCafe={onCafe}
        onClear={onClear}
      />
    </Animated.View>
  );
}

/** The bar at the top, as on the map: "Explore cafés", the first version's ticket, notifications. */
function TopBar({ gutter, onNotifications }: { gutter: number; onNotifications?: () => void }) {
  return (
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
      <WalletTicket />
      {onNotifications ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          onPress={onNotifications}
          style={({ pressed }) => [styles.icon, pressed ? styles.iconPressed : null]}
        >
          <Icon icon={Bell} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  grow: {
    flex: 1,
    minWidth: 0,
  },
  search: {
    flex: 1,
    gap: space[5],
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
  top: {
    gap: 14,
    paddingTop: 14,
    paddingBottom: 14,
  },
  searchBox: {
    minHeight: tapTarget.regular,
    paddingVertical: space[1],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
  },
  pressed: {
    opacity: 0.88,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  chips: {
    gap: space[2],
    alignItems: 'center',
  },
  scroll: {
    paddingBottom: space[4],
  },
  rows: {
    gap: 10,
  },
});
