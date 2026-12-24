// Hangout posted (21.5): the row as the others see it, and what stays hidden.
import { Check, EyeOff } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Hangout } from '../../data';
import { colors, radii, space } from '../../theme';
import { PeopleScreen, PeopleTop } from '../people/parts';
import { Button, Heading, Icon, Text } from '../ui';
import { HangoutRow } from './parts';

export function PostedView({
  hangout,
  now,
  onSee,
  onDone,
}: {
  hangout: Hangout;
  now: Date;
  onSee: () => void;
  onDone: () => void;
}) {
  return (
    <PeopleScreen
      testID="hangout-posted"
      gap={space[5]}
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
      <View style={styles.head}>
        <Icon icon={Check} size="tile" />
        <Heading accessibilityRole="header">Your hangout is posted</Heading>
        <Text color="textMuted">This is what other people see.</Text>
      </View>
      <View style={styles.card}>
        <HangoutRow hangout={{ ...hangout, mine: 'none', waiting: null }} now={now} />
      </View>
      <View style={styles.hidden} accessible accessibilityRole="text" testID="posted-hidden">
        <Icon icon={EyeOff} size="small" color="textMuted" />
        <Text variant="small" color="textMuted" style={styles.flex}>
          The place stays hidden until you say yes to someone. Each person who asks comes to you
          first.
        </Text>
      </View>
    </PeopleScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { gap: space[2] },
  card: { paddingHorizontal: space[4], borderRadius: radii.card, backgroundColor: colors.surface },
  hidden: { flexDirection: 'row', gap: space[2] },
  bottom: { paddingTop: space[3], gap: 10 },
});
