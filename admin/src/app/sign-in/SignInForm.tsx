'use client';

import { useActionState } from 'react';

import { Field, SubmitButton } from '@/components/form';
import { formatE164, formatPkMobile } from '@/lib/phone';

import { signInAction, type SignInState } from './actions';

const initial: SignInState = { step: 'phone', attempt: 0 };

export function SignInForm() {
  const [state, action] = useActionState(signInAction, initial);

  if (state.step === 'code' && state.phone) {
    return (
      <form key={state.attempt} action={action} className="stack" noValidate>
        <p>
          Enter the 6-digit code sent to <span className="num">{formatE164(state.phone)}</span>.
        </p>
        <Field
          label="Code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          error={state.error}
        />
        {state.notice && !state.error ? (
          <p className="hint" role="status">
            {state.notice}
          </p>
        ) : null}
        <div className="form-actions">
          <SubmitButton name="intent" value="verify" pendingLabel="Checking">
            Sign in
          </SubmitButton>
          <SubmitButton name="intent" value="resend" variant="secondary" pendingLabel="Sending">
            Send a new code
          </SubmitButton>
          <SubmitButton name="intent" value="change" variant="secondary" pendingLabel="One moment">
            Change number
          </SubmitButton>
        </div>
      </form>
    );
  }

  return (
    <form key={state.attempt} action={action} className="stack" noValidate>
      <Field
        label="Mobile number"
        name="phone"
        prefix="+92"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="300 1234567"
        defaultValue={state.typed ? formatPkMobile(state.typed) : undefined}
        error={state.error}
      />
      <div className="form-actions">
        <SubmitButton name="intent" value="send" pendingLabel="Sending">
          Send code
        </SubmitButton>
      </div>
    </form>
  );
}
