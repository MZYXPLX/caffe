'use client';

import { useActionState } from 'react';

import { FormMessage, SubmitButton } from '@/components/form';
import { HoursFields } from '@/components/HoursFields';
import { initialFormState } from '@/lib/validation/form';

import { saveGeneralHours } from './actions';

export function GeneralHoursForm({ initial }: { initial: Record<string, string> }) {
  const [state, formAction] = useActionState(saveGeneralHours, initialFormState);
  return (
    <form key={state.attempt} action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <HoursFields values={state.values ?? initial} errors={state.errors ?? {}} />
      <div className="form-actions">
        <SubmitButton>Save hours</SubmitButton>
      </div>
    </form>
  );
}
