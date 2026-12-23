'use client';

import { useActionState, useEffect } from 'react';

import { Field, SubmitButton } from '@/components/form';
import { CardSheet, PrintButton } from '@/components/PrintSheet';
import { batchName, CARDS_PER_PAGE } from '@/lib/cards';

import type { MakeCardsState } from './actions';

/** Makes a batch and shows its print sheet, once: the codes are gone when the page is left. */
export function MakeCards({
  action,
}: {
  action: (prev: MakeCardsState, form: FormData) => Promise<MakeCardsState>;
}) {
  const [state, formAction] = useActionState(action, { attempt: 0 } as MakeCardsState);
  const { made } = state;

  useEffect(() => {
    if (!made) return undefined;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [made]);

  return (
    <section className="card print-area" aria-labelledby="make-title">
      <h2 id="make-title">Make cards</h2>
      <p className="muted small">
        For bills paid at the table. A barista scans a card on the counter phone, sets the drinks
        and switches it on. The customer scans it with their own phone, once, the same day. After
        that the card is thrown away.
      </p>
      <form action={formAction} className="stack" key={state.attempt}>
        <Field
          label="How many"
          name="count"
          inputMode="numeric"
          maxLength={3}
          required
          defaultValue={state.values?.count ?? String(CARDS_PER_PAGE * 3)}
          error={state.errors?.count}
          hint={`${CARDS_PER_PAGE} cards fit on an A4 page.`}
        />
        {state.message ? (
          <p className="form-message" role="alert">
            {state.message}
          </p>
        ) : null}
        <div className="form-actions">
          <SubmitButton
            pendingLabel="Making cards"
            variant={made ? 'secondary' : 'primary'}
            confirm={
              made ? 'Make another batch? The sheet below goes, so print it first.' : undefined
            }
          >
            {made ? 'Make another batch' : 'Make cards'}
          </SubmitButton>
        </div>
      </form>
      {made ? (
        <>
          <div className="form-notice" role="status">
            {batchName(made.batch)} {made.cards.length === 1 ? 'is' : 'are'} ready. Print this sheet
            now, or save it as a PDF and delete that after printing. The codes are not kept, so it
            cannot be opened again. If it is lost, withdraw the batch and make a new one.
          </div>
          <div className="form-actions">
            <PrintButton>Print the cards</PrintButton>
          </div>
          <CardSheet cafeName={made.cafe.name} cards={made.cards} />
        </>
      ) : null}
    </section>
  );
}
