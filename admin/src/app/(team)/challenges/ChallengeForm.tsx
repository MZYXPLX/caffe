'use client';

import Link from 'next/link';
import { useActionState, useState, type FormEvent } from 'react';

import { Field, FormMessage, SelectField, SubmitButton } from '@/components/form';
import {
  CHALLENGE_KINDS,
  CHALLENGE_KIND_LABELS,
  CHALLENGE_LIMITS,
  challengeHints,
  suggestTitles,
  type CityFacts,
  type Draft,
  type TeamChallenge,
} from '@/lib/validation/challenge';
import { formValues, initialFormState, type FormState } from '@/lib/validation/form';

type Props = {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  cities: CityFacts[];
  existing: TeamChallenge[];
  initial: Record<string, string>;
};

export function ChallengeForm({ action, cities, existing, initial }: Props) {
  const [state, formAction] = useActionState(action, initialFormState);
  const [draft, setDraft] = useState<Draft>(initial);
  const values = state.values ?? initial;
  const errors = state.errors ?? {};
  const L = CHALLENGE_LIMITS;
  const hints = challengeHints(draft, cities, existing);

  // A title follows the kind and goal until someone writes their own.
  const onInput = (event: FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    const changed = (event.target as HTMLInputElement).name;
    const next: Draft = formValues(new FormData(form));
    const before = suggestTitles(draft);
    const now = suggestTitles(next);
    for (const name of ['title', 'short_title'] as const) {
      const input = form.elements.namedItem(name);
      if (changed === name || !(input instanceof HTMLInputElement)) continue;
      if (input.value === '' || input.value === before[name]) {
        input.value = now[name];
        next[name] = now[name];
      }
    }
    setDraft(next);
  };

  return (
    <form key={state.attempt} action={formAction} onInput={onInput} className="stack" noValidate>
      <FormMessage state={state} />
      <SelectField
        label="City"
        name="city"
        options={cities.map(({ city }) => ({ value: city, label: city }))}
        defaultValue={values.city}
        error={errors.city}
      />
      <SelectField
        label="What people have to do"
        name="kind"
        placeholder="Choose one"
        options={CHALLENGE_KINDS.map((kind) => ({
          value: kind,
          label: CHALLENGE_KIND_LABELS[kind],
        }))}
        defaultValue={values.kind}
        error={errors.kind}
      />
      <div className="grid-2">
        <Field
          label="Goal"
          name="goal"
          inputMode="numeric"
          defaultValue={values.goal}
          error={errors.goal}
          hint={`How many neighbourhoods, cafés or mornings, 1 to ${L.goalMax}.`}
        />
        {draft.kind === 'early' ? (
          <Field
            label="Check in before"
            name="before"
            type="time"
            defaultValue={values.before}
            error={errors.before}
            hint="Pakistan time."
          />
        ) : null}
        <Field
          label="XP"
          name="xp"
          inputMode="numeric"
          defaultValue={values.xp}
          error={errors.xp}
          hint={`Paid once to each person who finishes, 1 to ${L.xpMax}. It cannot be changed later.`}
        />
      </div>
      <Field
        label="Title"
        name="title"
        defaultValue={values.title}
        error={errors.title}
        maxLength={L.titleMax}
        hint="As customers see it in the list. Suggested from the goal; write your own if you like."
      />
      <Field
        label="Short title"
        name="short_title"
        defaultValue={values.short_title}
        error={errors.short_title}
        maxLength={L.titleMax}
        hint="The heading of the challenge’s own page, without “this month”."
      />
      <div className="grid-2">
        <Field
          label="First day"
          name="starts"
          type="date"
          defaultValue={values.starts}
          error={errors.starts}
          hint="Today means it starts now."
        />
        <Field
          label="Last day"
          name="ends"
          type="date"
          defaultValue={values.ends}
          error={errors.ends}
          hint="Counts in full. In the same month as the first day."
        />
      </div>
      <ul className="form-hints" role="status">
        {hints.map((hint) => (
          <li key={hint}>{hint}</li>
        ))}
      </ul>
      <div className="form-actions">
        <SubmitButton>Create challenge</SubmitButton>
        <Link href="/challenges" className="button secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
