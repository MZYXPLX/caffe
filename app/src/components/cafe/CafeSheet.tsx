// The café sheet over the map, about 40% of the screen, with the map still in view above it (8.1 to 8.4,
// 8.16, 8.26, 8.27): what is on it, and where its taps lead. It is the middle one of three: the box on the map
// grows into it and it grows into the full page, one surface that a finger takes along (cafe/surface). A tap on
// the name or the handle opens the full page, at every text size. Checked in here, it asks about friends (9.5),
// says what the yes did (9.6), and after that has its line under the name (9.7 to 9.9). "Start a hangout" opens
// in its place (21.27).
import { Clock } from 'lucide-react-native';
import { forwardRef, useEffect, useState, type ComponentRef } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import type { MapCafe, Place } from '../../data';
import { hasCard, hoursLine, hoursStatus } from '../../lib/cafe';
import { isSeen, type AtCafe } from '../../lib/beingHere';
import {
  borderWidth,
  colors,
  explore,
  radii,
  sheet,
  sheetShadow,
  space,
  tapTarget,
} from '../../theme';
import { ROOMY_HEIGHT } from '../counter/PinnedActions';
import { useLittleRoom } from '../FootLine';
import { Heading } from '../ui';
import { useLargeText } from '../ui/textScale';
import type { BeingHere } from '../checkIn/useBeingHere';
import { sheetIsUp, stopStarting, useStarting } from '../../lib/startingHangout';
import { useStartForm } from '../hangouts/now/useStartForm';
import { AskAnswers, AskFriends, FriendsSeeYou, HereLine } from './BeingHere';
import {
  AskForCard,
  asksForLocation,
  CafeButtons,
  CafeChip,
  CardHere,
  DetailLine,
  LocationLine,
  RatingLine,
} from './parts';
import { Ground, Part, useFirst, useStage } from './surface/Part';
import { useCafeActions } from './useCafeActions';

