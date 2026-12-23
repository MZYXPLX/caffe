import { StyleSheet, View } from 'react-native';

import { borderWidth, circle, colors, radii, space } from '../../theme';
import { communityInitials } from './CommunityMark';
import { Text } from './Text';
import { useLargeText } from './textScale';

/**
 * top: places 1 to 3. you: your own row. hidden: someone who hides from public boards; their XP
 * still counts and shows, their name does not.
 */
export type LeaderboardRowKind = 'top' | 'default' | 'you' | 'hidden';

export type LeaderboardRowProps = {
  place: number;
  name: string;
  xp: number;
  kind?: LeaderboardRowKind;
  /** Your row only: how far you are from the next place, for example "30 XP behind #46". */
  behind?: string;
  /** A row of a fixed height, for a long list: the name and the line under it stop at `lines`. */
  fixed?: { height: number; lines: number };
  testID?: string;
};

/** The name shown for a member who hides from boards (board 3.1, Caffe read as Commotion). */
export const HIDDEN_MEMBER = 'A Commotion member';

const AVATAR = 32;
/** Initials stay inside the 32 circle at any font size. */
const AVATAR_TEXT_MAX = 1.2;

export function formatXp(xp: number): string {
  return `${xp.toLocaleString('en-GB')} XP`;
}

/** One place on the leaderboard. Cyan is the leaderboard's colour (board 3.1). */
export function LeaderboardRow({
  place,
  name,
  xp,
  kind = 'default',
  behind,
  fixed,
  testID,
}: LeaderboardRowProps) {
  const large = useLargeText();
  const you = kind === 'you';
  const lit = kind === 'top' || you;
  const shownName = kind === 'hidden' ? HIDDEN_MEMBER : you ? `${name} (you)` : name;
  const xpText = (
    <Text variant="small" weight={you ? 'semibold' : 'regular'} color="cyan" tabular>
      {formatXp(xp)}
    </Text>
  );
  const spoken = `Number ${place}, ${shownName}, ${formatXp(xp)}${behind ? `, ${behind}` : ''}`;
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={spoken}
      style={[
        styles.row,
        you ? styles.you : null,
        { borderColor: colors[lit ? 'cyan' : 'line'] },
        fixed ? { height: fixed.height } : null,
      ]}
    >
      <Text
        variant="small"
        weight={lit ? 'semibold' : 'regular'}
        color={lit ? 'cyan' : 'textMuted'}
        tabular
        numberOfLines={1}
        style={styles.place}
      >
        {`#${place}`}
      </Text>
      {kind === 'hidden' ? (
        <View style={[styles.avatar, styles.hiddenAvatar]} />
      ) : (
        <View style={[styles.avatar, { backgroundColor: colors[lit ? 'cyan' : 'surfaceInner'] }]}>
          <Text
            variant="label"
            weight="semibold"
            color={lit ? 'onNeon' : 'text'}
            maxFontSizeMultiplier={AVATAR_TEXT_MAX}
          >
            {communityInitials(name)}
          </Text>
        </View>
      )}
      <View style={styles.who}>
        <Text
          variant="small"
          weight={you ? 'semibold' : 'regular'}
          color={kind === 'hidden' ? 'textMuted' : 'text'}
          numberOfLines={fixed?.lines}
        >
          {shownName}
        </Text>
        {you && behind ? (
          <Text variant="label" color="cyan" numberOfLines={fixed?.lines}>
            {behind}
          </Text>
        ) : null}
        {large ? xpText : null}
      </View>
      {large ? null : xpText}
    </View>
  );
}

export const styles = StyleSheet.create({
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: 14,
    paddingVertical: space[2],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderRadius: radii.inner,
  },
  you: {
    minHeight: 60,
    backgroundColor: colors.surfaceInner,
    borderWidth: borderWidth.strong,
  },
  place: {
    minWidth: 32,
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: circle(AVATAR),
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenAvatar: {
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.line,
  },
  who: {
    flex: 1,
    minWidth: 0,
  },
});
