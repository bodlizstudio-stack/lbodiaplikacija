import React from 'react';
import { ICON_DATA, IconName } from './iconData';
import { cx } from './cx';

export type { IconName };

export interface IconProps {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
  /** Provide only when the icon conveys meaning on its own (no visible text). */
  title?: string;
  filled?: boolean;
}

/** Lucide line icon rendered as inline SVG (no icon font, no runtime fetch). */
export const Icon = React.memo(function Icon({
  name,
  size = 18,
  strokeWidth = 1.75,
  className,
  title,
  filled = false,
}: IconProps) {
  const nodes = ICON_DATA[name] as unknown as [string, Record<string, string | number>][];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx('shrink-0', className)}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {nodes.map(([tag, attrs], i) => React.createElement(tag, { key: i, ...attrs }))}
    </svg>
  );
});
