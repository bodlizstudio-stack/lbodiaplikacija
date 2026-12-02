import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useApp } from '../store/AppContext';

/**
 * LBODI uses a single dark theme. This component pins <html data-theme="dark">,
 * keeps the document language in sync and registers the service worker.
 * Renders nothing.
 */
export function ThemeSync() {
  const { state } = useApp();
  const lang = state.settings.language;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-theme', 'dark');
    root.style.backgroundColor = '#0A0A0B';
    try {
      localStorage.removeItem('lbodi-theme');
    } catch {
      /* storage may be unavailable (private mode) */
    }
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.lang = lang === 'en' ? 'en' : 'sl';
  }, [lang]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    // Only register in production builds; avoids stale caches during development.
    if (typeof __DEV__ !== 'undefined' && __DEV__) return;
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }, []);

  return null;
}
