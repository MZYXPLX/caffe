// The top of the Communities tab (12.1, 12.22, 12.23): the event tonight, or the next one, on the street
// like a café on the Explore map. The street has the café in it only for somebody who may know it.
import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { EventCard } from '../../data';
import { screenGutter, space, tapTarget } from '../../theme';
import { Icon, PressableScale, Text, useQuietDots } from '../ui';
import { EventStreet, eventStreetAt } from './EventStreet';
import { topParts, topWhen } from './tabWords';

/** What stands under a locked event: the way to see where it is, or that the team is looking. */
export type WhereLine = { words: string; onPress?: () => void };

/** A line that is too long breaks between two parts, never inside "7 of 14 going". */
const whole = (part: string) => part.replace(/ /g, '\u00a0');

export function TopEvent({
  event,
  now,
  where,
  yourCard = false,
  onPress,
}: {
  event: EventCard;
  now: Date;
  /** You hold a card at its café: it is pink, as on the map. */
  yourCard?: boolean;
  /** Only where the person may not know the café. */
  where: WhereLine | null;
  onPress: () => void;
}) {
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  const when = topWhen(event, now);
  const { parts, waits } = topParts(event);
  const { quiet, onTextLayout } = useQuietDots({ variant: 'small', tabular: true });
  // A saved copy is as tall as what comes in its place, so nothing under it moves.
  const at = eventStreetAt(width, 'tab', where === null);
  const picture = (
    <EventStreet
      cafe={event.dayOnly ? null : event.cafe}
      tone={yourCard ? 'pink' : 'white'}
      community={event.community}
      size="tab"
    />
  );
  return (
    <View style={[styles.scene, { minHeight: at.height }]}>
      {/* With a second button under the words the picture stays still under both. */}
      {where ? picture : null}
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${when}: ${[
          event.title,
          event.title === event.community.name ? null : `by ${event.community.name}`,
          ...parts.filter((part) => part !== event.community.name),
          waits,
        ]
          .filter(Boolean)
          .join(', ')}`}
        onPress={onPress}
        style={styles.event}
        testID="top-event"
      >
        {where ? null : picture}
        <View style={[styles.words, pad, { marginTop: at.words }, where ? null : styles.end]}>
          <Text weight="semibold" style={styles.centre} testID="top-when">
            {when}
          </Text>
          <Text variant="code" style={styles.centre}>
            {event.title}
          </Text>
          {parts.length > 0 || waits ? (
            <Text
              variant="small"
              tabular
              style={styles.centre}
              onTextLayout={onTextLayout}
              testID="top-line"
            >
              {quiet(
                parts
                  .map((part) => (part === event.community.name ? part : whole(part)))
                  .join(' · ') + (waits && parts.length > 0 ? ' · ' : ''),
              )}
              {waits ? (
                <Text variant="small" weight="semibold" color="caution">
                  {waits}
                </Text>
              ) : null}
            </Text>
          ) : null}
        </View>
      </PressableScale>
      {!where ? null : where.onPress ? (
        <PressableScale
          accessibilityRole="button"
          onPress={where.onPress}
          style={[styles.where, pad]}
          testID="top-verify"
        >
          <Text weight="semibold" style={styles.shrinks}>
            {where.words}
          </Text>
          <Icon icon={ChevronRight} size="inline" />
        </PressableScale>
      ) : (
        <View style={[styles.where, pad]} testID="top-checking">
          <Text variant="small" style={styles.centre}>
            {where.words}
          </Text>
        </View>
      )}
    </View>
  );
}

export const styles = StyleSheet.create({
  scene: { overflow: 'hidden' },
  event: { flexGrow: 1, justifyContent: 'flex-end' },
  words: { alignItems: 'center', gap: space[1] },
  end: { paddingBottom: space[5] },
  centre: { textAlign: 'center' },
  where: {
    minHeight: tapTarget.regular,
    marginTop: space[1],
    marginBottom: space[5],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
  },
  shrinks: { flexShrink: 1 },
});
