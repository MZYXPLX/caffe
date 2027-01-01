// Explore: the isometric night map that scrolls up (D57, 5.1 to 5.17), with every café of the city on
// it. The café in focus has its box over the bottom of the map. The box, the café's sheet (8.1 to 8.5)
// and its full page (8.6) are one surface on this one screen: a tap or a finger takes it from one to the
// next, and the map goes along (components/cafe/surface). "Route" opens Google Maps with the walk: the
// app's own map never draws a route.
import {
  useFocusEffect,
  useLocalSearchParams,
  useNavigation,
  useRouter,
  type Href,
} from 'expo-router';
import {
  forwardRef,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { heroAt } from '../../../components/cafe/CafeHero';
import { CafeSheet } from '../../../components/cafe/CafeSheet';
import { CafeStage } from '../../../components/cafe/surface/CafeStage';
import { PageOnMap } from '../../../components/cafe/surface/PageOnMap';
import { SIDE } from '../../../components/cafe/surface/Part';
import { useCafeSurface } from '../../../components/cafe/surface/useCafeSurface';
import { NOT_CHECKED_IN, useBeingHere } from '../../../components/checkIn/useBeingHere';
import { ExploreTop, MapButtons, mapButtonsTop } from '../../../components/explore/ExploreTop';
import { LocationOffBanner, USUAL_BANNER_END } from '../../../components/explore/LocationOffBanner';
import { NearLine } from '../../../components/explore/NearLine';
import {
  NearList,
  nearListMost,
  type NearListHandle,
  type NearListProps,
} from '../../../components/explore/NearList';
import { useNear } from '../../../components/explore/useNear';
import { useHangoutAct } from '../../../components/hangouts/useHangoutAct';
import { BlockTop } from '../../../components/map/BlockTop';
import { CafeSheetOutline } from '../../../components/outlines/cafe';
import {
  MapBuildingsOutline,
  MapCardOutline,
  useMapCardHeight,
} from '../../../components/outlines/explore';
import { useLargeText, useTightText } from '../../../components/ui/textScale';
import { cardMaxHeight, MapCard, type CardContent } from '../../../components/explore/MapCard';
import { useExploreState, type Selection } from '../../../components/explore/selection';
import { cafeLook } from '../../../lib/cafeIcon';
import {
  ScrollMap,
  type MapPlace,
  type MapSurface,
  type MapRow,
  type ScrollMapHandle,
} from '../../../components/map/ScrollMap';
import { ReadFailed, SavedLine } from '../../../components/states';
import { useSwipeStep } from '../../../components/SwipeBack';
import {
  dataNow,
  useExplore,
  useFriendsAtCafes,
  useCommunityPushes,
  useHangoutsTab,
  useVerification,
  type CheckIn,
  type Explore,
  type FriendAtCafe,
  type MapCafe,
  type MapEvent,
  type Place,
} from '../../../data';
import { useAskLocationOnce, useTurnOnLocation } from '../../../lib/askLocation';
import { atCafe, atTheDoor, type AtCafe, type DoorPeople } from '../../../lib/beingHere';
import { distanceMetres, isRanked } from '../../../lib/cafe';
import { cafeList } from '../../../lib/cafeList';
import { hangoutPath, START_PATH } from '../../../lib/hangouts';
import { BOX, comes, PAGE, SHEET, type Gaps, type Stop } from '../../../lib/cafeSurface/move';
import { cameraAt, type Camera, type Grounds } from '../../../lib/cafeSurface/parts';
import { openHangoutPath, startAt, useStarting } from '../../../lib/startingHangout';
import { haptics } from '../../../lib/haptics';
import { goWayBack, takeAskedCafe, useAskedCafe, useWayBack } from '../../../lib/openCafeOnMap';
import { setRewardReady } from '../../../lib/rewardDot';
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
import {
  BUTTONS_TALL,
  columnAt,
  columns,
  FRONT_HIGHEST_LARGE,
  FRONT_OVER_SHEET,
  frontRow,
  LABEL_TOP,
} from '../../../lib/map/scroll';
import { nearText } from '../../../lib/nearWords';
import { previewExplore, type ExplorePreview } from '../../../lib/preview';
import { fadeTo } from '../../../lib/motion';
import { useReduceMotion } from '../../../lib/useReduceMotion';
import { VERIFY } from '../../../lib/verify/gate';
import { colors, explore as size, radii, screenGutter, sheet, tapTarget } from '../../../theme';
import { cafeSurface } from '../../../theme/motion';

/** The café the preview page opens the sheet on, unless it names another. */
const PREVIEW_CAFE = 'grove-coffee';
/** The 360px phone of canvas 3f. */
const NARROW = 360;

const FINDING = 'Finding cafés near you';
const NO_CAFES: MapPlace[] = [];
const noRow = (): MapRow => {
  throw new Error('An empty map has no rows');
};
const nothing = () => {};

/**
 * Somebody this many metres from where the map last started from the nearest café is somewhere else: it
 * starts there again. A shorter walk only puts the cafés in their new order, and leaves the person at
 * the café they were looking at.
 */
const ELSEWHERE_METRES = 500;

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
function startOf(state: ExplorePreview, asked: string | null): Start {
  const plain: Start = { selection: null, filters: NO_FILTERS, focus: asked };
  switch (state) {
    case 'focus':
      // 3b: Lantern, third up the map, in focus.
      return { ...plain, focus: asked ?? 'lantern' };
    case 'myCards':
      return { ...plain, filters: { ...NO_FILTERS, myCards: true } };
    case 'events':
      return { ...plain, filters: { ...NO_FILTERS, events: true } };
    case 'openNow':
      // 3d: at 3:10 am with Open now on, every café nearby has left the map.
      return { ...plain, filters: { ...NO_FILTERS, openNow: true } };
    case 'page':
      return { ...plain, selection: { id: asked ?? PREVIEW_CAFE, show: 'page' } };
    case 'selected':
    case 'seen':
    case 'starting':
    case 'notIn':
      return { ...plain, selection: { id: asked ?? PREVIEW_CAFE, show: 'sheet' } };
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
  const [start] = useState(() => startOf(state, asked ?? null));

  const { selection, select, filters: asks, setFilters } = useExploreState();
  // Only a verified person has the Events filter (5.14): a filter left on by another account is off.
  const checked = useVerification();
  const verified = checked.status === 'ready' && checked.data?.verified === true;
  const filters = useMemo(
    () => (asks.events && !verified ? { ...asks, events: false } : asks),
    [asks, verified],
  );
  const bring = selection?.bring ? selection.id : null;
  useEffect(() => {
    // They checked in on a café's page that opened without the map: its sheet is what comes next.
    if (!bring || start.selection) select(start.selection);
    // The filters are shared with the ranked list; a new preview state starts with its own. The
    // map itself waits for its data, which comes after this.
    setFilters(start.filters);
    // Only a new preview state starts over; the café page leaves this state as it finds it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // A café asked for from outside the map: Home, a friend's row, a chat (lib/openCafeOnMap). `bring` below
  // puts it in front, with its sheet up.
  const askedFor = useAskedCafe();
  useEffect(() => {
    if (!askedFor) return;
    takeAskedCafe();
    select({ id: askedFor.id, show: 'sheet', bring: true });
  }, [askedFor, select]);

  // Following a community tells of its events by a push.
  const follow = useCommunityPushes();
  const loaded = useExplore();
  const loading = loaded.status === 'loading';
  useAskLocationOnce();
  const data = loaded.status === 'ready' ? loaded.data : null;

  // The app opens here, so the ticket's dot is this answer's too (3.13). A kept copy does not know.
  useEffect(() => {
    if (!data?.cafes.every((cafe) => cafe.rewardReady !== null)) return;
    setRewardReady(data.cafes.some(rewardReady));
  }, [data]);

  // What is on around here: the line above the map and the list behind it (5.18 to 5.21). Not known, or not
  // any more, there is neither.
  const near = useNear(data);
  const checking = checked.status === 'ready' && checked.data?.state === 'waiting';
  const nearLine =
    near && data ? nearText(near.line, { access: near.access, city: data.city, checking }) : null;
  const startsOpen = state === 'near' || state === 'nearAll';
  const [listOpen, setListOpen] = useState(startsOpen);
  const [nearKnown, setNearKnown] = useState(false);
  if (nearKnown !== (near !== null)) {
    setNearKnown(near !== null);
    // Preview only: another moment is being set up, and the list is there again with its answer.
    if (nearKnown && !startsOpen) setListOpen(false);
  }
  // A café still picked from the board before this one is put away a moment later (preview only).
  const [before] = useState(selection);
  if (listOpen && selection && selection !== before) setListOpen(false);
  const listUp = listOpen && near !== null && data !== null;
  const listRef = useRef<NearListHandle>(null);
  const [listPeek, setListPeek] = useState<number | null>(null);

  const [focusId, setFocusId] = useState<string | null>(start.focus);
  // The café a person moved to on the kept copy: should the fresh answer put the cafés in another
  // order, the map starts at that one and not at the front again.
  const updating = loaded.status === 'ready' && loaded.updating === true;
  const [reached, setReached] = useState<string | null>(null);
  const largeText = useLargeText();
  const tightText = useTightText();
  // The map's place under the header; `top` is how far down the screen it begins.
  const [view, setView] = useState<{ width: number; height: number; top: number } | null>(null);
  // How tall a sheet that is all in view is (9.5, 21.27).
  const [wholeHeight, setWholeHeight] = useState(0);
  // The card's height for each kind of card, kept at the tallest seen: cafés' cards differ by a
  // line, and the front row standing on a changing height would jump during a flick.
  // How tall a café's card usually is, until it is measured: the map does not move as it comes.
  const usualCard = useMapCardHeight();
  const [cardSize, setCardSize] = useState({ kind: 'cafe', height: usualCard });
  // How tall the box is now, for the surface that grows out of it.
  const [boxHeight, setBoxHeight] = useState(usualCard);
  const [sheetHeight, setSheetHeight] = useState<number | null>(null);
  // How tall the sheet was as it came up. It may get taller, when the person asks for a card (8.16).
  const [rose, setRose] = useState<{ id: string; height: number } | null>(null);
  const [bannerEnd, setBannerEnd] = useState(0);
  const map = useRef<ScrollMapHandle>(null);
  // Today as the data has it, for the events' days.
  const today = useMemo(() => (data ? dataNow() : new Date()), [data]);

  // The list's own order, so "2 of 1,204" is the same café on both.
  const order = useMemo(() => (data ? cafeList(data, 'nearest').cafes : []), [data]);
  // Where the map stands: location on or off, and about where the person is. Another starts it at the
  // front again.
  const [standing, setStanding] = useState<{ at: Place | null; n: number } | null>(null);
  if (data && (!standing || elsewhere(standing.at, data.position))) {
    setStanding({ at: data.position, n: (standing?.n ?? 0) + 1 });
  }
  const shownList = useMemo(
    () => (data ? order.filter((cafe) => keeps(data, filters, cafe)) : []),
    [data, order, filters],
  );
  const focus = shownList.find((cafe) => cafe.id === focusId) ?? shownList[0] ?? null;
  const picked = (data && selection && data.cafes.find((c) => c.id === selection.id)) || null;
  const sheetUp = picked !== null;
  if (rose && rose.id !== picked?.id) setRose(null);
  if (picked && !rose && sheetHeight !== null) setRose({ id: picked.id, height: sheetHeight });
  /** Where the café's surface rests: the box on the map, the sheet, or the full page. */
  const at: Stop = !picked ? BOX : selection?.show === 'page' ? PAGE : SHEET;
  /** The café whose box, sheet and page these are. */
  const subject = picked ?? (listUp ? null : focus);

  const places = useMemo(() => {
    const kept = new Set(shownList);
    return order.map((cafe) => ({ id: cafe.id, shown: kept.has(cafe) }));
  }, [order, shownList]);
  const weekShown = filters.events;
  const plainRow = useMemo(
    () => (data ? rowsOf(data, weekShown, today) : noRow),
    [data, weekShown, today],
  );

  // Who is at a café: friends who let this person see them, and the person (5.16, 9.5 to 9.10). Asked
  // for again every minute, so the map hears of it only when somebody came or left.
  const here = useBeingHere();
  const friends = useFriendsAtCafes();
  const { mine } = here;
  const doorsNow = JSON.stringify(doorsOf(mine, friends, sheetUp ? picked.id : null));
  const doors = useMemo(() => new Map(JSON.parse(doorsNow) as Door[]), [doorsNow]);
  const hereId = mine?.cafe.id ?? null;
  const rowOf = useMemo(
    () => (data ? withPeople(plainRow, doors, hereId, data) : noRow),
    [data, plainRow, doors, hereId],
  );

  // Everything on the start of a hangout is in view (21.27, 21.45), and the question of a check-in on a low phone
  // (9.5). Where that would cover the café, what stands over the map makes room for it, and on a short phone so it
  // does for the café's own sheet, which would show half of its lines (8.26, 8.27). The header then leaves as the
  // map moves up under it, and the map itself keeps its size.
  const alone = view !== null && wholeHeight > clearHeight(view.height);
  const roof = alone ? view.top - insets.top : 0;
  const tall = view ? view.height + roof : 0;
  // The sheet is about 40% of the screen; large text grows it, up to most of the map.
  const sheetMax = view ? Math.round(tall * size.sheetMaxShare) : window.height;
  const sheetPeek = Math.min(Math.round(window.height * sheet.peekFraction), sheetMax);
  const wholeMax = view ? tall - size.sheetGap - sheet.fullTopGap : window.height;
  // Preview only: open once the sheet it stands on is up.
  const isUp = view !== null && data !== null;
  useEffect(() => {
    if (state === 'starting' && isUp) startAt(asked ?? PREVIEW_CAFE);
  }, [state, isUp, asked]);
  const card =
    data && !listUp
      ? cardFor(data, filters, shownList, focus, today, follow, (id) => atCafe(id, mine, friends))
      : null;
  // 5.9: the banner over the top of the map, which the card never reaches. On a short map with the line over
  // it there is no room for both above the name of the café in front. Then the line of the area says it, with
  // the way to turn location on.
  const noBanner =
    nearLine && view && !bannerFits(view.height, bannerEnd, cardSize.height, largeText);
  const isOff = data !== null && !data.position;
  const bannerUp = isOff && !listUp && !noBanner;
  // The sheet takes the banner's place, and the two buttons go up with the map.
  const buttonsAtBox = mapButtonsTop(bannerUp ? bannerEnd : 0);
  const buttonsAtSheet = mapButtonsTop(0);
  const buttonsTop = sheetUp ? buttonsAtSheet : buttonsAtBox;
  const cardMax = view ? cardMaxHeight(view.height, largeText, bannerUp ? bannerEnd : 0) : 0;
  // Never more than it may be now: the banner may have come since the tallest was seen.
  const cardHeight = card && cardSize.kind === card.kind ? Math.min(cardSize.height, cardMax) : 0;
  const isHere = card?.kind === 'cafe' && (card.at.mine !== null || card.at.friends.length > 0);
  const usualSheet =
    (size.usualSheet + (isHere ? size.usualSheetHere : 0)) * Math.max(1, window.fontScale);
  const sheetTall = sheetHeight ?? Math.min(Math.round(usualSheet), sheetMax);
  const listTall = listPeek ?? (view ? nearListMost(view.height).peek : 0);
  const covered = listUp
    ? listTall + size.sheetGap
    : cardHeight > 0
      ? cardHeight + size.cardGap
      : 0;
  const front = view ? frontRow(view.height, covered, listUp, largeText || listUp) : 0;
  const overSheet = (height: number) => frontRow(tall, height + size.sheetGap, true, largeText);
  const sheetFront = view ? overSheet(sheetTall) : 0;
  const marksFront = view && rose ? overSheet(rose.height) : sheetFront;
  // A sheet so tall that the two buttons would lie on it goes over them.
  const buttonsCovered = alone && tall - sheetTall - size.sheetGap < buttonsAtSheet + BUTTONS_TALL;

  const screenBottom = view ? view.top + view.height : window.height;
  const hero = heroAt(width);
  const sheetTop = screenBottom - size.sheetGap - sheetTall;
  const boxTop = screenBottom - size.cardGap - boxHeight;
  /** The map above the sheet or the list, from the map's own top. */
  const mapAbove =
    !data || !view || (at !== SHEET && !listUp)
      ? null
      : listUp
        ? { top: 0, height: Math.max(0, view.height - covered) }
        : { top: -roof, height: Math.max(0, sheetTop - view.top + roof) };
  const grounds = useMemo<Grounds>(
    () => ({
      box: { top: boxTop, bottom: screenBottom - size.cardGap },
      sheet: { top: sheetTop, bottom: screenBottom - size.sheetGap },
      page: { top: hero.height, bottom: screenBottom },
      side: SIDE,
      width,
      radius: radii.card,
    }),
    [boxTop, sheetTop, screenBottom, hero.height, width],
  );
  const starting = useStarting(subject?.id ?? '') !== null && !(mine?.hangout ?? false);
  const gaps = useMemo<Gaps>(
    () => ({
      toSheet: Math.max(cafeSurface.leastPull, boxTop - sheetTop),
      toPage: Math.max(cafeSurface.leastPull, sheetTop - hero.height),
      noPage: starting,
    }),
    [boxTop, sheetTop, hero.height, starting],
  );
  const place = subject ? shownList.indexOf(subject) : -1;
  const column = columnAt(Math.max(0, place), columns(width));
  const camera = useMemo<Camera>(
    () => ({
      from: { x: column, y: (view?.top ?? 0) + sheetFront - roof },
      to: { x: hero.ground.x, y: hero.ground.y },
      zoom: hero.zoom,
    }),
    [column, view?.top, sheetFront, roof, hero.ground.x, hero.ground.y, hero.zoom],
  );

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

  // The café's surface. It moves by itself on the phone's own thread, and says so here once it rests. What it
  // goes to is laid out before it goes: the sheet once the map rests at a café or a finger comes down on it, the
  // page once the sheet is there.
  const [ready, setReady] = useState<Ready>(NOT_READY);
  const laid = useRef<{ sheet: string | null; page: string | null }>(NOT_READY);
  const arrived = useSharedValue(0);
  const [going, setGoing] = useState<Stop | null>(null);
  const moving = useRef(false);
  const rested = useRef(at);
  const [toRating, setToRating] = useState(false);
  const [sheetScrolls, setSheetScrolls] = useState(false);
  const pageScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const pageReads = useRef<(() => void) | null>(null);
  const subjectId = subject?.id ?? null;
  const surface = useCafeSurface({
    start: at,
    gaps,
    width,
    holds: {
      box: card?.kind === 'cafe',
      sheetScrollsBelow: sheetScrolls
        ? sheetTop + sheet.handleAreaHeight + tapTarget.regular / 2
        : null,
    },
    reduceMotion,
    onHeld: () => {
      moving.current = true;
      pageReads.current?.();
      if (subjectId) setReady(readied(subjectId, { page: subjectId }));
    },
    onRest: (stop) => {
      moving.current = false;
      if (stop === SHEET && rested.current !== SHEET) haptics.light();
      rested.current = stop;
      if (stop !== PAGE) setToRating(false);
      if (stop === BOX || !subjectId) select(null);
      else select({ id: subjectId, show: stop === PAGE ? 'page' : 'sheet' });
    },
  });
  // Picked from outside, or put away: it is there at once.
  useEffect(() => {
    if (rested.current === at) return;
    rested.current = at;
    moving.current = false;
    surface.put(at);
  }, [at, surface]);
  // What has been up stays laid out for the way back to it.
  if (at !== BOX && subjectId) {
    const up = at === PAGE ? { page: subjectId } : null;
    const stays = readied(subjectId, { sheet: subjectId, ...up })(ready);
    if (stays !== ready) setReady(stays);
  }
  useEffect(() => {
    if (!subjectId || listUp) return;
    const later = (ms: number, more: Partial<Ready>) =>
      setTimeout(() => startTransition(() => setReady(readied(subjectId, more))), ms);
    const timers =
      at === BOX
        ? [later(GET_READY, { sheet: subjectId }), later(GET_PAGE_READY, { page: subjectId })]
        : [later(GET_READY, { sheet: subjectId, page: subjectId })];
    return () => timers.forEach(clearTimeout);
  }, [at, subjectId, listUp]);
  const hasSheet = subject !== null && (sheetUp || ready.sheet === subject.id);
  const hasPage = subject !== null && (at === PAGE || ready.page === subject.id);
  // One that went away is laid out again when it comes back. Said as it goes: a little later the next one may be
  // laid out already, and its lines would be taken away again.
  const sheetOf = hasSheet ? subject.id : null;
  const pageOf = hasPage ? subject.id : null;
  useLayoutEffect(
    () => () => {
      laid.current = { ...laid.current, sheet: null };
      arrived.set(0);
    },
    [sheetOf, arrived],
  );
  useLayoutEffect(() => () => void (laid.current = { ...laid.current, page: null }), [pageOf]);
  const go = useCallback(
    (stop: Stop) => {
      if (!subjectId) return;
      moving.current = true;
      if (stop === PAGE) pageReads.current?.();
      // It goes before anything is laid out for it, and the sheet is not waited for: that comes in on the way.
      // The page is, but for a cut, which needs no places to go between.
      if (stop !== PAGE || laid.current.page === subjectId || reduceMotion) surface.go(stop);
      else setGoing(stop);
      const page = stop === PAGE ? { page: subjectId } : null;
      if (stop !== BOX) setReady(readied(subjectId, { sheet: subjectId, ...page }));
    },
    [subjectId, surface, reduceMotion, setReady, setGoing],
  );
  // The page was not there yet: it goes as soon as that is laid out.
  const laidOut = useCallback(
    (what: 'sheet' | 'page', id: string) => {
      laid.current = { ...laid.current, [what]: id };
      if (what === 'sheet') {
        arrived.set(rested.current === BOX && !moving.current ? 1 : fadeTo(1));
      } else if (going !== null) {
        setGoing(null);
        surface.go(going);
      }
    },
    [going, surface, setGoing, arrived],
  );
  useEffect(() => {
    if (going === null) return;
    const anyway = setTimeout(() => {
      setGoing(null);
      surface.go(going);
    }, LAY_OUT);
    return () => clearTimeout(anyway);
  }, [going, surface]);
  /** One stop back, from the top of the page. */
  const stepBack = useCallback(() => {
    moving.current = true;
    pageScroll.current?.scrollTo({ y: 0, animated: false });
    surface.back();
  }, [surface]);
  const closeSheet = useCallback(() => go(BOX), [go]);
  const toTheMap = () => (listUp ? listRef.current?.dismiss() : closeSheet());
  const openPage = useCallback(
    (part?: 'rating') => {
      setToRating(part === 'rating');
      go(PAGE);
    },
    [go, setToRating],
  );
  // The tab of the map, tapped while a café's page is over it, leads back to its sheet.
  const navigation = useNavigation();
  useEffect(() => {
    if (at !== PAGE) return;
    return navigation.getParent()?.addListener('tabPress' as never, () => {
      if (navigation.isFocused()) stepBack();
    });
  }, [at, navigation, stepBack]);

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
  const openCafe = useCallback(() => go(SHEET), [go]);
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

  // From the page of the café they checked in at: its café comes to the front, with its sheet over it. A
  // filter that leaves it out gives way.
  const mapReady = data !== null && view !== null;
  useEffect(() => {
    if (!bring || !mapReady) return;
    const place = shownList.findIndex((cafe) => cafe.id === bring);
    if (place >= 0) {
      map.current?.goTo(place);
      select({ id: bring, show: 'sheet' });
    } else if (order.some((cafe) => cafe.id === bring)) setFilters(NO_FILTERS);
    else select(null);
  }, [bring, mapReady, shownList, order, select, setFilters]);

  const closeList = useCallback(() => setListOpen(false), []);

  // The same cafés as a list, with the same filters on (8.7).
  const openList = () => router.navigate('/explore/list' as Href);
  // The list, ready to type (8.18).
  const openSearch = () => router.navigate('/explore/list?type=1' as Href);

  // The first cafés light up one after the other, where the map had been waiting for them (18.8).
  const [waited, setWaited] = useState(loading);
  if (loading && !waited) setWaited(true);

  // Back leads to where the café was asked for, while its sheet is up and after it was put away. An iPhone
  // has the swipe from the edge.
  const wayBack = useWayBack();
  const leave = useMemo(
    () =>
      wayBack && (!selection || selection.id === wayBack.cafeId)
        ? () => {
            select(null);
            goWayBack(router, wayBack);
          }
        : null,
    [wayBack, selection, select, router],
  );
  useSwipeStep(at === PAGE ? null : leave);

  // Android back goes from the page to the sheet and from there to the box, before it leaves Explore; on the way
  // between two of them it turns round.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (listUp && listRef.current) listRef.current.dismiss();
        else if (moving.current || at === PAGE) stepBack();
        else if (leave) leave();
        else if (at === SHEET && data) stepBack();
        else if (selection) select(null);
        else return false;
        return true;
      });
      return () => sub.remove();
    }, [selection, select, leave, listUp, at, data, stepBack]),
  );

  // What of the map's own things goes along with the surface: the header where a short phone needs its room, the
  // two buttons and the banner.
  const { place: placeAt, map: mapAt } = surface;
  const lift = roof + buttonsAtBox - buttonsAtSheet;
  const headerLook = useAnimatedStyle(() => {
    const up = Math.min(1, mapAt.value);
    const goes = roof > 0 ? comes(up, HEADER_GOES) : 0;
    return {
      opacity: (1 - goes) * (1 - comes(mapAt.value - 1, cafeSurface.toPage.headerOut)),
      transform: [{ translateY: -roof * up }],
    };
  });
  const clockLook = useAnimatedStyle(() => ({
    opacity: 1 - comes(mapAt.value - 1, cafeSurface.toPage.headerOut),
  }));
  const buttonsLook = useAnimatedStyle(() => {
    const under = buttonsCovered ? comes(placeAt.value, HEADER_GOES) : 0;
    return {
      opacity: (1 - under) * (1 - comes(placeAt.value - 1, cafeSurface.toPage.mapButtonsOut)),
      transform: [{ translateY: -lift * Math.min(1, mapAt.value) }],
    };
  });
  const bannerLook = useAnimatedStyle(() => ({
    opacity: 1 - comes(placeAt.value, cafeSurface.toSheet.boxOut),
  }));
  const cameraLook = useAnimatedStyle(() => {
    const { x, y, scale } = cameraAt(mapAt.value, camera, view?.top ?? 0);
    return { transform: [{ translateX: x }, { translateY: y }, { scale }] };
  });
  const bubble = useSharedValue<{ x: number; y: number } | null>(null);
  const over = view?.top ?? 0;
  const mapSurface = useMemo<MapSurface>(
    () => ({ map: mapAt, place: placeAt, front: sheetFront, marksFront, roof, over, bubble }),
    [mapAt, placeAt, sheetFront, marksFront, roof, over, bubble],
  );
  const headerGone = at === PAGE || (alone && at === SHEET);

  return (
    <View
      testID="explore"
      style={[styles.screen, state === 'narrow' ? { width, alignSelf: 'center' } : null]}
    >
      {loaded.status === 'error' ? <BlockTop width={width} /> : null}
      {/* Over the map, which goes up under it. */}
      <Animated.View
        testID="explore-top"
        style={[
          styles.header,
          loaded.status === 'error' ? null : styles.night,
          { paddingTop: insets.top },
          headerLook,
        ]}
        {...(headerGone ? AWAY : null)}
      >
        <ExploreTop
          bare={loaded.status === 'error'}
          sub={data ? subLine(data, filters, shownList, tightText) : loading ? FINDING : null}
          gutter={screenGutter(width)}
          filters={filters}
          located={data ? data.position !== null : true}
          events={verified}
          onFilters={changeFilters}
          onLocate={() => (data?.position ? map.current?.goTo(0) : turnOn())}
          onNotifications={() => router.navigate('/notifications' as Href)}
          onTurnOn={isOff && noBanner ? turnOn : undefined}
        />
        {nearLine ? (
          <NearLine
            {...nearLine}
            gutter={screenGutter(width)}
            open={listUp}
            onPress={() => {
              if (listUp) return listRef.current?.dismiss();
              select(null);
              setListOpen(true);
            }}
          />
        ) : null}
        <View style={{ paddingHorizontal: screenGutter(width) }}>
          <SavedLine loaded={loaded} what="the map" />
        </View>
      </Animated.View>
      {/* The map never comes behind the phone's clock, also where the header has made room for it. */}
      {roof > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.clock, { height: insets.top }, clockLook]}
        />
      ) : null}
      {/* The map above the sheet, or above the list, for a screen reader: a tap steps back to the map. It stands
          outside the map, whose room is what the phone would read out of it where the sheet has the header's. */}
      {mapAbove && view ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to the map"
          onPress={toTheMap}
          style={[styles.above, { top: view.top + mapAbove.top, height: mapAbove.height }]}
        />
      ) : null}
      {/* Its own view for good: as the page hides it, the phone would take the streets out and put them back,
          and they were gone for a frame. */}
      <View
        testID="map-area"
        collapsable={false}
        style={styles.map}
        onLayout={(event) => {
          const { width: w, height, y } = event.nativeEvent.layout;
          if (w <= 0 || height <= 0) return;
          setView({ width: w, height, top: y });
        }}
        {...(at === PAGE ? AWAY : null)}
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
              cafes={NO_CAFES}
              rowOf={noRow}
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
            {selection ? <CafeSheetOutline most={sheetMax} /> : <MapCardOutline />}
          </>
        ) : null}
        {data && view ? (
          <Animated.View
            style={[StyleSheet.absoluteFill, styles.fromCorner, cameraLook]}
            pointerEvents="box-none"
          >
            <ScrollMap
              key={standing?.n}
              ref={map}
              cafes={places}
              rowOf={rowOf}
              width={view.width}
              height={view.height}
              front={front}
              surface={mapSurface}
              startId={reached ?? start.focus}
              reduceMotion={reduceMotion}
              arriving={waited}
              banner={bannerUp ? bannerEnd : 0}
              buttons={buttonsTop}
              // Behind a sheet nobody could read which way to swipe.
              hints={!sheetUp && !listUp}
              onFocus={focused}
              onOpen={openCafe}
              onMark={openMark}
              onMore={openMore}
            />
          </Animated.View>
        ) : null}

        {bannerUp ? (
          <Animated.View
            style={[StyleSheet.absoluteFill, bannerLook]}
            {...(at === BOX ? OVER : AWAY)}
          >
            <LocationOffBanner
              ranked={data.cafes.some(isRanked)}
              onTurnOn={turnOn}
              onEnd={setBannerEnd}
            />
          </Animated.View>
        ) : null}

        {/* The same for a finger, over the cafés. */}
        {mapAbove ? (
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            onPress={toTheMap}
            style={[styles.above, mapAbove]}
          />
        ) : null}

        {/* Over the map and under the box and the sheet, whose words they never cover. */}
        <Animated.View
          style={[StyleSheet.absoluteFill, buttonsLook]}
          {...(at === PAGE || (buttonsCovered && at === SHEET) ? AWAY : OVER)}
        >
          <MapButtons top={buttonsAtBox} onSearch={openSearch} onList={openList} />
        </Animated.View>

        {listUp && view ? (
          <NearHere
            ref={listRef}
            {...near}
            city={data.city}
            now={dataNow()}
            mapHeight={view.height}
            checking={checking}
            reduceMotion={reduceMotion}
            whole={state === 'nearAll'}
            onClose={closeList}
            onPeek={setListPeek}
          />
        ) : null}
      </View>
      {view && data ? (
        <CafeStage
          surface={surface}
          at={at}
          grounds={grounds}
          camera={camera}
          bubble={bubble}
          pairs={card?.kind === 'cafe' && card.cafe.id === subject?.id}
          arrived={arrived}
          box={
            card ? (
              <MapCard
                content={card}
                maxHeight={cardMax}
                onLayout={(event) => {
                  const { kind } = card;
                  const now = event.nativeEvent.layout.height;
                  const height = Math.round(now);
                  setBoxHeight(now);
                  setCardSize((before) =>
                    before.kind === kind && before.height >= height ? before : { kind, height },
                  );
                }}
                onCafe={() => go(SHEET)}
                onTouch={() => {
                  if (subjectId) setReady(readied(subjectId, { sheet: subjectId }));
                }}
                onCafePage={() => go(PAGE)}
                onStep={(by) => map.current?.step(by)}
                onShowClosed={() => changeFilters({ ...filters, openNow: false })}
                onEvent={openEvent}
                onCommunities={() => router.navigate('/communities' as Href)}
                onNoCards={() =>
                  router.navigate({
                    pathname: '/wallet',
                    params: { from: '/explore' },
                  } as unknown as Href)
                }
              />
            ) : null
          }
          sheet={
            hasSheet ? (
              <CafeSheet
                // Another café's sheet is another one.
                key={subject.id}
                cafe={subject}
                now={data.clock}
                position={data.position}
                at={atCafe(subject.id, mine, friends)}
                here={
                  state === 'notIn' && !here.problem
                    ? {
                        ...here,
                        problem: { cafeId: subject.id, text: NOT_CHECKED_IN, offline: true },
                      }
                    : here
                }
                justSaidYes={state === 'seen'}
                up={at === SHEET}
                maxHeight={sheetMax}
                wholeMaxHeight={wholeMax}
                onWholeHeight={setWholeHeight}
                onPage={openPage}
                onClose={closeSheet}
                onScrolls={setSheetScrolls}
                onTurnOnLocation={turnOn}
                onLayout={({ nativeEvent }) => {
                  setSheetHeight(nativeEvent.layout.height);
                  laidOut('sheet', subject.id);
                }}
              />
            ) : null
          }
          page={
            hasPage ? (
              <View
                key={subject.id}
                style={StyleSheet.absoluteFill}
                onLayout={() => laidOut('page', subject.id)}
              >
                <PageOnMap
                  cafe={subject}
                  clock={data.clock}
                  position={data.position}
                  near={at !== BOX}
                  reads={pageReads}
                  whenStill={surface.whenStill}
                  up={at === PAGE}
                  at={toRating && at === PAGE ? 'rating' : undefined}
                  scroller={pageScroll}
                  onBack={stepBack}
                  onAsked={stepBack}
                />
                {Platform.OS === 'ios' ? (
                  <GestureDetector gesture={surface.edge}>
                    <View style={styles.edge} />
                  </GestureDetector>
                ) : null}
              </View>
            ) : null
          }
        />
      ) : null}
    </View>
  );
}

