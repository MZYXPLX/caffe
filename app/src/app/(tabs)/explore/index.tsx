// Explore: the isometric night map (canvas 3a to 3e). Tapping a café opens its sheet over the
// map (4a to 4d and 4f); swiping that up opens the full café page (4e). "Route" puts the sheet
// away to show the walk on the map, with a small card (3b).
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CafeSheet } from '../../../components/cafe/CafeSheet';
import { RouteCard } from '../../../components/cafe/RouteCard';
import { ErrorLine } from '../../../components/ErrorLine';
import { ExploreTop } from '../../../components/explore/ExploreTop';
import {
  cardMaxHeight,
  CLUSTER_BODY,
  coveredBy,
  locationOffContent,
  MapCard,
  nothingOpenContent,
  TAP_BODY,
  type MapCardContent,
} from '../../../components/explore/MapCard';
import { useExploreState, type Selection } from '../../../components/explore/selection';
import { MapView, type MapHandle } from '../../../components/map/MapView';
import { useTextScalePreview } from '../../../components/ui/textScale';
import { useExplore, type Explore, type ExploreScenario } from '../../../data';
import type { MainAction } from '../../../lib/cafe';
import {
  cafesWord,
  nearbyCount,
  NEARBY_WALK_MINUTES,
  nothingOpen,
  opensFirst,
  QUIET_WALK_MINUTES,
  timeOfDay,
  type Filters,
} from '../../../lib/map/cafes';
import { anchorFor, cityCamera, streetCamera, type View as MapSize } from '../../../lib/map/camera';
import { zoom, type Camera } from '../../../lib/map/geo';
import { buildScene, inViewText } from '../../../lib/map/scene';
import { previewExplore, type ExplorePreview } from '../../../lib/preview';
import { colors, explore as size, screenGutter, sheet, space } from '../../../theme';

/** The café the preview page opens the sheet on. */
const PREVIEW_CAFE = 'grove-coffee';

/** How each preview state starts: the invented moment, the café picked, and the filters. */
function startOf(state: ExplorePreview): {
  scenario: ExploreScenario;
  selection: Selection | null;
  filters: Filters;
} {
  const grove = (show: Selection['show'] = 'sheet') => ({ id: PREVIEW_CAFE, show });
  const filters = { openNow: true, myCards: false };
  switch (state) {
    case 'nothingOpen':
    case 'locationOff':
      return { scenario: state, selection: null, filters };
    case 'selected':
    case 'page':
      return { scenario: 'default', selection: grove(), filters };
    case 'route':
      return { scenario: 'default', selection: grove('route'), filters };
    case 'closingSoon':
    case 'newCafe':
    case 'here':
      return { scenario: state, selection: grove(), filters };
    case 'closed':
    case 'hereClosed':
      // "Open now" would leave a closed café off the map.
      return { scenario: state, selection: grove(), filters: { ...filters, openNow: false } };
    default:
      return { scenario: 'default', selection: null, filters };
  }
}

export default function ExploreScreen() {
  const { preview, at, route } = useLocalSearchParams<{
    preview?: string;
    at?: string;
    /** A café to show the walk to (3b), as Wallet's "Route to Grove" asks (8b). */
    route?: string;
  }>();
  const state = previewExplore(preview);
  // A state chosen on the preview page, or a route asked for, starts afresh each time.
  return <ExploreMap key={`${state} ${at ?? ''} ${route ?? ''}`} state={state} routeTo={route} />;
}

