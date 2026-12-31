// Dev and staging, on /preview: the evening of the event and the host who scans the ticket of whoever is on
// the phone, so that one phone can play both. The ticket under this page turns into "You're in" by itself.
import { useState } from 'react';
import { View } from 'react-native';

import { setTimeOfDay, worldAllowed } from '../../data/sim';
import { hostScans } from '../../data/sim/boards/tickets';
import { getAppEnv } from '../../lib/appEnv';
import { space } from '../../theme';
import { Body, FilterChip, Text } from '../ui';

const clock = (label: string, minutes: number) => ({
  label,
  run: async () => {
    await setTimeOfDay(minutes);
    return `It is ${label}.`;
  },
});

/** Tonight's event is from 9 to 11 pm. */
const ACTS: { label: string; run: () => Promise<string> }[] = [
  clock('9:10 pm', 21 * 60 + 10),
  {
    label: 'The host scans your ticket',
    run: async () => ((await hostScans()) ? 'The host scanned it.' : 'You have no ticket to scan.'),
  },
  clock('11:30 pm', 23 * 60 + 30),
];

/** Nothing in a production build, which has no simulated world. */
export function DoorControls() {
  return getAppEnv() !== 'prod' && worldAllowed() ? <Controls /> : null;
}

function Controls() {
  const [said, setSaid] = useState<string | null>(null);
  return (
    <View style={{ gap: space[3] }} testID="door-controls">
      <Text weight="semibold">At the door of an event</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {ACTS.map(({ label, run }) => (
          <FilterChip
            key={label}
            label={label}
            selected={false}
            onPress={() => void run().then(setSaid)}
          />
        ))}
      </View>
      {said ? (
        <Body color="textMuted" accessibilityLiveRegion="polite">
          {said}
        </Body>
      ) : null}
    </View>
  );
}
