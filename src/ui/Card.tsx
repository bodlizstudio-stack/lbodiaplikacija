import React from 'react';
import { cx } from './cx';
import { Icon, IconName } from './Icon';

interface CardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div' | 'article' | 'aside';
  padded?: boolean;
}

export function Card({ as: Tag = 'section', padded = true, className, children, ...rest }: CardProps) {
  return (
    <Tag className={cx('card', padded && 'p-4 sm:p-5', className)} {...rest}>
      {children}
    </Tag>
  );
}

interface CardHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: IconName;
  action?: React.ReactNode;
  className?: string;
  /** Heading level for document outline (default h2). */
  level?: 2 | 3;
}

export function CardHeader({ title, description, icon, action, className, level = 2 }: CardHeaderProps) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <div className={cx('flex items-start justify-between gap-3', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon ? (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-fg-2">
            <Icon name={icon} size={16} />
          </span>
        ) : null}
        <div className="min-w-0">
          <H className="text-section leading-6">{title}</H>
          {description ? <p className="mt-0.5 text-sm text-fg-2">{description}</p> : null}
        </div>
      </div>
      {action ? <div className="flex shrink-0 items-center gap-1.5">{action}</div> : null}
    </div>
  );
}

/** Section heading outside of a card (structure via typography, not boxes). */
export function SectionHeading({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('flex items-end justify-between gap-3', className)}>
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-fg-2">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
