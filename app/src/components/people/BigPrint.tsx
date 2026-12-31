// The big polaroid at the top of a person's page (7.12 to 7.16, 7.18, 7.22, 7.27, 7.31, 7.32): the profile
// picture, or the initials on black, and on the white under it the name, the tick, the place and since
// when. A push pin holds it. Its height comes from what is written on it: a long name makes it taller.
import { CircleCheck, MapPin } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { OpenPage } from '../../data';
import { drawnSize } from '../../lib/androidTextSize';
import { monthOf, shortMonthOf } from '../../lib/dates';
import {
  bigPrint,
  colors,
  gutter,
  ICON_STROKE,
  iconSize,
  space,
  tapTarget,
  typeScale,
} from '../../theme';
import { Text } from '../ui';
import { SmoothEdges } from '../ui/SmoothEdges';
import { LARGE_TEXT, useTextScale } from '../ui/textScale';
import { breakAtHyphen, linesOf, SPACE, widestOf } from './fitWords';
import { AtFirstLine } from './parts';
import { FramePhoto } from './Polaroid';
import { PushPin } from './PushPin';

/** The name on one line, at 360 wide a little smaller, and a long one on two lines from there down. */
const NAME = typeScale.pageName;
const NAME_NARROW = { fontSize: 40, lineHeight: 46 };
const NAME_LONG: readonly { fontSize: number; lineHeight: number }[] = [
  { fontSize: 36, lineHeight: 42 },
  { fontSize: 33, lineHeight: 39 },
  { fontSize: 30, lineHeight: 36 },
  { fontSize: 27, lineHeight: 33 },
];
/** A name of three lines, whatever its size. */
const NAME_LONGEST = { fontSize: 30, lineHeight: 36 };
/** Large letters need less between their lines: 76/84 on the board. */
const LARGE_LINE = 1.105;
/** Every word is laid out a little wider than its letters, in whole pixels. */
const ROUNDING = 2;
/** Before a page is read, the print is as high as with a name of this length. */
const USUAL_NAME = 'Omar Farooq';
/** With large text the name is up to this much larger, as far as its words fit the print. */
const NAME_MOST = 2;

const TICK = 26;
/** It stands in the middle of the small letters, so under the middle of the line: in shares of the name's size. */
const TICK_DOWN = 0.075;
/** From the last letter to the tick. */
const TICK_GAP = 5;
/** The board's own icons leave a little more air in their box than ours. */
const DRAWN = 0.9;
/** It grows with large text, as the name does. */
const tickSize = (scale: number) => TICK * (scale >= LARGE_TEXT ? Math.min(scale, 1.6) : 1);

/** Over the print: the top row, and the space under it. */
const ABOVE = tapTarget.regular + space[3];
/** How far the photo goes on under the white around it. */
const UNDER_FRAME = 1;
/** From the print to the next part. */
export const UNDER_THE_PRINT = 30;
/** The photo on a low phone, where the name has to show over what stays at the bottom. */
const LEAST_PHOTO = 120;
/** So much of its width shows a head down to the chin. Large text grows only as far as the photo keeps it. */
const HEAD = 0.62;
/** Between the name and what stays at the bottom there, at least. */
const CLEAR = space[2];
/** How far the tail of a letter such as q comes under its line, in shares of the size. */
const TAIL = 0.09;

/** How large the name is written at the usual text size. */
export function nameSize(name: string, room: number, narrow: boolean, tick = 0) {
  const words = breakAtHyphen(name.trim());
  const lines = (size: number) => linesOf(words, room, size, tick);
  const usual = narrow ? NAME_NARROW : NAME;
  const { fontSize, lineHeight } =
    lines(usual.fontSize) === 1
      ? usual
      : (NAME_LONG.find((size) => lines(size.fontSize) <= 2) ?? NAME_LONGEST);
  const fits = Math.min(fontSize, Math.floor(room / widestOf(words)));
  return { fontSize: fits, lineHeight: Math.ceil((fits * lineHeight) / fontSize) };
}

export type Around = {
  /** The screen, and how large its text is. */
  width: number;
  height: number;
  scale: number;
  top: number;
  /** How much of the bottom is taken, by buttons that stay or by the phone's own bar. */
  bottom: number;
};

/**
 * The print's measures on this phone. Where it is too low for all of it, the photo gets less tall, so that
 * the name shows over the buttons at once; only when that is not enough does large text grow less.
 *
 * The name does not follow the phone's text size by itself: with large text it is as large as the print
 * allows (7.32), where Android would hardly make letters of this size any larger.
 */