function ExploreMap({ state, routeTo }: { state: ExplorePreview; routeTo?: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height: windowHeight, fontScale } = useWindowDimensions();
  const preview = useTextScalePreview();
  const scale = Math.max(fontScale, preview);
  const start = startOf(state);

  // Turning location on, in this invented world, just switches to the located customer.
  const { selection, select, locationOn, setLocationOn } = useExploreState();
  useEffect(() => {
    select(start.selection);
    setLocationOn(false);
    // Only a new preview state starts over; the café page leaves this state as it finds it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const scenario = start.scenario === 'locationOff' && locationOn ? 'default' : start.scenario;
  const loaded = useExplore(scenario);
  const data = loaded.status === 'ready' ? loaded.data : null;

  const [filters, setFilters] = useState<Filters>(start.filters);
  const selectedId = selection?.id ?? null;
  const picked = (data && data.cafes.find((cafe) => cafe.id === selectedId)) ?? null;
  const showSheet = picked !== null && selection?.show === 'sheet';
  const showRoute = picked !== null && selection?.show === 'route';

  const [view, setView] = useState<MapSize | null>(null);
  // Null until the map has been moved: the starting camera depends on the size of the view.
  const [moved, setMoved] = useState<Camera | null>(null);
  const [cardHeight, setCardHeight] = useState(0);
  const map = useRef<MapHandle>(null);

  // A route asked for from elsewhere: once the map is drawn, pick the café as the sheet's Route
  // does, so the map eases to it and the walk draws in.
  const routed = useRef(false);
  useEffect(() => {
    if (!routeTo || routed.current || !data || !view) return;
    routed.current = true;
    if (data.cafes.some((cafe) => cafe.id === routeTo)) select({ id: routeTo, show: 'route' });
  }, [routeTo, data, view, select]);

  // The sheet is about 40% of the screen; large text grows it, up to most of the map.
  const sheetMax = view ? Math.round(view.height * size.sheetMaxShare) : windowHeight;
  const sheetPeek = Math.min(Math.round(windowHeight * sheet.peekFraction), sheetMax);
  const [sheetHeight, setSheetHeight] = useState<number | null>(null);
  const [routeHeight, setRouteHeight] = useState(0);

  const camera = view ? (moved ?? (state === 'clusters' ? cityCamera : streetCamera)(view)) : null;
  const clustered = camera ? camera.k < zoom.neighbourhood : state === 'clusters';
  const inView =
    data && view && camera && clustered
      ? buildScene({
          explore: data,
          filters,
          selectedId,
          camera,
          anchor: anchorFor(view),
          view,
          covered: 0,
          textScale: 1,
        }).inView
      : 0;

  function showCity() {
    if (view) setMoved(cityCamera(view));
  }

  function locate() {
    if (!data) return;
    if (!data.position) {
      setLocationOn(true);
      return;
    }
    select(null);
    map.current?.locate();
  }

  const onSelect = useCallback(
    (id: string | null) => select(id ? { id, show: 'sheet' } : null),
    [select],
  );
  const openPage = useCallback(() => {
    if (!picked) return;
    const params =
      scenario === 'default' ? { id: picked.id } : { id: picked.id, preview: scenario };
    // Cast: typed routes are generated by the dev server and are absent in CI.
    router.push({ pathname: '/explore/cafe/[id]', params } as unknown as Href);
  }, [picked, scenario, router]);
  const putAway = useCallback(() => select(null), [select]);

  // The preview page's 4e: Grove's full page, opened over its sheet as a swipe up would.
  const pageOpened = useRef(false);
  useEffect(() => {
    if (state !== 'page' || pageOpened.current || !picked) return;
    pageOpened.current = true;
    openPage();
  }, [state, picked, openPage]);

  function act(action: MainAction) {
    if (!picked) return;
    if (action === 'checkIn') {
      router.navigate({ pathname: '/check-in', params: { cafe: picked.id } } as unknown as Href);
    } else if (action === 'route') {
      select({ id: picked.id, show: 'route' });
    } else if (action === 'turnOnLocation') {
      setLocationOn(true);
    }
  }

  // Android back puts the sheet or the route away before it leaves Explore.
  useFocusEffect(
    useCallback(() => {
      if (!selection) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        select(null);
        return true;
      });
      return () => sub.remove();
    }, [selection, select]),
  );

  const card =
    selection && picked
      ? null
      : data && cardContent(data, filters, clustered, inView, () => setLocationOn(true), showCity);

  const covered = showSheet
    ? (sheetHeight ?? sheetPeek) + size.sheetGap
    : showRoute
      ? routeHeight + size.cardGap
      : card
        ? coveredBy(cardHeight)
        : 0;

  return (
    <View testID="explore" style={[styles.screen, { paddingTop: insets.top }]}>
      <ExploreTop
        sub={data ? subLine(data, filters, clustered, inView) : null}
        showHeadline={scale < size.headlineMaxScale}
        // With a café's sheet up, only the bar stays, so the map keeps its room (canvas 4a).
        compact={showSheet}
        gutter={screenGutter(width)}
        filters={filters}
        located={data ? data.position !== null : true}
        onFilters={setFilters}
        onList={() => router.navigate('/cafe-list' as Href)}
        onLocate={locate}
        onNotifications={() => router.navigate('/notifications' as Href)}
      />
      {loaded.status === 'error' ? (
        <View style={{ paddingHorizontal: screenGutter(width) }}>
          <ErrorLine text="Could not load the map. Check your connection and try again." />
        </View>
      ) : null}
      <View
        testID="map-area"
        style={styles.map}
        onLayout={(event) => {
          const { width: w, height } = event.nativeEvent.layout;
          if (w > 0 && height > 0) setView({ width: w, height });
        }}
      >
        {data && view && camera ? (
          <MapView
            ref={map}
            explore={data}
            filters={filters}
            selectedId={selectedId}
            onSelect={onSelect}
            view={view}
            camera={camera}
            onCamera={setMoved}
            covered={covered}
            fontScale={fontScale}
          />
        ) : null}
        {card && view ? (
          <MapCard
            content={card}
            maxHeight={cardMaxHeight(view.height)}
            onLayout={(event) => setCardHeight(event.nativeEvent.layout.height)}
          />
        ) : null}
        {data && picked && showSheet ? (
          <CafeSheet
            // A new café rises in afresh.
            key={picked.id}
            cafe={picked}
            now={data.clock}
            position={data.position}
            peekHeight={sheetPeek}
            maxHeight={sheetMax}
            onOpen={openPage}
            onClose={putAway}
            onAction={act}
            onLayout={(event) => setSheetHeight(event.nativeEvent.layout.height)}
          />
        ) : null}
        {data && picked && showRoute ? (
          <RouteCard
            cafe={picked}
            now={data.clock}
            onOpen={() => select({ id: picked.id, show: 'sheet' })}
            onClose={putAway}
            onLayout={(event) => setRouteHeight(event.nativeEvent.layout.height)}
          />
        ) : null}
      </View>
    </View>
  );
}

