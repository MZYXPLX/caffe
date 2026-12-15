// Pakistani mobile numbers. The app shows a fixed +92 and takes the 10 digits after it, but people
// also paste 03001234567, +92 300 1234567 or 0092 300 1234567. Everything is stored and sent as
// E.164, +923001234567, which is the rule on users.phone.

const NATIONAL_DIGITS = 10;

/** The digits after +92, from whatever was typed or pasted. A leading 0 is kept. */
export function pkNationalDigits(raw: string): string {
  const trimmed = raw.trim();
  let digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) {
    digits = digits.startsWith('92') ? digits.slice(2) : digits;
  } else if (digits.startsWith('0092')) {
    digits = digits.slice(4);
  } else if (digits.length === NATIONAL_DIGITS + 2 && digits.startsWith('92')) {
    digits = digits.slice(2);
  }
  return digits;
}

/** E.164 (+923001234567) for a valid mobile, otherwise null. */
export function normalisePkMobile(raw: string): string | null {
  let digits = pkNationalDigits(raw);
  if (digits.length === NATIONAL_DIGITS + 1 && digits.startsWith('03')) digits = digits.slice(1);
  return /^3\d{9}$/.test(digits) ? `+92${digits}` : null;
}

/** The error to show for a submitted number, or undefined when it is a valid +92 mobile. */
export function pkMobileError(raw: string): string | undefined {
  if (normalisePkMobile(raw)) return undefined;
  if (pkNationalDigits(raw).startsWith('0')) {
    return 'Leave out the first 0. Type 10 digits starting with 3.';
  }
  return 'Type 10 digits starting with 3.';
}

/** What the field shows while typing: digits only, spaced as on the canvas, 300 1234567. */
export function formatPkMobile(raw: string): string {
  const digits = pkNationalDigits(raw).slice(0, NATIONAL_DIGITS + 1);
  const head = digits.startsWith('0') ? 4 : 3;
  return digits.length > head ? `${digits.slice(0, head)} ${digits.slice(head)}` : digits;
}

/** +923001234567 shown as +92 300 ••• 4567, where the number is not the reader's own. */
export function maskE164(e164: string): string | null {
  const match = /^\+92(3\d{2})\d{3}(\d{4})$/.exec(e164);
  return match ? `+92 ${match[1]} ••• ${match[2]}` : null;
}

/** +923001234567 shown as +92 300 1234567. Anything else is returned as it came. */
export function formatE164(e164: string): string {
  const match = /^\+92(3\d{2})(\d{7})$/.exec(e164);
  return match ? `+92 ${match[1]} ${match[2]}` : e164;
}
