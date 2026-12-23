// The top of Home: the way to Profile, the wallet (the ticket, first version) and notifications, then
// the greeting.
import { Bell, Ticket, User } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Home } from '../../data';
import { greeting, longDay } from '../../lib/dates';
import { borderWidth, circle, colors, home, space, tapTarget } from '../../theme';
import { Heading, Icon, Text } from '../ui';

export function HomeHeader({
  now,
  ...bar
}: HomeBarProps & {
  now: Date;
}) {
  const { customer } = bar;
  return (
    <View style={styles.block}>
      <HomeBar {...bar} />
      <View style={styles.greeting}>
        <Heading>
          {customer?.firstName ? `${greeting(now)}, ${customer.firstName}.` : `${greeting(now)}.`}
        </Heading>
        <Text variant="small" color="textMuted">
          {customer?.area ? `${customer.area} · ${longDay(now)}` : longDay(now)}
        </Text>
      </View>
    </View>
  );
}

type HomeBarProps = {
  /** Null where there is no data: the greeting then has no name. */
  customer: Home['customer'] | null;
  onProfile: () => void;
  /** Left out: no bell. */
  onNotifications?: () => void;
  /** The ticket (3.13), to all punch cards. Left out: no ticket. */
  onWallet?: () => void;
  /** The pink dot on the ticket. */
  rewardReady?: boolean;
};

/** The buttons over the greeting. They never wait: they work while Home loads. */
export function HomeBar({
  customer,
  onProfile,
  onNotifications,
  onWallet,
  rewardReady = false,
}: HomeBarProps) {
  const fresh = customer?.newNotifications ?? 0;
  return (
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
      <View style={styles.actions}>
        {onWallet ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={rewardReady ? 'Wallet, reward ready' : 'Wallet'}
            onPress={onWallet}
            style={styles.bell}
            testID="home-ticket"
          >
            <Icon icon={Ticket} />
            {rewardReady ? (
              <View style={[styles.dot, styles.rewardDot]} testID="ticket-dot" />
            ) : null}
          </Pressable>
        ) : null}
        {onNotifications ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={fresh ? `Notifications, ${fresh} new` : 'Notifications'}
            onPress={onNotifications}
            style={styles.bell}
          >
            <Icon icon={Bell} />
            {fresh ? <View style={styles.dot} testID="bell-dot" /> : null}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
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
  actions: {
    flexDirection: 'row',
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
  rewardDot: {
    backgroundColor: colors.pink,
  },
  greeting: {
    gap: 6,
  },
});
