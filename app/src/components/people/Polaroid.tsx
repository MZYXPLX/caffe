// A photo in a white frame (7.12 to 7.34): the profile picture, the photos in a pile, the empty black
// frames of your own page, and the cup of coffee that stands on the big one.
import { ImageIcon, Plus } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { coffeeCup, colors, paperShadow, polaroid, space } from '../../theme';
import { Icon, Picture, Text } from '../ui';

/** Somebody's photo as the frame needs it. `uri` null: an invented person's, a marked placeholder. */
export type FramedPhoto = { id: string; uri: string | null };

export function Polaroid({
  width,
  dark = false,
  foot,
  style,
  children,
}: {
  width: number;
  /** Nothing in it yet: black instead of grey. */
  dark?: boolean;
  /** Written on the white under the photo. */
  foot?: ReactNode;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const size = polaroid(width);
  return (
    <View
      style={[
        styles.frame,
        { width, height: size.height, padding: size.edge, paddingBottom: 0 },
        style,
      ]}
    >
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
}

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
      <Picture uri={photo.uri} onGone={() => setFailed(photo.uri)} testID={`photo-${photo.id}`} />
    );
  }
  return (
    <View style={styles.placeholder}>
      <Icon icon={ImageIcon} size={small ? 'regular' : 'tile'} color="textMuted" />
      {words ? (
        // On a print of a set size: these words grow only so far.
        <Text
          variant="label"
          color="textMuted"
          maxFontSizeMultiplier={1.2}
          style={styles.centred}
        >
          {`${words}\nPlaceholder`}
        </Text>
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
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {/* A soft edge under the saucer, without a blur: two flat rings. */}
        <Circle cx={47} cy={57} r={43} fill={colors.shadow} opacity={0.18} />
        <Circle cx={47} cy={55} r={43} fill={colors.shadow} opacity={0.22} />
        <Circle cx={47} cy={51} r={43} fill={coffeeCup.saucer} />
        <Circle cx={47} cy={51} r={33} fill={coffeeCup.well} />
        <Path
          d="M70 36 86.5 24.5a5.2 5.2 0 0 1 6.8 7.6L78 45Z"
          fill={coffeeCup.cup}
        />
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
  frame: { backgroundColor: colors.text, boxShadow: paperShadow },
  photo: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.surfaceInner,
  },
  dark: { backgroundColor: colors.bg },
  foot: { alignItems: 'center', justifyContent: 'center' },
  placeholder: { alignItems: 'center', gap: space[2], padding: space[1] },
  centred: { textAlign: 'center' },
});
