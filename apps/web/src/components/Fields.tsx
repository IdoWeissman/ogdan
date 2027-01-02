import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { DateField, type DateFieldProps } from './DateField';
import { AlertIcon } from './Icons';
import { Select, type SelectProps } from './Select';
import { TimeField, type TimeFieldProps } from './TimeField';

const control =
  'w-full rounded-control border border-border-input bg-surface px-3 text-sm text-ink placeholder:text-ink-muted aria-[invalid=true]:border-negative';

interface FieldShellProps {
  label: string;
  error?: string | null;
  hint?: string;
  /** Worth fixing, but it stops nothing: takes the hint's place. */
  warning?: string | null;
  /** At the end of the label's row, such as "Read from file". */
  aside?: ReactNode;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}

function FieldShell({ label, error, hint, warning, aside, children }: FieldShellProps) {
  const id = useId();
  const msgId = `${id}-msg`;
  const asideId = `${id}-aside`;
  const describedBy = [aside && asideId, (error || warning || hint) && msgId].filter(Boolean);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <label id={`${id}-label`} htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {aside && <span id={asideId}>{aside}</span>}
      </div>
      {children(id, describedBy.join(' ') || undefined)}
      {/* Its own element, not the hint changed: a new alert is what gets read out. */}
      {error ? (
        <p key="error" id={msgId} role="alert" className="text-meta text-negative-ink">
          {error}
        </p>
      ) : warning ? (
        <p
          key="warning"
          id={msgId}
          role="status"
          // On a wash of its own, so it doesn't read as the red of an error, which stops Save.
          className="flex gap-2 rounded-control bg-tint-orange px-3 py-2 text-meta text-ink"
        >
          <AlertIcon size={16} className="mt-px shrink-0 text-attention-ink" />
          {warning}
        </p>
      ) : hint ? (
        <p key="hint" id={msgId} className="text-meta text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string | null;
  hint?: string;
  warning?: string | null;
  aside?: ReactNode;
};

export function TextField({
  label,
  error,
  hint,
  warning,
  aside,
  className = '',
  ...rest
}: TextFieldProps) {
  return (
    <FieldShell label={label} error={error} hint={hint} warning={warning} aside={aside}>
      {(id, describedBy) => (
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${control} h-11 ${className}`}
          data-autofocus={rest.autoFocus || undefined}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

interface SelectFieldProps<T extends string> extends Omit<SelectProps<T>, 'id'> {
  label: string;
  error?: string | null;
  hint?: string;
}

export function SelectField<T extends string>({
  label,
  error,
  hint,
  ...rest
}: SelectFieldProps<T>) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {(id, describedBy) => (
        <Select
          id={id}
          labelledBy={`${id}-label`}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

interface DateInputFieldProps extends Omit<DateFieldProps, 'id'> {
  label: string;
  error?: string | null;
  aside?: ReactNode;
}

export function DateInputField({ label, error, aside, ...rest }: DateInputFieldProps) {
  return (
    <FieldShell label={label} error={error} aside={aside}>
      {(id, describedBy) => (
        <DateField
          id={id}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

interface TimeInputFieldProps extends Omit<TimeFieldProps, 'id'> {
  label: string;
}

export function TimeInputField({ label, ...rest }: TimeInputFieldProps) {
  return (
    <FieldShell label={label}>
      {(id, describedBy) => (
        <TimeField id={id} labelledBy={`${id}-label`} aria-describedby={describedBy} {...rest} />
      )}
    </FieldShell>
  );
}

type TextAreaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  error?: string | null;
  hint?: string;
};

export function TextAreaField({ label, error, hint, className = '', ...rest }: TextAreaFieldProps) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {(id, describedBy) => (
        <textarea
          id={id}
          aria-describedby={describedBy}
          // Each paragraph runs its own way: English notes in Hebrew, and the other way round.
          className={`${control} resize-y py-2.5 [unicode-bidi:plaintext] ${className}`}
          {...rest}
        />
      )}
    </FieldShell>
  );
}
