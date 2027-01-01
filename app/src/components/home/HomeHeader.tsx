// The top of Home: the person's own round, which opens Your page, with the greeting beside it, and the
// wallet (the ticket) and notifications at the right. Under them the area and the day.
import { Bell, Ticket, User } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Home } from '../../data';
import { greeting, longDay } from '../../lib/dates';
import { borderWidth, circle, colors, home, space, tapTarget } from '../../theme';
import { Icon, PartsText, Picture, Text, useLargeText } from '../ui';

export function HomeHeader({
  now,
  customer,
  picture = null,
  pageName = 'Your page',
  onPage,
  onNotifications,
  onWallet,
  rewardReady = false,
}: {
  now: Date;
  /** Null where there is no data: the greeting then has no name. */
  customer: Home['customer'] | null;
  /** Their approved picture, or null: their initials. */
  picture?: string | null;
  /** What the round opens: Settings with nobody signed in. */
  pageName?: 'Your page' | 'Settings';
  onPage: () => void;
  onNotifications: () => void;
  /** The ticket (3.13), to all punch cards. */
  onWallet: () => void;
  /** The pink dot on the ticket. */
  rewardReady?: boolean;
}) {
  const large = useLargeText();
  const fresh = customer?.newNotifications ?? 0;
  const words = (
    <Text variant="topBar" accessibilityRole="header" style={styles.greeting}>
      {customer?.firstName ? `${greeting(now)}, ${customer.firstName}` : greeting(now)}
    </Text>
  );
  return (
    <View>
      <View style={styles.bar}>
        <View style={styles.start}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={pageName}
            onPress={onPage}
            style={styles.page}
            testID="home-profile"
          >
            <Me initials={customer?.initials} picture={picture} />
          </Pressable>
          {large ? null : words}
        </View>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={rewardReady ? 'Wallet, reward ready' : 'Wallet'}
            onPress={onWallet}
            style={styles.action}
            testID="home-ticket"
          >
            <Icon icon={Ticket} />
            {rewardReady ? (
              <View style={[styles.dot, styles.rewardDot]} testID="ticket-dot" />
            ) : null}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={fresh ? `Notifications, ${fresh} new` : 'Notifications'}
            onPress={onNotifications}
            style={styles.action}
          >
            <Icon icon={Bell} />
            {fresh ? <View style={styles.dot} testID="bell-dot" /> : null}
          </Pressable>
        </View>
      </View>
      {/* With large text the greeting has a line of its own (7.41). */}
      {large ? <View style={styles.under}>{words}</View> : null}
      <PartsText variant="small" color="textMuted" testID="home-day">
        {customer?.area ? `${customer.area} · ${longDay(now)}` : longDay(now)}
      </PartsText>
    </View>
  );
}

function Me({ initials, picture }: { initials?: string; picture: string | null }) {
  const [gone, setGone] = useState<string | null>(null);
  return (
    <View style={styles.me}>
      {picture && gone !== picture ? (
        <Picture uri={picture} face={home.avatar} onGone={() => setGone(picture)} />
      ) : initials ? (
        // Fixed: two letters in a 40 circle. The button's name says what it is.
        <Text variant="small" weight="semibold" allowFontScaling={false}>
          {initials}
        </Text>
      ) : (
        <Icon icon={User} size="inline" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginRight: -space[3],
  },
  start: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  page: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    justifyContent: 'center',
  },
  me: {
    width: home.avatar,
    height: home.avatar,
    borderRadius: circle(home.avatar),
    overflow: 'hidden',
    backgroundColor: colors.surfaceInner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greeting: {
    flexShrink: 1,
  },
  under: {
    marginTop: space[2],
  },
  actions: {
    flexDirection: 'row',
  },
  action: {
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
});
