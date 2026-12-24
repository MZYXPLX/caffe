// What a place at an event costs, on its page above the button (D127): the price, the refund rule and
// how long a place is held, before anything is tapped. With a payment of their own, the way to it.
import { Banknote, ChevronRight } from 'lucide-react-native';
import { View } from 'react-native';

import type { EventPage } from '../../data';
import { Heading, Icon, PressableScale, Text } from '../ui';
import { holdText, RULE, rupees, WHO_HOLDS } from './copy';
import { styles } from './parts';

export function PriceCard({
  page,
  now,
  onPayment,
}: {
  page: EventPage;
  now: number;
  onPayment: () => void;
}) {
  const { price, payment } = page;
  const over = page.phase === 'over' || page.phase === 'cancelled' || page.cancelled !== null;
  // Over or cancelled, only a person who took a place still has something to read.
  if (!payment && (!price || over)) return null;
  const hold = holdText(page.button?.kind, page.startsAt, now);
  return (
    <View style={styles.card} testID="event-price">
      {price && !over ? (
        <>
          <Heading level="section">{`${rupees(price.rs)} for a place`}</Heading>
          <Text variant="small">{RULE[price.refundRule]}</Text>
          {price.refundText ? <Text variant="small">{price.refundText}</Text> : null}
          {price.taking ? (
            hold ? (
              <Text variant="small">{hold}</Text>
            ) : null
          ) : (
            <Text variant="small" color="caution" testID="event-price-paused">
              The organisers cannot take payments right now, so no new places can be taken.
            </Text>
          )}
          <Text variant="small" color="textMuted">
            {WHO_HOLDS}
          </Text>
        </>
      ) : null}
      {payment ? (
        <PressableScale
          accessibilityRole="link"
          accessibilityLabel="Your payment"
          onPress={onPayment}
          style={[styles.detail, price && !over ? styles.divider : null]}
          testID="your-payment"
        >
          <Icon icon={Banknote} size="small" />
          <Text weight="semibold" style={styles.flex}>
            Your payment
          </Text>
          <Icon icon={ChevronRight} size="inline" color="textMuted" />
        </PressableScale>
      ) : null}
    </View>
  );
}
