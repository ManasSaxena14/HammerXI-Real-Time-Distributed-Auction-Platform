import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'coral' | 'secondary' | 'ghost' | 'danger';
type Size = 'lg' | 'md' | 'sm';

// Primary buttons sit on a hard ledge and sink into it when pressed
const variants: Record<Variant, string> = {
  primary:
    'bg-gold text-gold-ink shadow-[0_6px_0_var(--color-gold-deep)] enabled:hover:bg-gold-bright enabled:active:translate-y-[5px] enabled:active:shadow-[0_1px_0_var(--color-gold-deep)] disabled:opacity-50',
  coral:
    'bg-coral text-coral-ink shadow-[0_6px_0_var(--color-coral-deep)] enabled:hover:brightness-110 enabled:active:translate-y-[5px] enabled:active:shadow-[0_1px_0_var(--color-coral-deep)] disabled:opacity-50',
  secondary:
    'bg-stand text-chalk shadow-[inset_0_0_0_1px_var(--color-rail-strong)] enabled:hover:bg-tier enabled:active:scale-[0.97] disabled:text-smoke',
  ghost:
    'text-mist enabled:hover:bg-stand enabled:hover:text-chalk enabled:active:scale-[0.97] disabled:text-smoke',
  danger:
    'bg-flare-deep text-flare shadow-[inset_0_0_0_1px_rgb(255_90_78/0.4)] enabled:hover:bg-flare enabled:hover:text-void enabled:active:scale-[0.97] disabled:opacity-50',
};

const sizes: Record<Size, string> = {
  lg: 'h-14 px-6 text-body font-bold gap-2.5',
  md: 'h-11 px-5 text-body font-semibold gap-2',
  sm: 'h-9 px-3.5 text-small font-semibold gap-1.5',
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
        'inline-flex shrink-0 items-center justify-center rounded-control whitespace-nowrap select-none',
        (variant === 'primary' || variant === 'coral') && 'sheen',
        'transition-[background-color,color,transform,box-shadow,filter] duration-150 ease-snap',
        'disabled:cursor-not-allowed',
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
