import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'sm';

const variants: Record<Variant, string> = {
  primary:
    'bg-brass text-brass-ink hover:bg-brass-bright disabled:bg-brass/40 disabled:text-brass-ink/70',
  secondary:
    'bg-pitch text-chalk shadow-[inset_0_0_0_1px_var(--color-rule-strong)] hover:bg-crease disabled:text-fog',
  ghost: 'text-seam hover:bg-pitch hover:text-chalk disabled:text-fog',
  danger:
    'bg-leather-deep text-leather shadow-[inset_0_0_0_1px_rgb(224_97_79/0.35)] hover:bg-leather hover:text-night disabled:opacity-50',
};

const sizes: Record<Size, string> = {
  md: 'h-10 px-4 text-body gap-2',
  sm: 'h-8 px-3 text-small gap-1.5',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-control font-medium whitespace-nowrap',
        'transition-[background-color,color,transform] duration-150 ease-out-quick',
        'enabled:active:scale-[0.97] disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
}
