import React, { useCallback, useEffect, useRef, useState } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';

/**
 * Horizontal snap carousel.
 * - Touch: native swipe with scroll-snap.
 * - Mouse: drag to scroll (clicks still work when not dragged).
 * - Arrow buttons (≥768px) and position dots.
 * Marked `data-no-swipe` so page-level swipe navigation ignores it.
 */
export function Carousel({
  children,
  label,
  itemWidth = 'min(72%, 240px)',
  className,
  prevLabel = 'Prejšnji',
  nextLabel = 'Naslednji',
}: {
  children: React.ReactNode;
  label: string;
  /** CSS width of each slide (grid-auto-columns). */
  itemWidth?: string;
  className?: string;
  prevLabel?: string;
  nextLabel?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const count = React.Children.count(children);
  const [active, setActive] = useState(0);
  const [edges, setEdges] = useState({ start: true, end: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft >= max - 4 });
    const first = el.firstElementChild as HTMLElement | null;
    const step = first ? first.offsetWidth + 12 : el.clientWidth;
    setActive(Math.min(count - 1, Math.round(el.scrollLeft / step)));
  }, [count]);

  useEffect(() => {
    update();
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update]);

  // Mouse drag-to-scroll with momentum-free snap on release.
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !ref.current) return;
    drag.current = { x: e.clientX, left: ref.current.scrollLeft, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 5) {
      d.moved = true;
      el.classList.add('dragging');
      el.setPointerCapture(e.pointerId);
    }
    if (d.moved) el.scrollLeft = d.left - dx;
  };
  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = ref.current;
    drag.current = null;
    if (!d || !el || !d.moved) return;
    el.classList.remove('dragging');
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    // Swallow the click that follows a drag.
    const stop = (ev: Event) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    el.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => el.removeEventListener('click', stop, { capture: true } as any), 0);
    // Snap to nearest slide.
    const first = el.firstElementChild as HTMLElement | null;
    const step = first ? first.offsetWidth + 12 : el.clientWidth;
    el.scrollTo({ left: Math.round(el.scrollLeft / step) * step, behavior: 'smooth' });
  };

  const scrollBy = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };
  const goTo = (i: number) => {
    const el = ref.current;
    const child = el?.children[i] as HTMLElement | undefined;
    const first = el?.firstElementChild as HTMLElement | null;
    if (el && child && first) el.scrollTo({ left: child.offsetLeft - first.offsetLeft, behavior: 'smooth' });
  };

  return (
    <div className={cx('group/carousel relative', className)} role="region" aria-roledescription="carousel" aria-label={label}>
      <div
        ref={ref}
        className="carousel"
        style={{ gridAutoColumns: itemWidth }}
        data-no-swipe=""
        onScroll={update}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {children}
      </div>

      <button
        type="button"
        aria-label={prevLabel}
        onClick={() => scrollBy(-1)}
        disabled={edges.start}
        className="btn btn-sm btn-icon btn-outline absolute -left-4 top-1/2 hidden -translate-y-1/2 rounded-full opacity-0 shadow-md transition-opacity group-hover/carousel:opacity-100 disabled:!opacity-0 md:inline-flex"
      >
        <Icon name="chevron-left" size={16} />
      </button>
      <button
        type="button"
        aria-label={nextLabel}
        onClick={() => scrollBy(1)}
        disabled={edges.end}
        className="btn btn-sm btn-icon btn-outline absolute -right-4 top-1/2 hidden -translate-y-1/2 rounded-full opacity-0 shadow-md transition-opacity group-hover/carousel:opacity-100 disabled:!opacity-0 md:inline-flex"
      >
        <Icon name="chevron-right" size={16} />
      </button>

      {count > 1 && !(edges.start && edges.end) ? (
        <div className="mt-1 flex justify-center gap-1.5" aria-hidden="true">
          {Array.from({ length: count }).map((_, i) => (
            <button
              key={i}
              type="button"
              tabIndex={-1}
              onClick={() => goTo(i)}
              className={cx(
                'h-1.5 rounded-full transition-all duration-slow ease-out',
                i === active ? 'w-5 bg-accent shadow-[0_0_8px_rgb(var(--accent)/0.7)]' : 'w-1.5 bg-fg-3/40 hover:bg-fg-3'
              )}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
