// The limits of a price and of where people pay, as `set_event_price` has them. The server decides; the
// form says the same before it is sent.
import {
  ACCOUNT_NAME_MAX,
  BANK_MAX,
  PRICE_MAX,
  PRICE_MIN,
  REFUND_TEXT_MAX,
  type PriceTerms,
} from './types/payments';

export type TermsProblem = 'price' | 'refund_text' | 'account_name' | 'account_number' | 'bank';

/** What is wrong with these terms, in the server's word for it, or null. */
export function termsProblem(terms: PriceTerms): TermsProblem | null {
  const { method, bank, name, number } = terms.details;
  if (!Number.isInteger(terms.rs) || terms.rs < PRICE_MIN || terms.rs > PRICE_MAX) return 'price';
  if (terms.refundText.length > REFUND_TEXT_MAX) return 'refund_text';
  if (method === 'bank' && (!bank || bank.length < 2 || bank.length > BANK_MAX)) return 'bank';
  if (name.length < 2 || name.length > ACCOUNT_NAME_MAX) return 'account_name';
  const right = method === 'bank' ? /^[0-9A-Za-z]{8,34}$/ : /^03\d{9}$/;
  return right.test(number) ? null : 'account_number';
}

/** Without spaces and dashes, and a mobile number the way it is dialled here: 0300 1234567. */
export function tidyNumber(typed: string, method: PriceTerms['details']['method']): string {
  const plain = typed.replace(/[\s-]/g, '');
  return method === 'bank' ? plain.toUpperCase() : plain.replace(/^(\+|00)?92(?=3)/, '0');
}
