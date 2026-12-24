// Hangout posted (21.5): what the others see of it, and what stays hidden.
import { Check, Lock } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { HangoutPage } from '../../data';
import { hangoutArea, hangoutWhen, openText } from '../../lib/hangouts';
import { colors, radii, space } from '../../theme';
import { MessageScreen, Middle, PeopleTop, StandsBox } from '../people/parts';
import { Button, Text } from '../ui';

export function PostedView({
  hangout,
  now,
  onSee,
  onDone,
}: {
  hangout: HangoutPage;
  now: Date;
  onSee: () => void;
  onDone: () => void;
}) {
  const { place } = hangout;
  const where = place && (place.kind === 'cafe' ? place.cafe.name : place.name);
  return (
    <MessageScreen
      testID="hangout-posted"
      top={<PeopleTop close onBack={onDone} />}
      bottom={
        <View style={styles.bottom}>
          <Button label="See your hangout" onPress={onSee} testID="posted-see" />
          <Button
            variant="secondary"
            size="compact"
            label="Back to Hangouts"
            onPress={onDone}
            testID="posted-done"
          />
        </View>
      }
    >
      <Middle icon={Check} title="Your hangout is posted">
        People can ask to join now. You choose who comes.
      </Middle>
      <View style={styles.what}>
        <View style={styles.card} accessible accessibilityRole="text">
          <Text variant="label" color="textMuted">
            What people see
          </Text>
          <Text variant="section">{hangout.title}</Text>
          <Text variant="small" tabular>
            {`${hangoutWhen(hangout, now)} · ${hangoutArea(hangout)}`}
          </Text>
          <Text variant="small" color="textMuted" tabular>
            {[openText(hangout), hangout.womenOnly ? 'Women only' : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <StandsBox
          icon={Lock}
          title={`${where ?? 'The place'} stays hidden`}
          text="Only the people you accept see the place."
          testID="posted-hidden"
        />
      </View>
    </MessageScreen>
  );
}

const styles = StyleSheet.create({
  what: { gap: space[5] },
  card: {
    padding: space[4],
    gap: 6,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  bottom: { paddingTop: space[5], gap: 10 },
});