export function fitBigPrint(name: string | null, tick: boolean, around: Around) {
  const { width, height, scale } = around;
  const large = scale >= LARGE_TEXT;
  const print = bigPrint(width, large);
  const mark = tick ? tickSize(scale) + TICK_GAP : 0;
  const written = print.inside - ROUNDING;
  const words = breakAtHyphen((name ?? USUAL_NAME).trim());
  const usual = nameSize(words, written, width <= gutter.narrowMaxWidth, mark);
  const room = height - around.top - ABOVE - print.edge - print.over - around.bottom - CLEAR;

  const lines = (size: number) => linesOf(words, written, size, mark);
  const lineHeight = (size: number) =>
    Math.ceil(size * (large ? LARGE_LINE : usual.lineHeight / usual.fontSize));
  const last = words.split(/\s+/).at(-1)!;
  /** How high the photo can be over a name of this size. */
  const photoOver = (size: number) =>
    Math.floor(room - lines(size) * lineHeight(size) - size * TAIL);
  const fits = (size: number) =>
    // No word is broken, and the tick stays beside the last one.
    widestOf(words) * size <= written &&
    widestOf(last) * size + mark <= written &&
    // Only large text takes more lines than the name has as drawn.
    (large || lines(size) <= lines(usual.fontSize)) &&
    photoOver(size) >= print.inside * HEAD;
  let size = Math.floor(usual.fontSize * Math.min(scale, NAME_MOST));
  while (size > usual.fontSize && !fits(size)) size -= 1;

  const nameHeight = lines(size) * lineHeight(size);
  const photo = Math.round(Math.min(print.photo, Math.max(LEAST_PHOTO, photoOver(size))));
  // Already with somewhat larger text the date is under the place.
  const where = drawnSize(typeScale.body.lineHeight, scale) * (scale > 1.1 ? 2 : 1);
  return {
    ...print,
    photo,
    name: { words, fontSize: size, lineHeight: lineHeight(size) },
    /** About how high all of it is. */
    paper: print.edge + photo + print.over + nameHeight + print.between + where + print.foot,
  };
}
export type BigPrintFit = ReturnType<typeof fitBigPrint>;

