'use client';

import { useId, type HTMLInputTypeAttribute, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

import type { FormState } from '@/lib/validation/form';

type FieldProps = {
  label: string;
  name: string;
  defaultValue?: string;
  error?: string;
  hint?: ReactNode;
  type?: HTMLInputTypeAttribute;
  inputMode?: 'text' | 'numeric' | 'decimal' | 'tel';
  autoComplete?: string;
  maxLength?: number;
  required?: boolean;
  readOnly?: boolean;
  /** Fixed text shown before the input, such as +92. */
  prefix?: string;
  placeholder?: string;
};

export function Field({ label, name, defaultValue, error, hint, prefix, ...input }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const control = (
    <input
      id={id}
      name={name}
      defaultValue={defaultValue}
      aria-invalid={error ? true : undefined}
      aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
      {...input}
    />
  );
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {prefix ? (
        <div className="prefixed">
          <span className="prefix" aria-hidden="true">
            {prefix}
          </span>
          {control}
        </div>
      ) : (
        control
      )}
      {hint ? (
        <p className="hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

type TextAreaFieldProps = Pick<
  FieldProps,
  'label' | 'name' | 'defaultValue' | 'error' | 'hint' | 'maxLength'
> & { rows?: number };

export function TextAreaField({
  label,
  name,
  defaultValue,
  error,
  hint,
  rows = 5,
  maxLength,
}: TextAreaFieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        name={name}
        rows={rows}
        maxLength={maxLength}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
      />
      {hint ? (
        <p className="hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

type SelectFieldProps = {
  label: string;
  name: string;
  options: { value: string; label: string }[];
  defaultValue?: string;
  error?: string;
  hint?: ReactNode;
  /** Shown first with an empty value, for a choice that has no default. */
  placeholder?: string;
  onChange?: (value: string) => void;
};

export function SelectField({
  label,
  name,
  options,
  defaultValue,
  error,
  hint,
  placeholder,
  onChange,
}: SelectFieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        name={name}
        defaultValue={defaultValue ?? ''}
        onChange={onChange && ((event) => onChange(event.target.value))}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
      >
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint ? (
        <p className="hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

type SubmitButtonProps = {
  children: ReactNode;
  pendingLabel?: string;
  variant?: 'primary' | 'secondary' | 'danger';
  compact?: boolean;
  name?: string;
  value?: string;
  /** Asked with the browser's confirm dialog before submitting. */
  confirm?: string;
};

export function SubmitButton({
  children,
  pendingLabel = 'Saving',
  variant = 'primary',
  compact,
  name,
  value,
  confirm,
}: SubmitButtonProps) {
  const { pending } = useFormStatus();
  const className = ['button', variant === 'primary' ? '' : variant, compact ? 'compact' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      name={name}
      value={value}
      onClick={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

/** The form-wide error or confirmation from the last submit. */
export function FormMessage({ state }: { state: FormState }) {
  if (state.message) {
    return (
      <p className="form-message" role="alert">
        {state.message}
      </p>
    );
  }
  if (state.notice) {
    return (
      <p className="form-notice" role="status">
        {state.notice}
      </p>
    );
  }
  return null;
}
