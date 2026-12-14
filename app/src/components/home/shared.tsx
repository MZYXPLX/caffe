// The pieces Home's sections share: a titled section and a card that leads somewhere.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, PRESSED_SCALE, radii, space, tapTarget } from '../../theme';
import { focusRingStyle, useFocusRing } from '../ui/focus';
import { Heading, Text } from '../ui';

export function HomeSection({
  title,
  link,
  children,
}: {
  title: string;
  /** A link at the right of the title, such as "All 4 cards". */
  link?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Heading level="section" style={styles.title}>
          {title}
        </Heading>
        {link ? (
          <Pressable accessibilityRole="button" onPress={link.onPress} style={styles.link}>
            <Text variant="small" weight="semibold">
              {link.label}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** A surface card, radius 24, that opens something. Home cards have no border. */
export function CardLink({
  label,
  onPress,
  style,
  children,
  testID,
}: {
  /** What a screen reader says: the card's words in one sentence. */
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  testID?: string;
}) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed }) => [
        styles.card,
        style,
        pressed ? { transform: [{ scale: PRESSED_SCALE }] } : null,
        focused ? focusRingStyle() : null,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space[3],
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  title: {
    flexShrink: 1,
  },
  link: {
    minHeight: tapTarget.regular,
    minWidth: tapTarget.regular,
    justifyContent: 'center',
    paddingHorizontal: space[1],
  },
  card: {
    padding: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
});
