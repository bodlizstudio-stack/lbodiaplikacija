import React, { useEffect } from 'react';

/**
 * Animated ambient background: drifting orange/amber/ember light fields,
 * a fine fading grid and a vignette. Parallax follows page scroll through
 * the `--scroll-y` CSS variable (written once per animation frame).
 */
export function Aurora({ active = true }: { active?: boolean }) {
  useEffect(() => {
    if (typeof window === 'undefined' || !active) return;
    const root = document.documentElement;
    let raf = 0;
    const update = () => {
      raf = 0;
      root.style.setProperty('--scroll-y', String(Math.round(window.scrollY)));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [active]);

  return (
    <div className={active ? 'aurora' : 'aurora aurora-paused'} aria-hidden="true">
      <div className="aurora-field">
        <div className="aurora-blob b1" />
        <div className="aurora-blob b2" />
        <div className="aurora-blob b3" />
        <div className="aurora-blob b4" />
      </div>
      <div className="aurora-grid" />
      <div className="aurora-vignette" />
    </div>
  );
}
