'use client';

import { useActionState } from 'react';

import { FormMessage, SelectField, SubmitButton, TextAreaField } from '@/components/form';
import { DECLINE_CONFIRM, REASON_MAX } from '@/lib/communityRequests';
import { initialFormState, type FormState } from '@/lib/validation/form';

export function DeclineForm({
  action,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <TextAreaField
        label="Reason"
        name="reason"
        rows={3}
        defaultValue={state.values?.reason}
        error={state.errors?.reason}
        maxLength={REASON_MAX}
        hint={`The sender reads this as you write it. Up to ${REASON_MAX} characters.`}
      />
      <SelectField
        label="Can they send again?"
        name="again"
        options={[
          { value: 'yes', label: 'Yes, once something has changed' },
          { value: 'no', label: 'No, it broke the rules' },
        ]}
        placeholder="Choose one"
        defaultValue={state.values?.again}
        error={state.errors?.again}
      />
      <div className="form-actions">
        <SubmitButton variant="danger" confirm={DECLINE_CONFIRM}>
          Decline
        </SubmitButton>
      </div>
    </form>
  );
}
