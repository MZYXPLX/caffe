// Turning counter mode off (15.2), and what the phone says once it is off (15.5). Nobody signs in on
// the counter phone, so an owner turns it off from their own, in Manage café.
import { Power } from 'lucide-react-native';

import { useCounter } from '../../lib/counterMode';
import { space } from '../../theme';
import { Body, Button, Heading } from '../ui';
import { CounterPage, IconTile } from './CounterPage';
import { useCounterBack } from './useCounterBack';

/** How to turn it off. Back, "Keep counter mode" and Android Back all go back to the names. */
export function TurnOffHelp({
  cafeName,
  onActivity,
  onKeep,
}: {
  cafeName: string;
  onActivity: () => void;
  onKeep: () => void;
}) {
  useCounterBack(onKeep);
  return (
    <CounterPage
      testID="counter"
      cafeName={cafeName}
      title="Counter mode"
      onBack={onKeep}
      onActivity={onActivity}
      footer={
        <Button
          testID="counter-keep"
          variant="secondary"
          label="Keep counter mode"
          onPress={onKeep}
        />
      }
    >
      <IconTile icon={Power} />
      <Heading testID="counter-turn-off-help">Turn off counter mode</Heading>
      <Body color="textMuted">
        {`Only an owner of ${cafeName} can turn it off, on their own phone: Profile, Manage café, then Counter phone. Nobody signs in here.`}
      </Body>
      <Body color="textMuted">This phone notices as soon as it is used again.</Body>
    </CounterPage>
  );
}

/** An owner or the Commotion team turned it off, and the phone has just found out. */
export function TurnedOff({ cafeName }: { cafeName: string }) {
  const { leave } = useCounter();
  useCounterBack(null);
  return (
    <CounterPage
      testID="counter-revoked"
      top={space[14]}
      footer={
        <Button
          testID="counter-revoked-continue"
          label="Go to the map"
          onPress={() => void leave('/explore')}
        />
      }
    >
      <IconTile icon={Power} tone="textMuted" />
      <Heading>This phone is no longer the counter</Heading>
      <Body color="textMuted">
        {`The counter phone for ${cafeName} was turned off by an owner or the Commotion team. To use it as the counter again, an owner makes a new code on their own phone.`}
      </Body>
    </CounterPage>
  );
}
