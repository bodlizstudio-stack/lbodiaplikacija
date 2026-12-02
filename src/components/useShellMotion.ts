import { useEffect, useRef } from 'react';

/** Remembers the last focused primary tab so page transitions know their direction. */
let lastTabIndex: number | null = null;
/** Direction requested by a swipe gesture for the next page. */
let pendingDir: 'next' | 'prev' | null = null;

const REVEAL_SELECTOR = [
  '[data-reveal-root] > *',
  '[data-reveal-root] li.card',
  '[data-reveal-root] .grid > .card',
  '[data-reveal-root] [data-reveal]',
].join(',');

function reducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** True when the element (or an ancestor up to `stop`) can scroll horizontally. */
function inHorizontalScroller(el: HTMLElement | null, stop: HTMLElement) {
  let n: HTMLElement | null = el;
  while (n && n !== stop) {
    if (n.scrollWidth > n.clientWidth + 2) {
      const ox = getComputedStyle(n).overflowX;
      if (ox === 'auto' || ox === 'scroll') return true;
    }
    n = n.parentElement;
  }
  return false;
}

export interface ShellMotionOptions {
  contentRef: React.RefObject<HTMLDivElement | null>;
  focused: boolean;
  pathname: string;
  /** Index of this page among the primary tabs, or -1 when it isn't a tab. */
  tabIndex: number;
  tabCount: number;
  onSwipeTab: (index: number) => void;
  onSwipeBack?: () => void;
}

/**
 * Page-level motion for AppShell:
 *  - direction-aware enter transition (tab order / swipe direction)
 *  - staggered scroll-reveal of sections and cards
 *  - cursor spotlight on cards
 *  - touch swipe: left/right between primary tabs, right = back on sub-pages
 */
