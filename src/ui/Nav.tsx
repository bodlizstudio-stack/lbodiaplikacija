import React from 'react';
import { useRouter } from 'expo-router';
import { cx } from './cx';
import { Icon, IconName } from './Icon';

/** Top-level tab routes switch with `navigate`; everything else is pushed. */
const TAB_ROUTES = new Set(['/', '/habits', '/faith', '/progress', '/more', '/calendar']);

export function useGo() {
  const router = useRouter();
  return React.useCallback(
    (href: string) => {
      const path = href.split('?')[0];
      if (TAB_ROUTES.has(path)) router.navigate(href as any);
      else router.push(href as any);
    },
    [router]
  );
}

/**
 * Semantic link (<a href>) with client-side navigation. Keeps middle-click /
 * open-in-new-tab working and gives screen readers real links.
 */
export function NavLink({
  href,
  className,
  children,
  ariaCurrent,
  ariaLabel,
  title,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
  ariaCurrent?: boolean;
  ariaLabel?: string;
  title?: string;
}) {
  const go = useGo();
  return (
    <a
      href={href}
      title={title}
      aria-label={ariaLabel}
      aria-current={ariaCurrent ? 'page' : undefined}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        go(href);
      }}
    >
      {children}
    </a>
  );
}

/** Navigational list row: icon, title, subtitle, trailing meta + chevron. */
export function ListRow({
  href,
  onClick,
  icon,
  title,
  subtitle,
  meta,
  className,
  tone = 'default',
}: {
  href?: string;
  onClick?: () => void;
  icon?: IconName;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  meta?: React.ReactNode;
  className?: string;
  tone?: 'default' | 'accent';
}) {
  const inner = (
    <>
      {icon ? (
        <span
          className={cx(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
            tone === 'accent' ? 'border-accent/25 bg-accent-soft text-accent-text' : 'border-line bg-surface-2 text-fg-2'
          )}
        >
          <Icon name={icon} size={17} />
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-fg">{title}</span>
        {subtitle ? <span className="mt-0.5 block truncate text-xs text-fg-2">{subtitle}</span> : null}
      </span>
      {meta ? <span className="shrink-0 text-xs text-fg-3">{meta}</span> : null}
      <Icon name="chevron-right" size={16} className="text-fg-3 transition-transform duration-fast group-hover:translate-x-0.5" />
    </>
  );
  const cls = cx(
    'group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-fast hover:bg-surface-2/70 focus-visible:bg-surface-2/70',
    className
  );
  if (href) {
    return (
      <NavLink href={href} className={cls}>
        {inner}
      </NavLink>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

/** A bordered list container whose children are separated by hairlines. */
export function ListGroup({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx('card divide-y divide-line overflow-hidden', className)}>{children}</div>;
}
