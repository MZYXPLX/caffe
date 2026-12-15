// What Send invite came to (canvas 24): the card that now waits for the customer, or why the
// number was not added.
import { CircleAlert } from 'lucide-react-native';

import {
  addedCardLine,
  cardCups,
  customerAddedLine,
  noInviteLine,
  notAddedCopy,
} from '../../lib/staffCopy';
import type { Added } from '../../lib/staffVisits';
import { Body, Button, Card, Heading, PunchCups, Text } from '../ui';
import { NoteBox, StaffPage, type StaffScreen } from './StaffFrame';

export type CustomerAddedProps = StaffScreen & {
  result: Added | { status: 'has_app' | 'staff_here' };
  /** Back to the scanner. */
  onDone: () => void;
};

export function CustomerAdded({ result, onDone, ...screen }: CustomerAddedProps) {
  const added = result.status === 'added' ? result : null;
  const words = result.status === 'added' ? null : notAddedCopy(result.status, screen.cafeName);
  const card = added?.visit.card;
  return (
    <StaffPage
      {...screen}
      testID="add-result"
      close={{ onPress: onDone }}
      footer={
        <Button
          testID="add-result-next"
          size="staff"
          label={result.status === 'has_app' ? 'Scan code' : 'Scan next customer'}
          onPress={onDone}
        />
      }
    >
      <Heading accessibilityLiveRegion="polite">{words?.title ?? 'Customer added'}</Heading>
      {words ? <Body color="textMuted">{words.message}</Body> : null}
      {added && card ? (
        <>
          <Card bordered padding="compact">
            <PunchCups have={cardCups(card).have} total={card.slots} tile={32} next={false} />
            <Text weight="semibold" color="pink" tabular>
              {addedCardLine(card)}
            </Text>
          </Card>
          <Body color="textMuted" tabular>
            {customerAddedLine(added)}
          </Body>
          {added.inviteSent ? null : (
            <NoteBox icon={CircleAlert} tone="caution" text={noInviteLine} testID="add-not-sent" />
          )}
        </>
      ) : null}
    </StaffPage>
  );
}
