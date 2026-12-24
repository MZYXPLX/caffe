// What the screens of paid events say (D127, docs/contracts/paid-events.md). The rule for every line
// here: Commotion holds no money, so a payment or a refund is only ever what the organisers or the
// person said.
import type {
  EventButtonState,
  HostPayment,
  MyPayment,
  NotReceivedReason,
  PayMethod,
  PaymentProblem,
  Refund,
  RefundRule,
  TermsProblem,
} from '../../data';
import { failedText } from '../../lib/connection';
import { clock, daysBetween } from '../../lib/dates';
import { WORDS_REFUSED } from '../../lib/pageRefusal';
import { shortDay } from '../organiser/copy';
import { ENOUGH_FOR_TODAY } from '../../lib/dayLimit';

/** "Rs 650", "Rs 1,500". */
export const rupees = (rs: number): string => `Rs ${String(rs).replace(/\B(?=(\d{3})+$)/g, ',')}`;

export const RULE: Record<RefundRule, string> = {
  none: 'No refund if you cancel.',
  until_48h: 'Full refund if you cancel at least 48 hours before the start.',
  until_24h: 'Full refund if you cancel at least 24 hours before the start.',
  until_start: 'Full refund if you cancel before the start.',
};
/** The same on the organiser's form. */
export const RULE_CHOICE: Record<RefundRule, string> = {
  none: 'No refund when somebody cancels',
  until_48h: 'Full refund up to 48 hours before the start',
  until_24h: 'Full refund up to 24 hours before the start',
  until_start: 'Full refund until the start',
};
export const METHOD: Record<PayMethod, string> = {
  jazzcash: 'JazzCash',
  easypaisa: 'Easypaisa',
  bank: 'Bank transfer',
};
export const REASON: Record<NotReceivedReason, string> = {
  nothing_arrived: 'Nothing arrived',
  wrong_amount: 'The amount is wrong',
  cannot_read: 'The picture cannot be read',
  other_account: 'It went to another account',
  other: 'Something else',
};
export const PROBLEM: Record<PaymentProblem, string> = {
  paid_not_received: 'I paid, and they say it did not arrive',
  no_refund: 'My refund did not come',
  wrong_details: 'Something is wrong with the payment details',
  false_proof: 'The picture is not a real payment',
  other: 'Something else',
};

export const WHO_HOLDS = 'You pay the organisers yourself. Commotion never holds the money.';

/** "until 9 pm" today, "until tomorrow, 9 pm", "until Sat 31 Oct, 9 pm". */
export function untilText(at: string, now: number): string {
  const day = daysBetween(new Date(now), new Date(at));
  const time = clock(new Date(at));
  if (day === 0) return `until ${time}`;
  return `until ${day === 1 ? 'tomorrow' : shortDay(at)}, ${time}`;
}

const SHORT_HOLD_FROM = 30 * 60_000;

/** On the event page, before anything is tapped: how long a place is held for. */
export function holdText(
  button: EventButtonState['kind'] | undefined,
  startsAt: string,
  now: number,
): string | null {
  switch (button) {
    case 'going':
      return now >= Date.parse(startsAt) - SHORT_HOLD_FROM
        ? 'Tap Going and a place is held for 10 minutes while you pay.'
        : 'Tap Going and a place is held for up to 24 hours while you pay.';
    case 'walkIn':
      return 'Tap Walk in and a place is held for 10 minutes while you pay.';
    case 'joinWaitlist':
    case 'onWaitlist':
      return 'When a place comes free for you, it is held for up to 12 hours while you pay.';
    case 'request':
    case 'requestSent':
      return 'You pay after the organisers approve you. Your place is held for up to 24 hours.';
    default:
      return null;
  }
}

type Words = { title: string; words: string };

