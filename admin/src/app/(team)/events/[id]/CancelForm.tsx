'use client';

import { useActionState, useState } from 'react';

import { FormMessage, SubmitButton, TextAreaField } from '@/components/form';
import { cancelConfirm, isOpen, REASON_MAX, type TeamEventDetail } from '@/lib/events';
import { initialFormState, type FormState } from '@/lib/validation/form';

export function CancelForm({
  action,
  event,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  event: TeamEventDetail;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  // One that is over or cancelled already can still take the rest of its run with it.
  const one = isOpen(event.state);
  const run = (event.run_left ?? 0) > 0;
  const [chosen, setChosen] = useState(false);
  const wholeRun = run && (!one || chosen);
  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      {run ? (
        <fieldset>
          <legend>Which events</legend>
          {one ? (
            <label>
              <input
                type="radio"
                name="which"
                value="one"
                defaultChecked={!wholeRun}
                onChange={() => setChosen(false)}
              />{' '}
              Only this one
            </label>
          ) : null}
          <label>
            <input
              type="radio"
              name="which"
              value="run"
              defaultChecked={wholeRun}
              onChange={() => setChosen(true)}
            />{' '}
            {one ? 'This one and all that are left' : 'All that are left'}
          </label>
        </fieldset>
      ) : null}
      <TextAreaField
        label="Reason"
        name="reason"
        rows={3}
        defaultValue={state.values?.reason}
        error={state.errors?.reason}
        maxLength={REASON_MAX}
        hint={`The hosts read this as you write it. Guests do not. Up to ${REASON_MAX} characters.`}
      />
      <div className="form-actions">
        <SubmitButton
          variant="danger"
          confirm={cancelConfirm(event, wholeRun)}
          pendingLabel="One moment"
        >
          {one ? 'Cancel this event' : 'Cancel the rest of the run'}
        </SubmitButton>
      </div>
    </form>
  );
}
