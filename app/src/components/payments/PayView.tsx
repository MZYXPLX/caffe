// The person's payment at one event (D127): how long the place is held, where to pay, the screenshot,
// what the organisers said, a refund, and what to do next. Not on the design sheet.
import { Flag, Image as ImageIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MyPayment, PaymentProblem } from '../../data';
import { screenGutter, space } from '../../theme';
import { AskSheet, LinkLine, ScreenTop } from '../communities/parts';
import { styles as page } from '../communities/EventPageView';
import { ErrorLine } from '../ErrorLine';
import { shortDay, whenText } from '../organiser/copy';
import { ScreenScroll } from '../ScreenScroll';
import { Button, Heading, Text } from '../ui';
import {
  cancelWords,
  paymentWords,
  REASON,
  refundWords,
  RULE,
  rupees,
  untilText,
  WHO_HOLDS,
} from './copy';
import { PayTo, ProofPicture, SheetButtons, styles, TimeLeft } from './parts';
import { ReportPaymentSheet } from './ReportPaymentSheet';

/** The bar and the gutters of the page, also while it loads (components/outlines/payments). */
export function PayFrame({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <ScreenScroll
      testID="pay"
      contentContainerStyle={[page.content, { paddingTop: insets.top }]}
      keyboardShouldPersistTaps="handled"
    >
      <ScreenTop title="Your payment" onBack={onBack} />
      <View style={[page.body, { paddingHorizontal: screenGutter(width), paddingTop: space[3] }]}>
        {children}
      </View>
    </ScreenScroll>
  );
}

export type PayActions = {
  onBack: () => void;
  /** Opens the phone's own picker. */
  onPick: () => void;
  /** The simulated world: a picture that stands in for a screenshot. */
  onInvented?: () => void;
  onSend: () => void;
  onEvent: () => void;
  onCancel: () => void;
  onRefunded: () => void;
  /** True when our team has it. */
  onReport: (problem: PaymentProblem, note: string) => Promise<boolean>;
};

