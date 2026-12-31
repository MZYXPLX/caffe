'use client';

import Link from 'next/link';
import { useActionState } from 'react';

import { Field, FormMessage, SelectField, SubmitButton, TextAreaField } from '@/components/form';
import { HoursFields } from '@/components/HoursFields';
import {
  CAFE_BUILDING_LABELS,
  CAFE_LIMITS,
  CAFE_PAINT_LABELS,
  CAFE_STATUSES,
  CAFE_STATUS_LABELS,
} from '@/lib/validation/cafe';
import { initialFormState, type FormState } from '@/lib/validation/form';

type Props = {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  /** Left out for a café without a punch card: its brand comes with the card. */
  brands?: { id: string; name: string }[];
  initial?: Record<string, string>;
  submitLabel: string;
  cancelHref?: string;
};

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export function CafeForm({ action, brands, initial, submitLabel, cancelHref }: Props) {
  const [state, formAction] = useActionState(action, initialFormState);
  const isNew = !initial;
  const values = state.values ?? initial ?? {};
  const errors = state.errors ?? {};
  const L = CAFE_LIMITS;

  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <div className="grid-2">
        {brands ? (
          <SelectField
            label="Brand"
            name="brand_id"
            placeholder={isNew ? 'None, no punch card yet' : 'Choose a brand'}
            options={brands.map((brand) => ({ value: brand.id, label: brand.name }))}
            defaultValue={values.brand_id}
            error={errors.brand_id}
            hint={
              isNew
                ? 'Choose one only if the café has its punch card from today. You can give it one later.'
                : undefined
            }
          />
        ) : null}
        <SelectField
          label="Status"
          name="status"
          options={CAFE_STATUSES.map((status) => ({
            value: status,
            label: CAFE_STATUS_LABELS[status],
          }))}
          defaultValue={values.status ?? 'draft'}
          error={errors.status}
          hint="Only live cafés show in the app."
        />
      </div>
      <Field
        label="Name"
        name="name"
        defaultValue={values.name}
        error={errors.name}
        maxLength={L.nameMax}
        hint="Usually the brand name, plus the area for a chain, for example Oakline Model Town."
      />
      <div className="grid-2">
        <Field
          label="Short name"
          name="short_name"
          defaultValue={values.short_name}
          error={errors.short_name}
          maxLength={L.shortNameMax}
          hint="Optional, for tight places such as the map, for example Oakline. Blank shows the full name."
        />
        <Field
          label="Phone number"
          name="phone"
          type="tel"
          defaultValue={values.phone}
          error={errors.phone}
          hint="Optional. The café's public number, which its page in the app offers to call."
        />
      </div>
      <TextAreaField
        label="Description"
        name="description"
        rows={3}
        defaultValue={values.description}
        error={errors.description}
        maxLength={L.descriptionMax}
        hint={`Optional, for its page in the app. Up to ${L.descriptionMax} characters.`}
      />
      <div className="grid-2">
        <SelectField
          label="Building"
          name="building"
          placeholder="Choose a building"
          options={options(CAFE_BUILDING_LABELS)}
          defaultValue={values.building}
          error={errors.building}
          hint="How the café is drawn on the map and in lists. The owner can change it later."
        />
        <SelectField
          label="Colour"
          name="paint"
          placeholder="Choose a colour"
          options={options(CAFE_PAINT_LABELS)}
          defaultValue={values.paint}
          error={errors.paint}
        />
      </div>
      <Field
        label="Address"
        name="address"
        defaultValue={values.address}
        error={errors.address}
        maxLength={L.addressMax}
        hint="Optional."
      />
      <div className="grid-2">
        <Field
          label="Area"
          name="area"
          defaultValue={values.area}
          error={errors.area}
          maxLength={L.areaMax}
          hint="The neighbourhood it is ranked in, for example Gulberg III."
        />
        <Field
          label="City"
          name="city"
          defaultValue={values.city ?? 'Lahore'}
          error={errors.city}
          maxLength={L.cityMax}
        />
      </div>
      <div className="grid-2">
        <Field
          label="Latitude"
          name="latitude"
          inputMode="decimal"
          defaultValue={values.latitude}
          error={errors.latitude}
          hint="For example 31.5117."
        />
        <Field
          label="Longitude"
          name="longitude"
          inputMode="decimal"
          defaultValue={values.longitude}
          error={errors.longitude}
          hint="For example 74.3436."
        />
      </div>
      <HoursFields values={values} errors={errors} />
      <div className="form-actions">
        <SubmitButton>{submitLabel}</SubmitButton>
        {cancelHref ? (
          <Link href={cancelHref} className="button secondary">
            Cancel
          </Link>
        ) : null}
      </div>
    </form>
  );
}
