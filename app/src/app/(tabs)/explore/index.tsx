// Explore: the isometric night map that scrolls up (D57, canvas 3a to 3f and C1a to C1c). The café
// in focus has its card over the bottom of the map; tapping it, or the café, raises its sheet to
// peek (4a to 4d and 4f), and swiping up opens the full café page (4e). "Route" opens Google Maps
// with the walk: the app's own map never draws a route.
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CafeSheet, type CafeSheetHandle } from '../../../components/cafe/CafeSheet';
import { ExploreTop } from '../../../components/explore/ExploreTop';
import { CafeSheetOutline } from '../../../components/outlines/cafe';
import {
  MapBuildingsOutline,
  MapCardOutline,
  useMapCardHeight,
} from '../../../components/outlines/explore';
import { useLargeText } from '../../../components/ui/textScale';
import { cardMaxHeight, MapCard, type CardContent } from '../../../components/explore/MapCard';
import { useExploreState, type Selection } from '../../../components/explore/selection';
import { cafeLook } from '../../../lib/cafeIcon';
import { ScrollMap, type MapRow, type ScrollMapHandle } from '../../../components/map/ScrollMap';
import { ReadFailed, SavedLine } from '../../../components/states';
import { Button, Text } from '../../../components/ui';
import {
  dataNow,
  useExplore,
  useCommunityPushes,
  type Explore,
  type MapCafe,
  type MapEvent,
} from '../../../data';
import { useAskLocationOnce, useTurnOnLocation } from '../../../lib/askLocation';
import type { MainAction } from '../../../lib/cafe';
import { isRanked } from '../../../lib/cafe';
import { useFirstVersion } from '../../../lib/firstVersion';
import { haptics } from '../../../lib/haptics';
import {
  closedNearby,
  eventBrightness,
  eventsAt,
  eventWhen,
  hasDiamond,
  hutTone,
  isOpen,
  keeps,
  labelText,
  mapOrder,
  markedEvents,
  NO_FILTERS,
  nothingOpen,
  opensFirst,
  QUIET_WALK_MINUTES,
  rewardReady,
  spokenCafe,
  spokenEvent,
  subLine,
  timeOfDay,
  type Filters,
} from '../../../lib/map/cafes';
import { cafeAdditions } from '../../../lib/map/additions';
import { frontRow } from '../../../lib/map/scroll';
import { previewExplore, type ExplorePreview } from '../../../lib/preview';
import { useReduceMotion } from '../../../lib/useReduceMotion';
import {
  borderWidth,
  colors,
  explore as size,
  radii,
  screenGutter,
  sheet,
  space,
} from '../../../theme';

/** The café the preview page opens the sheet on. */
const PREVIEW_CAFE = 'grove-coffee';
/** The 360px phone of canvas 3f. */
const NARROW = 360;

const FINDING = 'Finding cafés near you';
const NO_ROWS: MapRow[] = [];
const nothing = () => {};

type Start = {
  selection: Selection | null;
  filters: Filters;
  /** The café in front to begin with; null for the first. */
  focus: string | null;
};

/**
 * How each preview state starts: the café picked, the filters, the café in front. The moment (the
 * time, where the customer stands, the events) is the simulated world's, set by the preview page.
 */
function startOf(state: ExplorePreview): Start {
  const plain: Start = { selection: null, filters: NO_FILTERS, focus: null };
  const grove: Selection = { id: PREVIEW_CAFE, show: 'sheet' };
  switch (state) {
    case 'focus':
      // 3b: Lantern, third up the map, in focus.
      return { ...plain, focus: 'lantern' };
    case 'myCards':
      return { ...plain, filters: { ...NO_FILTERS, myCards: true } };
    case 'events':
      return { ...plain, filters: { ...NO_FILTERS, events: true } };
    case 'openNow':
      // 3d: at 3:10 am with Open now on, every café nearby has left the map.
      return { ...plain, filters: { ...NO_FILTERS, openNow: true } };
    case 'selected':
    case 'page':
      return { ...plain, selection: grove };
    default:
      return plain;
  }
}

export default function ExploreScreen() {
  const { preview, at, focus } = useLocalSearchParams<{
    preview?: string;
    at?: string;
    focus?: string;
  }>();
  const state = previewExplore(preview);
  // A state chosen on the preview page starts afresh each time, and so does a café asked for
  // (11.4, "with that café at the front").
  return <ExploreMap key={`${state} ${at ?? ''} ${focus ?? ''}`} state={state} focus={focus} />;
}

