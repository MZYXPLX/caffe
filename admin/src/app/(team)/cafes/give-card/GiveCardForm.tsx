'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';

import { Field, FormMessage, SelectField, SubmitButton } from '@/components/form';
import { BRAND_LIMITS } from '@/lib/validation/brand';
import { initialFormState, type FormState } from '@/lib/validation/form';

type Props = {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  brands: { id: string; name: string; card_slots: number }[];
  initial: Record<string, string>;
  /** Asked before it happens: how many cafés, and how many people will be told. */
  confirm: string;
};

export function GiveCardForm({ action, brands, initial, confirm }: Props) {
  const [state, formAction] = useActionState(action, initialFormState);
  const values = state.values ?? initial;
  const errors = state.errors ?? {};
  const [brandId, setBrandId] = useState(initial.brand_id ?? '');
  const L = BRAND_LIMITS;

  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <SelectField
        label="Brand"
        name="brand_id"
        placeholder="A new brand"
        options={brands.map((brand) => ({
          value: brand.id,
          label: `${brand.name}, ${brand.card_slots} punches`,
        }))}
        defaultValue={brandId}
        onChange={setBrandId}
        hint="Cafés of one brand share one punch card and its reward."
      />
      {brandId === '' ? (
        <>
          <div className="grid-2">
            <Field
              label="Brand name"
              name="name"
              defaultValue={values.name}
              error={errors.name}
              maxLength={L.nameMax}
              hint="As customers see it, without the area."
            />
            <Field
              label="Card slots"
              name="card_slots"
              inputMode="numeric"
              defaultValue={values.card_slots}
              error={errors.card_slots}
              hint={`Punches on one card, ${L.cardSlotsMin} to ${L.cardSlotsMax}.`}
            />
          </div>
          <Field
            label="Reward text"
            name="reward_text"
            defaultValue={values.reward_text}
            error={errors.reward_text}
            maxLength={L.rewardTextMax}
            hint="For example: 6 punches = 1 free drink. Everybody who asked reads this line."
          />
        </>
      ) : null}
      <div className="form-actions">
        <SubmitButton confirm={confirm}>Give the punch card</SubmitButton>
        <Link href="/cafes" className="button secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
