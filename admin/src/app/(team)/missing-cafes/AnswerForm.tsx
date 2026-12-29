'use client';

import { useActionState } from 'react';

import { FormMessage, SelectField, SubmitButton } from '@/components/form';
import type { MissingCafe } from '@/lib/missingCafes';
import { initialFormState, type FormState } from '@/lib/validation/form';

export function AnswerForm({
  action,
  matches,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  matches: MissingCafe['matches'];
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      {matches.length > 0 ? (
        <SelectField
          label="Here already as"
          name="cafe_id"
          placeholder="None of these"
          defaultValue={state.values?.cafe_id}
          options={matches.map((cafe) => ({ value: cafe.id, label: `${cafe.name}, ${cafe.area}` }))}
        />
      ) : null}
      <div className="form-actions">
        <SubmitButton name="answer" value="added" compact>
          Added
        </SubmitButton>
        <SubmitButton name="answer" value="not_a_cafe" variant="secondary" compact>
          Not a café
        </SubmitButton>
      </div>
    </form>
  );
}
