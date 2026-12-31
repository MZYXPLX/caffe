// The parts every outline is built from: what a screen shows, in grey, while its first read is on its
// way. A part takes its size from the same tokens as the thing it stands for, so what loads lands
// where its outline was. Surface tones only: no accent colour, no gradient, no shimmer.
// How to draw one for a new screen: docs/contracts/outlines.md.
import { useContext, useEffect, useState, type ReactNode } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  FadeOut,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { drawnSize } from '../../lib/androidTextSize';
import { ICON_VIEW, lotShape } from '../../lib/cafeIcon/draw';
import { OnScreen } from '../../lib/onScreen';
import { outlineShown, wasShowing } from '../../lib/outlineVoice';
import {
  borderWidth,
  buttonHeight,
  circle,
  colors,
  communityMarkSize,
  duration,
  iconSize,
  punchCup,
  radii,
  space,
  typeScale,
  type TypeVariant,
} from '../../theme';
import { Cup } from '../ui/Cup';
import { maxTextScale } from '../ui/Text';
import { useLargeText } from '../ui/textScale';

/** A read that answers before this never flashes an outline (18.7). */
export const OUTLINE_AFTER_MS = 300;

/** What a part lies on. Inside an inner box a block is one step lighter, or it would not show. */
type On = 'surface' | 'inner';
const tone = (on: On) => ({ backgroundColor: colors[on === 'inner' ? 'line' : 'surfaceInner'] });

const fadeOut = FadeOut.duration(duration.fast).reduceMotion(ReduceMotion.System);

export type OutlineProps = {
  /** The screen's name as it is said: "Home", "your punch cards". Heard as "Loading Home". */
  name: string;
  /** The gaps and paddings of the screen's own container. */
  style?: StyleProp<ViewStyle>;
  /** Takes the rest of the screen, for a page with a bar at its foot. */
  fill?: boolean;
  /** Keeps its room from the first frame: for a part in the middle of a page. */
  hold?: boolean;
  /** Lies over its parent, for a card or a sheet that stands at the foot of the map. */
  over?: boolean;
  /** A second outline on the same screen: it says nothing, the first one speaks for both. */
  quiet?: boolean;
  children: ReactNode;
};

