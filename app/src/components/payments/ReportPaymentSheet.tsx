// Tells our team that something is wrong with a payment: from the person, or from the organisers. The
// team reads both sides; it cannot move any money.
import { useState } from 'react';
import { View } from 'react-native';

import { PAYMENT_REPORT_MAX, type PaymentProblem } from '../../data';
import { AskSheet } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { Field, Input } from '../organiser/parts';
import { Button, Text } from '../ui';
import { PROBLEM } from './copy';
import { Choices, styles } from './parts';

export function ReportPaymentSheet({
  open,
  first,
  problems,
  onClose,
  onSend,
}: {
  open: boolean;
  /** The problem picked already, from the button that opened it. */
  first: PaymentProblem | null;
  problems: PaymentProblem[];
  onClose: () => void;
  onSend: (problem: PaymentProblem, note: string) => Promise<boolean>;
}) {
  const [picked, setPicked] = useState<PaymentProblem | null>(null);
  const [note, setNote] = useState('');
  const [state, setState] = useState<'open' | 'sending' | 'failed' | 'sent'>('open');
  const problem = picked ?? first;
  const close = () => {
    setPicked(null);
    setNote('');
    setState('open');
    onClose();
  };
  const send = async () => {
    if (!problem) return;
    setState('sending');
    setState((await onSend(problem, note.trim()).catch(() => false)) ? 'sent' : 'failed');
  };
  return (
    <AskSheet
      visible={open}
      title={state === 'sent' ? 'Our team has it' : 'What is wrong?'}
      onClose={close}
      testID="report-payment"
    >
      {state === 'sent' ? (
        <>
          <Text>
            We read what both sides said. The money is between you and them, so keep talking to them
            too.
          </Text>
          <Button label="Close" variant="secondary" onPress={close} testID="report-payment-close" />
        </>
      ) : (
        <View style={styles.stack}>
          <Choices
            label="What is wrong"
            options={problems.map((value) => ({ value, label: PROBLEM[value] }))}
            value={problem}
            onChange={setPicked}
            testID="problem"
          />
          <Field label="Anything we should know" right={`${note.length} of ${PAYMENT_REPORT_MAX}`}>
            <Input
              value={note}
              onChange={setNote}
              label="Anything we should know"
              max={PAYMENT_REPORT_MAX}
              lines={3}
              testID="problem-note"
            />
          </Field>
          {state === 'failed' ? (
            <ErrorLine text="That did not reach us. Check your connection and try again." />
          ) : null}
          <Button
            label="Tell our team"
            disabled={!problem || state === 'sending'}
            onPress={() => void send()}
            testID="problem-send"
          />
          <Button label="Not now" variant="secondary" onPress={close} testID="problem-close" />
        </View>
      )}
    </AskSheet>
  );
}
