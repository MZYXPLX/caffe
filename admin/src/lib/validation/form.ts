// Shared pieces for reading and checking submitted forms. Pure: no Next or Supabase imports, so
// the rules can be unit tested.

export type FieldErrors = Record<string, string>;

export type Parsed<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

/** What a form's server action returns to the form. */
export type FormState = {
  /** Bumped on every failed submit, so the form remounts with the values it sent. */
  attempt: number;
  errors?: FieldErrors;
  /** An error for the whole form, such as a database refusal. */
  message?: string;
  /** A confirmation, such as "PIN saved". */
  notice?: string;
  /** The submitted values, to fill the form again after an error. */
  values?: Record<string, string>;
};

export const initialFormState: FormState = { attempt: 0 };

export type FormSource = Pick<FormData, 'get' | 'forEach'>;

/** A text field, trimmed. Missing fields and files read as ''. */
export function text(form: FormSource, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

/** Every text field, as sent, for filling the form again. */
export function formValues(form: FormSource): Record<string, string> {
  const values: Record<string, string> = {};
  form.forEach((value, key) => {
    if (typeof value === 'string' && !key.startsWith('$')) values[key] = value;
  });
  return values;
}

/** A whole number written with digits only, or null. */
export function wholeNumber(raw: string): number | null {
  return /^\d{1,6}$/.test(raw) ? Number(raw) : null;
}

/** A decimal number such as 31.5117 or -0.5, or null. */
export function decimal(raw: string): number | null {
  if (!/^-?\d{1,3}(\.\d{1,12})?$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** Checks a required name-like field. Returns an error or undefined. */
export function requiredText(value: string, what: string, max: number): string | undefined {
  if (value.length === 0) return `Enter ${what}.`;
  if (value.length > max) return `Keep ${what} to ${max} characters or fewer.`;
  return undefined;
}

export function failed(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}
