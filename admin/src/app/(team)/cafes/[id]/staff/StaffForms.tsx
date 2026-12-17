'use client';

import Link from 'next/link';
import { useActionState, useId } from 'react';

import { Field, FormMessage, SelectField, SubmitButton } from '@/components/form';
import { initialFormState, type FormState } from '@/lib/validation/form';
import { DISPLAY_NAME_MAX, STAFF_ROLES, STAFF_ROLE_LABELS } from '@/lib/validation/staff';

type FormAction = (prev: FormState, form: FormData) => Promise<FormState>;

type StaffFormProps = {
  action: FormAction;
  initial?: Record<string, string>;
  submitLabel: string;
  cancelHref?: string;
};

/** Add or edit a staff member: counter name, role and an optional link to their own account. */
export function StaffForm({ action, initial = {}, submitLabel, cancelHref }: StaffFormProps) {
  const [state, formAction] = useActionState(action, initialFormState);
  const values = state.values ?? initial;
  const errors = state.errors ?? {};

  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <div className="grid-2">
        <Field
          label="Name on the counter phone"
          name="display_name"
          defaultValue={values.display_name}
          error={errors.display_name}
          maxLength={DISPLAY_NAME_MAX}
          hint="Unique at this café, for example Bilal A."
        />
        <SelectField
          label="Role"
          name="role"
          options={STAFF_ROLES.map((role) => ({ value: role, label: STAFF_ROLE_LABELS[role] }))}
          defaultValue={values.role ?? 'barista'}
          error={errors.role}
        />
      </div>
      <Field
        label="Their Commotion account (mobile number)"
        name="phone"
        prefix="+92"
        inputMode="tel"
        autoComplete="off"
        placeholder="300 1234567"
        defaultValue={values.phone}
        error={errors.phone}
        hint="Needed for owners. Optional for baristas, who can use the counter phone with a PIN alone. They must have signed in to the Commotion app once."
      />
      <div className="form-actions">
        <SubmitButton>{submitLabel}</SubmitButton>
        {cancelHref ? (
          <Link href={cancelHref} className="button secondary">
            Cancel
          </Link>
        ) : null}
      </div>
    </form>
  );
}

/** Set or replace one staff member's 4-digit PIN. */
export function PinForm({
  action,
  name,
  hasPin,
}: {
  action: FormAction;
  name: string;
  hasPin: boolean;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  const id = useId();
  const error = state.errors?.pin ?? state.message;
  return (
    <form key={state.attempt} action={formAction} className="pin-form" noValidate>
      <label htmlFor={id} className="sr-only">
        New PIN for {name}
      </label>
      <div>
        <input
          id={id}
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          placeholder="4 digits"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {error ? (
          <p className="error" id={`${id}-error`}>
            {error}
          </p>
        ) : state.notice ? (
          <p className="hint" role="status">
            {state.notice}
          </p>
        ) : null}
      </div>
      <SubmitButton variant="secondary" compact>
        {hasPin ? 'Reset PIN' : 'Set PIN'}
      </SubmitButton>
    </form>
  );
}

/** A one-button action on a staff row, such as Remove or Add back, with a confirm step. */
export function RowAction({
  action,
  label,
  confirm,
  variant = 'secondary',
}: {
  action: () => Promise<FormState>;
  label: string;
  confirm: string;
  variant?: 'secondary' | 'danger';
}) {
  const [state, formAction] = useActionState(() => action(), initialFormState);
  return (
    <form action={formAction}>
      <SubmitButton variant={variant} compact confirm={confirm} pendingLabel="One moment">
        {label}
      </SubmitButton>
      {state.message ? (
        <p className="error" role="alert">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
