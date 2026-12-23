// A new customer, by number (canvas 14): the barista types the +92 number and the drinks, and the
// card starts with today's punches on it. Commotion sends the customer a link to it.
import { uuid } from 'expo';
import { MessageSquare } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { normalisePkMobile, pkMobileError } from '../../lib/phone';
import { newCardLine } from '../../lib/staffCopy';
import { space } from '../../theme';
import { useCounterBack } from '../counter/useCounterBack';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, DEFAULT_MAX_DRINKS, Heading, Label, PhoneField, Stepper, Text } from '../ui';
import { StaffPage, type StaffScreen } from './StaffFrame';

/** What keeps the barista on the form. */
export type AddCustomerOutcome =
  | { field: string }
  | {
      message: string;
      maxDrinks?: number;
      /** The same request may have gone through: ask again as the same one, never a second. */
      unanswered?: boolean;
    };

export type AddCustomerProps = StaffScreen & {
  /** What a board of the preview page has typed, and whether Send invite was tapped. */
  start?: { phone: string; error?: string };
  /** Adds the customer. Returns something only when the barista stays on the form. */
  onSend: (
    phone: string,
    drinks: number,
    requestId: string,
  ) => Promise<AddCustomerOutcome | undefined>;
  onClose: () => void;
};

export function AddCustomer({ start, onSend, onClose, ...screen }: AddCustomerProps) {
  const [phone, setPhone] = useState(start?.phone ?? '');
  const [drinks, setDrinks] = useState(1);
  const [max, setMax] = useState(DEFAULT_MAX_DRINKS);
  const [fieldError, setFieldError] = useState(start?.error);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  /** A request with no answer yet. The same number asks for that one again. */
  const open = useRef<{ phone: string; id: string } | null>(null);

  // Once sent it cannot be taken back here, so Back waits too.
  useCounterBack(sending ? () => {} : null);

  async function send() {
    if (busy.current) return;
    setError(null);
    const number = normalisePkMobile(phone);
    if (!number) {
      setFieldError(pkMobileError(phone));
      return;
    }
    const id = open.current?.phone === number ? open.current.id : uuid.v4();
    open.current = { phone: number, id };
    busy.current = true;
    setSending(true);
    const outcome = await onSend(number, drinks, id);
    busy.current = false;
    setSending(false);
    if (!outcome) return;
    if ('field' in outcome) {
      open.current = null;
      setFieldError(outcome.field);
      return;
    }
    if (!outcome.unanswered) open.current = null;
    const { maxDrinks } = outcome;
    if (maxDrinks) {
      setMax(maxDrinks);
      setDrinks((value) => Math.min(value, maxDrinks));
    }
    setError(outcome.message);
  }

  return (
    <StaffPage
      {...screen}
      gap={space[6]}
      testID="add-customer"
      close={{ onPress: onClose, disabled: sending, testID: 'add-close' }}
      footer={
        <>
          {error ? <ErrorLine text={error} testID="add-error" /> : null}
          <Label color="textMuted">
            Ask before adding a number. The customer can delete their account in the app at any
            time.
          </Label>
          <Button
            testID="add-send"
            size="staff"
            icon={MessageSquare}
            label={sending ? 'Sending' : 'Send invite'}
            disabled={sending}
            onPress={send}
          />
        </>
      }
    >
      <View style={styles.intro}>
        <Heading level="cafeName">Add a customer</Heading>
        <Body color="textMuted">
          {`They get a link by WhatsApp or SMS and sign in with a one-time code. Their ${screen.cardName ?? screen.cafeName} card will be waiting, with today's punches on it.`}
        </Body>
      </View>
      <PhoneField
        testID="add-phone"
        label="Customer's mobile number"
        staff
        // The barista's own number is not the one to offer.
        autoComplete="off"
        textContentType="none"
        autoFocus={!start}
        editable={!sending}
        value={phone}
        error={fieldError}
        returnKeyType="done"
        onChangeText={(text) => {
          setPhone(text);
          setFieldError(undefined);
          setError(null);
        }}
      />
      <View style={styles.drinks}>
        <Text weight="semibold">Drinks in this order</Text>
        <Stepper
          testID="add-drinks"
          size="large"
          value={drinks}
          max={max}
          onChange={(next) => {
            if (busy.current) return;
            setDrinks(next);
            setError(null);
          }}
        />
        <Body small color="textMuted" tabular testID="add-preview">
          {newCardLine(drinks)}
        </Body>
      </View>
    </StaffPage>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: space[3],
  },
  drinks: {
    gap: 10,
  },
});
