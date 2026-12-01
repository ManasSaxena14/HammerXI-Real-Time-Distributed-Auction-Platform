import { type ComponentProps, type ReactNode, useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/cn';

interface FieldShellProps {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: (ids: { inputId: string; describedBy: string | undefined }) => ReactNode;
}

function FieldShell({ label, hint, error, children }: FieldShellProps) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-small font-medium text-seam">
        {label}
      </label>
      {children({ inputId, describedBy })}
      {error ? (
        <p id={errorId} className="text-small text-leather">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-small text-dusk">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const control = (error?: string) =>
  cn(
    'h-10 w-full rounded-control bg-well px-3 text-body text-chalk placeholder:text-fog',
    'shadow-[inset_0_0_0_1px_var(--color-rule-strong)] transition-shadow duration-150',
    'hover:shadow-[inset_0_0_0_1px_rgb(238_240_230/0.24)]',
    'focus-visible:shadow-[inset_0_0_0_1px_var(--color-brass)] focus-visible:outline-none',
    'disabled:cursor-not-allowed disabled:text-dusk',
    error && 'shadow-[inset_0_0_0_1px_var(--color-leather)]',
  );

interface TextFieldProps extends ComponentProps<'input'> {
  label: string;
  hint?: ReactNode;
  error?: string;
}

export function TextField({ label, hint, error, className, ...props }: TextFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      {({ inputId, describedBy }) => (
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(control(error), className)}
          {...props}
        />
      )}
    </FieldShell>
  );
}

interface SelectFieldProps extends ComponentProps<'select'> {
  label: string;
  hint?: ReactNode;
  error?: string;
}

export function SelectField({
  label,
  hint,
  error,
  className,
  children,
  ...props
}: SelectFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      {({ inputId, describedBy }) => (
        <div className="relative">
          <select
            id={inputId}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(control(error), 'appearance-none pr-9', className)}
            {...props}
          >
            {children}
          </select>
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-dusk"
          />
        </div>
      )}
    </FieldShell>
  );
}
