'use client';

import { useActionState } from 'react';

import { FormMessage, SubmitButton, TextAreaField } from '@/components/form';
import { initialFormState, type FormState } from '@/lib/validation/form';
import { CORRECT_CONFIRM, NOTE_MAX, TAKE_BACK_CONFIRM } from '@/lib/verification';

type Change = 'taken_back' | 'woman' | 'not_woman';
type Action = (change: Change, prev: FormState, form: FormData) => Promise<FormState>;

const HINT = `Only the team reads this. Up to ${NOTE_MAX} characters.`;

function ChangeForm({
  action,
  change,
  label,
  confirm,
  variant,
}: {
  action: Action;
  change: Change;
  label: string;
  confirm: string;
  variant?: 'secondary' | 'danger';
}) {
  const [state, formAction] = useActionState(action.bind(null, change), initialFormState);
  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <TextAreaField
        label="Why"
        name="note"
        rows={2}
        defaultValue={state.values?.note}
        error={state.errors?.note}
        maxLength={NOTE_MAX}
        hint={HINT}
      />
      <div className="form-actions">
        <SubmitButton variant={variant} confirm={confirm}>
          {label}
        </SubmitButton>
      </div>
    </form>
  );
}

/** The two things that can be put right about a verified person. */
export function ChangeForms({ action, woman }: { action: Action; woman: boolean }) {
  return (
    <div className="grid-2">
      <ChangeForm
        action={action}
        change={woman ? 'not_woman' : 'woman'}
        label={woman ? 'Correct to not a woman' : 'Correct to a woman'}
        confirm={woman ? CORRECT_CONFIRM.notWoman : CORRECT_CONFIRM.woman}
        variant="secondary"
      />
      <ChangeForm
        action={action}
        change="taken_back"
        label="Take the approval back"
        confirm={TAKE_BACK_CONFIRM}
        variant="danger"
      />
    </div>
  );
}
