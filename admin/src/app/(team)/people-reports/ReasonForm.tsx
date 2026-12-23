'use client';

import { useActionState } from 'react';

import { FormMessage, SelectField, SubmitButton, TextAreaField } from '@/components/form';
import { PEOPLE_REASON_MAX } from '@/lib/peopleReports';
import { initialFormState, type FormState } from '@/lib/validation/form';

/** One step against a page or a person, closed until it is needed, with the reason they read. */
export function ReasonForm({
  action,
  label,
  confirm,
  askAnswers = true,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  label: string;
  confirm: string;
  /** Whether to ask if this answers the reports. Removing a reported photo always does. */
  askAnswers?: boolean;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <details>
      <summary>{label}</summary>
      <form key={state.attempt} action={formAction} className="stack" noValidate>
        <FormMessage state={state} />
        <TextAreaField
          label="Reason"
          name="reason"
          rows={2}
          defaultValue={state.values?.reason}
          error={state.errors?.reason}
          maxLength={PEOPLE_REASON_MAX}
          hint={`The person reads this as you write it. Up to ${PEOPLE_REASON_MAX} characters.`}
        />
        {askAnswers ? (
          <SelectField
            label="Does this answer the reports?"
            name="answers"
            options={[
              { value: 'yes', label: 'Yes, close them' },
              { value: 'no', label: 'No, there is more to do' },
            ]}
            defaultValue={state.values?.answers ?? 'yes'}
          />
        ) : null}
        <div className="form-actions">
          <SubmitButton variant="danger" compact confirm={confirm} pendingLabel="One moment">
            {label}
          </SubmitButton>
        </div>
      </form>
    </details>
  );
}