export function useShellMotion({ contentRef, focused, pathname, tabIndex, tabCount, onSwipeTab, onSwipeBack }: ShellMotionOptions) {
  const cbs = useRef({ onSwipeTab, onSwipeBack });
  cbs.current = { onSwipeTab, onSwipeBack };

  /* ---------------- Enter transition (replays on each focus) ---------------- */
  useEffect(() => {
    const el = contentRef.current;
    if (!focused || !el) return;
    let dir: 'next' | 'prev' | null = pendingDir;
    pendingDir = null;
    if (!dir && tabIndex >= 0 && lastTabIndex !== null && lastTabIndex !== tabIndex) {
      dir = tabIndex > lastTabIndex ? 'next' : 'prev';
    }
    if (tabIndex >= 0) lastTabIndex = tabIndex;
    const cls = dir === 'next' ? 'page-in-right' : dir === 'prev' ? 'page-in-left' : 'page-in-up';
    el.classList.remove('page-in-right', 'page-in-left', 'page-in-up');
    void el.offsetWidth; // restart animation
    el.classList.add(cls);
    const clear = () => el.classList.remove(cls);
    el.addEventListener('animationend', clear, { once: true });
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
    return () => el.removeEventListener('animationend', clear);
  }, [focused, pathname, tabIndex, contentRef]);

  /* ------------------------------ Scroll reveal ------------------------------ */
  useEffect(() => {
    const root = contentRef.current;
    if (!focused || !root || typeof IntersectionObserver === 'undefined' || reducedMotion()) return;
    let batch = 0;
    let batchTimer: ReturnType<typeof setTimeout> | null = null;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target as HTMLElement;
          el.style.setProperty('--rd', `${Math.min(batch, 8) * 70}ms`);
          batch += 1;
          el.classList.add('in');
          io.unobserve(el);
          // Drop the class after the animation so transforms never interfere with sticky/fixed children.
          setTimeout(() => {
            el.classList.remove('reveal', 'in');
            el.style.removeProperty('--rd');
          }, 1400);
        });
        if (batchTimer) clearTimeout(batchTimer);
        batchTimer = setTimeout(() => (batch = 0), 120);
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.06 }
    );
    const scan = () => {
      root.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach((el) => {
        if (el.dataset.revealed) return;
        // Skip nested candidates whose ancestor is already animating.
        if (el.parentElement?.closest('.reveal')) {
          el.dataset.revealed = '1';
          return;
        }
        el.dataset.revealed = '1';
        if (el.matches('[data-no-reveal], form.sticky, .sticky')) return;
        el.classList.add('reveal');
        io.observe(el);
      });
    };
    scan();
    const mo = new MutationObserver(() => scan());
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io.disconnect();
      if (batchTimer) clearTimeout(batchTimer);
      root.querySelectorAll('.reveal').forEach((el) => el.classList.remove('reveal', 'in'));
    };
  }, [focused, contentRef]);

  /* ---------------------------- Card spotlight ---------------------------- */
  useEffect(() => {
    const root = contentRef.current;
    if (!focused || !root || typeof window === 'undefined' || !window.matchMedia('(hover: hover)').matches) return;
    let raf = 0;
    let last: PointerEvent | null = null;
    const apply = () => {
      raf = 0;
      if (!last) return;
      const card = (last.target as HTMLElement | null)?.closest?.('.card') as HTMLElement | null;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${last.clientX - r.left}px`);
      card.style.setProperty('--my', `${last.clientY - r.top}px`);
    };
    const onMove = (e: PointerEvent) => {
      last = e;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onLeave = (e: PointerEvent) => {
      const card = (e.target as HTMLElement | null)?.closest?.('.card') as HTMLElement | null;
      if (card && !card.contains(e.relatedTarget as Node)) {
        card.style.removeProperty('--mx');
        card.style.removeProperty('--my');
      }
    };
    root.addEventListener('pointermove', onMove, { passive: true });
    root.addEventListener('pointerout', onLeave, { passive: true });
    return () => {
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerout', onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [focused, contentRef]);

  /* ------------------------------- Swipe nav ------------------------------- */
  useEffect(() => {
    const root = contentRef.current;
    if (!focused || !root || typeof window === 'undefined') return;
    const canSwipe = tabIndex >= 0 || !!cbs.current.onSwipeBack;
    if (!canSwipe) return;

    let sx = 0;
    let sy = 0;
    let st = 0;
    let mode: 'idle' | 'h' | 'v' | 'off' = 'idle';
    let dx = 0;

    const target = (dir: 'next' | 'prev') => {
      if (tabIndex >= 0) {
        const i = tabIndex + (dir === 'next' ? 1 : -1);
        return i >= 0 && i < tabCount ? i : null;
      }
      return dir === 'prev' && cbs.current.onSwipeBack ? -2 : null;
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        mode = 'off';
        return;
      }
      const t = e.target as HTMLElement;
      if (
        t.closest('input, textarea, select, video, [contenteditable="true"], [data-no-swipe], [role="dialog"], [role="slider"]') ||
        inHorizontalScroller(t, root)
      ) {
        mode = 'off';
        return;
      }
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      st = Date.now();
      dx = 0;
      mode = 'idle';
    };
    const onMove = (e: TouchEvent) => {
      if (mode === 'off' || mode === 'v') return;
      const x = e.touches[0].clientX - sx;
      const y = e.touches[0].clientY - sy;
      if (mode === 'idle') {
        if (Math.abs(x) < 10 && Math.abs(y) < 10) return;
        mode = Math.abs(x) > Math.abs(y) * 1.4 ? 'h' : 'v';
        if (mode === 'v') return;
        root.classList.add('swipe-dragging');
      }
      dx = x;
      const allowed = target(x < 0 ? 'next' : 'prev') !== null;
      const shift = allowed ? x * 0.45 : x * 0.12; // rubber band when there's nowhere to go
      root.style.transform = `translate3d(${shift}px,0,0)`;
      root.style.opacity = String(1 - Math.min(0.35, Math.abs(shift) / 600));
    };
    const reset = () => {
      root.classList.remove('swipe-dragging');
      root.classList.add('swipe-release');
      root.style.transform = '';
      root.style.opacity = '';
      setTimeout(() => root.classList.remove('swipe-release'), 300);
    };
    const onEnd = () => {
      if (mode !== 'h') {
        mode = 'idle';
        return;
      }
      mode = 'idle';
      const velocity = Math.abs(dx) / Math.max(1, Date.now() - st);
      const dir: 'next' | 'prev' = dx < 0 ? 'next' : 'prev';
      const to = target(dir);
      if (to !== null && (Math.abs(dx) > 80 || (Math.abs(dx) > 40 && velocity > 0.5))) {
        pendingDir = dir;
        root.classList.remove('swipe-dragging');
        root.style.transform = '';
        root.style.opacity = '';
        if (to === -2) cbs.current.onSwipeBack?.();
        else cbs.current.onSwipeTab(to);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(8);
          } catch {
            /* ignore */
          }
        }
      } else {
        reset();
      }
    };

    root.addEventListener('touchstart', onStart, { passive: true });
    root.addEventListener('touchmove', onMove, { passive: true });
    root.addEventListener('touchend', onEnd);
    root.addEventListener('touchcancel', reset);
    return () => {
      root.removeEventListener('touchstart', onStart);
      root.removeEventListener('touchmove', onMove);
      root.removeEventListener('touchend', onEnd);
      root.removeEventListener('touchcancel', reset);
    };
  }, [focused, tabIndex, tabCount, contentRef]);
}
