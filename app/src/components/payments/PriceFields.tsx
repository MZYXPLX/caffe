// The price of an event, what happens when somebody cancels, and where people pay (D127): the same
// fields when it is proposed and when it is changed.
import { useState } from 'react';
import { View } from 'react-native';

import {
  ACCOUNT_NAME_MAX,
  BANK_MAX,
  PAY_METHODS,
  REFUND_RULES,
  REFUND_TEXT_MAX,
  termsProblem,
  tidyNumber,
  type PayMethod,
  type PriceTerms,
  type RefundRule,
  type TermsProblem,
} from '../../data';
import { Field, Input, Segments } from '../organiser/parts';
import { Text } from '../ui';
import { METHOD, RULE_CHOICE, TERMS_PROBLEM } from './copy';
import { Choices, styles } from './parts';

export type PriceDraft = {
  rs: string;
  refundRule: RefundRule;
  refundText: string;
  method: PayMethod;
  bank: string;
  name: string;
  number: string;
};

export const draftOf = (terms: PriceTerms | null): PriceDraft => ({
  rs: terms ? String(terms.rs) : '',
  refundRule: terms?.refundRule ?? 'until_24h',
  refundText: terms?.refundText ?? '',
  method: terms?.details.method ?? 'jazzcash',
  bank: terms?.details.bank ?? '',
  name: terms?.details.name ?? '',
  number: terms?.details.number ?? '',
});

export const termsOf = (draft: PriceDraft): PriceTerms => ({
  rs: /^\d+$/.test(draft.rs.replace(/[\s,]/g, '')) ? Number(draft.rs.replace(/[\s,]/g, '')) : NaN,
  refundRule: draft.refundRule,
  refundText: draft.refundText.trim(),
  details: {
    method: draft.method,
    bank: draft.method === 'bank' ? draft.bank.trim() : null,
    name: draft.name.trim(),
    number: tidyNumber(draft.number, draft.method),
  },
});

export const draftProblem = (draft: PriceDraft): TermsProblem | null =>
  termsProblem(termsOf(draft));

export function PriceFields({
  draft,
  onChange,
  problem,
}: {
  draft: PriceDraft;
  onChange: (draft: PriceDraft) => void;
  /** Shown once it was sent, or once its own field was left. */
  problem: TermsProblem | null;
}) {
  const set = <K extends keyof PriceDraft>(key: K, value: PriceDraft[K]) =>
    onChange({ ...draft, [key]: value });
  const wrong = (field: TermsProblem) => (problem === field ? TERMS_PROBLEM[field] : null);
  const bank = draft.method === 'bank';
  return (
    <View style={{ gap: styles.card.gap * 2 }} testID="price-fields">
      <Field
        label="Price for one place, in rupees"
        help="From Rs 100 to Rs 25,000."
        error={wrong('price')}
      >
        <Input
          value={draft.rs}
          onChange={(rs) => set('rs', rs)}
          label="Price for one place, in rupees"
          keyboard="number-pad"
          max={7}
          tabular
          invalid={problem === 'price'}
          testID="price-rs"
        />
      </Field>
      <View>
        <Text variant="small" weight="semibold">
          When somebody cancels
        </Text>
        <Choices
          label="When somebody cancels"
          options={REFUND_RULES.map((value) => ({ value, label: RULE_CHOICE[value] }))}
          value={draft.refundRule}
          onChange={(rule) => set('refundRule', rule)}
          testID="refund-rule"
        />
        <Text variant="label" color="textMuted">
          If you cancel the event, you refund everybody.
        </Text>
      </View>
      <Field
        label="More about refunds (optional)"
        right={`${draft.refundText.length} of ${REFUND_TEXT_MAX}`}
        error={wrong('refund_text')}
      >
        <Input
          value={draft.refundText}
          onChange={(text) => set('refundText', text)}
          label="More about refunds, optional"
          max={REFUND_TEXT_MAX}
          lines={2}
          testID="refund-text"
        />
      </Field>
      <Segments
        label="How people pay you"
        value={draft.method}
        onChange={(method) => set('method', method)}
        options={PAY_METHODS.map((value) => ({
          value,
          label: value === 'bank' ? 'Bank' : METHOD[value],
        }))}
        testID="pay-method"
      />
      {bank ? (
        <Field label="Bank" error={wrong('bank')}>
          <Input
            value={draft.bank}
            onChange={(name) => set('bank', name)}
            label="Bank"
            max={BANK_MAX}
            invalid={problem === 'bank'}
            testID="pay-bank"
          />
        </Field>
      ) : null}
      <Field label="Name on the account" error={wrong('account_name')}>
        <Input
          value={draft.name}
          onChange={(name) => set('name', name)}
          label="Name on the account"
          max={ACCOUNT_NAME_MAX}
          invalid={problem === 'account_name'}
          testID="pay-name"
        />
      </Field>
      <Field
        label={bank ? 'Account number or IBAN' : `${METHOD[draft.method]} number`}
        help={
          bank
            ? '8 to 34 letters and numbers.'
            : 'A mobile number of 11 digits that starts with 03.'
        }
        error={wrong('account_number')}
      >
        <Input
          value={draft.number}
          onChange={(number) => set('number', number)}
          label={bank ? 'Account number or IBAN' : `${METHOD[draft.method]} number`}
          keyboard={bank ? undefined : 'number-pad'}
          max={45}
          tabular
          invalid={problem === 'account_number'}
          testID="pay-number"
        />
      </Field>
      <Text variant="label" color="textMuted">
        Only people who take a place see your account. They pay you directly, and Commotion never
        holds the money.
      </Text>
    </View>
  );
}

/** The draft with what is wrong in it, shown from the first try to send it. */
export function usePriceDraft(terms: PriceTerms | null) {
  const [draft, setDraft] = useState(() => draftOf(terms));
  const [tried, setTried] = useState(false);
  const problem = draftProblem(draft);
  return {
    draft,
    setDraft,
    problem: tried ? problem : null,
    /** The terms to send, or null with the first wrong field marked. */
    ready: (): PriceTerms | null => {
      setTried(true);
      return problem ? null : termsOf(draft);
    },
  };
}
