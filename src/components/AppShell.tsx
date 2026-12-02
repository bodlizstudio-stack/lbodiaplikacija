import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { Aurora } from './Aurora';
import { useShellMotion } from './useShellMotion';
import { useApp } from '../store/AppContext';
import { Button, Icon, IconName, NavLink, cx, useGo, useLang } from '../ui';

export interface AppShellProps {
  children: React.ReactNode;
  /** Page title (h1). */
  title: string;
  description?: React.ReactNode;
  /** Primary page actions, rendered beside the title. */
  actions?: React.ReactNode;
  /** Show a back button. Pass a string to set the fallback route. */
  back?: boolean | string;
  /** Parent section label for the desktop breadcrumb. */
  section?: string;
  /** Content width. */
  width?: 'content' | 'wide';
  /** Render a custom page header instead of the default title block. */
  header?: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  match: (p: string) => boolean;
}

export function usePrimaryNav(): NavItem[] {
  const { L } = useLang();
  return [
    { href: '/', label: L('Danes', 'Today'), icon: 'house', match: (p) => p === '/' || p === '/index' },
    {
      href: '/habits',
      label: L('Navade', 'Habits'),
      icon: 'list-checks',
      match: (p) => p.startsWith('/habits') || p.startsWith('/calendar'),
    },
    {
      href: '/faith',
      label: L('Vera', 'Faith'),
      icon: 'book-open',
      match: (p) => p.startsWith('/faith') || p.startsWith('/modals/bible'),
    },
    { href: '/progress', label: L('Napredek', 'Progress'), icon: 'chart-line', match: (p) => p.startsWith('/progress') },
    {
      href: '/more',
      label: L('Več', 'More'),
      icon: 'layout-grid',
      match: (p) => p.startsWith('/more') || (p.startsWith('/modals') && !p.startsWith('/modals/bible')),
    },
  ];
}

function useToolNav(): { href: string; label: string; icon: IconName }[] {
  const { L } = useLang();
  return [
    { href: '/modals/gratitude', label: L('Hvaležnost', 'Gratitude'), icon: 'hand-heart' },
    { href: '/modals/nofap', label: L('Disciplina', 'Discipline'), icon: 'shield' },
    { href: '/modals/fitness', label: L('Trening in počutje', 'Fitness & check-in'), icon: 'dumbbell' },
    { href: '/modals/through-years', label: L('Skozi leta', 'Through the years'), icon: 'history' },
    { href: '/modals/goals', label: L('Cilji', 'Goals'), icon: 'flag' },
    { href: '/modals/journal', label: L('Dnevnik', 'Journal'), icon: 'notebook-pen' },
    { href: '/modals/vision', label: L('Vizija', 'Vision'), icon: 'compass' },
    { href: '/modals/ai-assistant', label: 'LBODI AI', icon: 'sparkles' },
  ];
}

function isTypingTarget(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
}

