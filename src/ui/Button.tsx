import React from 'react';
import { cx } from './cx';
import { Icon, IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'danger-ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconRight?: IconName;
  loading?: boolean;
  /** Square icon-only button. Requires `aria-label`. */
  iconOnly?: boolean;
  block?: boolean;
}

const ICON_SIZE: Record<ButtonSize, number> = { sm: 15, md: 17, lg: 18 };
// Literal class names so Tailwind can see them (dynamic `btn-${x}` would be purged).
const SIZE_CLASS: Record<ButtonSize, string> = { sm: 'btn-sm', md: 'btn-md', lg: 'btn-lg' };
const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  outline: 'btn-outline',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
  'danger-ghost': 'btn-danger-ghost',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    icon,
    iconRight,
    loading = false,
    iconOnly = false,
    block = false,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref
) {
  const iconSize = ICON_SIZE[size];
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'btn',
        SIZE_CLASS[size],
        VARIANT_CLASS[variant],
        iconOnly && 'btn-icon',
        block && 'w-full',
        className
      )}
      {...rest}
    >
      {loading ? (
        <Icon name="loader-circle" size={iconSize} className="animate-spin" />
      ) : icon ? (
        <Icon name={icon} size={iconSize} />
      ) : null}
      {!iconOnly && children}
      {iconRight && !loading ? <Icon name={iconRight} size={iconSize} className="-mr-0.5" /> : null}
    </button>
  );
});
