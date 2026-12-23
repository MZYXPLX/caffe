'use client';

import { useActionState } from 'react';

import { FormMessage, SubmitButton, TextAreaField } from '@/components/form';
import { initialFormState, type FormState } from '@/lib/validation/form';
import { NOTE_MAX } from '@/lib/verification';

/** One decision with its note, closed until it is needed. */
export function NoteForm({
  action,
  label,
  confirm,
  variant = 'secondary',
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  label: string;
  confirm: string;
  variant?: 'secondary' | 'danger';
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <details>
      <summary>{label}</summary>
      <form key={state.attempt} action={formAction} className="stack" noValidate>
        <FormMessage state={state} />
        <TextAreaField
          label="Why"
          name="note"
          rows={2}
          defaultValue={state.values?.note}
          error={state.errors?.note}
          maxLength={NOTE_MAX}
          hint={`Only the team reads this. Up to ${NOTE_MAX} characters.`}
        />
        <div className="form-actions">
          <SubmitButton variant={variant} compact confirm={confirm} pendingLabel="One moment">
            {label}
          </SubmitButton>
        </div>
      </form>
    </details>
  );
}
