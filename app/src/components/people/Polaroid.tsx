// A photo in a white frame (7.12 to 7.34): the photos in a pile, the profile picture on Edit, the empty black
// frames of your own page.
import { ImageIcon, Plus } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, paperShadow, polaroid, space, typeScale } from '../../theme';
import { Icon, Picture, Text } from '../ui';
import { SmoothEdges } from '../ui/SmoothEdges';
import type { TextProps } from '../ui/Text';

/** Somebody's photo as the frame needs it. `uri` null: an invented person's, a marked placeholder. */
type FramedPhoto = { id?: string; uri: string | null };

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
  /** It lies at an angle, or may while it moves: its edges are blended. */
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
  return turned ? <SmoothEdges style={style}>{print}</SmoothEdges> : print;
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
  keepTop,
  onDrawn,
}: {
  photo: FramedPhoto;
  /** "Coffee photo 1", under the mark of a placeholder. */
  words?: string;
  small?: boolean;
  /** Of a photo higher than the frame, the top stays. */
  keepTop?: boolean;
  /** The photo is on the screen, or cannot be had. */
  onDrawn?: () => void;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (photo.uri) {
    return failed === photo.uri ? null : (
      <Picture
        uri={photo.uri}
        keepTop={keepTop}
        onGone={() => {
          setFailed(photo.uri);
          onDrawn?.();
        }}
        onDrawn={onDrawn}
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

const styles = StyleSheet.create({
  paper: { backgroundColor: colors.text },
  shadow: { boxShadow: paperShadow },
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
