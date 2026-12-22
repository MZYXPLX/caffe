'use client';

import { useActionState, useId } from 'react';

import { Field, FormMessage, SelectField, SubmitButton, TextAreaField } from '@/components/form';
import { formatDate, formatE164 } from '@/lib/format';
import {
  blockedMessage,
  DELETION_SOURCE_LABELS,
  DELETION_SOURCES,
  lossRows,
  NOTE_MAX,
  type FoundAccount,
} from '@/lib/validation/deletion';

import { deleteAccount, findAccount, type DeleteState, type FindState } from './actions';

const findStart: FindState = { attempt: 0 };
const deleteStart: DeleteState = { attempt: 0, step: 'details' };

/** Find a person by number, then delete their account. */
export function DeleteAccount() {
  const [found, findAction] = useActionState(findAccount, findStart);

  return (
    <>
      <section className="card" aria-labelledby="find-title">
        <h2 id="find-title">Find the account</h2>
        <form key={found.attempt} action={findAction} className="stack" noValidate>
          <FormMessage state={found} />
          <Field
            label="Their mobile number"
            name="phone"
            prefix="+92"
            inputMode="tel"
            autoComplete="off"
            placeholder="300 1234567"
            defaultValue={found.values?.phone}
            error={found.errors?.phone}
            hint="The number they sign in with."
          />
          <div className="form-actions">
            <SubmitButton pendingLabel="Finding">Find</SubmitButton>
          </div>
        </form>
      </section>
      {found.account && found.phone ? (
        <Found key={found.attempt} account={found.account} phone={found.phone} />
      ) : null}
    </>
  );
}

function Found({ account, phone }: { account: FoundAccount; phone: string }) {
  const [state, action] = useActionState(deleteAccount.bind(null, account.user_id), deleteStart);
  const blocked = blockedMessage(account.losses);
  const values = state.values ?? {};
  const errors = state.errors ?? {};

  if (state.step === 'done') {
    return (
      <section className="card" aria-labelledby="done-title">
        <h2 id="done-title">Account deleted</h2>
        <p className="form-notice" role="status">
          The account is gone and every phone is signed out. Now tell the person, in the same place
          they asked, that it is done.
        </p>
      </section>
    );
  }

  return (
    <section className="card" aria-labelledby="account-title">
      <h2 id="account-title">{account.name ?? 'No name given'}</h2>
      <p className="muted">
        {formatE164(phone)}, joined {formatDate(account.joined_at)}
      </p>
      <div className="table-wrap">
        <table>
          <caption className="sr-only">What deleting this account takes</caption>
          <thead>
            <tr>
              <th scope="col">Deleted with the account</th>
              <th scope="col">How many</th>
            </tr>
          </thead>
          <tbody>
            {lossRows(account.losses).map((row) => (
              <tr key={row.label}>
                <td>{row.label}</td>
                <td className="num">{row.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Their name, number, XP and notifications go too. Cafés keep their visit and punch totals,
        with nothing that says who it was.
      </p>
      {blocked ? (
        <p className="form-message" role="alert">
          {blocked}
        </p>
      ) : (
        <form key={state.attempt} action={action} className="stack" noValidate>
          <FormMessage state={state} />
          {state.step === 'confirm' ? (
            <Confirm phone={phone} values={values} error={errors.checked} />
          ) : (
            <>
              <SelectField
                label="How they asked"
                name="source"
                options={DELETION_SOURCES.map((source) => ({
                  value: source,
                  label: DELETION_SOURCE_LABELS[source],
                }))}
                placeholder="Choose one"
                defaultValue={values.source}
                error={errors.source}
              />
              <TextAreaField
                label="Note"
                name="note"
                rows={3}
                maxLength={NOTE_MAX}
                defaultValue={values.note}
                error={errors.note}
                hint={`Optional, up to ${NOTE_MAX} characters. Leave out their name and number.`}
              />
              <div className="form-actions">
                <SubmitButton name="step" value="check" pendingLabel="Checking">
                  Continue
                </SubmitButton>
              </div>
            </>
          )}
        </form>
      )}
    </section>
  );
}

type ConfirmProps = { phone: string; values: Record<string, string>; error?: string };

function Confirm({ phone, values, error }: ConfirmProps) {
  const errorId = useId();
  return (
    <>
      <input type="hidden" name="source" value={values.source ?? ''} />
      <input type="hidden" name="note" value={values.note ?? ''} />
      <h3>Delete this account?</h3>
      <p>
        This cannot be undone. Anyone can write in and give someone else&apos;s number, so check
        first that the request came from {formatE164(phone)}. If they wrote by email, message that
        number on WhatsApp and wait for them to say yes.
      </p>
      <div className="field">
        <label className="check">
          <input
            type="checkbox"
            name="checked"
            value="yes"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
          />
          I have checked that the request came from this number
        </label>
        {error ? (
          <p className="error" id={errorId}>
            {error}
          </p>
        ) : null}
      </div>
      <div className="form-actions">
        <SubmitButton name="step" value="delete" variant="danger" pendingLabel="Please wait">
          Delete this account
        </SubmitButton>
        <SubmitButton name="step" value="back" variant="secondary" pendingLabel="Please wait">
          Go back
        </SubmitButton>
      </div>
    </>
  );
}
