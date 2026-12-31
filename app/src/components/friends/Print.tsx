// The photo print of the friends screens (7.43, 7.45): white paper, held a little askew, with a name
// written under what is on it.
import { useState, type ReactNode } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import type { FriendTag } from '../../data';
import { colors, space, typeScale } from '../../theme';
import { Picture, Text } from '../ui';
import { SmoothEdges } from '../ui/SmoothEdges';

/** The paper has a set size, so what is written on it grows only so far. */
export const ON_PAPER = 1.5;

export function Print({
  turn,
  place,
  style,
  children,
}: {
  /** How far it is turned, such as "-2deg". */
  turn: `${number}deg`;
  /** Where it lies. */
  place?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  return (
    <SmoothEdges style={[{ transform: [{ rotate: turn }] }, place]}>
      <View style={[styles.paper, style]}>{children}</View>
    </SmoothEdges>
  );
}

export const PHOTO_PRINT = { width: 172, height: 212 } as const;
/** On a low phone, so that the button under it shows. The longest name still has the room it had. */
export const LOW_PRINT = { width: 164, height: 196 } as const;
const EDGE = space[3];
/** The strip under the picture keeps its height: Android writes a name tiny where its line does not fit. */
const STRIP = PHOTO_PRINT.height - PHOTO_PRINT.width;
/** A long name is written smaller, down to the size of small text. */
const LEAST = typeScale.small.fontSize / typeScale.section.fontSize;

/** Somebody's picture on a print, or their first letter where there is none, and their first name. */
export function PhotoPrint({
  person,
  turn,
  covered = 0,
  low = false,
}: {
  person: Pick<FriendTag, 'initials' | 'photo' | 'name'>;
  turn: `${number}deg`;
  /** How much of its right side lies under the next print: the name stands in the rest. */
  covered?: number;
  low?: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const [failed, setFailed] = useState<string | null>(null);
  const { photo } = person;
  const size = low ? LOW_PRINT : PHOTO_PRINT;
  const side = size.width - 2 * EDGE;
  const wider = (PHOTO_PRINT.width - size.width) / 2;
  return (
    <Print turn={turn} style={[size, styles.photoPrint]}>
      <View style={[styles.photo, { width: side, height: side }]}>
        {photo && failed !== photo ? (
          <Picture uri={photo} onGone={() => setFailed(photo)} />
        ) : (
          <Text variant="headline" maxFontSizeMultiplier={ON_PAPER}>
            {person.initials.slice(0, 1)}
          </Text>
        )}
      </View>
      <View
        testID="print-strip"
        style={[styles.name, { marginLeft: -wider, marginRight: covered - wider }]}
      >
        <Text
          variant="section"
          color="bg"
          accessibilityRole="text"
          maxFontSizeMultiplier={ON_PAPER}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={LEAST / Math.min(Math.max(fontScale, 1), ON_PAPER)}
          testID="print-name"
        >
          {person.name}
        </Text>
      </View>
    </Print>
  );
}

const styles = StyleSheet.create({
  paper: { flexGrow: 1, backgroundColor: colors.text },
  photoPrint: { padding: EDGE, paddingBottom: 0 },
  photo: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.surfaceInner,
  },
  name: { height: STRIP, alignItems: 'center', justifyContent: 'center' },
});