/** `name` null: not known yet. `stays`: how high what stays at the bottom is, with the phone's own edge. */
export function useBigPrint(name: string | null, tick = false, stays = 0) {
  const { width, height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const scale = useTextScale();
  const around = { width, height, scale, top, bottom: Math.max(stays, bottom) };
  const fit = fitBigPrint(name, tick, around);
  /** Whether so much under the print still shows without scrolling. */
  const showsUnder = (words: number) =>
    top + ABOVE + fit.paper + UNDER_THE_PRINT + words <= height - around.bottom;
  return { ...fit, showsUnder };
}

/** The name in full, the tick straight after its last word. It wraps and is never cut. */
function FullName({
  name,
  look: { words: whole, fontSize, lineHeight },
  tick,
}: {
  name: string;
  look: BigPrintFit['name'];
  tick?: () => void;
}) {
  const scale = useTextScale();
  const look = {
    variant: 'pageName',
    color: 'ink',
    // It is fitted to the print, with the phone's text size in it already.
    allowFontScaling: false,
    maxFontSizeMultiplier: 1,
    style: { fontSize, lineHeight },
  } as const;
  if (!tick) {
    return (
      <Text {...look} accessibilityLabel={name}>
        {whole}
      </Text>
    );
  }
  const mark = Math.round(tickSize(scale) * 10) / 10;
  const target = Math.max(tapTarget.regular, mark);
  const before = TICK_GAP - (target - mark) / 2;
  const words = whole.split(/\s+/);
  const last = words.pop() ?? '';
  const hide = { importantForAccessibility: 'no', accessibilityElementsHidden: true } as const;
  return (
    <View style={[styles.name, { columnGap: SPACE * fontSize }]}>
      {words.map((word, i) => (
        <Text key={i} {...look} {...(i === 0 ? { accessibilityLabel: name } : hide)}>
          {word}
        </Text>
      ))}
      <View style={styles.lastWord}>
        <Text {...look} {...(words.length ? hide : { accessibilityLabel: name })}>
          {last}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scanned at a café"
          onPress={tick}
          style={[
            styles.tick,
            // What it takes up is the mark: the rest of what can be tapped lies over its surroundings.
            {
              top: fontSize * TICK_DOWN,
              width: target,
              marginLeft: before,
              marginRight: TICK_GAP + mark - target - before,
            },
          ]}
          testID="page-tick"
        >
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <CircleCheck
              size={mark * DRAWN}
              color={colors.ink}
              strokeWidth={(ICON_STROKE * mark) / 24}
              absoluteStrokeWidth
            />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

/** Where they are from, and since when: read out as one line, "Gulberg, Lahore, since June 2026". */
function Where({ area, city, since }: Pick<OpenPage, 'area' | 'city' | 'since'>) {
  const scale = useTextScale();
  const place = [area, city].filter(Boolean).join(', ');
  const by = Math.min(scale, 1.75);
  const icon = Math.round(iconSize.small * by);
  const gap = Math.round(5 * by);
  return (
    <View
      style={styles.where}
      accessible
      accessibilityLabel={place ? `${place}, since ${monthOf(since)}` : `Since ${monthOf(since)}`}
      testID="page-where"
    >
      {place ? (
        // Beside each other they are at least 12 apart, of which the date brings its own part.
        <View style={[styles.place, { gap, marginRight: space[3] - icon - gap }]}>
          <AtFirstLine line={typeScale.body.lineHeight}>
            <View style={[styles.pin, { width: icon }]}>
              <MapPin
                size={icon * DRAWN}
                color={colors.inkMuted}
                strokeWidth={(1.8 * icon) / 24}
                absoluteStrokeWidth
              />
            </View>
          </AtFirstLine>
          <Text color="inkMuted" style={styles.shrink}>
            {place}
          </Text>
        </View>
      ) : null}
      {/* Kept as far from the edge as the place's words: that is where it stands when it goes under them. */}
      <Text color="inkMuted" style={place ? { paddingLeft: icon + gap } : null}>
        {`Since ${shortMonthOf(since)}`}
      </Text>
    </View>
  );
}

export function BigPrint({
  fit,
  picture,
  initials,
  name,
  tick,
  from,
  note,
}: {
  fit: BigPrintFit;
  picture: OpenPage['picture'];
  initials: string;
  name: string;
  tick?: () => void;
  /** Not on a private page. */
  from?: Pick<OpenPage, 'area' | 'city' | 'since'>;
  /** Lies over the foot of the photo. */
  note?: ReactNode;
}) {
  const { width, edge, inside, photo, tilt } = fit;
  const letters = Math.round(Math.min(inside / 3, photo * 0.6));
  return (
    <View
      style={[styles.print, { width, transform: [{ rotate: `${-tilt}deg` }] }]}
      testID="page-photo"
    >
      {/* Not in the bitmap of the frame but under it: resized and turned in one go, it stays as sharp as it
          is. Its own edges, which would run in steps, are under the white. */}
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={
          !picture ? 'No profile picture' : `Profile picture${picture.uri ? '' : ', placeholder'}`
        }
        style={[
          styles.photo,
          picture ? null : styles.dark,
          {
            top: edge - UNDER_FRAME,
            left: edge - UNDER_FRAME,
            width: inside + 2 * UNDER_FRAME,
            height: photo + 2 * UNDER_FRAME,
          },
        ]}
      >
        {picture ? (
          <FramePhoto keepTop photo={picture} words="Profile picture" />
        ) : (
          // A drawing in place of a photo: it does not grow with the text setting.
          <Text
            variant="headline"
            allowFontScaling={false}
            style={{ fontSize: letters, lineHeight: Math.round(letters * 1.23) }}
          >
            {initials}
          </Text>
        )}
      </View>
      <SmoothEdges style={StyleSheet.absoluteFill}>
        <View style={styles.frame}>
          <View style={[styles.paper, styles.across, { top: 0, height: edge }]} />
          <View style={[styles.paper, styles.down, { left: 0, width: edge }]} />
          <View style={[styles.paper, styles.down, { right: 0, width: edge }]} />
          <View style={[styles.paper, styles.across, { top: edge + photo, bottom: 0 }]} />
        </View>
      </SmoothEdges>
      {/* The words, which make the print as high as it is. */}
      <View style={{ gap: fit.over, padding: edge, paddingBottom: fit.foot }}>
        <View style={{ height: photo }} testID="page-picture">
          {note ? <View style={styles.note}>{note}</View> : null}
        </View>
        <View style={{ gap: fit.between }}>
          <FullName name={name} look={fit.name} tick={tick} />
          {from ? <Where {...from} /> : null}
        </View>
      </View>
      <PushPin at={{ x: edge + inside + 2, y: 66 }} tilt={tilt} />
    </View>
  );
}

export const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  // The top row is 12 over it, of which the page gives 8. The next part comes 30 under it: the page gives 32.
  print: { alignSelf: 'center', marginTop: space[1], marginBottom: UNDER_THE_PRINT - space[8] },
  photo: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.surfaceInner,
  },
  dark: { backgroundColor: colors.bg },
  frame: { flexGrow: 1 },
  paper: { position: 'absolute', backgroundColor: colors.text },
  across: { left: 0, right: 0 },
  down: { top: 0, bottom: 0 },
  note: { position: 'absolute', left: space[2], right: space[2], bottom: space[2] },
  name: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  // The tick goes under the last word when there is no room beside it.
  lastWord: { maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  tick: {
    height: tapTarget.regular,
    marginVertical: -space[2],
    alignItems: 'center',
    justifyContent: 'center',
  },
  where: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  pin: { alignItems: 'center' },
  place: { maxWidth: '100%', flexShrink: 1, flexDirection: 'row', alignItems: 'flex-start' },
});
