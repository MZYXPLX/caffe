// The top of Home: the way to Profile and notifications, then the greeting.
import { Bell, User } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Home } from '../../data';
import { greeting, longDay } from '../../lib/dates';
import { borderWidth, circle, colors, home, space, tapTarget } from '../../theme';
import { Heading, Icon, Text } from '../ui';

export function HomeHeader({
  customer,
  now,
  onProfile,
  onNotifications,
}: {
  /** Null where there is no data: the greeting then has no name. */
  customer: Home['customer'] | null;
  now: Date;
  onProfile: () => void;
  onNotifications: () => void;
}) {
  const fresh = customer?.newNotifications ?? 0;
  return (
    <View style={styles.block}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Profile"
          onPress={onProfile}
          style={styles.profile}
          testID="home-profile"
        >
          <View style={styles.avatar}>
            {customer?.initials ? (
              // Fixed: two letters in a 40 circle. The button's name says what it is.
              <Text variant="small" weight="semibold" maxFontSizeMultiplier={1}>
                {customer.initials}
              </Text>
            ) : (
              <Icon icon={User} size="inline" />
            )}
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={fresh ? `Notifications, ${fresh} new` : 'Notifications'}
          onPress={onNotifications}
          style={styles.bell}
        >
          <Icon icon={Bell} />
          {fresh ? <View style={styles.dot} testID="bell-dot" /> : null}
        </Pressable>
      </View>
      <View style={styles.greeting}>
        <Heading>
          {customer?.firstName ? `${greeting(now)}, ${customer.firstName}.` : `${greeting(now)}.`}
        </Heading>
        <Text variant="small" color="textMuted">
          {customer ? `${customer.area} · ${longDay(now)}` : longDay(now)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: space[4],
  },
  bar: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginRight: -space[3],
  },
  profile: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    justifyContent: 'center',
  },
  avatar: {
    width: home.avatar,
    height: home.avatar,
    borderRadius: circle(home.avatar),
    backgroundColor: colors.surfaceInner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bell: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: space[3],
    right: space[3],
    width: home.bellDot,
    height: home.bellDot,
    borderRadius: circle(home.bellDot),
    borderWidth: borderWidth.strong,
    borderColor: colors.bg,
    backgroundColor: colors.text,
  },
  greeting: {
    gap: 6,
  },
});
