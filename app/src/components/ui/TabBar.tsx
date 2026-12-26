import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import {
  borderWidth,
  colors,
  radii,
  space,
  STAFF_BAND_HEIGHT,
  tabBar,
  tapTarget,
} from '../../theme';
import { focusRingStyle, useFocusRing } from './focus';
import { Icon } from './Icon';
import {
  CommunitiesTabIcon,
  ExploreTabIcon,
  HangoutsTabIcon,
  HomeTabIcon,
  LeaderboardTabIcon,
} from './tabIcons';
import { Text } from './Text';

export type TabKey = 'home' | 'explore' | 'communities' | 'hangouts' | 'leaderboard';

type TabLook = { key: TabKey; label: string; icon: LucideIcon };
const LEADERBOARD: TabLook = {
  key: 'leaderboard',
  label: 'Leaderboard',
  icon: LeaderboardTabIcon,
};

export const TABS: readonly TabLook[] = [
  { key: 'home', label: 'Home', icon: HomeTabIcon },
  { key: 'explore', label: 'Explore', icon: ExploreTabIcon },
  { key: 'communities', label: 'Communities', icon: CommunitiesTabIcon },
  { key: 'hangouts', label: 'Hangouts', icon: HangoutsTabIcon },
  ...(LEADERBOARD_SHOWN ? [LEADERBOARD] : []),
];

export type TabBarProps = {
  active: TabKey;
  onSelect?: (tab: TabKey) => void;
  /** Gallery only: leave out the bottom safe area, so the bar sits inside a card. */
  inline?: boolean;
  testID?: string;
};

/**
 * The customer tab bar: Home, Explore, Communities, Hangouts, and Leaderboard once it shows. The
 * active tab is not filled: its icon and label are text white, the label at 600. Inactive tabs are
 * text-muted. Staff mode has no tab bar; it shows `StaffBand` instead.
 */
export function TabBar({ active, onSelect, inline = false, testID }: TabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      style={[styles.bar, { paddingBottom: inline ? space[2] : Math.max(insets.bottom, space[2]) }]}
    >
      {TABS.map((tab) => (
        <Tab
          key={tab.key}
          label={tab.label}
          icon={tab.icon}
          selected={tab.key === active}
          onPress={() => onSelect?.(tab.key)}
        />
      ))}
    </View>
  );
}

function Tab({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon: LucideIcon;
  selected: boolean;
  onPress: () => void;
}) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      {...focusHandlers}
      style={[styles.tab, focused ? focusRingStyle() : null]}
    >
      <Icon icon={icon} color={selected ? 'text' : 'textMuted'} />
      <Text
        variant="tab"
        weight={selected ? 'semibold' : 'regular'}
        color={selected ? 'text' : 'textMuted'}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        maxFontSizeMultiplier={tabBar.maxLabelScale}
        style={styles.label}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export type StaffBandProps = {
  /** The café this counter phone works for. */
  cafeName: string;
  /** Optional action at the right end, such as a close button. Give it a 56 tap target. */
  trailing?: ReactNode;
  /** Gallery only: leave out the top safe area. */
  inline?: boolean;
  testID?: string;
};

/** The burgundy band at the top of every staff mode screen: "Staff mode · Grove Coffee". */
export function StaffBand({ cafeName, trailing, inline = false, testID }: StaffBandProps) {
  const insets = useSafeAreaInsets();
  return (
    <View testID={testID} style={[styles.band, { paddingTop: inline ? 0 : insets.top }]}>
      <Text weight="semibold" color="onAction" accessibilityRole="header" style={styles.bandText}>
        {`Staff mode · ${cafeName}`}
      </Text>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    paddingTop: tabBar.paddingTop,
    backgroundColor: colors.surface,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: Math.max(tabBar.tabMinHeight, tapTarget.regular),
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
    borderRadius: radii.button,
  },
  label: {
    maxWidth: '100%',
    letterSpacing: tabBar.labelLetterSpacing,
    textAlign: 'center',
  },
  band: {
    minHeight: STAFF_BAND_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    paddingLeft: space[5],
    paddingRight: space[2],
    backgroundColor: colors.action,
  },
  bandText: {
    flex: 1,
    paddingVertical: space[3],
  },
});
