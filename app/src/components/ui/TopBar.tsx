import type { LucideIcon } from 'lucide-react-native';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, radii, space, tapTarget } from '../../theme';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export type TopBarAction = {
  icon: LucideIcon;
  /** What a screen reader says: the icon stands alone. */
  label: string;
  onPress?: () => void;
};

export type TopBarProps = {
  title: string;
  /**
   * root: a tab's own page, title 18 regular at the gutter. pushed: a page opened from another,
   * with a back chevron and the title 16 at weight 600 (board 3.1, Top bars).
   */
  kind?: 'root' | 'pushed';
  /** Pushed bars only. Leave it out to hide the chevron (a page that cannot go back). */
  onBack?: () => void;
  /** Up to two icon buttons on the right. */
  actions?: TopBarAction[];
  /** Anything else on the right, such as a text button. Shown after `actions`. */
  trailing?: ReactNode;
  testID?: string;
};

function IconButton({ icon, label, onPress }: TopBarAction) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed ? styles.pressed : null]}
    >
      <Icon icon={icon} />
    </PressableScale>
  );
}

/** The bar at the top of a page: 56 tall, no fill, no line under it. */
export function TopBar({ title, kind = 'root', onBack, actions, trailing, testID }: TopBarProps) {
  const pushed = kind === 'pushed';
  return (
    <View testID={testID} style={[styles.bar, pushed ? styles.pushedBar : styles.rootBar]}>
      {pushed && onBack ? <IconButton icon={ChevronLeft} label="Back" onPress={onBack} /> : null}
      <Text
        variant={pushed ? 'body' : 'topBar'}
        weight={pushed ? 'semibold' : 'regular'}
        accessibilityRole="header"
        numberOfLines={2}
        style={styles.title}
      >
        {title}
      </Text>
      {actions?.map((action) => (
        <IconButton key={action.label} {...action} />
      ))}
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: tapTarget.staff,
    flexDirection: 'row',
    alignItems: 'center',
  },
  rootBar: {
    paddingLeft: space[5],
    paddingRight: space[2],
  },
  pushedBar: {
    paddingHorizontal: space[2],
    gap: space[1],
  },
  title: {
    flex: 1,
    minWidth: 0,
  },
  iconButton: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
  },
  pressed: {
    backgroundColor: colors.surfaceInner,
  },
});
