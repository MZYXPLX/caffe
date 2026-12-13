'use client';

import Link from 'next/link';
import { useActionState } from 'react';

import { Field, FormMessage, SubmitButton } from '@/components/form';
import { BRAND_LIMITS } from '@/lib/validation/brand';
import { initialFormState, type FormState } from '@/lib/validation/form';

type Props = {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  initial?: Record<string, string>;
  submitLabel: string;
};

export function BrandForm({ action, initial = {}, submitLabel }: Props) {
  const [state, formAction] = useActionState(action, initialFormState);
  const values = state.values ?? initial;
  const errors = state.errors ?? {};
  const L = BRAND_LIMITS;

  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <Field
        label="Name"
        name="name"
        defaultValue={values.name}
        error={errors.name}
        maxLength={L.nameMax}
        hint="As customers see it, for example Grove Coffee. A chain's locations share one brand and one punch card."
      />
      <div className="grid-2">
        <Field
          label="Card slots"
          name="card_slots"
          inputMode="numeric"
          defaultValue={values.card_slots}
          error={errors.card_slots}
          hint={`Punches on one card, ${L.cardSlotsMin} to ${L.cardSlotsMax}.`}
        />
        <Field
          label="Max drinks per scan"
          name="max_drinks_per_scan"
          inputMode="numeric"
          defaultValue={values.max_drinks_per_scan ?? String(L.maxDrinksMax)}
          error={errors.max_drinks_per_scan}
          hint={`${L.maxDrinksMin} to ${L.maxDrinksMax}. Covers a group order in one scan.`}
        />
      </div>
      <Field
        label="Reward text"
        name="reward_text"
        defaultValue={values.reward_text}
        error={errors.reward_text}
        maxLength={L.rewardTextMax}
        hint="For example: 8 punches = 1 free drink."
      />
      <div className="form-actions">
        <SubmitButton>{submitLabel}</SubmitButton>
        <Link href="/brands" className="button secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
