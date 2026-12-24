// The price of an event, what happens when somebody cancels, and where people pay (D127). `failed` is
// why a price written with a new event was not saved: the event went to the café without it.
import { useState } from 'react';

import { PageMessage } from '../../../../../components/communities/parts';
import {
  NOT_ORGANISER,
  useOrganiserRoute,
} from '../../../../../components/organiser/useOrganiserRoute';
import { PriceOutline } from '../../../../../components/outlines/payments';
import { paymentRefusal } from '../../../../../components/payments/copy';
import { forgetPrice, keptPrice } from '../../../../../components/payments/keptPrice';
import { PriceView } from '../../../../../components/payments/PriceView';
import {
  paymentsData,
  useEventPayments,
  useMayCharge,
  type PaymentResult,
} from '../../../../../data';
import { needsVerification, useVerifyGate } from '../../../../../lib/verify/gate';

export default function EventPriceScreen() {
  const { view, loaded, params, back } = useOrganiserRoute<{ eventId: string; failed?: string }>();
  const payments = useEventPayments(params.eventId);
  const may = useMayCharge();
  const verify = useVerifyGate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    params.failed
      ? `The event went to the café without its price. ${paymentRefusal(params.failed)}`
      : null,
  );
  const event = view?.events.find((e) => e.id === params.eventId) ?? null;
  const waiting = [loaded, payments, may].find((read) => read.status !== 'ready');

  if (!event || waiting || may.status !== 'ready' || payments.status !== 'ready') {
    return (
      <PageMessage
        testID="event-price-form"
        title="Your event"
        outline={<PriceOutline />}
        status={waiting?.status ?? 'ready'}
        missing={view ? 'This event is not one of yours any more.' : NOT_ORGANISER}
        onBack={() => back()}
      />
    );
  }

  const save = async (what: () => Promise<PaymentResult>) => {
    setBusy(true);
    setError(null);
    try {
      const done = await what();
      if (needsVerification(done)) return verify.open(() => void save(what));
      if (!done.ok) return setError(paymentRefusal(done.reason));
      forgetPrice();
      back();
    } catch {
      setError(paymentRefusal('not_saved'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PriceView
      event={event}
      terms={payments.data?.terms ?? null}
      draft={keptPrice(event.id)}
      mayCharge={may.data}
      busy={busy || verify.checking}
      error={error ?? verify.error}
      onBack={() => back()}
      onSave={(terms, wholeRun) =>
        void save(() => paymentsData().setPrice(event.id, terms, wholeRun))
      }
      onFree={(wholeRun) => void save(() => paymentsData().clearPrice(event.id, wholeRun))}
    />
  );
}
