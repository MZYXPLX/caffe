// A photo in a white frame (7.12 to 7.34): the profile picture, the photos in a pile, the empty black
// frames of your own page, and the cup of coffee that stands on the big one.
import { ImageIcon, Plus } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import {
  circle,
  coffeeCup,
  colors,
  paperShadow,
  polaroid,
  saucerShadow,
  space,
  typeScale,
} from '../../theme';
import { Icon, Picture, Text } from '../ui';
import type { TextProps } from '../ui/Text';

/** Somebody's photo as the frame needs it. `uri` null: an invented person's, a marked placeholder. */
type FramedPhoto = { id?: string; uri: string | null };

/**
 * Clear space around a turned print. Neither phone smooths the edge of a box that lies at an angle: it runs
 * in steps, and the photo's own box shows as a thin dark line. Drawn into a bitmap as a whole, straight and
 * at the screen's own scale, and only then turned, every edge lies inside the bitmap and is blended.
 */
const RIM = 2;

export function Polaroid({
  width,
  turned = false,
  dark = false,
  paper,
  foot,
  style,
  children,
}: {
  width: number;
  /** It lies at an angle, or may while it moves. */
  turned?: boolean;
  /** Nothing in it yet: black instead of grey. */
  dark?: boolean;
  /** Laid over the white, under everything else: the grey of a print further back in a pile. */
  paper?: ReactNode;
  /** Written on the white under the photo. */
  foot?: ReactNode;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const size = polaroid(width);
  const { height } = size;
  const print = (
    <View
      style={[
        styles.paper,
        { width, height, padding: size.edge, paddingBottom: 0 },
        turned ? null : [styles.shadow, style],
      ]}
    >
      {paper}
      <View
        style={[
          styles.photo,
          { width: size.inside, height: size.photo },
          dark ? styles.dark : null,
        ]}
      >
        {children}
      </View>
      {foot ? <View style={[styles.foot, { height: size.foot }]}>{foot}</View> : null}
    </View>
  );
  if (!turned) return print;
  return (
    <View style={[{ width, height }, style]}>
      {/* By itself: a bitmap would cut it off. A little smaller, so none of its edge shows beside the paper. */}
      <View style={[styles.under, styles.shadow]} />
      <View
        shouldRasterizeIOS
        renderToHardwareTextureAndroid
        collapsable={false}
        style={[styles.bitmap, { width: width + 2 * RIM, height: height + 2 * RIM }]}
      >
        {print}
      </View>
    </View>
  );
}

/**
 * Words on a print. The print keeps its size, so they grow only a little with the phone's text, and
 * their line with them: Android grows a line past `maxFontSizeMultiplier`, and cut "Add" off.
 */
export function PrintText({ style, ...rest }: TextProps) {
  const { fontScale } = useWindowDimensions();
  const by = Math.min(fontScale, PRINT_TEXT);
  const { fontSize, lineHeight } = typeScale.label;
  return (
    <Text
      variant="label"
      maxFontSizeMultiplier={PRINT_TEXT}
      {...rest}
      allowFontScaling={false}
      style={[{ fontSize: fontSize * by, lineHeight: lineHeight * by }, style]}
    />
  );
}
const PRINT_TEXT = 1.2;

/** What is in the frame: the photo, the marked place of one, or plain grey when it did not load. */
export function FramePhoto({
  photo,
  words,
  small = false,
}: {
  photo: FramedPhoto;
  /** "Coffee photo 1", under the mark of a placeholder. */
  words?: string;
  small?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (photo.uri) {
    return failed === photo.uri ? null : (
      <Picture
        uri={photo.uri}
        onGone={() => setFailed(photo.uri)}
        testID={`photo-${photo.id ?? 'picture'}`}
      />
    );
  }
  return (
    <View style={styles.placeholder}>
      <Icon icon={ImageIcon} size={small ? 'regular' : 'tile'} color="textMuted" />
      {words ? (
        <PrintText color="textMuted" style={styles.centred}>
          {`${words}\nPlaceholder`}
        </PrintText>
      ) : null}
    </View>
  );
}

/** The plus in a black frame. */
export const FramePlus = ({ small = false }: { small?: boolean }) => (
  <Icon icon={Plus} size={small ? 'regular' : 'tile'} />
);

/** A cup of coffee from above, with a heart in the milk. Decoration. */
export function CoffeeCup({ size, style }: { size: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={[{ width: size, height: size }, style]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={[
          styles.saucer,
          {
            left: size * 0.04,
            top: size * 0.08,
            width: size * 0.86,
            height: size * 0.86,
            borderRadius: circle(size * 0.86),
          },
        ]}
      />
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx={47} cy={51} r={43} fill={coffeeCup.saucer} />
        <Circle cx={47} cy={51} r={33} fill={coffeeCup.well} />
        <Path d="M70 36 86.5 24.5a5.2 5.2 0 0 1 6.8 7.6L78 45Z" fill={coffeeCup.cup} />
        <Circle cx={47} cy={51} r={28.5} fill={coffeeCup.cup} />
        <Circle cx={47} cy={51} r={24} fill={coffeeCup.coffee} />
        <Path d={heart(47, 50, 16)} fill={coffeeCup.milk} />
        <Path d={heart(47, 49, 9)} fill={coffeeCup.coffee} />
      </Svg>
    </View>
  );
}

/** A heart around a point, `r` to each side. */
const heart = (x: number, y: number, r: number) =>
  [
    `M${x} ${y + r}`,
    `C${x - r * 1.1} ${y + r * 0.35} ${x - r} ${y - r * 0.2} ${x - r} ${y - r * 0.3}`,
    `A${r / 2} ${r / 2} 0 0 1 ${x} ${y - r * 0.4}`,
    `A${r / 2} ${r / 2} 0 0 1 ${x + r} ${y - r * 0.3}`,
    `C${x + r} ${y - r * 0.2} ${x + r * 1.1} ${y + r * 0.35} ${x} ${y + r}Z`,
  ].join(' ');

const styles = StyleSheet.create({
  paper: { backgroundColor: colors.text },
  shadow: { boxShadow: paperShadow },
  under: { position: 'absolute', top: 1, left: 1, right: 1, bottom: 1 },
  bitmap: { position: 'absolute', top: -RIM, left: -RIM, padding: RIM },
  photo: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.surfaceInner,
  },
  dark: { backgroundColor: colors.bg },
  // Under the drawing, as large as its saucer.
  saucer: {
    position: 'absolute',
    backgroundColor: coffeeCup.saucer,
    boxShadow: saucerShadow,
  },
  foot: { alignItems: 'center', justifyContent: 'center' },
  placeholder: { alignItems: 'center', gap: space[2], padding: space[1] },
  centred: { textAlign: 'center' },
});
