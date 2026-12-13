'use client';

import Link from 'next/link';
import { useActionState, useId } from 'react';

import { Field, FormMessage, SelectField, SubmitButton } from '@/components/form';
import { CAFE_LIMITS, CAFE_STATUSES, CAFE_STATUS_LABELS } from '@/lib/validation/cafe';
import { initialFormState, type FormState } from '@/lib/validation/form';
import { DAYS, DAY_LABELS } from '@/lib/validation/hours';

type Props = {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  brands: { id: string; name: string }[];
  initial?: Record<string, string>;
  submitLabel: string;
  cancelHref?: string;
};

export function CafeForm({ action, brands, initial = {}, submitLabel, cancelHref }: Props) {
  const [state, formAction] = useActionState(action, initialFormState);
  const values = state.values ?? initial;
  const errors = state.errors ?? {};
  const hoursHelpId = useId();
  const L = CAFE_LIMITS;

  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <div className="grid-2">
        <SelectField
          label="Brand"
          name="brand_id"
          placeholder="Choose a brand"
          options={brands.map((brand) => ({ value: brand.id, label: brand.name }))}
          defaultValue={values.brand_id}
          error={errors.brand_id}
          hint={
            brands.length === 0 ? (
              <>
                There are no brands yet. <Link href="/brands/new">Add a brand</Link> first.
              </>
            ) : undefined
          }
        />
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
      <fieldset aria-describedby={hoursHelpId}>
        <legend>Opening hours</legend>
        <p className="hint" id={hoursHelpId}>
          24-hour times, such as 08:00-23:00. Separate two ranges with a comma. Leave a day blank if
          closed. A closing time earlier than the opening time means after midnight, so 18:00-02:00
          closes at 2 am.
        </p>
        {DAYS.map((day) => {
          const name = `hours_${day}`;
          const error = errors[name];
          return (
            <div className="day-row" key={day}>
              <label htmlFor={`${hoursHelpId}-${day}`}>{DAY_LABELS[day]}</label>
              <input
                id={`${hoursHelpId}-${day}`}
                name={name}
                defaultValue={values[name]}
                placeholder="Closed"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${hoursHelpId}-${day}-error` : undefined}
              />
              {error ? (
                <p className="error" id={`${hoursHelpId}-${day}-error`}>
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}
      </fieldset>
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
