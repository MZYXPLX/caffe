// Explore as a list (boards 8.7 and 8.21), reached from the map's list button: every café of the city, with
// a punch card and without, nearest first or top rated, with the filters the map shares. The search box
// turns the screen into search (8.18, 8.8, 8.20), and so does the map's search button, which opens it with
// `type=1`. An area found becomes the list; a café nobody has goes to the team (8.9, 8.19). A row opens the
// café's full page. Rank is never paid for: it comes from visitors' reviews.
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  BackHandler,
  Keyboard,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AboveKeyboard } from '../../../components/AboveKeyboard';
import { ListTop, SearchBox } from '../../../components/explore/ListTop';
import { MissingSent, TellUs, type Missing } from '../../../components/explore/MissingCafe';
import {
  CafeRows,
  NoneShown,
  OrderSwitch,
  type RowsOf,
} from '../../../components/explore/RankedRows';
import {
  SearchDown,
  SearchField,
  SearchResults,
  type Area,
} from '../../../components/explore/SearchPanel';
import { useExploreState } from '../../../components/explore/selection';
import {
  ListOrderOutline,
  RankedListOutline,
  SearchOutline,
} from '../../../components/outlines/explore';
import { signInHref } from '../../../components/SignInGate';
import { ReadFailed, SavedLine } from '../../../components/states';
import { useSwipeStep } from '../../../components/SwipeBack';
import { Body } from '../../../components/ui';
import { useTightText } from '../../../components/ui/textScale';
import {
  useCafeSearch,
  useExplore,
  useVerification,
  type Explore,
  type MapCafe,
} from '../../../data';
import { useTurnOnLocation } from '../../../lib/askLocation';
import { cafeList, type ListOrder } from '../../../lib/cafeList';
import { closeSearch } from '../../../lib/closeNames';
import { useNoInternet } from '../../../lib/connection';
import { haptics } from '../../../lib/haptics';
import { keeps, NO_FILTERS, type Filters } from '../../../lib/map/cafes';
import { OnScreen } from '../../../lib/onScreen';
import { previewOpenNow } from '../../../lib/preview';
import { listLine, topOf } from '../../../lib/rankedList';
import { foundNothing, nameMatches, searchWords } from '../../../lib/search';
import { fadeTo } from '../../../lib/motion';
import { colors, screenGutter, space } from '../../../theme';

/** Above this text size, or on a short screen, the top scrolls with the list to leave it room. */
const FIXED_TOP_MAX_FONT_SCALE = 1.3;
const FIXED_TOP_MIN_HEIGHT = 640;
/** Search begins at the second letter (8.8). */
const LEAST_TYPED = 2;
/** The server is asked once the fingers rest this long. */
export const TYPING_MS = 150;

type Params = {
  /** Opens in search with this typed. */
  search?: string;
  /** `1`: opens in search, ready to type (the map's search button). */
  type?: string;
  /** Back from signing in: the missing café as it was typed on 8.9, and its area. */
  missing?: string;
  missingArea?: string;
  /** Preview only: the order to begin with, Open now on, or 8.19 for this name. */
  order?: string;
  open?: string;
  sent?: string;
  /** Preview only: start afresh each time. */
  at?: string;
};

export default function CafeListScreen() {
  const params = useLocalSearchParams<Params>();
  // A state chosen on the preview page starts afresh each time.
  return (
    <CafeList
      key={[params.at, params.search, params.type, params.missing].join(' ')}
      params={params}
    />
  );
}

/** The path that opens the list as it is now, with what was typed about a missing café. */
const backTo = (query: string, { name, area }: Missing) =>
  `/explore/list?${Object.entries({ search: query, missing: name, missingArea: area })
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&')}`;