/** "Gulberg III · 3 cafés nearby", or what else is going on. */
function subLine(data: Explore, filters: Filters, clustered: boolean, inView: number): string {
  if (clustered) return `${data.city} · ${inViewText(inView)}`;
  if (!data.position) return `${data.area} · location is off`;
  if (nothingOpen(data)) return `${data.area} · ${timeOfDay(data.clock)}`;
  const count = nearbyCount(data, filters);
  return `${data.area} · ${count} ${cafesWord(count)} nearby`;
}

function cardContent(
  data: Explore,
  filters: Filters,
  clustered: boolean,
  inView: number,
  turnOnLocation: () => void,
  showCity: () => void,
): MapCardContent {
  if (clustered) return { title: inViewText(inView), body: CLUSTER_BODY };
  if (!data.position) return locationOffContent(turnOnLocation);
  if (nothingOpen(data)) {
    const near = data.cafes.filter(
      (cafe) => cafe.walkMinutes !== null && cafe.walkMinutes <= QUIET_WALK_MINUTES,
    );
    const first = opensFirst(near, data.clock)!;
    return nothingOpenContent({ name: first.shortName, time: timeOfDay(first.opens) }, showCity);
  }
  const count = nearbyCount(data, filters);
  return {
    title: `${count} ${cafesWord(count)} within a ${NEARBY_WALK_MINUTES} min walk`,
    body: TAP_BODY,
  };
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  map: {
    flex: 1,
    marginTop: space[1],
    overflow: 'hidden',
  },
});
