import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { borderWidth, circle, colors, radii, space, type ColorToken } from '../../theme';
import { Icon } from './Icon';
import { Picture } from './Picture';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export type NotificationRowProps = {
  icon: LucideIcon;
  /** The colour of what it is about: pink punches and rewards, cyan XP, white cafés. */
  tone?: 'pink' | 'cyan' | 'white' | 'text';
  title: string;
  body?: string;
  /** Of the person it is about, in place of the icon. */
  picture?: string | null;
  /** "8:14 pm", "Yesterday", "31 Oct". */
  time: string;
  unread?: boolean;
  onPress?: () => void;
  testID?: string;
};

const DOT = 8;

const PICTURE = 36;

/** One notification. Unread rows sit on surface with a white dot; read rows have no fill. */
export function NotificationRow({
  icon,
  tone = 'text',
  title,
  body,
  picture = null,
  time,
  unread = false,
  onPress,
  testID,
}: NotificationRowProps) {
  const colour: ColorToken = tone;
  const [gone, setGone] = useState<string | null>(null);
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={[unread ? 'Unread' : undefined, title, body, time]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={[styles.row, unread ? styles.unread : null]}
    >
      {picture && gone !== picture ? (
        <Picture
          uri={picture}
          face={PICTURE}
          onGone={() => setGone(picture)}
          style={styles.picture}
          testID={testID ? `${testID}-picture` : undefined}
        />
      ) : (
        <View style={styles.tile}>
          <Icon icon={icon} size="detail" color={colour} />
        </View>
      )}
      <View style={styles.words}>
        <Text variant="small" weight="semibold">
          {title}
        </Text>
        {body ? (
          <Text variant="small" color="textMuted">
            {body}
          </Text>
        ) : null}
        <Text variant="label" color="textMuted">
          {time}
        </Text>
      </View>
      {unread ? <View style={styles.dot} /> : null}
    </PressableScale>
  );
}

export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space[3],
    padding: 14,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.inner,
  },
  unread: {
    backgroundColor: colors.surface,
  },
  picture: {
    backgroundColor: colors.surfaceInner,
  },
  tile: {
    width: 36,
    height: 36,
    borderRadius: radii.iconTile,
    backgroundColor: colors.surfaceInner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  dot: {
    width: DOT,
    height: DOT,
    marginTop: 6,
    borderRadius: circle(DOT),
    backgroundColor: colors.text,
  },
});