function CafeList({ params }: { params: Params }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const gutter = screenGutter(window.width);
  const { filters, setFilters, select } = useExploreState();
  const turnOnLocation = useTurnOnLocation();
  const preview = params.at !== undefined;

  const [asked, setAsked] = useState<ListOrder>(
    preview && params.order === 'topRated' ? 'topRated' : 'nearest',
  );
  const [place, setPlace] = useState<Area | null>(null);
  const ready = params.type === '1';
  const [searching, setSearching] = useState(ready || params.search !== undefined);
  // From the map straight into search: Back goes there again, until Cancel has shown the list.
  const [fromMap, setFromMap] = useState(ready);
  const [typeAtOnce, setTypeAtOnce] = useState(ready);
  const [query, setQuery] = useState(params.search ?? '');
  const [sent, setSent] = useState<string | null>(preview ? (params.sent ?? null) : null);

  // The preview page opens the list as the board draws it: no café picked, the filters as given.
  useEffect(() => {
    if (!preview) return;
    select(null);
    setFilters({ ...NO_FILTERS, openNow: previewOpenNow(params.open) });
    // Only a new preview starts over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.at]);

  const loaded = useExplore();
  const offline = useNoInternet();
  const verified = useVerified();
  const explore = loaded.status === 'ready' ? loaded.data : null;
  const tight = useTightText();
  // Search says itself that there is no internet: no second line under the screen.
  const screen = useContext(OnScreen);
  useEffect(() => screen?.drawsLine(), [screen]);

  // Not verified, there is no Events filter (D125), and one left on does nothing.
  const on = useMemo<Filters>(
    () => ({ ...filters, events: filters.events && verified === true }),
    [filters, verified],
  );
  const list = useMemo(
    () => (explore ? cafesOf(explore, asked, place) : null),
    [explore, asked, place],
  );
  const shown = useMemo(
    () =>
      explore && list && (on.openNow || on.myCards || on.events)
        ? list.cafes.filter((cafe) => keeps(explore, on, cafe))
        : (list?.cafes ?? []),
    [explore, list, on],
  );

  // Cast: typed routes are generated by the dev server and are absent in CI.
  const toMap = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/explore' as Href);
  }, [router]);

  const openCafe = useCallback(
    (cafe: MapCafe) => {
      Keyboard.dismiss();
      router.push({ pathname: '/explore/cafe/[id]', params: { id: cafe.id } } as unknown as Href);
    },
    [router],
  );

  const order = list?.order ?? 'nearest';
  const located = explore?.position != null;
  const rowsOf = useCallback(
    (explore: Explore, cafes: readonly MapCafe[], within: Area | null): RowsOf => {
      const one = within?.areas.length === 1 ? within.areas[0]! : null;
      return {
        now: explore.clock,
        // A café outside your area says where it is (8.7). With location off that is every café.
        home: one ?? (explore.position ? explore.area : null),
        top:
          order === 'topRated'
            ? topOf(cafes, within?.areas, within?.name ?? explore.city)
            : undefined,
        onOpen: openCafe,
      };
    },
    [order, openCafe],
  );
  const rows = useMemo(
    () => (explore && list ? rowsOf(explore, list.cafes, place) : null),
    [explore, list, place, rowsOf],
  );

  const changeFilters = (next: Filters) => {
    haptics.light();
    setFilters(next);
  };
  const changeOrder = () =>
    located ? setAsked(order === 'nearest' ? 'topRated' : 'nearest') : turnOnLocation();

  const startSearch = () => {
    setQuery('');
    setTypeAtOnce(true);
    setSearching(true);
  };
  const leaveSearch = useCallback(() => {
    Keyboard.dismiss();
    setFromMap(false);
    setSearching(false);
    setQuery('');
  }, []);
  const every = () => {
    setPlace(null);
    setQuery('');
  };
  const pick = useCallback((area: Area | null) => {
    Keyboard.dismiss();
    setTypeAtOnce(false);
    setPlace(area);
    setSearching(false);
  }, []);

  // Back undoes one step here before it leaves for the map: an area goes back to what was found.
  const stepBack = useMemo(() => {
    if (sent !== null) return toMap;
    if (searching) return fromMap ? null : leaveSearch;
    if (!place || !query) return null;
    return () => {
      setPlace(null);
      setSearching(true);
    };
  }, [sent, searching, fromMap, place, query, toMap, leaveSearch]);
  useSwipeStep(stepBack);
  useFocusEffect(
    useCallback(() => {
      if (!stepBack) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        stepBack();
        return true;
      });
      return () => sub.remove();
    }, [stepBack]),
  );

  const orderSwitch = <OrderSwitch order={order} located={located} onPress={changeOrder} />;

  if (sent !== null) return <MissingSent name={sent} onMap={toMap} />;

  if (searching) {
    const typed = query.trim();
    const lastRows = explore ? rowsOf(explore, list?.cafes ?? [], place) : null;
    // Without internet the phone still finds what it has saved.
    const saved = list?.cafes.filter((cafe) =>
      [cafe.name, cafe.shortName, cafe.area].some((name) => nameMatches(name, typed)),
    );
    return (
      <AboveKeyboard
        inTab
        testID="cafe-search"
        style={[styles.screen, { paddingTop: insets.top + space[2] }]}
      >
        <Arrive style={styles.search}>
          <View style={{ paddingHorizontal: gutter }}>
            <SearchField
              query={query}
              autoFocus={typeAtOnce}
              onQuery={setQuery}
              onCancel={leaveSearch}
            />
          </View>
          {offline || typed.length < LEAST_TYPED ? (
            // 8.18 and 8.20: the list as it was, whatever the filters, which do not show here.
            lastRows && list ? (
              <CafeRows
                testID="search-list"
                cafes={offline && saved?.length ? saved : list.cafes}
                rows={lastRows}
                gutter={gutter}
                header={
                  offline ? (
                    <SearchDown offline saved />
                  ) : (
                    <OrderSwitch order={order} located={located} />
                  )
                }
              />
            ) : (
              <View style={[styles.grow, { paddingHorizontal: gutter }]}>
                {offline ? (
                  <SearchDown offline saved={false} />
                ) : loaded.status === 'loading' ? (
                  <RankedListOutline />
                ) : null}
              </View>
            )
          ) : (
            <Found
              query={typed}
              explore={explore}
              order={asked}
              gutter={gutter}
              lastList={list && lastRows ? { cafes: list.cafes, rows: lastRows } : null}
              start={
                params.missing === undefined || typed !== params.search
                  ? undefined
                  : { name: params.missing, area: params.missingArea ?? '' }
              }
              onArea={pick}
              onCafe={openCafe}
              onSent={(name) => {
                Keyboard.dismiss();
                setSent(name);
              }}
              onSignIn={(missing) => router.push(signInHref(backTo(typed, missing)))}
            />
          )}
        </Arrive>
      </AboveKeyboard>
    );
  }

  const top = (
    <View>
      <ListTop
        line={
          explore
            ? listLine(explore, on, { order, place: place?.name ?? null, shown, tight })
            : null
        }
        gutter={gutter}
        filters={on}
        events={verified}
        onFilters={changeFilters}
        onNotifications={() => router.navigate('/notifications' as Href)}
      />
      <SearchBox
        place={place?.name ?? null}
        gutter={gutter}
        onSearch={startSearch}
        onClear={every}
        onMap={toMap}
      />
      <View style={[styles.under, { paddingHorizontal: gutter }]}>
        <SavedLine loaded={loaded} what="the list" />
        {explore ? orderSwitch : loaded.status === 'loading' ? <ListOrderOutline /> : null}
      </View>
    </View>
  );
  // The top stays in view while the list scrolls, unless large text or a short screen needs the room.
  const fixedTop =
    window.fontScale <= FIXED_TOP_MAX_FONT_SCALE && window.height >= FIXED_TOP_MIN_HEIGHT;
  const header = fixedTop ? null : <View style={{ marginHorizontal: -gutter }}>{top}</View>;
  // Another order, area or filter is another list: it takes the old one's place with a cross-fade.
  const which = [order, place?.name, on.openNow, on.myCards, on.events].join(' ');

  return (
    <View testID="cafe-list" style={[styles.screen, { paddingTop: insets.top }]}>
      <Arrive style={styles.grow}>
        {fixedTop ? top : null}
        {rows ? (
          <Arrive key={fixedTop ? which : 'one'} style={styles.grow}>
            <CafeRows
              cafes={shown}
              rows={rows}
              gutter={gutter}
              header={header}
              empty={
                list?.cafes.length ? (
                  <NoneShown onShowAll={() => changeFilters(NO_FILTERS)} />
                ) : (
                  <NoCafes />
                )
              }
            />
          </Arrive>
        ) : (
          <>
            {fixedTop ? null : top}
            <View style={[styles.grow, { paddingHorizontal: gutter }]}>
              {loaded.status === 'loading' ? (
                <RankedListOutline />
              ) : loaded.status === 'error' ? (
                <ReadFailed />
              ) : (
                <NoCafes />
              )}
            </View>
          </>
        )}
      </Arrive>
    </View>
  );
}

