import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { borderWidth, circle, colors, radii, space, type ColorToken } from '../../theme';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export type NotificationRowProps = {
  icon: LucideIcon;
  /** The colour of what it is about: pink punches and rewards, white cafés. */
  tone?: 'pink' | 'cyan' | 'white' | 'text';
  /** Who or where it is about, in place of the icon: a person, a café's building, a community's mark. */
  mark?: ReactNode;
  title: string;
  body?: string;
  /** Its words are about punches or a reward: pink. */
  pink?: boolean;
  /** "8:14 pm", "31 Oct". */
  time: string;
  unread?: boolean;
  /** A line above it: every row of a group but the first. */
  divider?: boolean;
  onPress?: () => void;
  testID?: string;
};

const DOT = 8;
/** The column on the left: a café's building is this wide. */
export const NOTICE_MARK = 48;
const TILE = 44;

/** One notification (7.8): a row, not a box. A white dot marks one that was not read. */
export function NotificationRow({
  icon,
  tone = 'text',
  mark,
  title,
  body,
  pink = false,
  time,
  unread = false,
  divider = false,
  onPress,
  testID,
}: NotificationRowProps) {
  const colour: ColorToken = tone;
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={[unread ? 'Unread' : undefined, title, body, time]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={[styles.row, divider ? styles.divider : null]}
    >
      <View style={styles.mark}>
        {mark ?? (
          <View style={styles.tile} testID={testID ? `${testID}-icon` : undefined}>
            <Icon icon={icon} size="detail" color={colour} />
          </View>
        )}
      </View>
      <View style={styles.words}>
        <Text weight="semibold">{title}</Text>
        {body ? (
          <Text variant="small" tabular color={pink ? 'pink' : 'text'}>
            {body}
          </Text>
        ) : null}
        <Text variant="label" tabular color="textMuted">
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
    alignItems: 'flex-start',
    gap: 14,
    paddingVertical: space[3],
    borderTopWidth: borderWidth.hairline,
    borderTopColor: 'transparent',
  },
  divider: {
    borderTopColor: colors.line,
  },
  mark: {
    width: NOTICE_MARK,
    minHeight: TILE,
    alignItems: 'center',
  },
  tile: {
    width: TILE,
    height: TILE,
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
    marginTop: space[2],
    borderRadius: circle(DOT),
    backgroundColor: colors.text,
  },
});