function ExploreMap({ state, focus: asked }: { state: ExplorePreview; focus?: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const width = state === 'narrow' ? Math.min(NARROW, window.width) : window.width;
  const motion = useReduceMotion();
  // Until the phone says, keep still.
  const reduceMotion = motion !== false;
  const [start] = useState(() => ({ ...startOf(state), ...(asked ? { focus: asked } : null) }));

  const { selection, select, filters, setFilters, focusOn, setFocusOn } = useExploreState();
  useEffect(() => {
    select(start.selection);
    // The filters are shared with the ranked list; a new preview state starts with its own. The
    // map itself waits for its data, which comes after this.
    setFilters(start.filters);
    // Only a new preview state starts over; the café page leaves this state as it finds it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const firstVersion = useFirstVersion();
  // Following a community tells of its events by a push.
  const follow = useCommunityPushes();
  const loaded = useExplore();
  const loading = loaded.status === 'loading';
  useAskLocationOnce();
  const data = loaded.status === 'ready' ? loaded.data : null;

  const [focusId, setFocusId] = useState<string | null>(start.focus);
  // The café a person moved to on the kept copy: should the fresh answer put the cafés in another
  // order, the map starts at that one and not at the front again.
  const updating = loaded.status === 'ready' && loaded.updating === true;
  const [reached, setReached] = useState<string | null>(null);
  const largeText = useLargeText();
  const [view, setView] = useState<{ width: number; height: number } | null>(null);
  // The card's height for each kind of card, kept at the tallest seen: cafés' cards differ by a
  // line, and the front row standing on a changing height would jump during a flick.
  // How tall a café's card usually is, until it is measured: the map does not move as it comes.
  const usualCard = useMapCardHeight();
  const [cardSize, setCardSize] = useState({ kind: 'cafe', height: usualCard });
  const [sheetHeight, setSheetHeight] = useState<number | null>(null);
  const map = useRef<ScrollMapHandle>(null);
  const sheetRef = useRef<CafeSheetHandle>(null);
  // Today as the data has it, for the events' days.
  const today = useMemo(() => (data ? dataNow() : new Date()), [data]);

  const order = useMemo(() => (data ? mapOrder(data) : []), [data]);
  // Location on or off, and the order the cafés stand in. A new one starts the map at the front;
  // a fix a few metres away, with the cafés in the same order, leaves it where it is.
  const standing = `${data?.position ? 'on' : 'off'} ${order.map((cafe) => cafe.id).join(' ')}`;
  const shownList = useMemo(
    () => (data ? order.filter((cafe) => keeps(data, filters, cafe)) : []),
    [data, order, filters],
  );
  const focus = shownList.find((cafe) => cafe.id === focusId) ?? shownList[0] ?? null;
  const picked = (data && selection && data.cafes.find((c) => c.id === selection.id)) || null;
  const sheetUp = picked !== null;

  const rows = useMemo(
    () => (data ? order.map((cafe) => rowFor(data, cafe, filters, today)) : []),
    [data, order, filters, today],
  );

  // The sheet is about 40% of the screen; large text grows it, up to most of the map.
  const sheetMax = view ? Math.round(view.height * size.sheetMaxShare) : window.height;
  const sheetPeek = Math.min(Math.round(window.height * sheet.peekFraction), sheetMax);
  const card = data && !sheetUp ? cardFor(data, filters, shownList, focus, today, follow) : null;
  const cardHeight = card && cardSize.kind === card.kind ? cardSize.height : 0;
  const covered = sheetUp
    ? (sheetHeight ?? sheetPeek) + size.sheetGap
    : cardHeight > 0
      ? cardHeight + size.cardGap
      : 0;
  const front = view ? frontRow(view.height, covered, sheetUp, largeText) : 0;

  /** Where the nearest café will stand, so its outline is there from the start. */
  const loadingFront = view
    ? frontRow(
        view.height,
        selection ? sheetPeek + size.sheetGap : usualCard + size.cardGap,
        selection !== null,
        largeText,
      )
    : 0;
  const first = shownList[0]?.id;
  const focused = useCallback(
    (id: string | null) => {
      setFocusId(id);
      setReached(updating && id !== first ? id : null);
    },
    [updating, first],
  );

  const turnOn = useTurnOnLocation();

  function changeFilters(next: Filters) {
    haptics.light();
    setFilters(next);
  }

  const openPage = useCallback(() => {
    if (!picked) return;
    const params = { id: picked.id };
    // Cast: typed routes are generated by the dev server and are absent in CI.
    router.push({ pathname: '/explore/cafe/[id]', params } as unknown as Href);
  }, [picked, router]);

  // The preview page's 4e: Grove's full page, opened over its sheet as a swipe up would.
  const pageOpened = useRef(false);
  useEffect(() => {
    if (state !== 'page' || pageOpened.current || !picked) return;
    pageOpened.current = true;
    openPage();
  }, [state, picked, openPage]);

  // 12.6, the event page: N7's route (docs/BUILD-BRIEFS.md, Routes).
  const openEvent = useCallback(
    (event: MapEvent) =>
      router.push({
        pathname: '/communities/event/[id]',
        params: { id: event.id },
      } as unknown as Href),
    [router],
  );
  // Stable, so the memoised map does not re-render when only the card changes.
  const openCafe = useCallback((id: string) => select({ id, show: 'sheet' }), [select]);
  const openMark = useCallback(
    (eventId: string) => {
      const event = data?.events.find((e) => e.id === eventId);
      if (event) openEvent(event);
    },
    [data, openEvent],
  );
  // The +N square: its café comes to the front, where the card lists every event (5.7).
  const openMore = useCallback(
    (cafeId: string) => {
      const place = shownList.findIndex((cafe) => cafe.id === cafeId);
      if (place >= 0) map.current?.goTo(place);
    },
    [shownList],
  );

  function act(action: MainAction) {
    if (!picked) return;
    if (action === 'checkIn') {
      router.navigate({ pathname: '/check-in', params: { cafe: picked.id } } as unknown as Href);
    } else if (action === 'turnOnLocation') {
      turnOn();
    }
  }

  // Back from the ranked list's mini map: its first café comes to the front, if it is here. Once
  // the map shows again, not while it is hidden under the list.
  useFocusEffect(
    useCallback(() => {
      if (focusOn === null || !data) return;
      setFocusOn(null);
      const place = shownList.findIndex((cafe) => cafe.id === focusOn);
      if (place >= 0) map.current?.goTo(place);
    }, [focusOn, data, shownList, setFocusOn]),
  );

  function openList() {
    // With Events on the button shows events as a list, by community: the Communities tab.
    router.navigate((filters.events ? '/communities' : '/explore/list') as Href);
  }

  // Android back puts the sheet away before it leaves Explore.
  useFocusEffect(
    useCallback(() => {
      if (!selection) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (sheetRef.current) sheetRef.current.dismiss();
        else select(null);
        return true;
      });
      return () => sub.remove();
    }, [selection, select]),
  );

  return (
    <View
      testID="explore"
      style={[
        styles.screen,
        { paddingTop: insets.top },
        state === 'narrow' ? { width, alignSelf: 'center' } : null,
      ]}
    >
      <ExploreTop
        sub={data ? subLine(data, filters, shownList.length) : loading ? FINDING : null}
        gutter={screenGutter(width)}
        filters={filters}
        located={data ? data.position !== null : true}
        onFilters={changeFilters}
        onList={openList}
        onLocate={() => (data?.position ? map.current?.goTo(0) : turnOn())}
        onNotifications={() => router.navigate('/notifications' as Href)}
      />
      <View style={{ paddingHorizontal: screenGutter(width) }}>
        <SavedLine loaded={loaded} what="the map" />
      </View>
      <View
        testID="map-area"
        style={styles.map}
        onLayout={(event) => {
          const { width: w, height } = event.nativeEvent.layout;
          if (w > 0 && height > 0) setView({ width: w, height });
        }}
      >
        {loaded.status === 'error' ? (
          <ScrollView
            contentContainerStyle={[styles.failed, { paddingHorizontal: screenGutter(width) }]}
          >
            <ReadFailed needs="The map needs" />
          </ScrollView>
        ) : null}
        {loading && view ? (
          <>
            {/* The streets are there before the cafés are (18.8). */}
            <ScrollMap
              rows={NO_ROWS}
              width={view.width}
              height={view.height}
              front={loadingFront}
              startId={null}
              reduceMotion
              onFocus={nothing}
              onOpen={nothing}
              onMark={nothing}
              onMore={nothing}
            />
            <MapBuildingsOutline width={view.width} height={view.height} front={loadingFront} />
            {selection ? <CafeSheetOutline height={sheetPeek} /> : <MapCardOutline />}
          </>
        ) : null}
        {data && view ? (
          <ScrollMap
            key={standing}
            ref={map}
            rows={rows}
            width={view.width}
            height={view.height}
            front={front}
            startId={reached ?? start.focus}
            reduceMotion={reduceMotion}
            onFocus={focused}
            onOpen={openCafe}
            onMark={openMark}
            onMore={openMore}
          />
        ) : null}

        {data && !data.position && !sheetUp ? (
          <View testID="location-off" style={styles.banner}>
            <Text variant="small" color="textMuted" style={styles.bannerText}>
              <Text variant="small" weight="semibold">
                Location is off.
              </Text>{' '}
              {/* No ranking to speak of before a café has its reviews. */}
              {data.cafes.some(isRanked) ? 'Best ranked first, no walk times.' : 'No walk times.'}
            </Text>
            <Button label="Turn on" size="compact" onPress={turnOn} />
          </View>
        ) : null}

        {card && view ? (
          <MapCard
            content={card}
            maxHeight={cardMaxHeight(view.height, largeText)}
            onLayout={(event) => {
              const { kind } = card;
              const height = Math.round(event.nativeEvent.layout.height);
              setCardSize((before) =>
                before.kind === kind && before.height >= height ? before : { kind, height },
              );
            }}
            onCafe={() => focus && select({ id: focus.id, show: 'sheet' })}
            onCafePage={() => focus && select({ id: focus.id, show: 'sheet', rise: 'full' })}
            onShowClosed={() => changeFilters({ ...filters, openNow: false })}
            onEvent={openEvent}
            onCommunities={() => router.navigate('/communities' as Href)}
            onNoCards={() =>
              router.navigate(
                (firstVersion
                  ? { pathname: '/wallet', params: { from: '/explore' } }
                  : '/wallet') as unknown as Href,
              )
            }
          />
        ) : null}

        {data && picked && view ? (
          <>
            {/* The map above the sheet: a tap steps back to the map. */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to the map"
              onPress={() => sheetRef.current?.dismiss()}
              style={[styles.above, { height: Math.max(0, view.height - covered) }]}
            />
            <CafeSheet
              // A new café rises in afresh.
              key={picked.id}
              ref={sheetRef}
              cafe={picked}
              now={data.clock}
              position={data.position}
              events={eventsAt(data, picked.id)}
              peekHeight={sheetPeek}
              maxHeight={sheetMax}
              mapHeight={view.height}
              rise={selection?.rise ?? 'peek'}
              reduceMotion={reduceMotion}
              onOpen={openPage}
              onClose={() => select(null)}
              onAction={act}
              onLayout={(event) => setSheetHeight(event.nativeEvent.layout.height)}
            />
          </>
        ) : null}
      </View>
    </View>
  );
}

/** A café's row on the map: its label, colour, spoken words and, with Events on, its marks. */
function rowFor(data: Explore, cafe: MapCafe, filters: Filters, today: Date): MapRow {
  const now = data.clock;
  const events = markedEvents(data, filters, cafe.id);
  // With Events on the label says when; without, tonight's mark leaves the walk on it.
  const when = filters.events && events[0] ? eventWhen(events[0], today) : null;
  return {
    id: cafe.id,
    label: labelText(cafe, { now, focus: false, when }),
    focusLabel: labelText(cafe, { now, focus: true, when }),
    look: cafeLook(cafe),
    tone: hutTone(cafe),
    closed: !isOpen(cafe, now),
    rewardReady: rewardReady(cafe),
    additions: cafeAdditions(cafe, { now, events: eventsAt(data, cafe.id), cafes: data.cafes }),
    diamond: hasDiamond(cafe),
    spoken: spokenCafe(cafe, now),
    marks: events.slice(0, 2).map((event) => ({
      eventId: event.id,
      name: event.community.name,
      spoken: spokenEvent(event, cafe, today),
      brightness: eventBrightness(event),
    })),
    more: Math.max(0, events.length - 2),
    shown: keeps(data, filters, cafe),
  };
}

/** What the card over the map shows. */
function cardFor(
  data: Explore,
  filters: Filters,
  shown: MapCafe[],
  focus: MapCafe | null,
  today: Date,
  follow: boolean,
): CardContent {
  if (filters.events) {
    if (!focus) return { kind: 'noEvents', follow };
    const events = eventsAt(data, focus.id);
    return events.length === 1
      ? { kind: 'event', cafe: focus, event: events[0]!, today }
      : { kind: 'events', cafe: focus, events, today };
  }
  if (!focus) {
    // 5.4: My cards on before the first card.
    if (filters.myCards && data.cafes.every((cafe) => cafe.punches === null)) {
      return { kind: 'noCards' };
    }
    if (!filters.openNow || !nothingOpen(data)) return { kind: 'empty' };
    const first = opensFirst(closedNearby(data), data.clock)!;
    return {
      kind: 'nothingOpen',
      body: `Every café within a ${QUIET_WALK_MINUTES} min walk has closed for the night. ${first.name} opens first, at ${timeOfDay(first.opens)}.`,
    };
  }
  return {
    kind: 'cafe',
    cafe: focus,
    now: data.clock,
    place: shown.indexOf(focus) + 1,
    count: shown.length,
  };
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  map: {
    flex: 1,
    overflow: 'hidden',
  },
  failed: {
    flexGrow: 1,
  },
  banner: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    top: size.bannerTop,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2],
    paddingLeft: space[4],
    paddingRight: space[2],
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.inner,
    backgroundColor: colors.surface,
  },
  bannerText: {
    flex: 1,
    minWidth: 0,
  },
  above: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
  },
});
