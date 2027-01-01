// The price of an event and the person's own payment at it, as every event answer of the server has them
// (docs/contracts/paid-events.md). Never where to pay: that is only in ./payments.
import { timeNow } from '../../lib/serverClock';
import type { EventPayment, EventPrice, HoldTime, PaymentState } from '../types/payments';

export type PriceJson = {
  rs: number;
  refund_rule: EventPrice['refundRule'];
  refund_text: string;
  taking: boolean;
};
/** `now` is the server's clock: the phone counts down the difference, whatever its own clock says. */
type TimeJson = { until?: string | null; now?: string | null };
export type EventPaymentJson = TimeJson & {
  id: string;
  state: PaymentState;
  place: EventPayment['place'];
  rs: number;
};

export function holdTimeOf({ until, now }: TimeJson): HoldTime {
  if (!until) return { until: null, deadline: null };
  const left = Date.parse(until) - (now ? Date.parse(now) : timeNow());
  // To the second, so that a read with nothing new in it draws nothing again.
  return { until, deadline: Math.round((timeNow() + left) / 1000) * 1000 };
}

export const priceOf = (price: PriceJson | null | undefined): EventPrice | null =>
  price
    ? {
        rs: price.rs,
        refundRule: price.refund_rule,
        refundText: price.refund_text,
        taking: price.taking,
      }
    : null;

export const eventPaymentOf = (
  payment: EventPaymentJson | null | undefined,
): EventPayment | null =>
  payment
    ? {
        id: payment.id,
        state: payment.state,
        place: payment.place,
        rs: payment.rs,
        ...holdTimeOf(payment),
      }
    : null;
