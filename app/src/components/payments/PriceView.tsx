// The price of an event that is already sent to the café or confirmed (D127). A change is for new
// places only: whoever holds one keeps what they accepted.
import { Info } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import type { OrganiserEvent, PriceTerms } from '../../data';
import { AskSheet } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { eventLine } from '../organiser/ManageEventView';
import { Notice, OrganiserScreen, Segments } from '../organiser/parts';
import { Button, Heading, Text } from '../ui';
import { SheetButtons, styles } from './parts';
import { PriceFields, usePriceDraft } from './PriceFields';

export function PriceView({
  event,
  terms,
  draft = null,
  mayCharge,
  busy = false,
  error = null,
  onBack,
  onSave,
  onFree,
}: {
  event: OrganiserEvent;
  terms: PriceTerms | null;
  /** What was written with the event and is not saved yet. */
  draft?: PriceTerms | null;
  /** False: our team has not switched on prices for this organiser. */
  mayCharge: boolean;
  busy?: boolean;
  error?: string | null;
  onBack: () => void;
  onSave: (terms: PriceTerms, wholeRun: boolean) => void;
  onFree: (wholeRun: boolean) => void;
}) {
  const price = usePriceDraft(draft ?? terms);
  const [scope, setScope] = useState<'one' | 'rest'>('one');
  const [asking, setAsking] = useState(false);
  const repeats = event.repeat !== undefined && event.repeat !== 'none';
  const wholeRun = repeats && scope === 'rest';
  const save = () => {
    const ready = price.ready();
    if (ready) onSave(ready, wholeRun);
  };
  return (
    <OrganiserScreen testID="event-price-form" top={{ onBack, title: 'Your event' }}>
      <View style={styles.head}>
        <Heading accessibilityRole="header">Price</Heading>
        <Text variant="small" color="textMuted">
          {`${event.title}. ${eventLine(event)}`}
        </Text>
      </View>
      {mayCharge ? (
        <>
          <Notice icon={Info}>
            {terms
              ? 'A change is for new places only. Whoever has a place keeps the price and the rule they accepted.'
              : event.going > 0
                ? 'People already have a place. They get up to 24 hours to pay you and keep it.'
                : 'People pay you before the event and send a screenshot. You say if it arrived.'}
          </Notice>
          <PriceFields draft={price.draft} onChange={price.setDraft} problem={price.problem} />
          {repeats ? (
            <Segments
              label="Which events"
              value={scope}
              onChange={setScope}
              options={[
                { value: 'one', label: 'Only this one' },
                { value: 'rest', label: 'All that are left' },
              ]}
              testID="price-scope"
            />
          ) : null}
        </>
      ) : (
        <Notice icon={Info} testID="price-not-approved">
          Our team switches on prices for each organiser. Ask us first, and then you can set one
          here.
        </Notice>
      )}
      <View style={styles.stack}>
        {error ? <ErrorLine text={error} testID="price-error" /> : null}
        {mayCharge ? (
          <Button
            label={terms ? 'Save the price' : 'Set the price'}
            disabled={busy}
            onPress={save}
            testID="price-save"
          />
        ) : null}
        {terms ? (
          <Button
            label="Make it free"
            variant="secondary"
            disabled={busy}
            onPress={() => setAsking(true)}
            testID="price-free"
          />
        ) : null}
      </View>
      <AskSheet
        visible={asking}
        title="Make this event free?"
        onClose={() => setAsking(false)}
        testID="price-free-sheet"
      >
        <Text>
          Everybody who holds a place keeps it and does not have to pay. If somebody already paid
          you, their payment stays on your list.
        </Text>
        <SheetButtons
          yes="Make it free"
          no="Keep the price"
          busy={busy}
          onYes={() => {
            setAsking(false);
            onFree(wholeRun);
          }}
          onNo={() => setAsking(false)}
          testID="price-free"
        />
      </AskSheet>
    </OrganiserScreen>
  );
}