/** Where the person's payment stands, and what is next. */
export function paymentWords(p: MyPayment): Words {
  if (p.ended === null) {
    switch (p.state) {
      case 'sent':
        return p.place === 'going'
          ? {
              title: 'You have a place',
              words: 'The organisers have not said yet if your payment arrived.',
            }
          : {
              title: 'The organisers are looking',
              words: 'Your place stays held until they say if your payment arrived.',
            };
      case 'again':
        return {
          title: 'The organisers say it did not arrive',
          words:
            'Look at your payment again. You can send one more screenshot before the time runs out, and your place stays held until then.',
        };
      case 'received':
        return { title: 'The organisers say it arrived', words: 'You are going.' };
      case 'not_received':
        return {
          title: 'The organisers say it did not arrive',
          words:
            'The event has started, so your place did not change. Sort it out with them there.',
        };
      default:
        return p.taking
          ? {
              title: 'Your place is held',
              words:
                'Pay the organisers, then send a screenshot of the payment before the time runs out.',
            }
          : {
              title: 'Your place is held',
              words:
                'The organisers cannot take payments right now, so do not pay yet. Your time does not run out meanwhile. When it opens again you have 24 hours.',
            };
    }
  }
  switch (p.ended) {
    case 'lapsed':
      return {
        title: 'Your time ran out',
        words: `No ${p.state === 'not_received' ? 'second ' : ''}screenshot came in time, so the place went back. If there is room, you can take one again.`,
      };
    case 'not_received':
      return p.state === 'received'
        ? {
            title: 'The organisers say it arrived after all',
            words: 'Your place had already gone back.',
          }
        : {
            title: 'The organisers say it did not arrive',
            words: 'Your place went back. If you did pay, tell our team below.',
          };
    case 'cancelled':
      return { title: 'You gave your place back', words: 'You are not going to this event.' };
    case 'event_cancelled':
      return {
        title: 'The event was cancelled',
        words: p.refund ? 'It is not happening.' : 'You had not sent a payment.',
      };
    case 'walked_in':
      return {
        title: 'You were scanned in at the café',
        words: 'You had not sent a screenshot. Pay the organisers there.',
      };
    case 'free':
      return { title: 'This event is free now', words: 'You do not have to pay.' };
    case 'removed':
      return { title: 'Your place is gone', words: 'You can no longer come to this event.' };
  }
}

const OWED_WHY: Record<NonNullable<Refund['why']>, string> = {
  rule: 'You cancelled in time under the rule you accepted.',
  event_cancelled: 'The event was cancelled.',
  event_changed: 'The time or café changed after you took your place.',
  no_place: 'Your payment arrived, and there was no place left.',
};

/** What is said of a refund, to the person. */
export function refundWords(refund: Refund, rs: number): Words {
  switch (refund.state) {
    case 'owed':
      return {
        title: 'The organisers owe you a refund',
        words: `${refund.why ? `${OWED_WHY[refund.why]} ` : ''}They send ${rupees(rs)} back to you themselves.`,
      };
    case 'not_owed':
      return {
        title: 'No refund under the rule you accepted',
        words: 'The organisers can still decide to send you something back.',
      };
    case 'marked':
      return {
        title: 'The organisers say you were refunded',
        words: 'Look in your own account, then say if it arrived.',
      };
    case 'confirmed':
      return { title: 'You said the refund arrived', words: 'Nothing else is needed from you.' };
    case 'reported':
      return {
        title: 'You told us the refund did not come',
        words: 'Our team looks at it. You can still say here that it arrived.',
      };
  }
}

const RULE_HOURS: Record<Exclude<RefundRule, 'none'>, number> = {
  until_48h: 48,
  until_24h: 24,
  until_start: 0,
};

/** Before a place is given back: what it means for the money. */
export function cancelWords(p: MyPayment, now: number): Words {
  if (p.proof === null) {
    return {
      title: 'Give the place back?',
      words:
        'Somebody else can take it. If you already paid, do not give it back: send the screenshot first.',
    };
  }
  const title = 'Cancel and lose your place?';
  if (p.state === 'again' || p.state === 'not_received') {
    return {
      title,
      words: 'The organisers say your payment did not arrive, so no refund is written down.',
    };
  }
  if (p.changed) {
    return {
      title,
      words: `The time or café changed, so the organisers owe you all ${rupees(p.rs)} if you cancel.`,
    };
  }
  const start = p.event.startsAt === null ? null : Date.parse(p.event.startsAt);
  const inTime =
    p.refundRule !== 'none' &&
    start !== null &&
    now <= start - RULE_HOURS[p.refundRule] * 3_600_000;
  return {
    title,
    words: `The rule you accepted: ${RULE[p.refundRule]} ${
      inTime
        ? `You are in time, so the organisers owe you ${rupees(p.rs)}.`
        : 'If you cancel now, no refund is owed.'
    }`,
  };
}

// ---------------------------------------------------------------------------------------------
// The organisers