/** The list behind the line, and where its rows lead (5.18, 5.19). It reads and asks only while it is up. */
const NearHere = forwardRef<
  NearListHandle,
  Omit<NearListProps, 'busy' | 'error' | 'onHangout' | 'onEvent' | 'onVerify' | 'onPlan'>
>(function NearHere(props, ref) {
  const router = useRouter();
  const { first, busy, error, sheets } = useHangoutAct();
  const tab = useHangoutsTab();
  const own = tab.status === 'ready' ? tab.data?.own : null;
  const verify = () => router.push(VERIFY);
  // Cast: typed routes are generated by the dev server and are absent in CI.
  const go = (href: string) => router.push(href as Href);
  return (
    <>
      <NearList
        {...props}
        ref={ref}
        busy={busy}
        error={error}
        onHangout={(hangout) => (hangout.locked ? verify() : go(openHangoutPath(hangout)))}
        onEvent={({ id }) => go(`/communities/event/${encodeURIComponent(id)}`)}
        onVerify={verify}
        // One at a time: theirs opens, with a line that says so, as on the Hangouts tab.
        onPlan={() => (own ? go(`${hangoutPath(own)}?one=1`) : first(() => go(START_PATH)))}
      />
      {sheets}
    </>
  );
});

/** What is still there but not for a finger or a screen reader, and what is over the map. */
const AWAY = {
  pointerEvents: 'none',
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;
const OVER = { pointerEvents: 'box-none' } as const;

/** The café whose sheet and page are laid out, unseen. */
type Ready = { sheet: string | null; page: string | null };
const NOT_READY: Ready = { sheet: null, page: null };
/** More of one café. What was there for another one goes. */
const readied = (id: string, more: Partial<Ready>) => (was: Ready) => {
  const of = (key: keyof Ready) =>
    more[key] !== undefined ? more[key] : was[key] === id ? id : null;
  const now: Ready = { sheet: of('sheet'), page: of('page') };
  return now.sheet === was.sheet && now.page === was.page ? was : now;
};
/**
 * Once the map or the sheet has rested this long, what may come next is laid out. Later than the map takes to be
 * drawn, and to go one café on.
 */
const GET_READY = 600;
/**
 * The page on the map waits longer: it is the most to lay out, and a tap that comes just then is answered late.
 * Most first taps come a second or two after the map.
 */
const GET_PAGE_READY = 2500;
/** A tap for the page before that waits for it, and no longer than this. */
const LAY_OUT = 150;
/** The header leaves in the first part of the map's way up under it. */
const HEADER_GOES = [0, 0.6] as const;

/** The tallest a sheet may be with the café in front clear over it. The café has some room to spare. */
const clearHeight = (height: number) =>
  height - size.sheetGap - FRONT_HIGHEST_LARGE - FRONT_OVER_SHEET + SPARE;
const SPARE = 16;

/** Whether the café in front, over its box, still has its name clear of "Location is off". */
function bannerFits(height: number, end: number, box: number, large: boolean): boolean {
  const under = end || USUAL_BANNER_END;
  const covered = Math.min(box, cardMaxHeight(height, large, under)) + size.cardGap;
  return frontRow(height, covered, false, large) - LABEL_TOP >= under;
}

/** Whether the map has to start again: location came or went, or the person is somewhere else. */
const elsewhere = (from: Place | null, to: Place | null) =>
  from && to ? distanceMetres(from, to) > ELSEWHERE_METRES : from !== to;

/**
 * A café's row by its id. Its words and picture are worked out when the map first asks for them: it asks
 * only for the cafés around the front, and a city has a thousand.
 */
function rowsOf(data: Explore, week: boolean, today: Date): (id: string) => MapRow {
  const cafes = new Map(data.cafes.map((cafe) => [cafe.id, cafe]));
  const made = new Map<string, MapRow>();
  return (id) => {
    const row = made.get(id) ?? rowFor(data, cafes.get(id)!, week, today);
    made.set(id, row);
    return row;
  };
}

/** A café's row on the map: its label, colour, spoken words and, with Events on, its marks. */
function rowFor(data: Explore, cafe: MapCafe, week: boolean, today: Date): MapRow {
  const now = data.clock;
  const events = markedEvents(data, { ...NO_FILTERS, events: week }, cafe.id);
  // With Events on the label says when; without, tonight's mark leaves the walk on it.
  const when = week && events[0] ? eventWhen(events[0], today) : null;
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
      communityId: event.community.id,
      name: event.community.name,
      spoken: spokenEvent(event, cafe, today),
      brightness: eventBrightness(event),
    })),
    more: Math.max(0, events.length - 2),
  };
}

