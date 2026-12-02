import React, { useId } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';

interface FieldWrapProps {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | null;
  required?: boolean;
  optionalLabel?: string;
  className?: string;
}

interface FieldProps extends FieldWrapProps {
  id: string;
  children: React.ReactNode;
}

export function Field({ id, label, hint, error, required, optionalLabel, className, children }: FieldProps) {
  return (
    <div className={className}>
      {label ? (
        <label htmlFor={id} className="field-label">
          {label}
          {required ? (
            <span className="ml-0.5 text-danger" aria-hidden="true">
              *
            </span>
          ) : optionalLabel ? (
            <span className="ml-1.5 font-normal text-fg-3">{optionalLabel}</span>
          ) : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-error`} className="field-error" role="alert">
          <Icon name="circle-alert" size={13} />
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, error?: string | null, hint?: React.ReactNode) {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & FieldWrapProps;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, required, optionalLabel, className, id: idProp, ...rest },
  ref
) {
  const autoId = useId();
  const id = idProp || autoId;
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} optionalLabel={optionalLabel} className={className}>
      <input
        ref={ref}
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        className="input"
        {...rest}
      />
    </Field>
  );
});

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & FieldWrapProps;

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, required, optionalLabel, className, id: idProp, rows = 3, ...rest },
  ref
) {
  const autoId = useId();
  const id = idProp || autoId;
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} optionalLabel={optionalLabel} className={className}>
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        className="input"
        {...rest}
      />
    </Field>
  );
});

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> &
  FieldWrapProps & { options: { value: string; label: string }[] };

export function Select({ label, hint, error, required, optionalLabel, className, id: idProp, options, ...rest }: SelectProps) {
  const autoId = useId();
  const id = idProp || autoId;
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} optionalLabel={optionalLabel} className={className}>
      <select
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        className="input"
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

/** Labelled toggle row. Whole row is clickable; uses role="switch". */
export function Switch({ checked, onChange, label, description, disabled, className }: SwitchProps) {
  const id = useId();
  return (
    <div className={cx('flex items-center justify-between gap-4', disabled && 'opacity-60', className)}>
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block text-sm font-medium text-fg">{label}</span>
        {description ? <span className="mt-0.5 block text-xs text-fg-2">{description}</span> : null}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors duration-base ease-out',
          checked ? 'border-transparent bg-accent' : 'border-line-strong bg-surface-3'
        )}
      >
        <span
          className={cx(
            'inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-base ease-out',
            checked ? 'translate-x-[19px]' : 'translate-x-[2px]'
          )}
        />
      </button>
    </div>
  );
}

interface CheckboxProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
}

export function Checkbox({ checked, onChange, label, description, className }: CheckboxProps) {
  return (
    <label className={cx('flex cursor-pointer items-start gap-3', className)}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cx(
          'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-fast',
          'peer-focus-visible:shadow-focus',
          checked ? 'border-accent bg-accent text-accent-fg' : 'border-line-strong bg-surface'
        )}
      >
        {checked ? <Icon name="check" size={12} strokeWidth={3} /> : null}
      </span>
      <span className="min-w-0">
        <span className="block text-sm text-fg">{label}</span>
        {description ? <span className="block text-xs text-fg-2">{description}</span> : null}
      </span>
    </label>
  );
}

/** A group of mutually-exclusive chips (radio semantics). */
export function ChipGroup<T extends string | number>({
  value,
  onChange,
  options,
  label,
  className,
  columns,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label?: string;
  className?: string;
  columns?: number;
}) {
  return (
    <div className={className}>
      {label ? <span className="field-label">{label}</span> : null}
      <div
        role="radiogroup"
        aria-label={label}
        className={cx('flex flex-wrap gap-1.5', columns && 'grid')}
        style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}
      >
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className="chip"
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