export type CafeSheetProps = {
  cafe: MapCafe;
  /** Minutes after midnight, now. */
  now: number;
  /** Where the customer is; null with location off. */
  position: Place | null;
  /** Who is at this café. */
  at: AtCafe;
  here: BeingHere;
  /** Preview only: as if the yes to friends had just been tapped (9.6). */
  justSaidYes?: boolean;
  /** It is the one of the three that is there; the others have it ready, unseen. */
  up: boolean;
  maxHeight: number;
  /** The most it may take where all of it has to be read: the start of a hangout, a question (9.5, 21.27). */
  wholeMaxHeight?: number;
  /** How tall it has to be for that, and 0 while the café's own sheet is up, except on a short phone. */
  onWholeHeight?: (height: number) => void;
  /** On to the full page, at its rating for a tap on that. */
  onPage: (part?: 'rating') => void;
  /** Back to the box on the map. */
  onClose: () => void;
  /** Its lines are taller than it is: they scroll, and the sheet moves from its handle. */
  onScrolls?: (scrolls: boolean) => void;
  /** The map turns location on. The buttons work by themselves (useCafeActions). */
  onTurnOnLocation: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/** Whichever check-in is on. */
const ANY = 'any';

/** The name is 36 tall: a tap on it counts over 48. */
const NAME_SLOP = { top: 6, bottom: 6 };

export const CafeSheet = forwardRef<ComponentRef<typeof View>, CafeSheetProps>(function CafeSheet(
  {
    cafe,
    now,
    position,
    at,
    here,
    justSaidYes = false,
    up,
    maxHeight,
    wholeMaxHeight = maxHeight,
    onWholeHeight,
    onPage,
    onClose,
    onScrolls,
    onTurnOnLocation,
    onLayout,
  },
  ref,
) {
  const staged = useStage() !== null;
  const first = useFirst();
  const { id } = cafe;
  /**
   * "Start a hangout" is open in the café's place, until theirs is on. It goes no further up: there is no
   * page of it.
   */
  const asked = useStarting(id);
  const opening = at.mine?.hangout ? null : asked;
  const starting = opening !== null;
  const buttons = useCafeActions(cafe, true);
  // Back from their hangout is the map with its box (21.29), so the sheet goes.
  const actions = {
    ...buttons,
    onOpenHangout: () => {
      onClose();
      buttons.onOpenHangout();
    },
  };
  const form = useStartForm({ n: asked, cafe, at, here, position, onClose });
  useEffect(() => (up ? sheetIsUp(id) : undefined), [up, id]);
  // Android back leads to the café again, not away from it.
  useEffect(() => {
    if (!starting) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      stopStarting(id);
      return true;
    });
    return () => back.remove();
  }, [starting, id]);

  /** The check-in friends may see since this sheet came up: it says what that did (9.6), once. */
  const [allowed, setAllowed] = useState<string | null>(justSaidYes ? ANY : null);
  const [wasUp, setWasUp] = useState(up);
  if (wasUp !== up) {
    setWasUp(up);
    if (!up) setAllowed(null);
  }
  const asking = at.mine?.share === null && !at.mine.hangout;
  const justSeen = isSeen(at) && !at.mine?.hangout && (allowed === ANY || at.mine!.id === allowed);
  const allow = async () => {
    setAllowed(at.mine!.id);
    if (!(await here.answer(true))) setAllowed(null);
  };

  // Large text can make the details taller than the sheet: then, and only then, they scroll, and
  // the sheet moves from its handle alone so the two drags never fight.
  const [sizes, setSizes] = useState({ view: 0, content: 0 });
  const scrolls = sizes.content > sizes.view + 1;
  useEffect(() => onScrolls?.(scrolls), [scrolls, onScrolls]);

  // The start of a hangout is as tall as what is in it, whatever room there is: the map makes that room. So,
  // where there is little room, are the question whether friends may see them and what came of a check-in
  // (9.5, 9.6, 9.11): their words are read before a button is tapped.
  const little = useLittleRoom();
  const said = asking || justSeen || here.problem?.cafeId === id;
  const whole = starting || (little && said);
  const [parts, setParts] = useState({ start: 0, foot: 0 });
  const measurePart = (part: 'start' | 'foot') => (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height;
    setParts((was) => (was[part] === next ? was : { ...was, [part]: next }));
  };
  // On a short phone the café's own sheet asks for that room too, or half of its lines are behind the buttons.
  const short = useWindowDimensions().height < ROOMY_HEIGHT;
  const details = starting ? parts.start : sizes.content;
  const needs =
    (whole || short) && details > 0 && parts.foot > 0
      ? Math.ceil(AROUND + details + parts.foot)
      : 0;
  useEffect(() => onWholeHeight?.(needs), [needs, onWholeHeight]);
  useEffect(() => () => onWholeHeight?.(0), [onWholeHeight]);

  // With the largest text the sheet keeps to what fits without hiding the café: the name, the rating,
  // the card and one button. The rest is one tap away, on the page (8.27).
  const large = useLargeText();
  // There, on a short phone, the line that turns location on is one of the details, not one more over the button.
  const crowded = short && large;
  const status = hoursStatus(cafe, now);
  const openLabel = `Open the full page for ${cafe.name}`;

  return (
    <>
      <View
        ref={ref}
        testID="cafe-sheet"
        onLayout={onLayout}
        style={[
          styles.sheet,
          staged ? null : styles.ground,
          { maxHeight: whole ? wholeMaxHeight : maxHeight },
        ]}
      >
        <Ground end="sheet" style={styles.ground} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={starting ? `Back to ${cafe.name}` : openLabel}
          onPress={() => (starting ? stopStarting(id) : onPage())}
          hitSlop={{
            top: (tapTarget.regular - sheet.handleAreaHeight) / 2,
            bottom: (tapTarget.regular - sheet.handleAreaHeight) / 2,
          }}
          style={styles.handleArea}
          testID="cafe-sheet-handle"
        >
          <Part name="handle" style={styles.handle} />
        </Pressable>

        <ScrollView
          scrollEnabled={scrolls}
          showsVerticalScrollIndicator={scrolls}
          bounces={false}
          testID="cafe-sheet-details"
          // Its lines leave their places with the surface; only lines that scroll are cut.
          style={scrolls ? styles.more : styles.free}
          contentContainerStyle={styles.details}
          onLayout={(e) => {
            const view = e.nativeEvent.layout.height;
            setSizes((s) => (s.view === view ? s : { ...s, view }));
          }}
          onContentSizeChange={(_, content) =>
            setSizes((s) => (s.content === content ? s : { ...s, content }))
          }
        >
          {starting ? null : (
            <View style={styles.nameRow}>
              <Part name="name" style={styles.name}>
                <Pressable
                  ref={first}
                  accessibilityRole="button"
                  accessibilityLabel={openLabel}
                  onPress={() => onPage()}
                  hitSlop={NAME_SLOP}
                  testID="cafe-sheet-name"
                >
                  <Heading level="cafeName">{cafe.name}</Heading>
                </Pressable>
              </Part>
              {large || asking || justSeen ? null : <CafeChip cafe={cafe} now={now} />}
            </View>
          )}

          {starting ? (
            <Part
              group={3}
              style={styles.details}
              onLayout={measurePart('start')}
              testID="start-details"
            >
              {form.details}
            </Part>
          ) : asking ? (
            <Part group={3} style={styles.details}>
              <AskFriends cafe={cafe} />
            </Part>
          ) : justSeen ? (
            <Part group={3} style={styles.details}>
              <FriendsSeeYou at={at} here={here} />
            </Part>
          ) : (
            <>
              {at.mine || at.friends.length > 0 ? (
                <Part name="here" style={styles.details}>
                  <HereLine at={at} here={here} onLetSee={() => void allow()} />
                </Part>
              ) : null}

              <RatingLine cafe={cafe} short={large} onPress={() => onPage('rating')} />

              {large ? null : (
                <Part group={3}>
                  <DetailLine
                    icon={Clock}
                    iconColor={status === 'closingSoon' ? 'caution' : 'white'}
                    weight={status === 'closingSoon' ? 'semibold' : 'regular'}
                    text={hoursLine(cafe, now)}
                    testID="cafe-hours"
                  />
                </Part>
              )}

              <Part name="last" group={4}>
                {hasCard(cafe) ? (
                  <CardHere cafe={cafe} onCard={actions.onCard} />
                ) : (
                  <AskForCard cafe={cafe} actions={actions} />
                )}
              </Part>

              {crowded && asksForLocation(position, at.mine !== null) ? (
                <Part name="location" group={4}>
                  <LocationLine onTurnOn={onTurnOnLocation} />
                </Part>
              ) : null}
            </>
          )}
        </ScrollView>

        <View onLayout={measurePart('foot')} testID={starting ? 'start-foot' : 'cafe-sheet-foot'}>
          {starting ? (
            <Part group={5}>{form.foot}</Part>
          ) : asking ? (
            <Part group={5}>
              <AskAnswers cafe={cafe} here={here} onAllow={() => void allow()} />
            </Part>
          ) : (
            <CafeButtons
              cafe={cafe}
              position={position}
              actions={actions}
              here={here}
              onCheckIn={() => void here.checkIn(cafe)}
              onTurnOnLocation={onTurnOnLocation}
              one={large}
              asks={!crowded}
              only={justSeen ? 'start' : undefined}
            />
          )}
        </View>
      </View>
      {actions.sheets}
      {form.sheets}
      {here.sheets}
    </>
  );
});

const PADDING_TOP = 10;
const GAP = 10;
/** What the sheet has around its details and its buttons: its handle, and the room between them. */
const AROUND = PADDING_TOP + sheet.handleAreaHeight + GAP + GAP + space[4];

export const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    bottom: explore.sheetGap,
    paddingTop: PADDING_TOP,
    paddingHorizontal: space[5],
    paddingBottom: space[4],
    gap: GAP,
  },
  ground: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    boxShadow: sheetShadow,
  },
  handleArea: {
    alignSelf: 'center',
    width: sheet.handleAreaWidth,
    height: sheet.handleAreaHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handle: {
    width: sheet.handleWidth,
    height: sheet.handleHeight,
    borderRadius: radii.barThin,
    backgroundColor: colors.line,
  },
  // There is more behind the buttons.
  more: {
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  free: {
    overflow: 'visible',
  },
  details: {
    gap: 10,
  },
  nameRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[2],
    rowGap: space[1],
  },
  name: {
    flexShrink: 1,
  },
});
