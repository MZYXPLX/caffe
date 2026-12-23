// A banner over the top of the screen: a push that arrives while the app is open, and in dev and
// staging the simulated world's messages. Whoever draws it takes it away again.
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { borderWidth, colors, radii, screenGutter, space } from '../theme';
import { Text } from './ui';

export type BannerProps = {
  /** A line over the title: who it is from. */
  from?: string;
  title?: string | null;
  text: string;
  hint: string;
  /** Cuts a long title at two lines and the text at three, so a large text size leaves the screen. */
  short?: boolean;
  onPress: () => void;
  testID?: string;
};

export function BannerCard({ from, title, text, hint, short, onPress, testID }: BannerProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLiveRegion="polite"
      accessibilityLabel={[from, title, text].filter(Boolean).join('. ')}
      accessibilityHint={hint}
      onPress={onPress}
      style={styles.card}
    >
      {from ? (
        <Text variant="label" color="textMuted">
          {from}
        </Text>
      ) : null}
      {title ? (
        <Text weight="semibold" numberOfLines={short ? 2 : undefined}>
          {title}
        </Text>
      ) : null}
      <Text variant="small" numberOfLines={short ? 3 : undefined}>
        {text}
      </Text>
    </Pressable>
  );
}

export function TopBanner(props: BannerProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  return (
    <View
      pointerEvents="box-none"
      style={[styles.place, { top: insets.top + space[2], left: gutter, right: gutter }]}
    >
      <BannerCard {...props} />
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    zIndex: 10,
    elevation: 10,
  },
  card: {
    gap: space[1],
    minHeight: 48,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    backgroundColor: colors.surface,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    borderRadius: radii.inner,
  },
});
