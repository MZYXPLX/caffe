'use client';

import { useActionState } from 'react';

import { FormMessage, SubmitButton, TextAreaField } from '@/components/form';
import { NOTE_MAX } from '@/lib/flags';
import { initialFormState, type FormState } from '@/lib/validation/form';

export function FlagForm({
  action,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <TextAreaField
        label="Note"
        name="note"
        rows={2}
        defaultValue={state.values?.note}
        error={state.errors?.note}
        maxLength={NOTE_MAX}
        hint={`Optional, and kept with the flag. Only the team reads it. Up to ${NOTE_MAX} characters.`}
      />
      <div className="form-actions">
        <SubmitButton name="answer" value="actioned" compact>
          Mark as dealt with
        </SubmitButton>
        <SubmitButton name="answer" value="dismissed" variant="secondary" compact>
          Dismiss
        </SubmitButton>
      </div>
    </form>
  );
}