/** Around every outline: shows late, fades to what loaded, and is heard as one thing. */
export function Outline({
  name,
  style,
  fill = false,
  hold = false,
  over = false,
  quiet = false,
  children,
}: OutlineProps) {
  const screen = useContext(OnScreen);
  // One outline can follow another of the same screen, as when sign-in is checked first.
  const [goesOn] = useState(() => wasShowing(name));
  const [shown, setShown] = useState(goesOn);
  // Its own opacity, not an `entering`: with the phone's animations off that one never showed it.
  const opacity = useSharedValue(goesOn ? 1 : 0);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  useEffect(() => {
    if (shown) return;
    const late = setTimeout(() => setShown(true), OUTLINE_AFTER_MS);
    return () => clearTimeout(late);
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    opacity.set(withTiming(1, { duration: duration.fast, reduceMotion: ReduceMotion.System }));
  }, [shown, opacity]);

  useEffect(() => {
    if (!shown || quiet) return;
    return outlineShown(name, () => screen?.isFocused() ?? true);
  }, [shown, quiet, name, screen]);

  return (
    <View
      testID={quiet ? undefined : 'outline'}
      pointerEvents="none"
      {...(quiet
        ? {
            accessibilityElementsHidden: true,
            importantForAccessibility: 'no-hide-descendants' as const,
          }
        : {
            accessible: true,
            accessibilityLabel: `Loading ${name}`,
            accessibilityState: { busy: true },
          })}
      style={over ? StyleSheet.absoluteFill : fill ? styles.fill : null}
    >
      {shown || hold ? (
        <Animated.View
          testID={`outline-${name.replace(/\s+/g, '-')}`}
          exiting={shown ? fadeOut : undefined}
          style={[fill ? styles.fill : null, style, fade]}
        >
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** How tall one line of text is drawn, at the phone's text size. */
export function useLineHeight(
  variant: TypeVariant,
  lineHeight: number = typeScale[variant].lineHeight,
): number {
  const { fontScale } = useWindowDimensions();
  return Math.min(
    drawnSize(lineHeight, fontScale),
    lineHeight * (maxTextScale(variant) ?? Infinity),
  );
}

/**
 * A line of text: as tall as the text is, with a bar where its letters go. A width in points grows
 * with the text, a width in per cent does not. `large` is how many lines it takes from 150% text.
 */
export function Line({
  variant = 'body',
  width = '100%',
  lines = 1,
  large = lines,
  lineHeight = typeScale[variant].lineHeight,
  on = 'surface',
  style,
}: {
  variant?: TypeVariant;
  /** For the few numbers that are taller than their variant. */
  lineHeight?: number;
  width?: DimensionValue;
  lines?: number;
  large?: number;
  on?: On;
  style?: StyleProp<ViewStyle>;
}) {
  const height = useLineHeight(variant, lineHeight);
  const count = useLargeText() ? large : lines;
  const wide = typeof width === 'number' ? (width * height) / lineHeight : width;
  const bar = Math.round(height * 0.6);
  // The bars lie over the line and its height is given: a row that lines its words up by their
  // baseline measures a line before anything inside it is laid out, and would come out 0 high.
  return (
    <View style={[{ width: wide, height: height * count }, lineStyle, style]}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={[
            styles.bar,
            tone(on),
            {
              top: i * height + (height - bar) / 2,
              height: bar,
              width: count > 1 && i === count - 1 ? '64%' : '100%',
            },
          ]}
        />
      ))}
    </View>
  );
}

/** A picture, a map or a box. Give it the radius of what it stands for. */
export function Block({
  width = '100%',
  height,
  radius = radii.inner,
  on = 'surface',
  style,
}: {
  width?: DimensionValue;
  height: DimensionValue;
  radius?: number;
  on?: On;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[tone(on), { width, height, borderRadius: radius }, style]} />;
}

/** An icon beside text, at the size the icon has. */
export const IconPlace = ({ size = 'inline', on }: { size?: keyof typeof iconSize; on?: On }) => (
  <Block width={iconSize[size]} height={iconSize[size]} radius={radii.bar} on={on} />
);

/** A person's initials or photo. */
export const Round = ({ size, on = 'surface' }: { size: number; on?: On }) => (
  <View style={[tone(on), { width: size, height: size, borderRadius: circle(size) }]} />
);

/** A community's mark, with the ring where its white one goes. */
export const Mark = ({ size = 'list' }: { size?: keyof typeof communityMarkSize }) => {
  const px = communityMarkSize[size];
  return <View style={[styles.mark, { width: px, height: px, borderRadius: circle(px) }]} />;
};

/** The small row of cups on a card, and the words after it (MiniPunchRow). */
export function CupRow({ cups = punchCup.perRow, words = 44 }: { cups?: number; words?: number }) {
  return (
    <View style={styles.cupRow}>
      <View style={styles.cups}>
        {Array.from({ length: cups }, (_, i) => (
          <Cup key={i} size={punchCup.mini} color={colors.line} full={false} />
        ))}
      </View>
      {words ? <Line variant="small" width={words} /> : null}
    </View>
  );
}

/** The cups of a whole card, six to a row (PunchCups). */
export function CupGrid({ tile, rows = 1 }: { tile: number; rows?: number }) {
  const gap = tile >= 48 ? space[2] : punchCup.smallTileGap;
  return (
    <View style={{ gap }}>
      {Array.from({ length: rows }, (_, r) => (
        <View key={r} style={[styles.row, { gap }]}>
          {Array.from({ length: punchCup.perRow }, (_c, c) => (
            <View
              key={c}
              style={[
                styles.cupTile,
                { minHeight: tile, borderRadius: tile >= 48 ? radii.inner : radii.chip },
              ]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

// Two walls and a roof on the lot every café stands on, in the icon's own drawing space.
const WALLS = 'M24 42 50 54.5 76 42V73.5L50 86.5 24 73.5Z';
const ROOF = 'M50 28 78 41.5 50 55.5 22 41.5Z';

/** A café that is not known yet: a dark building with no lights, as wide as `CafeIcon`. */
export function Building({ width = 96, style }: { width?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Svg
        width={width}
        height={(width * ICON_VIEW.height) / ICON_VIEW.width}
        viewBox={`${ICON_VIEW.x} ${ICON_VIEW.y} ${ICON_VIEW.width} ${ICON_VIEW.height}`}
      >
        <BuildingShape />
      </Svg>
    </View>
  );
}

/** The same shape inside a larger drawing, such as the map's. */
export const BuildingShape = () => (
  <>
    <Path d={lotShape.d} fill={colors.surface} stroke={colors.line} strokeWidth={1} />
    <Path d={WALLS} fill={colors.surfaceInner} />
    <Path d={ROOF} fill={colors.line} />
  </>
);

/** A café in its street scene: `at` is where the scene itself puts it. */
export const BuildingAt = ({ at }: { at: { width: number; left: number; top: number } }) => (
  <Building width={at.width} style={[styles.at, { left: at.left, top: at.top }]} />
);

/** The part of a page that scrolls once it has loaded: what does not fit is cut off. */
export const Page = ({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) => (
  <View style={styles.page}>
    <View style={style}>{children}</View>
  </View>
);

/** Where a button goes. A primary one is a filled block: burgundy would say it can be pressed. */
export function ButtonPlace({
  size = 'regular',
  kind = 'primary',
  words = 120,
  style,
}: {
  size?: keyof typeof buttonHeight;
  kind?: 'primary' | 'secondary';
  /** How wide its label is. */
  words?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        styles.button,
        { minHeight: buttonHeight[size] },
        kind === 'primary' ? styles.primary : null,
        style,
      ]}
    >
      <Line width={words} on={kind === 'primary' ? 'inner' : 'surface'} />
    </View>
  );
}

/** The button in a page's own footer, in the room it will take. */
export const FooterOutline = ({ name, words }: { name: string; words?: number }) => (
  <Outline name={name} quiet hold>
    <ButtonPlace words={words} />
  </Outline>
);

/** A chip that depends on the data, such as "Open". `xp`: one that says how much XP. */
export const ChipPlace = ({ words = 32, xp = false }: { words?: number; xp?: boolean }) => (
  <View style={[styles.chip, xp ? styles.xpChip : null]}>
    <Line variant="label" width={words} />
  </View>
);

/** What every `Line` is dressed in, for the test that measures the outlines. */
export const lineStyle: ViewStyle = { maxWidth: '100%', flexShrink: 1 };

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // 'scroll' cuts off like 'hidden', and gives what is inside its own height, as a scroll view does:
  // under 'hidden' a page longer than the phone squeezes its lines.
  page: { flex: 1, overflow: 'scroll' },
  at: { position: 'absolute' },
  row: { flexDirection: 'row', alignItems: 'center' },
  bar: { position: 'absolute', left: 0, borderRadius: radii.bar },
  mark: {
    borderWidth: borderWidth.strong,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
  },
  cupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: 10,
    rowGap: space[1],
  },
  cups: { flexDirection: 'row', gap: punchCup.miniGap },
  cupTile: {
    flex: 1,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[5],
    paddingVertical: space[3],
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  primary: { borderColor: colors.surfaceInner, backgroundColor: colors.surfaceInner },
  xpChip: { paddingVertical: 2, paddingHorizontal: space[2] },
  chip: {
    alignSelf: 'flex-start',
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: radii.chip,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
});
