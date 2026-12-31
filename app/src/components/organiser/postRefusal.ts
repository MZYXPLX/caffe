// Why an event was not posted (13.5), in the form's words. Apart from copy.ts, which the payments use.
import { ENOUGH_FOR_TODAY } from '../../lib/dayLimit';
import { paymentRefusal } from '../payments/copy';
import { refusalText } from './copy';

/** The reasons that are about the price and where people pay, which go out with the event. */
const PRICE_REFUSED = [
  'price',
  'refund_rule',
  'refund_text',
  'method',
  'account_name',
  'account_number',
  'bank',
  'not_approved',
];

/** Why an event was not posted. Nothing went out, and the form keeps everything. */
export function postRefusal(reason: string, cafe: string): string {
  if (reason === 'day') return ENOUGH_FOR_TODAY;
  return PRICE_REFUSED.includes(reason)
    ? `The price was refused, so nothing was posted. ${paymentRefusal(reason)}`
    : refusalText(reason, { cafe });
}
