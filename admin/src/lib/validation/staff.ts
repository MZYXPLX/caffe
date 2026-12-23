// Café staff form rules (D44). They match the checks on public.cafe_staff and set_staff_pin.

import { failed, requiredText, text, type FieldErrors, type FormSource, type Parsed } from './form';

export const STAFF_ROLES = ['barista', 'owner'] as const;
export type StaffRoleValue = (typeof STAFF_ROLES)[number];

export const STAFF_ROLE_LABELS: Record<StaffRoleValue, string> = {
  barista: 'Barista',
  owner: 'Owner',
};

export const DISPLAY_NAME_MAX = 40;

/** What the server calls somebody at the counter who deleted their account. */
export const FORMER_STAFF = 'Former staff';

export type StaffInput = {
  display_name: string;
  role: StaffRoleValue;
};

function isRole(value: string): value is StaffRoleValue {
  return (STAFF_ROLES as readonly string[]).includes(value);
}

/**
 * A barista needs only a name. The form asks for the role of somebody with their own account alone:
 * an owner has one, and gets it with a one-time link.
 */
export function parseStaffForm(form: FormSource, hasAccount = false): Parsed<StaffInput> {
  const errors: FieldErrors = {};

  const displayName = text(form, 'display_name');
  const nameError = requiredText(
    displayName,
    'the name shown on the counter phone',
    DISPLAY_NAME_MAX,
  );
  if (nameError) errors.display_name = nameError;

  const role = hasAccount ? text(form, 'role') : 'barista';
  if (!isRole(role)) errors.role = 'Choose owner or barista.';

  if (failed(errors) || !isRole(role)) return { ok: false, errors };
  return { ok: true, data: { display_name: displayName, role } };
}

/** A staff PIN: exactly 4 digits. Returns the PIN or an error. */
export function parsePin(form: FormSource): Parsed<string> {
  const pin = text(form, 'pin');
  if (!/^\d{4}$/.test(pin)) return { ok: false, errors: { pin: 'A PIN is exactly 4 digits.' } };
  return { ok: true, data: pin };
}
