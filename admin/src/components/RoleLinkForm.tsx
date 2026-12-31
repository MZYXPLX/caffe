'use client';

import { useActionState, useState } from 'react';

import { makeRoleLink } from '@/app/(team)/role-links/actions';
import { Field, FormMessage, SelectField, SubmitButton } from '@/components/form';
import { formatDateTime } from '@/lib/format';
import {
  LINK_NAME_MAX,
  LINK_ROLE_LABELS,
  LINK_ROLES,
  type LinkFormState,
  type LinkTarget,
  type MadeLink,
} from '@/lib/roleLinks';

const initial: LinkFormState = { attempt: 0 };

/** Makes a one-time link and shows it, this once. */
export function RoleLinkForm({
  target,
  nameLabel,
  nameHint,
  defaultName,
}: {
  target: LinkTarget;
  nameLabel: string;
  nameHint: string;
  defaultName?: string;
}) {
  const [state, action] = useActionState(makeRoleLink.bind(null, target), initial);
  const values = state.values ?? {};
  const roles = LINK_ROLES[target.kind];

  return (
    <div className="stack">
      {state.link ? <MadeLinkBox key={state.link.id} link={state.link} /> : null}
      <form key={state.attempt} action={action} className="stack" noValidate>
        <FormMessage state={state} />
        <div className="grid-2">
          <Field
            label={nameLabel}
            name="name"
            autoComplete="off"
            defaultValue={values.name ?? defaultName}
            error={state.errors?.name}
            maxLength={LINK_NAME_MAX}
            hint={nameHint}
          />
          {roles.length > 1 ? (
            <SelectField
              label="Role"
              name="role"
              options={roles.map((role) => ({ value: role, label: LINK_ROLE_LABELS[role] }))}
              defaultValue={values.role ?? roles[0]}
              error={state.errors?.role}
            />
          ) : null}
        </div>
        <div className="form-actions">
          <SubmitButton variant="secondary" pendingLabel="Making the link">
            Make a one-time link
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}

function MadeLinkBox({ link }: { link: MadeLink }) {
  return (
    <div className="made-link stack" role="status">
      <p>
        <strong>
          {link.name},{' '}
          {LINK_ROLE_LABELS[link.role].replace(/^(?!Commotion)./, (c) => c.toLowerCase())}.
        </strong>{' '}
        Copy it now: it is shown this once. It works for one person, until{' '}
        {formatDateTime(link.expires_at)}.
      </p>
      <CopyLine label="Link" value={link.url} />
      <CopyLine label="Code" value={link.code} />
      <p className="hint">
        Send it only to them. Whoever uses it first gets the role. They open the link on their
        phone, or type the code
        {link.role === 'team'
          ? ' on the sign-in page of this admin'
          : ' in Settings in the app, at Type a code from the Commotion team'}
        .
      </p>
    </div>
  );
}

function CopyLine({ label, value }: { label: string; value: string }) {
  const [said, setSaid] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setSaid('Copied.');
    } catch {
      setSaid('Could not copy it. Select the text and copy it by hand.');
    }
  };
  return (
    <div className="copy-line">
      <span className="muted small">{label}</span>
      <code>{value}</code>
      <button type="button" className="button secondary compact" onClick={copy}>
        Copy {label.toLowerCase()}
      </button>
      <span className="hint" role="status">
        {said}
      </span>
    </div>
  );
}
