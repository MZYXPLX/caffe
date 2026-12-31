// Hangout planned (21.5): the café on its street with the person's bubble, what they planned, and that people
// can ask to join now. Somewhere else has no café to show: then it is the street alone.
import { StyleSheet } from 'react-native';

import type { HangoutPage } from '../../data';
import { hangoutWhen } from '../../lib/hangouts';
import { PeopleTop } from '../people/parts';
import { Button, Heading, Text } from '../ui';
import { useHangoutCafe } from './onNow';
import { onStreet, SceneFrame } from './SceneFrame';

const YOU = [{ name: null, look: 'coming' }] as const;

export function PostedView({
  hangout,
  now,
  onClose,
  onDone,
}: {
  hangout: HangoutPage;
  now: Date;
  /** Back to where they came from. */
  onClose: () => void;
  onDone: () => void;
}) {
  const { place } = hangout;
  const { cafe, tone, closed } = useHangoutCafe(place);
  const where = place && (place.kind === 'cafe' ? place.cafe.name : place.name);
  return (
    <SceneFrame
      testID="hangout-posted"
      scene={{ cafe, tone, closed, people: YOU }}
      top={<PeopleTop close onBack={onClose} />}
      foot={
        <Button
          variant="secondary"
          label="Back to Hangouts"
          onPress={onDone}
          style={onStreet}
          testID="posted-done"
        />
      }
    >
      <Heading
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={styles.middle}
        testID="posted-title"
      >
        {"It's planned"}
      </Heading>
      <Text weight="semibold" style={styles.middle}>
        {hangout.title}
      </Text>
      <Text variant="small" tabular style={styles.middle} testID="posted-when">
        {[hangoutWhen(hangout, now), where && `at ${where}`].filter(Boolean).join(', ')}
      </Text>
      <Text variant="small" style={styles.middle}>
        People can ask to join now. You choose who comes.
      </Text>
    </SceneFrame>
  );
}

const styles = StyleSheet.create({ middle: { textAlign: 'center' } });