export function PayView({
  payment: p,
  now,
  picked,
  busy = false,
  error = null,
  cancelling = false,
  ...act
}: {
  payment: MyPayment;
  now: number;
  /** The screenshot chosen and not sent yet. */
  picked: string | null;
  busy?: boolean;
  error?: string | null;
  /** Opens with the question about giving the place back. */
  cancelling?: boolean;
} & PayActions) {
  const [asking, setAsking] = useState(cancelling);
  const [reporting, setReporting] = useState<PaymentProblem | true | null>(null);
  const { event } = p;
  const said = paymentWords(p);
  const last = p.answers.at(-1);
  const refund = p.refund && refundWords(p.refund, p.rs);
  const has = p.ended === null;
  const over = event.endsAt !== null && now >= Date.parse(event.endsAt);
  // Paused, nobody is asked to pay: the details come back with the time.
  const mayPay = has && p.details !== null && (p.state === 'holding' || p.state === 'again');
  const cancel = cancelWords(p, now);
  const when =
    event.startsAt && event.endsAt
      ? whenText({ startsAt: event.startsAt, endsAt: event.endsAt }, now)
      : event.day
        ? shortDay(`${event.day}T12:00:00`)
        : null;

  return (
    <PayFrame onBack={act.onBack}>
      <View style={styles.head}>
        <Heading level="cafeName" accessibilityRole="header">
          {event.title}
        </Heading>
        {when ? (
          <Text variant="small" color="textMuted">
            {when}
          </Text>
        ) : null}
      </View>

      <View style={styles.card} testID={`pay-${p.ended ?? p.state}`}>
        <Text weight="semibold" accessibilityLiveRegion="polite">
          {said.title}
        </Text>
        {last && !last.received ? (
          <Text variant="small" testID="pay-reason">
            {[last.reason ? `${REASON[last.reason]}.` : null, last.note || null]
              .filter(Boolean)
              .join(' ')}
          </Text>
        ) : null}
        <Text variant="small" color="textMuted">
          {said.words}
        </Text>
        {mayPay && p.until ? (
          <>
            <TimeLeft deadline={p.deadline} testID="pay-time" />
            <Text variant="small" color="textMuted">
              {`Your place is held ${untilText(p.until, now)}.`}
            </Text>
          </>
        ) : null}
        {has && p.changed ? (
          <Text variant="small" color="caution" testID="pay-changed">
            {`The time or café changed since you took your place.${p.proof ? ' If you cancel, the organisers owe you a full refund.' : ''}`}
          </Text>
        ) : null}
      </View>

      {refund ? (
        <View style={styles.card} testID="pay-refund">
          <Text weight="semibold">{refund.title}</Text>
          <Text variant="small" color="textMuted">
            {refund.words}
          </Text>
          {p.refund?.state === 'marked' || p.refund?.state === 'reported' ? (
            <Button
              label="My refund arrived"
              disabled={busy}
              onPress={act.onRefunded}
              testID="refund-arrived"
            />
          ) : null}
          {p.refund?.state === 'marked' || p.refund?.state === 'owed' ? (
            <Button
              label="My refund did not come"
              variant="secondary"
              size="compact"
              onPress={() => setReporting('no_refund')}
              testID="refund-missing"
            />
          ) : null}
        </View>
      ) : null}

      {mayPay && p.details ? (
        <View style={styles.card}>
          <Heading level="section">Pay the organisers</Heading>
          <PayTo details={p.details} amount={rupees(p.rs)} />
          <Text variant="small" color="textMuted">
            {WHO_HOLDS}
          </Text>
        </View>
      ) : null}

      {mayPay || p.proof ? (
        <View style={styles.card}>
          <Heading level="section">Your screenshot</Heading>
          {mayPay && picked === null ? (
            <Text variant="small" color="textMuted">
              {p.state === 'again'
                ? 'Choose a picture that shows the amount, the date and who it went to.'
                : 'After you pay, take a screenshot that shows the amount, the date and who it went to.'}
            </Text>
          ) : null}
          {mayPay && picked !== null ? (
            <>
              <ProofPicture
                proof={{ uri: picked }}
                label="The screenshot you chose"
                testID="picked"
              />
              <Text variant="small" color="textMuted">
                Only the organisers and our team can see it.
              </Text>
              <Button
                label="Send this screenshot"
                disabled={busy}
                onPress={act.onSend}
                testID="pay-send"
              />
            </>
          ) : p.proof ? (
            <ProofPicture proof={p.proof} label="The screenshot you sent" />
          ) : null}
          {mayPay ? (
            <Button
              label={picked === null ? 'Choose the screenshot' : 'Choose another one'}
              variant={picked === null ? 'primary' : 'secondary'}
              disabled={busy}
              onPress={act.onPick}
              testID="pay-pick"
            />
          ) : null}
          {mayPay && picked === null && act.onInvented ? (
            <LinkLine
              icon={ImageIcon}
              label="Use an invented screenshot"
              onPress={act.onInvented}
              testID="pay-invented"
            />
          ) : null}
        </View>
      ) : null}

      {error ? <ErrorLine text={error} testID="pay-error" /> : null}

      <View style={styles.card}>
        <Text weight="semibold">{`${rupees(p.rs)} for a place`}</Text>
        <Text variant="small">{RULE[p.refundRule]}</Text>
        {p.refundText ? <Text variant="small">{p.refundText}</Text> : null}
        <Text variant="label" color="textMuted">
          This is what you accepted when you took your place.
        </Text>
      </View>

      <View style={styles.stack}>
        <Button
          label="See the event"
          variant="secondary"
          onPress={act.onEvent}
          testID="pay-event"
        />
        {has && !over ? (
          <Button
            label={p.proof === null ? 'Give the place back' : 'Cancel my place'}
            variant="destructive"
            disabled={busy}
            onPress={() => setAsking(true)}
            testID="pay-cancel"
          />
        ) : null}
        <LinkLine
          icon={Flag}
          label="Something is wrong"
          centred
          onPress={() => setReporting(true)}
          testID="pay-report"
        />
      </View>

      <AskSheet
        visible={asking && has}
        title={cancel.title}
        onClose={() => setAsking(false)}
        testID="pay-cancel-sheet"
      >
        <Text testID="pay-cancel-words">{cancel.words}</Text>
        {error ? <ErrorLine text={error} /> : null}
        <SheetButtons
          danger
          yes={p.proof === null ? 'Give the place back' : 'Cancel my place'}
          no="Keep my place"
          busy={busy}
          onYes={act.onCancel}
          onNo={() => setAsking(false)}
          testID="pay-cancel"
        />
      </AskSheet>
      <ReportPaymentSheet
        open={reporting !== null}
        first={reporting === true ? null : reporting}
        problems={['paid_not_received', 'no_refund', 'wrong_details', 'other']}
        onClose={() => setReporting(null)}
        onSend={act.onReport}
      />
    </PayFrame>
  );
}
