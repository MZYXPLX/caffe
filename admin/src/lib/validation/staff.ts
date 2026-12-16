// Café staff form rules (D44). They match the checks on public.cafe_staff and set_staff_pin.

import { normalisePkMobile, pkMobileError } from '../phone';
import { failed, requiredText, text, type FieldErrors, type FormSource, type Parsed } from './form';

export const STAFF_ROLES = ['barista', 'owner'] as const;
export type StaffRoleValue = (typeof STAFF_ROLES)[number];

export const STAFF_ROLE_LABELS: Record<StaffRoleValue, string> = {
  barista: 'Barista',
  owner: 'Owner',
};

export const DISPLAY_NAME_MAX = 40;

export type StaffInput = {
  display_name: string;
  role: StaffRoleValue;
  /** E.164 +92 mobile of the person's own Commotion account, or null for a PIN-only barista. */
  phone: string | null;
};

function isRole(value: string): value is StaffRoleValue {
  return (STAFF_ROLES as readonly string[]).includes(value);
}

export function parseStaffForm(form: FormSource): Parsed<StaffInput> {
  const errors: FieldErrors = {};

  const displayName = text(form, 'display_name');
  const nameError = requiredText(
    displayName,
    'the name shown on the counter phone',
    DISPLAY_NAME_MAX,
  );
  if (nameError) errors.display_name = nameError;

  const role = text(form, 'role');
  if (!isRole(role)) errors.role = 'Choose owner or barista.';

  const rawPhone = text(form, 'phone');
  let phone: string | null = null;
  if (rawPhone !== '') {
    phone = normalisePkMobile(rawPhone);
    if (!phone) errors.phone = pkMobileError(rawPhone) ?? 'Type 10 digits starting with 3.';
  } else if (role === 'owner') {
    errors.phone = 'An owner needs their own Commotion account. Enter their +92 number.';
  }

  if (failed(errors) || !isRole(role)) return { ok: false, errors };
  return { ok: true, data: { display_name: displayName, role, phone } };
}

/** A staff PIN: exactly 4 digits. Returns the PIN or an error. */
export function parsePin(form: FormSource): Parsed<string> {
  const pin = text(form, 'pin');
  if (!/^\d{4}$/.test(pin)) return { ok: false, errors: { pin: 'A PIN is exactly 4 digits.' } };
  return { ok: true, data: pin };
}