/** Without a name once the account is deleted. */
export const payer = (p: Pick<HostPayment, 'person'>): string =>
  p.person?.name ?? 'A deleted account';

/** Where a payment stands, on the organisers' list. */
export function hostStateText(p: HostPayment, now: number): string {
  const until = p.until ? ` ${untilText(p.until, now)}` : '';
  switch (p.ended) {
    case 'cancelled':
      return 'Cancelled';
    case 'event_cancelled':
      return 'The event was cancelled';
    case 'removed':
      return 'Can no longer come';
    case 'not_received':
      return p.state === 'received'
        ? 'You said it arrived, after the place was gone'
        : 'You said it did not arrive. The place went back';
    case 'lapsed':
      return 'You said it did not arrive, and no second picture came';
    case 'walked_in':
      return 'Scanned in, pays you there';
    case 'free':
      return 'The event became free';
    case null:
      break;
  }
  switch (p.state) {
    case 'holding':
      return p.until ? `Place held${until}` : 'Place held';
    case 'sent':
      return p.place === 'going' ? 'Has a place already. Say if it arrived' : 'Say if it arrived';
    case 'again':
      return `You said it did not arrive. One more picture${until}`;
    case 'received':
      return p.checkedIn ? 'You said it arrived. Scanned in' : 'You said it arrived';
    default:
      return 'You said it did not arrive';
  }
}

/** What is said of a refund, to the organisers. */
export function hostRefundText(refund: Refund, rs: number): string {
  switch (refund.state) {
    case 'owed':
      return `You owe a refund of ${rupees(rs)}`;
    case 'not_owed':
      return 'No refund under your rule';
    case 'marked':
      return 'You said you refunded it';
    case 'confirmed':
      return 'They said the refund arrived';
    case 'reported':
      return 'They told us the refund did not come';
  }
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "2 payments to look at · 1 refund to make", or null when nothing waits. */
export function waitingText(waiting: number, refundsOwed: number): string | null {
  const parts = [
    waiting > 0 ? count(waiting, 'payment to look at', 'payments to look at') : null,
    refundsOwed > 0 ? count(refundsOwed, 'refund to make', 'refunds to make') : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export const TERMS_PROBLEM: Record<TermsProblem, string> = {
  price: 'A whole number from Rs 100 to Rs 25,000.',
  refund_text: 'Up to 200 characters.',
  account_name: 'The name on the account, 2 to 60 letters.',
  account_number: 'This number does not look right.',
  bank: 'The name of the bank, 2 to 40 letters.',
};

/** Why something about a payment or a price was refused. */
export function paymentRefusal(reason: string): string {
  switch (reason) {
    case 'price':
    case 'refund_text':
    case 'account_name':
    case 'account_number':
    case 'bank':
      return TERMS_PROBLEM[reason];
    case 'refund_rule':
      return 'Pick what happens when somebody cancels.';
    case 'method':
      return 'Pick how people pay you.';
    case 'not_approved':
      return 'Our team has not switched on prices for you yet. Ask us first.';
    case 'too_late':
      return 'People are already going and it starts within 24 hours, so it stays free.';
    case 'no_hold':
      return 'The time to send a picture is over.';
    case 'no_proof':
      return 'No picture has been sent for this place.';
    case 'received':
      return 'An organiser already said it arrived. That cannot be changed.';
    case 'same':
      return 'An organiser already said that it did not arrive.';
    case 'no_refund':
      return 'There is no refund to say this about.';
    case 'reason':
      return 'Pick a reason.';
    case 'note':
      return 'Write a short note, up to 200 characters.';
    case 'words':
      return WORDS_REFUSED;
    case 'problem':
      return 'Pick what is wrong.';
    case 'too_big':
      return 'This picture is too big. Take a new screenshot and send that.';
    case 'not_a_picture':
      return 'This picture could not be read. Choose another one.';
    case 'started':
      return 'This event has started.';
    case 'not_open':
      return 'This event is not open any more.';
    case 'not_found':
      return 'This is not here any more.';
    case 'not_organiser':
      return 'Only the organisers can do this.';
    case 'verify':
      return 'Verify it is you first.';
    case 'signed_out':
      return 'You are signed out. Sign in and try again.';
    case 'day':
      return ENOUGH_FOR_TODAY;
    default:
      return failedText('That did not work. Check your connection and try again.');
  }
}
