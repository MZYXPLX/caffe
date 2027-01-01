// No ticket to show: the event was called off or is over, the place is gone, or it is not theirs yet. Why, and
// the one way on.
import { StyleSheet } from 'react-native';

import type { EventCard } from '../../data';
import { eventScene } from '../communities/EventStreet';
import { SceneFrame } from '../hangouts/SceneFrame';
import { PeopleTop } from '../people/parts';
import { Button, Heading, Text } from '../ui';
import type { NoTicket } from './words';

export function NoTicketView({
  why,
  event,
  onClose,
  onButton,
}: {
  why: NoTicket;
  event: Pick<EventCard, 'title' | 'community' | 'cafe' | 'verification'>;
  onClose: () => void;
  onButton: () => void;
}) {
  // Somebody not verified may not know the café: the street has the mark alone.
  const cafe = event.verification ? null : event.cafe;
  return (
    <SceneFrame
      testID="no-ticket"
      scene={eventScene({ cafe, community: event.community, dim: true })}
      top={<PeopleTop close onBack={onClose} />}
      foot={<Button label={why.button.label} onPress={onButton} testID="no-ticket-button" />}
    >
      <Heading
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={styles.middle}
        testID="no-ticket-title"
      >
        {why.title}
      </Heading>
      <Text weight="semibold" style={styles.middle}>
        {event.title}
      </Text>
      {why.note ? (
        <Text variant="small" style={styles.middle} testID="no-ticket-note">
          {why.note}
        </Text>
      ) : null}
    </SceneFrame>
  );
}

const styles = StyleSheet.create({ middle: { textAlign: 'center' } });