/** Who the bubbles at one café's door stand for. */
type Door = [cafeId: string, people: DoorPeople];

/**
 * The cafés with somebody to show; `asking`: the café whose sheet asks about friends (9.5). The person is always
 * there for themselves, also after "Not now": what friends see is the server's to say.
 */
function doorsOf(
  mine: CheckIn | null,
  friends: readonly FriendAtCafe[],
  asking: string | null,
): Door[] {
  const ids = new Set(friends.map((friend) => friend.cafe.id));
  if (mine) ids.add(mine.cafe.id);
  return [...ids].flatMap((id): Door[] => {
    const asks = id === asking && mine?.share === null && !mine.hangout;
    const at = atCafe(id, mine, friends);
    const people = atTheDoor(
      at.mine && !asks ? { ...at, mine: { ...at.mine, share: true } } : at,
      asks,
    );
    return people ? [[id, people]] : [];
  });
}

/**
 * The rows with the people in them. A café where nobody is keeps the row it had, so nothing else on the map
 * is drawn again as somebody comes or leaves. Where the person is, there is no walk to say (9.10).
 */
function withPeople(
  plain: (id: string) => MapRow,
  doors: ReadonlyMap<string, DoorPeople>,
  hereId: string | null,
  data: Explore,
): (id: string) => MapRow {
  const made = new Map<string, MapRow>();
  return (id) => {
    const people = doors.get(id) ?? null;
    const here = id === hereId;
    if (!people && !here) return plain(id);
    const known = made.get(id);
    if (known) return known;
    const row = plain(id);
    const cafe = here ? data.cafes.find((c) => c.id === id) : undefined;
    const now = data.clock;
    const spoken = cafe ? spokenCafe(cafe, now, true) : row.spoken;
    const next: MapRow = {
      ...row,
      // With an event marked, the label may say when that is.
      label:
        cafe && row.marks.length === 0
          ? labelText(cafe, { now, focus: false, when: null, here })
          : row.label,
      spoken: people?.spoken ? `${spoken}, ${people.spoken}` : spoken,
      people,
    };
    made.set(id, next);
    return next;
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
  who: (cafeId: string) => AtCafe,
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
    at: who(focus.id),
  };
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  header: {
    zIndex: 1,
  },
  night: {
    backgroundColor: colors.bg,
  },
  clock: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
    backgroundColor: colors.bg,
  },
  // The screen cuts it: with a sheet over it the map goes up under the header.
  map: {
    flex: 1,
  },
  fromCorner: {
    transformOrigin: 'top left',
  },
  edge: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 24,
  },
  failed: {
    flexGrow: 1,
  },
  above: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});
