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
const PHOTO = 148;
/** A long name is written smaller, down to the size of small text. */
const LEAST = typeScale.small.fontSize / typeScale.section.fontSize;

/** Somebody's picture on a print, or their first letter where there is none, and their first name. */
export function PhotoPrint({
  person,
  turn,
  covered = 0,
}: {
  person: Pick<FriendTag, 'initials' | 'photo' | 'name'>;
  turn: `${number}deg`;
  /** How much of its right side lies under the next print: the name stands in the rest. */
  covered?: number;
}) {
  const { fontScale } = useWindowDimensions();
  const [failed, setFailed] = useState<string | null>(null);
  const { photo } = person;
  return (
    <Print turn={turn} style={styles.photoPrint}>
      <View style={styles.photo}>
        {photo && failed !== photo ? (
          <Picture uri={photo} onGone={() => setFailed(photo)} />
        ) : (
          <Text variant="headline" maxFontSizeMultiplier={ON_PAPER}>
            {person.initials.slice(0, 1)}
          </Text>
        )}
      </View>
      <View style={[styles.name, { marginRight: covered }]}>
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
  photoPrint: { ...PHOTO_PRINT, padding: space[3] },
  photo: {
    width: PHOTO,
    height: PHOTO,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: colors.surfaceInner,
  },
  name: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
