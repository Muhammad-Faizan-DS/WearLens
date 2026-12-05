import { useSyncExternalStore } from 'react';

// Light or dark theme. The visitor's choice is remembered; until they pick one the site
// follows their system setting. The class on <html> is first set by a small script in each
// index.html, before the page renders, so there's no flash of the wrong theme.
export type Theme = 'light' | 'dark';
const KEY = 'wearlens-theme';
const listeners = new Set<() => void>();

const systemTheme = (): Theme => (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

export const currentTheme = (): Theme => (document.documentElement.classList.contains('dark') ? 'dark' : 'light');

function apply(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0c0d10' : '#f5f6f9');
  listeners.forEach((listener) => listener());
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage unavailable: the choice lasts until the page is closed.
  }
  apply(theme);
}

if (typeof window !== 'undefined') {
  // Follow the system setting while the visitor hasn't chosen.
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => !storedTheme() && apply(systemTheme()));
  // Keep other open tabs in step.
  window.addEventListener('storage', (e) => e.key === KEY && apply(storedTheme() ?? systemTheme()));
}

export function useTheme() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    currentTheme
  );
}
