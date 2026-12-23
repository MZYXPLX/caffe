'use client';

import { useActionState } from 'react';

import { FormMessage, SelectField, SubmitButton, TextAreaField } from '@/components/form';
import { initialFormState, type FormState } from '@/lib/validation/form';
import { APPROVE_CONFIRM, DECLINE_CONFIRM, NOTE_MAX } from '@/lib/verification';

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

export function ApproveForm({ action, saysWoman }: { action: Action; saysWoman: boolean }) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <SelectField
        label="Is this person a woman?"
        name="woman"
        placeholder="Choose"
        options={[
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
        ]}
        defaultValue={state.values?.woman}
        error={state.errors?.woman}
        hint={`They say: ${saysWoman ? 'yes' : 'no'}. Your answer decides who sees events and hangouts for women only.`}
      />
      <div className="form-actions">
        <SubmitButton confirm={APPROVE_CONFIRM}>Approve</SubmitButton>
      </div>
    </form>
  );
}

export function DeclineForm({
  action,
  reasons,
}: {
  action: Action;
  reasons: { key: string; text: string }[];
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <SelectField
        label="Reason"
        name="reason"
        placeholder="Choose a reason"
        options={reasons.map((reason) => ({ value: reason.key, label: reason.text }))}
        defaultValue={state.values?.reason}
        error={state.errors?.reason}
        hint="The person reads it as it is written here."
      />
      <TextAreaField
        label="Note"
        name="note"
        rows={2}
        defaultValue={state.values?.note}
        error={state.errors?.note}
        maxLength={NOTE_MAX}
        hint={`The person reads this too. Needed for “Something else”. Up to ${NOTE_MAX} characters.`}
      />
      <div className="form-actions">
        <SubmitButton variant="danger" confirm={DECLINE_CONFIRM}>
          Decline
        </SubmitButton>
      </div>
    </form>
  );
}
