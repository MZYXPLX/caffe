// The way to share an order's punches from its card in Wallet, for 24 hours. The orders come fresh
// from the source; one that ran out while the screen was open is left out too.
import { ChevronRight, Users } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { ShareOrder } from '../../data';
import { canShareNow, momentText, orderText, punchesText } from '../../lib/friends';
import { borderWidth, colors, radii, space } from '../../theme';
import { Heading, Icon, PressableScale, Text } from '../ui';

export function ShareOffers({
  orders,
  now,
  onShare,
}: {
  orders: readonly ShareOrder[];
  now: Date;
  onShare: (order: ShareOrder) => void;
}) {
  const open = orders.filter((order) => canShareNow(order, now));
  if (open.length === 0) return null;
  return (
    <View style={styles.section} testID="share-offers">
      <Heading level="section">Share with friends</Heading>
      {open.map((order) => {
        const title = `Share ${punchesText(order.canShare)}`;
        const detail = `From ${orderText(order, now)}. Until ${momentText(order.until, now)}.`;
        return (
          <PressableScale
            key={order.visitId}
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${detail}`}
            onPress={() => onShare(order)}
            style={styles.row}
            testID="share-offer"
          >
            <Icon icon={Users} />
            <View style={styles.words}>
              <Text weight="semibold">{title}</Text>
              <Text variant="label" color="textMuted" tabular>
                {detail}
              </Text>
            </View>
            <Icon icon={ChevronRight} size="inline" color="textMuted" />
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[3] },
  row: {
    minHeight: 64,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radii.inner,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  words: { flex: 1, minWidth: 0 },
});