/**
 * The cafés of the city, or of an area searched for: from what the map has read. While that is a kept copy
 * it has only some, and what the search brought may be more.
 */
function cafesOf(explore: Explore, order: ListOrder, place: Area | null) {
  const known = cafeList(explore, order, place?.areas);
  return place && place.found.length > known.cafes.length
    ? cafeList({ position: explore.position, cafes: place.found }, order)
    : known;
}

const NoCafes = () => <Body color="textMuted">No cafés here yet.</Body>;

/** Whether the person may see events; null until it is known. */
function useVerified(): boolean | null {
  const mine = useVerification();
  return mine.status === 'loading' ? null : mine.status === 'ready' && !!mine.data?.verified;
}

/** `value` once it has rested for `ms`; the first one at once. */
function useRested<T>(value: T, ms: number): T {
  const [rested, setRested] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setRested(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return rested;
}

/**
 * What takes the old one's place comes in with a short fade. By its style, not as an entering animation:
 * one of those that was cut short left the whole list unseen.
 */
function Arrive({ style, children }: { style: StyleProp<ViewStyle>; children: ReactNode }) {
  const shown = useSharedValue(0);
  useEffect(() => shown.set(fadeTo(1)), [shown]);
  const look = useAnimatedStyle(() => ({ opacity: shown.value }));
  return <Animated.View style={[style, look]}>{children}</Animated.View>;
}

/** What a search finds (8.8), or that nothing matches (8.9). The last answer stays until the next one. */
function Found({
  query,
  explore,
  order,
  gutter,
  lastList,
  start,
  onArea,
  onCafe,
  onSent,
  onSignIn,
}: {
  query: string;
  /** What the map has read: every café of the city. */
  explore: Explore | null;
  order: ListOrder;
  gutter: number;
  /** For a search that did not load. */
  lastList: { cafes: readonly MapCafe[]; rows: RowsOf } | null;
  /** The form as it was before signing in. */
  start?: Missing;
  onArea: (area: Area | null) => void;
  onCafe: (cafe: MapCafe) => void;
  onSent: (name: string) => void;
  onSignIn: (typed: Missing) => void;
}) {
  const answer = useCafeSearch(useRested(query, TYPING_MS));
  const found = answer.status === 'ready' ? answer.data : null;
  // Names are searched by their English letters and figures: with none typed nothing fits.
  const nothing = found !== null && (foundNothing(found) || !searchWords(found.query).length);
  // Nothing by those letters: perhaps a slip of the finger.
  const close = useMemo(
    () => (nothing && explore ? closeSearch(explore, found.query) : null),
    [nothing, explore, found],
  );
  // The search they are sure of: there is no café like it.
  const [telling, setTelling] = useState(start ? query : null);
  const search = close ?? found;
  const inArea = useMemo(() => {
    if (!search?.inArea) return [];
    const { area, areas, cafes } = search.inArea;
    return explore ? cafesOf(explore, order, { name: area, areas, found: cafes }).cafes : cafes;
  }, [search, explore, order]);

  if (answer.status === 'loading') {
    return (
      <View style={[styles.grow, { paddingHorizontal: gutter }]}>
        <SearchOutline />
      </View>
    );
  }
  if (answer.status === 'error') {
    const down = <SearchDown offline={false} saved={lastList !== null} />;
    return lastList ? (
      <CafeRows
        testID="search-list"
        cafes={lastList.cafes}
        rows={lastList.rows}
        gutter={gutter}
        header={down}
      />
    ) : (
      <View style={{ paddingHorizontal: gutter }}>{down}</View>
    );
  }
  if (!search) {
    return (
      <View style={{ paddingHorizontal: gutter }}>
        <NoCafes />
      </View>
    );
  }
  if (telling === query || (nothing && !close)) {
    return (
      <TellUs
        key={telling ?? found?.query}
        query={telling ?? found?.query ?? query}
        start={start}
        onSent={onSent}
        onSignIn={onSignIn}
      />
    );
  }
  return (
    <SearchResults
      search={search}
      inArea={inArea}
      rows={{
        now: search.clock,
        home: explore?.position ? explore.area : null,
        onOpen: onCafe,
      }}
      gutter={gutter}
      onArea={onArea}
      onTell={close ? () => setTelling(query) : undefined}
    />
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
  under: {
    zIndex: 1,
  },
});
