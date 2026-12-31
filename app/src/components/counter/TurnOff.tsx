// Turning counter mode off (15.2), and what the phone says once it was turned off from elsewhere
// (15.5). Nobody signs in on the counter phone: an owner's PIN turns it off here, on the pad every
// shift starts with (PinStep). They can also do it from their own phone, in Manage café.
import { Power } from 'lucide-react-native';

import { turnOffCopy, type CounterStaffMember } from '../../lib/counter';
import { useCounter } from '../../lib/counterMode';
import { space } from '../../theme';
import { StaffListOutline } from '../outlines/counter';
import { Body, Button, Heading } from '../ui';
import { CounterPage, IconTile } from './CounterPage';
import { StaffListFailed, StaffRows, type StaffList } from './NameList';
import { useCounterBack } from './useCounterBack';

/**
 * Which owner turns it off. With one owner the pad opens at once, and this shows only while there
 * is no list yet, or nobody on it to ask.
 */
export function TurnOffOwners({
  cafeName,
  list,
  owners,
  onActivity,
  onKeep,
  onPick,
  onRetry,
}: {
  cafeName: string;
  list: StaffList;
  owners: CounterStaffMember[];
  onActivity: () => void;
  onKeep: () => void;
  onPick: (owner: CounterStaffMember) => void;
  onRetry: () => void;
}) {
  return (
    <CounterPage
      testID="counter"
      cafeName={cafeName}
      title="Counter mode"
      onBack={onKeep}
      onActivity={onActivity}
      pinned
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
      <Heading testID="counter-turn-off-owners">Turn off counter mode</Heading>
      {list.status === 'loading' ? (
        <StaffListOutline />
      ) : list.status === 'error' ? (
        <StaffListFailed onRetry={onRetry} />
      ) : owners.length === 0 ? (
        <Body color="textMuted">{turnOffCopy.noOwner(cafeName)}</Body>
      ) : (
        <>
          <Body color="textMuted">
            {`An owner of ${cafeName} taps their name and types their PIN. A barista\u2019s PIN does not work here.`}
          </Body>
          <StaffRows staff={owners} onPick={onPick} />
          <Body small color="textMuted">
            {turnOffCopy.otherWay}
          </Body>
        </>
      )}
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
      pinned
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
