// The organisers' list of payments at one event (D127): Received, Not received, and refunds. Opened
// from Manage one event, from Your events and from a notice. Whoever set the account that people paid
// to still reads it after leaving the community.
import { useState } from 'react';

import { PageMessage } from '../../../../../components/communities/parts';
import {
  NOT_ORGANISER,
  useOrganiserRoute,
} from '../../../../../components/organiser/useOrganiserRoute';
import { PaymentsOutline } from '../../../../../components/outlines/payments';
import { paymentRefusal } from '../../../../../components/payments/copy';
import { PaymentsView } from '../../../../../components/payments/PaymentsView';
import { signInHref } from '../../../../../components/SignInGate';
import {
  paymentsData,
  useEventPayments,
  useMayCharge,
  type EventPayments,
  type PaymentResult,
} from '../../../../../data';
import { useAuthIfAny } from '../../../../../lib/auth';

const withFirst = (list: EventPayments, id: string): EventPayments => ({
  ...list,
  payments: [
    ...list.payments.filter((p) => p.id === id),
    ...list.payments.filter((p) => p.id !== id),
  ],
});

export default function EventPaymentsScreen() {
  const { view, params, now, router, communityId, go, back } = useOrganiserRoute<{
    eventId: string;
    /** From the scanner: the payment of the guest at the door, before the others. */
    first?: string;
  }>();
  const { eventId, first } = params;
  const loaded = useEventPayments(eventId);
  const may = useMayCharge();
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const read = loaded.status === 'ready' ? loaded.data : null;
  const list = read && first ? withFirst(read, first) : read;

  if (!list) {
    return (
      <PageMessage
        testID="event-payments"
        title="Your event"
        outline={<PaymentsOutline />}
        status={loaded.status}
        missing={NOT_ORGANISER}
        onBack={() => back()}
        onSignIn={
          signedOut
            ? () => router.push(signInHref(`/organiser/${communityId}/event/${eventId}/payments`))
            : undefined
        }
      />
    );
  }

  const run = async (what: () => Promise<PaymentResult>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const done = await what();
      if (!done.ok) setError(paymentRefusal(done.reason));
      return done.ok;
    } catch {
      setError(paymentRefusal('not_saved'));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const event = view?.events.find((e) => e.id === eventId);
  const open = event?.state === 'requested' || event?.state === 'confirmed';
  const mayPrice = open && may.status === 'ready' && may.data;

  return (
    <PaymentsView
      list={list}
      now={now}
      busy={busy}
      error={error}
      onBack={() => back()}
      onPrice={
        mayPrice
          ? () => go('/organiser/[communityId]/event/[eventId]/price', { eventId })
          : undefined
      }
      onAnswer={(id, answer) => run(() => paymentsData().answer(id, answer))}
      onRefunded={(id) => run(() => paymentsData().markRefunded(id))}
      onReport={async (id, problem, note) => (await paymentsData().report(id, problem, note)).ok}
    />
  );
}