export function AppShell({
  children,
  title,
  description,
  actions,
  back,
  section,
  width = 'content',
  header,
}: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const go = useGo();
  const { state, lockApp } = useApp();
  const { L } = useLang();
  const primary = usePrimaryNav();
  const tools = useToolNav();
  const unread = (state.inAppNotifications || []).filter((n) => !n.read).length;
  const focused = useIsFocused();
  const canLock = state.settings.pinLockEnabled || state.settings.biometricEnabled;

  // Compact title in the top bar appears once the page title scrolls away.
  const titleRef = useRef<HTMLDivElement>(null);
  const [titleHidden, setTitleHidden] = useState(false);
  useEffect(() => {
    const el = titleRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setTitleHidden(!entry.isIntersecting), {
      rootMargin: '-56px 0px 0px 0px',
    });
    io.observe(el);
    return () => io.disconnect();
  }, [pathname]);

  // Global keyboard shortcuts: Ctrl/⌘+K or "/" opens search.
  useEffect(() => {
    if (typeof window === 'undefined' || !focused) return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && k === 'k') {
        e.preventDefault();
        if (!pathname.startsWith('/modals/search')) go('/modals/search');
      } else if (k === '/' && !isTypingTarget(e.target) && !pathname.startsWith('/modals/search')) {
        e.preventDefault();
        go('/modals/search');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, pathname, focused]);

  const contentRef = useRef<HTMLDivElement>(null);
  const TAB_PATHS = ['/', '/habits', '/faith', '/progress', '/more'];
  const tabIndex = TAB_PATHS.indexOf(pathname === '/index' ? '/' : pathname);
  const activeNavIndex = primary.findIndex((i) => i.match(pathname));

  const handleBack = () => {
    const fallback = typeof back === 'string' ? back : '/more';
    if (router.canGoBack()) router.back();
    else router.replace(fallback as any);
  };

  useShellMotion({
    contentRef,
    focused,
    pathname,
    tabIndex,
    tabCount: TAB_PATHS.length,
    onSwipeTab: (i) => go(TAB_PATHS[i]),
    onSwipeBack: back ? handleBack : undefined,
  });

  const maxW = width === 'wide' ? 'max-w-wide' : 'max-w-content';

  return (
    <div className="relative z-[1] flex min-h-screen w-full overflow-x-clip bg-canvas text-fg">
      <Aurora active={focused} />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow-md"
      >
        {L('Preskoči na vsebino', 'Skip to content')}
      </a>

      {/* ---------------------------- Desktop sidebar ---------------------------- */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-line bg-surface/55 backdrop-blur-xl md:flex">
        <NavLink href="/" className="flex h-14 items-center gap-2.5 px-4" ariaLabel="LBODI — domov">
          <img src="/logo.jpg" alt="" width={28} height={28} className="h-7 w-7 rounded-lg object-cover ring-1 ring-line" />
          <span className="text-[15px] font-semibold tracking-tight">LBODI</span>
          <Icon name="cross" size={13} className="text-accent-text" strokeWidth={2} />
        </NavLink>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-4 pt-2" aria-label={L('Glavna navigacija', 'Main navigation')}>
          <ul className="space-y-0.5">
            {primary.map((item) => {
              const active = item.match(pathname);
              return (
                <li key={item.href}>
                  <NavLink
                    href={item.href}
                    ariaCurrent={active}
                    className={cx(
                      'flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors duration-fast',
                      active ? 'side-active bg-accent/10 text-fg' : 'text-fg-2 hover:bg-surface-2/60 hover:text-fg'
                    )}
                  >
                    <Icon name={item.icon} size={17} className={active ? 'text-accent-text' : undefined} />
                    {item.label}
                  </NavLink>
                </li>
              );
            })}
          </ul>

          <div>
            <p className="mb-1.5 px-2.5 text-xs font-medium text-fg-3">{L('Orodja', 'Tools')}</p>
            <ul className="space-y-0.5">
              {tools.map((t) => {
                const active = pathname.startsWith(t.href);
                return (
                  <li key={t.href}>
                    <NavLink
                      href={t.href}
                      ariaCurrent={active}
                      className={cx(
                        'flex h-8 items-center gap-3 rounded-lg px-2.5 text-[13px] transition-colors duration-fast',
                        active ? 'side-active bg-accent/10 font-medium text-fg' : 'text-fg-2 hover:bg-surface-2/60 hover:text-fg'
                      )}
                    >
                      <Icon name={t.icon} size={16} className={active ? 'text-accent-text' : 'text-fg-3'} />
                      {t.label}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        <div className="space-y-0.5 border-t border-line p-3">
          <NavLink
            href="/modals/settings"
            ariaCurrent={pathname.startsWith('/modals/settings')}
            className="flex h-8 items-center gap-3 rounded-lg px-2.5 text-[13px] text-fg-2 transition-colors hover:bg-surface-2/60 hover:text-fg"
          >
            <Icon name="settings" size={16} className="text-fg-3" />
            {L('Nastavitve', 'Settings')}
          </NavLink>
          {canLock ? (
            <button
              type="button"
              onClick={lockApp}
              className="flex h-8 w-full items-center gap-3 rounded-lg px-2.5 text-[13px] text-fg-2 transition-colors hover:bg-surface-2/60 hover:text-fg"
            >
              <Icon name="lock" size={16} className="text-fg-3" />
              {L('Zakleni', 'Lock')}
            </button>
          ) : null}
        </div>
      </aside>

      {/* ------------------------------- Main column ------------------------------ */}
      <div className="relative z-[1] flex min-w-0 flex-1 flex-col md:pl-60">
        <header className="safe-top sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md supports-[backdrop-filter]:bg-canvas/70">
          <div className="mx-auto flex h-14 w-full items-center gap-2 px-4 md:px-6">
            {back ? (
              <Button variant="ghost" size="md" iconOnly icon="arrow-left" aria-label={L('Nazaj', 'Back')} onClick={handleBack} className="-ml-2" />
            ) : (
              <NavLink href="/" className="-ml-0.5 md:hidden" ariaLabel="LBODI — domov">
                <img src="/logo.jpg" alt="" width={28} height={28} className="h-7 w-7 rounded-lg object-cover ring-1 ring-line" />
              </NavLink>
            )}

            {/* Breadcrumb on desktop, compact title on mobile after scroll */}
            <div className="min-w-0 flex-1">
              <div className="hidden items-center gap-1.5 text-sm md:flex">
                {section ? (
                  <>
                    <span className="text-fg-3">{section}</span>
                    <Icon name="chevron-right" size={14} className="text-fg-3" />
                  </>
                ) : null}
                <span className="truncate font-medium text-fg">{title}</span>
              </div>
              <span
                className={cx(
                  'block truncate text-[15px] font-semibold transition-opacity duration-base md:hidden',
                  titleHidden ? 'opacity-100' : 'opacity-0'
                )}
                aria-hidden={!titleHidden}
              >
                {title}
              </span>
            </div>

            <button
              type="button"
              onClick={() => go('/modals/search')}
              className="hidden h-9 w-56 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm text-fg-3 shadow-xs transition-colors hover:border-line-strong hover:text-fg-2 lg:flex"
            >
              <Icon name="search" size={15} />
              <span className="flex-1 text-left">{L('Iskanje …', 'Search…')}</span>
              <span className="kbd">Ctrl K</span>
            </button>
            <Button
              variant="ghost"
              iconOnly
              icon="search"
              aria-label={L('Iskanje', 'Search')}
              onClick={() => go('/modals/search')}
              className="lg:hidden"
            />
            <div className="relative">
              <Button
                variant="ghost"
                iconOnly
                icon="bell"
                aria-label={
                  unread > 0 ? L(`Obvestila (${unread} neprebranih)`, `Notifications (${unread} unread)`) : L('Obvestila', 'Notifications')
                }
                onClick={() => go('/modals/notifications')}
              />
              {unread > 0 ? (
                <span className="pointer-events-none absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-fg">
                  {unread > 9 ? '9+' : unread}
                </span>
              ) : null}
            </div>
          </div>
        </header>

        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          <div ref={contentRef} className={cx('mx-auto w-full px-4 pb-28 pt-6 md:px-6 md:pb-16 md:pt-8', maxW)}>
            {header ?? (
              <div ref={titleRef} className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                <div className="min-w-0">
                  <h1 className="text-title">{title}</h1>
                  {description ? <p className="mt-1 max-w-xl text-sm text-fg-2">{description}</p> : null}
                </div>
                {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
              </div>
            )}
            {header ? <div ref={titleRef} aria-hidden="true" /> : null}
            <div className="space-y-6" data-reveal-root="">{children}</div>
          </div>
        </main>
      </div>

      {/* ---------------------------- Mobile bottom nav --------------------------- */}
      <nav
        aria-label={L('Glavna navigacija', 'Main navigation')}
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/70 backdrop-blur-xl md:hidden"
      >
        <ul className="relative mx-auto flex h-16 max-w-lg items-stretch justify-around px-1">
          {activeNavIndex >= 0 ? (
            <span
              aria-hidden="true"
              className="nav-indicator"
              style={{ left: 4, width: 'calc((100% - 8px) / 5)', transform: `translateX(${activeNavIndex * 100}%)` }}
            />
          ) : null}
          {primary.map((item) => {
            const active = item.match(pathname);
            return (
              <li key={item.href} className="flex-1">
                <NavLink
                  href={item.href}
                  ariaCurrent={active}
                  className={cx(
                    'flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors duration-fast',
                    active ? 'text-fg' : 'text-fg-3 active:text-fg-2'
                  )}
                >
                  <span
                    className={cx(
                      'flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-base',
                      active && 'text-accent-text'
                    )}
                  >
                    <Icon name={item.icon} size={19} strokeWidth={active ? 2 : 1.75} />
                  </span>
                  {item.label}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
