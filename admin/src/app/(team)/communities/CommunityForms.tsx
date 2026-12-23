'use client';

import Link from 'next/link';
import { useActionState } from 'react';

import { Field, FormMessage, SelectField, SubmitButton, TextAreaField } from '@/components/form';
import {
  COMMUNITY_LIMITS,
  COMMUNITY_ROLES,
  COMMUNITY_ROLE_LABELS,
  COMMUNITY_TAGS,
  ORGANISER_NAME_MAX,
} from '@/lib/validation/community';
import { initialFormState, type FormState } from '@/lib/validation/form';

type FormAction = (prev: FormState, form: FormData) => Promise<FormState>;

type CommunityFormProps = {
  action: FormAction;
  initial?: Record<string, string>;
  submitLabel: string;
  /** Approving a request from the app: its name is fixed, and its sender becomes the organiser. */
  fromRequest?: boolean;
};

/** Create or edit a community. */
export function CommunityForm({
  action,
  initial = {},
  submitLabel,
  fromRequest = false,
}: CommunityFormProps) {
  const [state, formAction] = useActionState(action, initialFormState);
  const values = state.values ?? initial;
  const errors = state.errors ?? {};
  const L = COMMUNITY_LIMITS;

  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <div className="grid-2">
        <Field
          label="Name"
          name="name"
          defaultValue={values.name}
          error={errors.name}
          maxLength={L.nameMax}
          readOnly={fromRequest}
          hint={
            fromRequest
              ? 'As they sent it. It is fixed once approved.'
              : 'As people see it. The app shows its initials until there is a mark.'
          }
        />
        <Field
          label="Link name"
          name="slug"
          autoComplete="off"
          defaultValue={values.slug}
          error={errors.slug}
          maxLength={L.slugMax}
          hint="The end of its share link, for example reading-room. Changing it stops links already shared."
        />
        <Field
          label="What it is"
          name="kind"
          defaultValue={values.kind}
          error={errors.kind}
          maxLength={L.kindMax}
          hint="In its own words, for example Book circle."
        />
        <SelectField
          label="Filter"
          name="tag"
          options={COMMUNITY_TAGS.map((tag) => ({ value: tag, label: tag }))}
          placeholder="Choose one"
          defaultValue={values.tag}
          error={errors.tag}
          hint="Where people find it on the Communities tab."
        />
        <Field
          label="Area"
          name="area"
          defaultValue={values.area}
          error={errors.area}
          maxLength={L.areaMax}
          hint="For example Gulberg III."
        />
        <Field
          label="How often it meets"
          name="often"
          defaultValue={values.often}
          error={errors.often}
          maxLength={L.oftenMax}
          hint="For example Every Thursday."
        />
        {fromRequest ? (
          <Field
            label="Organiser's name shown"
            name="display_name"
            defaultValue={values.display_name}
            error={errors.display_name}
            maxLength={ORGANISER_NAME_MAX}
            hint="On the community's page, for the person who sent the request."
          />
        ) : null}
      </div>
      <TextAreaField
        label="About"
        name="about"
        defaultValue={values.about}
        error={errors.about}
        maxLength={L.aboutMax}
        hint={`Up to ${L.aboutMax} characters. Can be left empty.`}
      />
      <Field
        label="WhatsApp group link"
        name="whatsapp"
        autoComplete="off"
        placeholder="https://chat.whatsapp.com/..."
        defaultValue={values.whatsapp}
        error={errors.whatsapp}
        hint="Optional. Everyone signed in can see it."
      />
      <div className="form-actions">
        <SubmitButton>{submitLabel}</SubmitButton>
        <Link
          href={fromRequest ? '/community-requests' : '/communities'}
          className="button secondary"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}

/** Add an organiser or co-host by mobile number. */
export function OrganiserForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, initialFormState);
  const values = state.values ?? {};
  const errors = state.errors ?? {};

  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <div className="grid-2">
        <Field
          label="Name shown"
          name="display_name"
          defaultValue={values.display_name}
          error={errors.display_name}
          maxLength={ORGANISER_NAME_MAX}
          hint="On the community's page, for example Hina R."
        />
        <SelectField
          label="Role"
          name="role"
          options={COMMUNITY_ROLES.map((role) => ({
            value: role,
            label: COMMUNITY_ROLE_LABELS[role],
          }))}
          defaultValue={values.role ?? 'organiser'}
          error={errors.role}
          hint="Both can do the same things in the app."
        />
      </div>
      <Field
        label="Their mobile number"
        name="phone"
        prefix="+92"
        inputMode="tel"
        autoComplete="off"
        placeholder="300 1234567"
        defaultValue={values.phone}
        error={errors.phone}
        hint="They must have signed in to the Commotion app once. After adding, only the last 3 digits show here."
      />
      <div className="form-actions">
        <SubmitButton>Add</SubmitButton>
      </div>
    </form>
  );
}
