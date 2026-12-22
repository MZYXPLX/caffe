'use client';

import { useActionState } from 'react';

import { SubmitButton } from '@/components/form';
import { initialFormState, type FormState } from '@/lib/validation/form';

/** A one-button action on a row, such as Remove or Add back, with an optional confirm step. */
export function RowAction({
  action,
  label,
  confirm,
  variant = 'secondary',
}: {
  action: () => Promise<FormState>;
  label: string;
  confirm?: string;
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
