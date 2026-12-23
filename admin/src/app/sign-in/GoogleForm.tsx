'use client';

import { useActionState } from 'react';

import { Field, FormMessage, SubmitButton } from '@/components/form';
import { initialFormState } from '@/lib/validation/form';

import { googleSignIn } from './actions';

/** The one button, and a code for somebody who is joining the team. */
export function GoogleForm({ openCode }: { openCode: boolean }) {
  const [state, action] = useActionState(googleSignIn, initialFormState);
  return (
    <form key={state.attempt} action={action} className="stack" noValidate>
      <FormMessage state={state} />
      <details className="more" open={openCode || state.attempt > 0}>
        <summary>I have a one-time code to join the team</summary>
        <Field
          label="One-time code"
          name="code"
          autoComplete="off"
          placeholder="K7P4-8QMX-2RTN"
          defaultValue={state.values?.code}
          error={state.errors?.code}
          hint="Type it here first, then sign in with Google."
        />
      </details>
      <div className="form-actions">
        <SubmitButton pendingLabel="Opening Google">Sign in with Google</SubmitButton>
      </div>
    </form>
  );
}
