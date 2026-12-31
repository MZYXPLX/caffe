import { Pressable, StyleSheet, View } from 'react-native';

import { useCommunityMark } from '../../data/communityMarks';
import { borderWidth, circle, colors, communityMarkSize, opacity, tapTarget } from '../../theme';
import { Picture } from './Picture';
import { Text } from './Text';

export type CommunityMarkSize = keyof typeof communityMarkSize;

export type CommunityMarkProps = {
  /** Whose mark it is: with it the community's own shows, where it has one. */
  id?: string;
  /** The community's name, as written. Read out by screen readers. */
  name: string;
  /** Another picture than the community's own, for one that was only just picked. */
  source?: { uri: string };
  /** map 32 (floating over a hut), list 40, page 72. */
  size?: CommunityMarkSize;
  /**
   * Floating over the host café's hut: `today` at full brightness, `thisWeek` at 50%.
   * Leave out when the mark is not on the map.
   */
  event?: 'today' | 'thisWeek';
  /** Extra words for screen readers, for example "at Grove Coffee, tonight". */
  accessibilityHint?: string;
  /** Makes the mark tappable, inside a 48 tap area. */
  onPress?: () => void;
  testID?: string;
};

const SMALL_WORDS = new Set(['and', 'of', 'the', 'a', 'an', 'at', 'for']);

/** Up to two initials from the community's name: "Margin Notes" gives "MN". */
export function communityInitials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const main = words.filter((w) => !SMALL_WORDS.has(w.toLowerCase()));
  const picked = (main.length > 0 ? main : words).slice(0, 2);
  return picked.map((w) => w[0]?.toUpperCase() ?? '').join('');
}

/**
 * A community's mark inside a 2px text-coloured ring on bg. Communities have no accent colour
 * of their own (CLAUDE.md "Communities").
 */
export function CommunityMark({
  id,
  name,
  source,
  size = 'list',
  event,
  accessibilityHint,
  onPress,
  testID,
}: CommunityMarkProps) {
  const own = useCommunityMark(id);
  const picture = source?.uri ?? own;
  const px = communityMarkSize[size];
  const fontSize = Math.max(11, Math.round(px * 0.38));
  const label =
    event === undefined ? name : `${name}, event ${event === 'today' ? 'today' : 'this week'}`;

  const mark = (
    <View
      testID={testID}
      accessible={!onPress}
      accessibilityRole={onPress ? undefined : 'image'}
      accessibilityLabel={onPress ? undefined : label}
      accessibilityHint={onPress ? undefined : accessibilityHint}
      style={[
        styles.mark,
        {
          width: px,
          height: px,
          borderRadius: circle(px),
          opacity: event === 'thisWeek' ? opacity.later : 1,
        },
      ]}
    >
      {/* Under the mark while it loads, and in its place where it does not or there is none. */}
      <Text
        variant="section"
        accessibilityRole="none"
        maxFontSizeMultiplier={1}
        numberOfLines={1}
        style={{ fontSize, lineHeight: fontSize * 1.1, letterSpacing: 0.5 }}
      >
        {communityInitials(name)}
      </Text>
      {picture ? (
        <Picture
          uri={picture}
          face={px - borderWidth.strong}
          style={styles.picture}
          testID="mark-picture"
        />
      ) : null}
      {/* Over the edge of the picture: side by side, a dark line shows between the two. */}
      <View
        style={[styles.ring, { borderRadius: circle(px) }]}
        pointerEvents="none"
        testID="ring-round-mark"
      />
    </View>
  );

  if (!onPress) return mark;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={styles.target}
    >
      {mark}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  ring: {
    ...StyleSheet.absoluteFill,
    borderWidth: borderWidth.strong,
    borderColor: colors.text,
  },
  picture: { position: 'absolute', top: borderWidth.strong / 2, left: borderWidth.strong / 2 },
  target: {
    minWidth: tapTarget.regular,
    minHeight: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
});
