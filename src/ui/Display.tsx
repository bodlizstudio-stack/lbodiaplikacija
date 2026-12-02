import React, { useLayoutEffect, useRef, useState } from 'react';
import { cx } from './cx';
import { Icon, IconName } from './Icon';
import { useCountUp, useMounted } from './motion';

function CountUp({ value }: { value: number }) {
  const v = useCountUp(value);
  const decimals = Number.isInteger(value) ? 0 : 1;
  return <>{v.toFixed(decimals)}</>;
}

/* ---------------------------------- Badge --------------------------------- */

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

const BADGE_TONES: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-fg-2 border-line',
  accent: 'bg-accent-soft text-accent-text border-accent/25',
  success: 'bg-success-soft text-success border-success/20',
  warning: 'bg-warning-soft text-warning border-warning/20',
  danger: 'bg-danger-soft text-danger border-danger/20',
  info: 'bg-info-soft text-info border-info/20',
};

export function Badge({
  tone = 'neutral',
  icon,
  children,
  className,
}: {
  tone?: Tone;
  icon?: IconName;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        'inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md border px-2 text-xs font-medium',
        BADGE_TONES[tone],
        className
      )}
    >
      {icon ? <Icon name={icon} size={12} strokeWidth={2} /> : null}
      {children}
    </span>
  );
}

/* --------------------------------- Progress -------------------------------- */

export function ProgressBar({
  value,
  tone = 'accent',
  className,
  label,
  size = 'md',
}: {
  value: number;
  tone?: 'accent' | 'success' | 'warning' | 'danger';
  className?: string;
  label?: string;
  size?: 'sm' | 'md';
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const mounted = useMounted();
  const color = {
    accent: 'progress-fill-accent',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
  }[tone];
  return (
    <div
      role="progressbar"
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cx('w-full overflow-hidden rounded-full bg-surface-3', size === 'sm' ? 'h-1' : 'h-1.5', className)}
    >
      <div
        className={cx('h-full rounded-full transition-[width] duration-slow ease-out', color)}
        style={{ width: `${mounted ? v : 0}%`, transitionDuration: '900ms' }}
      />
    </div>
  );
}

export function ProgressRing({
  value,
  size = 96,
  stroke = 8,
  children,
  label,
  className,
}: {
  value: number;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
  label?: string;
  className?: string;
}) {
  const v = Math.max(0, Math.min(100, value));
  const mounted = useMounted();
  const gid = React.useId().replace(/:/g, '');
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      className={cx('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? `${Math.round(v)}%`}
    >
      <svg width={size} height={size} className="-rotate-90 overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={`rg${gid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgb(var(--glow-3))" />
            <stop offset="55%" stopColor="rgb(var(--accent))" />
            <stop offset="100%" stopColor="rgb(var(--glow-2))" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-surface-3" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - ((mounted ? v : 0) / 100) * c}
          stroke={`url(#rg${gid})`}
          className="ring-glow transition-[stroke-dashoffset] ease-out"
          style={{ transitionDuration: '1100ms' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

/* ----------------------------------- Stat ---------------------------------- */

export function Stat({
  label,
  value,
  hint,
  icon,
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: IconName;
  className?: string;
}) {
  return (
    <div className={cx('min-w-0', className)}>
      <div className="flex items-center gap-1.5 text-xs font-medium text-fg-3">
        {icon ? <Icon name={icon} size={13} /> : null}
        <span className="truncate">{label}</span>
      </div>
      <div className="tabular mt-1 text-xl font-semibold tracking-tight text-fg">
        {typeof value === 'number' ? <CountUp value={value} /> : value}
      </div>
      {hint ? <div className="mt-0.5 truncate text-xs text-fg-2">{hint}</div> : null}
    </div>
  );
}

/* ------------------------------- Empty state ------------------------------- */

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact = false,
}: {
  icon: IconName;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cx(
        'flex flex-col items-center text-center',
        compact ? 'px-4 py-6' : 'px-6 py-10',
        className
      )}
    >
      <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface-2 text-fg-2">
        <Icon name={icon} size={18} />
      </span>
      <p className="text-sm font-semibold text-fg">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-fg-2">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/* ------------------------------- Inline notice ----------------------------- */

export function Notice({
  tone = 'info',
  title,
  children,
  icon,
  action,
  className,
}: {
  tone?: Exclude<Tone, 'neutral'> | 'neutral';
  title?: React.ReactNode;
  children?: React.ReactNode;
  icon?: IconName;
  action?: React.ReactNode;
  className?: string;
}) {
  const defaultIcon: Record<string, IconName> = {
    info: 'info',
    neutral: 'info',
    accent: 'sparkles',
    success: 'circle-check',
    warning: 'triangle-alert',
    danger: 'circle-alert',
  };
  const tones: Record<string, string> = {
    info: 'border-info/25 bg-info-soft/60 text-info',
    neutral: 'border-line bg-surface-2 text-fg-2',
    accent: 'border-accent/25 bg-accent-soft/70 text-accent-text',
    success: 'border-success/25 bg-success-soft/60 text-success',
    warning: 'border-warning/25 bg-warning-soft/60 text-warning',
    danger: 'border-danger/25 bg-danger-soft/60 text-danger',
  };
  return (
    <div
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
      className={cx('flex items-start gap-3 rounded-lg border px-3.5 py-3', tones[tone], className)}
    >
      <Icon name={icon || defaultIcon[tone]} size={16} className="mt-0.5" />
      <div className="min-w-0 flex-1 text-sm">
        {title ? <p className="font-medium text-fg">{title}</p> : null}
        {children ? <div className={cx('text-fg-2', title && 'mt-0.5')}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/* ------------------------------ Segmented tabs ----------------------------- */

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: IconName;
}

/**
 * Accessible tab switcher (role="tablist"), arrow-key navigable.
 * Scrolls horizontally on narrow screens instead of wrapping.
 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
  stretch = false,
}: {
  value: T;
  onChange: (v: T) => void;
  options: SegmentOption<T>[];
  label: string;
  className?: string;
  stretch?: boolean;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [ind, setInd] = useState<{ x: number; w: number } | null>(null);
  const selIdx = options.findIndex((o) => o.value === value);
  // Measure the selected tab so the highlight can slide between options.
  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[selIdx];
      if (el) setInd({ x: el.offsetLeft, w: el.offsetWidth });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    refs.current.forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, [selIdx, options.length, options.map((o) => o.label + (o.count ?? '')).join('|')]);
  const onKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div className={cx('no-scrollbar -mx-1 overflow-x-auto px-1', className)}>
      <div
        role="tablist"
        aria-label={label}
        className={cx('relative inline-flex gap-0.5 rounded-lg border border-line bg-surface-2/80 p-0.5 backdrop-blur', stretch && 'flex w-full')}
      >
        {ind ? (
          <span aria-hidden="true" className="seg-indicator" style={{ width: ind.w, transform: `translateX(${ind.x}px)` }} />
        ) : null}
        {options.map((o, i) => {
          const selected = o.value === value;
          return (
            <button
              key={o.value}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(o.value)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cx(
                'relative z-[1] inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors duration-base',
                stretch && 'flex-1',
                selected ? (ind ? 'text-fg' : 'bg-surface text-fg shadow-sm') : 'text-fg-2 hover:text-fg'
              )}
            >
              {o.icon ? <Icon name={o.icon} size={14} /> : null}
              {o.label}
              {typeof o.count === 'number' ? (
                <span className={cx('tabular text-[11px]', selected ? 'text-fg-2' : 'text-fg-3')}>{o.count}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* --------------------------------- Skeleton -------------------------------- */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} aria-hidden="true" />;
}
