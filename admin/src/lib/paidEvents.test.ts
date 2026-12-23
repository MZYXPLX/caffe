import { describe, expect, it } from 'vitest';

import {
  answerLabel,
  decidedLabel,
  methodLabel,
  refundLabel,
  rupees,
  shareLabel,
  stateLabel,
} from './paidEvents';

describe('paid events', () => {
  it('says what each side said, never that a payment is certain', () => {
    expect(stateLabel('received')).toBe('The host says it arrived');
    expect(refundLabel('marked')).toBe('The host says it was refunded');
    // A state this page does not know yet is shown as it is.
    expect(stateLabel('new_state')).toBe('new_state');
  });

  it('writes an answer with its reason and note', () => {
    expect(answerLabel({ received: true, reason: null, note: '' })).toBe('Received');
    expect(answerLabel({ reason: 'nothing_arrived', note: 'Looked twice' })).toBe(
      'Nothing arrived. Looked twice',
    );
  });

  it('writes amounts, methods and how often a host says no', () => {
    expect(rupees(25000)).toBe('Rs 25,000');
    expect(methodLabel({ method: 'jazzcash', bank: null })).toBe('JazzCash');
    expect(methodLabel({ method: 'bank', bank: 'Example Bank' })).toBe('Bank, Example Bank');
    expect(shareLabel(0, 0)).toBe('No answers yet');
    expect(shareLabel(3, 20)).toBe('3 of 20 answers were not received');
  });

  it('says who has the switch on', () => {
    expect(decidedLabel({ since: null, by: null, allowed: false })).toBe('Never allowed');
    expect(
      decidedLabel({ since: '2026-12-31T09:00:00Z', by: 'Example Admin', allowed: true }),
    ).toBe('Allowed 31 Dec 2026, 2:00 pm by Example Admin');
  });
});
