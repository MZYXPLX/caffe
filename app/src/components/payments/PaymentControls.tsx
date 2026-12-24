// Dev and staging, on /preview: the organisers' side of a payment in the simulated world, so that one
// phone can play both.
import { useState } from 'react';
import { View } from 'react-native';

import { answerAsOrganisers, refundAsOrganisers, skipAhead, worldAllowed } from '../../data/sim';
import { getAppEnv } from '../../lib/appEnv';
import { space } from '../../theme';
import { Body, FilterChip, Text } from '../ui';

const ACTS: { label: string; run: () => Promise<string> }[] = [
  {
    label: 'They say received',
    run: async () =>
      (await answerAsOrganisers(true)) ? 'They said it arrived.' : 'No payment waits for them.',
  },
  {
    label: 'They say not received',
    run: async () =>
      (await answerAsOrganisers(false))
        ? 'They said it did not arrive.'
        : 'No payment waits for them.',
  },
  {
    label: 'They send the refund',
    run: async () =>
      (await refundAsOrganisers()) ? 'They said it was refunded.' : 'They owe nobody a refund.',
  },
  {
    label: '10 minutes pass',
    run: async () => {
      await skipAhead(10 * 60_000);
      return '10 minutes passed.';
    },
  },
];

/** Nothing in a production build, which has no simulated world. */
export function PaymentControls() {
  return getAppEnv() !== 'prod' && worldAllowed() ? <Controls /> : null;
}

function Controls() {
  const [said, setSaid] = useState<string | null>(null);
  return (
    <View style={{ gap: space[3] }} testID="payment-controls">
      <Text weight="semibold">Paid events: the organisers</Text>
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
