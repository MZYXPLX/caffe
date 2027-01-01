// The organisers' list of payments at one event (D127): what to look at first, then refunds to make,
// who still has to pay, and what was answered. Somebody who deleted their account has no name here,
// and their picture may be gone; the payment stays.
import { Flag, Info } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import {
  NOTE_OF_ANSWER_MAX,
  NOT_RECEIVED_REASONS,
  type EventPayments,
  type HostPayment,
  type NotReceivedReason,
  type PaymentProblem,
} from '../../data';
import { clock } from '../../lib/dates';
import { AskSheet, LinkLine } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { styles as rows } from '../organiser/ApproveView';
import { shortDay } from '../organiser/copy';
import { Field, Input, Notice, OrganiserScreen } from '../organiser/parts';
import { Body, Button, Heading, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import { hostRefundText, hostStateText, METHOD, payer, REASON, RULE, rupees } from './copy';
import { Choices, ProofPicture, SheetButtons, styles } from './parts';
import { ReportPaymentSheet } from './ReportPaymentSheet';

export type PaymentAnswerInput =
  { received: true } | { received: false; reason: NotReceivedReason; note: string };

type Asking = { payment: HostPayment; what: 'received' | 'notReceived' | 'refunded' | 'report' };

const at = (when: string) => `${shortDay(when)}, ${clock(new Date(when))}`;
const owes = (p: HostPayment) => p.refund?.state === 'owed' || p.refund?.state === 'reported';

/** The list in the order the organisers work: each payment is in one part only. */
export function paymentParts(payments: HostPayment[]) {
  const look = payments.filter((p) => p.state === 'sent');
  const refunds = payments.filter((p) => p.state !== 'sent' && owes(p));
  const paying = payments.filter(
    (p) => p.ended === null && (p.state === 'holding' || p.state === 'again'),
  );
  const done = payments.filter(
    (p) => !look.includes(p) && !refunds.includes(p) && !paying.includes(p),
  );
  return { look, refunds, paying, done };
}

/** From so long before the start a "Not received" takes no place (docs/contracts/door.md). */
const PLACE_STAYS_MS = 30 * 60_000;

function Row({
  payment: p,
  now,
  first,
  onAsk,
}: {
  payment: HostPayment;
  now: number;
  first: boolean;
  onAsk: (what: Asking['what']) => void;
}) {
  const large = useLargeText();
  const name = payer(p);
  const said = p.answers.at(-1);
  const waits = p.state === 'sent';
  const mayRefund = owes(p) || (p.refund === null && p.state === 'received' && p.ended !== null);
  return (
    <View style={[rows.person, first ? null : rows.divider]} testID={`payment-${p.id}`}>
      <View style={styles.detail}>
        {p.proofAt || p.proof ? (
          <ProofPicture
            proof={p.proof}
            label={`Screenshot from ${name}`}
            testID={`proof-${p.id}`}
          />
        ) : null}
        <View style={styles.detailWords}>
          <Text weight="semibold">{name}</Text>
          <Text variant="small" weight="semibold" tabular>
            {rupees(p.rs)}
          </Text>
          <Text variant="small" color={waits ? 'caution' : 'textMuted'}>
            {hostStateText(p, now)}
          </Text>
          {said && !said.received && said.reason ? (
            <Text variant="small" color="textMuted">
              {[`${REASON[said.reason]}.`, said.note].filter(Boolean).join(' ')}
            </Text>
          ) : null}
          {p.refund ? (
            <Text variant="small" color={owes(p) ? 'caution' : 'textMuted'}>
              {hostRefundText(p.refund, p.rs)}
            </Text>
          ) : null}
          {p.proofAt ? (
            <Text variant="label" color="textMuted">
              {`Sent ${at(p.proofAt)}`}
            </Text>
          ) : null}
          {p.changed && p.ended === null ? (
            <Text variant="label" color="textMuted">
              The time or café changed since. A full refund if they cancel.
            </Text>
          ) : null}
        </View>
      </View>
      {p.oldProof ? (
        <View style={styles.detail}>
          <ProofPicture
            proof={p.oldProof}
            label={`First screenshot from ${name}`}
            testID={`old-proof-${p.id}`}
          />
          <Text variant="label" color="textMuted" style={styles.detailWords}>
            The first screenshot, which you said did not arrive.
          </Text>
        </View>
      ) : null}
      {waits ? (
        <View style={large ? rows.stacked : rows.buttons}>
          <Button
            label="Received"
            accessibilityLabel={`Received, ${name}`}
            variant="secondary"
            size="compact"
            style={large ? undefined : rows.flex}
            onPress={() => onAsk('received')}
            testID={`received-${p.id}`}
          />
          <Button
            label="Not received"
            accessibilityLabel={`Not received, ${name}`}
            variant="secondary"
            size="compact"
            style={large ? undefined : rows.flex}
            onPress={() => onAsk('notReceived')}
            testID={`not-received-${p.id}`}
          />
        </View>
      ) : null}
      {mayRefund ? (
        <Button
          label="I sent the refund"
          accessibilityLabel={`I sent the refund, ${name}`}
          variant="secondary"
          size="compact"
          onPress={() => onAsk('refunded')}
          testID={`refunded-${p.id}`}
        />
      ) : null}
      {p.state === 'again' || p.state === 'not_received' ? (
        <Button
          label="It did arrive"
          accessibilityLabel={`It did arrive, ${name}`}
          variant="secondary"
          size="compact"
          onPress={() => onAsk('received')}
          testID={`received-${p.id}`}
        />
      ) : null}
      {p.proofAt ? (
        <LinkLine
          icon={Flag}
          label="Something is wrong"
          onPress={() => onAsk('report')}
          testID={`report-${p.id}`}
        />
      ) : null}
    </View>
  );
}

export function PaymentsView({
  list,
  now,
  busy = false,
  error = null,
  onBack,
  onPrice,
  onAnswer,
  onRefunded,
  onReport,
}: {
  list: EventPayments;
  now: number;
  busy?: boolean;
  error?: string | null;
  onBack: () => void;
  /** Absent where the price cannot be changed any more. */
  onPrice?: () => void;
  /** True when it was written down: the question closes. */
  onAnswer: (paymentId: string, answer: PaymentAnswerInput) => Promise<boolean>;
  onRefunded: (paymentId: string) => Promise<boolean>;
  onReport: (paymentId: string, problem: PaymentProblem, note: string) => Promise<boolean>;
}) {
  const [asking, setAsking] = useState<Asking | null>(null);
  const [reason, setReason] = useState<NotReceivedReason | null>(null);
  const [note, setNote] = useState('');
  const { terms, event } = list;
  const parts = paymentParts(list.payments);
  const close = () => {
    setAsking(null);
    setReason(null);
    setNote('');
  };
  const done = (ok: boolean) => {
    if (ok) close();
  };
  const sections = [
    { title: 'To look at', payments: parts.look, id: 'look' },
    { title: 'Refunds to make', payments: parts.refunds, id: 'refunds' },
    { title: 'Waiting for them to pay', payments: parts.paying, id: 'paying' },
    { title: 'Answered', payments: parts.done, id: 'done' },
  ].filter((s) => s.payments.length > 0);
  const p = asking?.payment;
  const name = p ? payer(p) : '';
  const second = p ? p.answers.some((a) => !a.received) : false;
  // The first ticket can be scanned then, and somebody who is in keeps the place.
  const stays = now >= Date.parse(event.startsAt) - PLACE_STAYS_MS;

  return (
    <OrganiserScreen testID="event-payments" top={{ onBack, title: 'Your event' }}>
      <View style={styles.head}>
        <Heading accessibilityRole="header">Payments</Heading>
        <Text variant="small" color="textMuted">
          {`${event.title}. ${at(event.startsAt)}`}
        </Text>
      </View>

      {event.status === 'cancelled' && parts.refunds.length > 0 ? (
        <Notice icon={Info} tone="caution" testID="payments-cancelled">
          The event is cancelled. You owe the people under Refunds to make their money back. Send it
          yourself, then say so here.
        </Notice>
      ) : null}
      {terms && !terms.taking ? (
        <Notice icon={Info} tone="caution" testID="payments-paused">
          {`New places are paused: people cannot pay to the account that ${terms.setBy} set. An organiser our team has approved can set the price again.`}
        </Notice>
      ) : null}

      {terms ? (
        <View style={styles.card} testID="payment-terms">
          <Text weight="semibold">{`${rupees(terms.rs)} for a place`}</Text>
          <Text variant="small">{RULE[terms.refundRule]}</Text>
          <Text variant="small" color="textMuted" tabular>
            {`${[METHOD[terms.details.method], terms.details.bank].filter(Boolean).join(', ')} · ${terms.details.name} · ${terms.details.number}`}
          </Text>
          <Text variant="label" color="textMuted">
            {`Set by ${terms.setBy}, ${shortDay(terms.setAt)}`}
          </Text>
          {onPrice ? (
            <Button
              label="Change the price"
              variant="secondary"
              size="compact"
              onPress={onPrice}
              testID="payments-price"
            />
          ) : null}
        </View>
      ) : null}

      {error && !asking ? <ErrorLine text={error} testID="payments-error" /> : null}

      {sections.length === 0 ? (
        <Body color="textMuted">
          Nobody has taken a paid place yet. Screenshots show here, and you say if the money
          arrived.
        </Body>
      ) : null}
      {sections.map((s) => (
        <View key={s.id} style={rows.card} testID={`payments-${s.id}`}>
          <View style={rows.cardHead}>
            <Heading level="section" style={rows.flex}>
              {s.title}
            </Heading>
            <Text variant="small" color="textMuted" tabular>
              {s.payments.length}
            </Text>
          </View>
          {s.payments.map((one, i) => (
            <Row
              key={one.id}
              payment={one}
              now={now}
              first={i === 0}
              onAsk={(what) => setAsking({ payment: one, what })}
            />
          ))}
        </View>
      ))}

      {list.walkIns.length > 0 ? (
        <View style={rows.card} testID="payments-door">
          <Heading level="section">Paying you at the door</Heading>
          <Text variant="small" color="textMuted">
            Scanned in without a screenshot. Nobody here has said if they paid you.
          </Text>
          {list.walkIns.map((w, i) => (
            <View key={`${w.at}-${i}`} style={[rows.person, i > 0 ? rows.divider : null]}>
              <Text weight="semibold">{w.name ?? 'A deleted account'}</Text>
              <Text variant="label" color="textMuted">{`Scanned in ${clock(new Date(w.at))}`}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <AskSheet
        visible={asking?.what === 'received'}
        title={p ? `Did ${rupees(p.rs)} arrive?` : ''}
        onClose={close}
        testID="received-sheet"
      >
        <Text>
          {`Look in your own account for the payment from ${p?.person?.id && p.person.name ? name : 'this person'}. You cannot take this back.`}
        </Text>
        {error ? <ErrorLine text={error} /> : null}
        <SheetButtons
          yes="Yes, received"
          no="Not yet"
          busy={busy}
          onYes={() => p && void onAnswer(p.id, { received: true }).then(done)}
          onNo={close}
          testID="received"
        />
      </AskSheet>

      <AskSheet
        visible={asking?.what === 'notReceived'}
        title="Why not?"
        onClose={close}
        testID="not-received-sheet"
      >
        <Choices
          label="Why not"
          options={NOT_RECEIVED_REASONS.map((value) => ({ value, label: REASON[value] }))}
          value={reason}
          onChange={setReason}
          testID="reason"
        />
        <Field
          label={reason === 'other' ? 'What is wrong' : 'A note for them (optional)'}
          right={`${note.length} of ${NOTE_OF_ANSWER_MAX}`}
        >
          <Input
            value={note}
            onChange={setNote}
            label="A note for them"
            max={NOTE_OF_ANSWER_MAX}
            lines={2}
            testID="reason-note"
          />
        </Field>
        <Text variant="small" color="textMuted" testID="not-received-next">
          {stays
            ? 'From 30 minutes before the start their place does not change.'
            : second
              ? 'It is the second time, so their place goes back. After two of these a person cannot take paid places.'
              : 'They can send one more screenshot, and their place stays held until then.'}
        </Text>
        {error ? <ErrorLine text={error} /> : null}
        <SheetButtons
          danger
          yes="Not received"
          no="Go back"
          busy={busy || reason === null || (reason === 'other' && note.trim() === '')}
          onYes={() =>
            p &&
            reason &&
            void onAnswer(p.id, { received: false, reason, note: note.trim() }).then(done)
          }
          onNo={close}
          testID="not-received"
        />
      </AskSheet>

      <AskSheet
        visible={asking?.what === 'refunded'}
        title={p ? `Did you send ${rupees(p.rs)} back?` : ''}
        onClose={close}
        testID="refunded-sheet"
      >
        <Text>
          Say so once the money is on its way. They are asked to look in their account and to say if
          it arrived.
        </Text>
        {error ? <ErrorLine text={error} /> : null}
        <SheetButtons
          yes="Yes, I sent it"
          no="Not yet"
          busy={busy}
          onYes={() => p && void onRefunded(p.id).then(done)}
          onNo={close}
          testID="refunded"
        />
      </AskSheet>
      <ReportPaymentSheet
        open={asking?.what === 'report'}
        first={null}
        problems={['false_proof', 'other']}
        onClose={close}
        onSend={(problem, words) => (p ? onReport(p.id, problem, words) : Promise.resolve(false))}
      />
    </OrganiserScreen>
  );
}
