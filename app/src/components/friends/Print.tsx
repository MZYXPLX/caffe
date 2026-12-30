// The photo print of the friends screens (7.43, 7.45): white paper, held a little askew, with a name
// written under what is on it.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { FriendTag } from '../../data';
import { colors, space } from '../../theme';
import { Picture, Text } from '../ui';

/** Paper lies on the page and on other paper: a near edge and a soft one. */
const PAPER_SHADOW = '0px 1px 5px rgba(0, 0, 0, 0.35), 0px 10px 24px rgba(0, 0, 0, 0.5)';
/** The paper has a set size, so what is written on it grows only so far. */
export const ON_PAPER = 1.5;

export function Print({
  turn,
  style,
  children,
}: {
  /** How far it is turned, such as "-2deg". */
  turn: `${number}deg`;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  return <View style={[styles.paper, { transform: [{ rotate: turn }] }, style]}>{children}</View>;
}

export const PHOTO_PRINT = { width: 172, height: 212 } as const;
const PHOTO = 148;

/** Somebody's picture on a print, or their initials where there is none, and their first name. */
export function PhotoPrint({
  person,
  turn,
}: {
  person: Pick<FriendTag, 'initials' | 'photo' | 'name'>;
  turn: `${number}deg`;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const { photo } = person;
  return (
    <Print turn={turn} style={styles.photoPrint}>
      <View style={styles.photo}>
        {photo && failed !== photo ? (
          <Picture uri={photo} onGone={() => setFailed(photo)} />
        ) : (
          <Text variant="headline" maxFontSizeMultiplier={ON_PAPER}>
            {person.initials}
          </Text>
        )}
      </View>
      <View style={styles.name}>
        <Text
          variant="section"
          color="bg"
          accessibilityRole="text"
          maxFontSizeMultiplier={ON_PAPER}
          numberOfLines={1}
        >
          {person.name}
        </Text>
      </View>
    </Print>
  );
}

const styles = StyleSheet.create({
  paper: { backgroundColor: colors.text, boxShadow: PAPER_SHADOW },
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
