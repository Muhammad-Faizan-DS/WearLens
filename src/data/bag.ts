import { useSyncExternalStore } from 'react';

// The shopping bag: a demo with no checkout, but it keeps what you add across pages and
// reloads (localStorage) so the counter in the nav means something.
export interface BagItem {
  slug: string;
  size: string;
  color?: string; // colour key; missing or '' is the main colour
  quantity: number;
}

const sameLine = (item: BagItem, slug: string, size: string, color: string) =>
  item.slug === slug && item.size === size && (item.color ?? '') === color;

const STORAGE_KEY = 'wearlens-bag';
const listeners = new Set<() => void>();
const EMPTY: BagItem[] = [];

function read(): BagItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed : EMPTY;
  } catch {
    return EMPTY;
  }
}

let items: BagItem[] = typeof window === 'undefined' ? EMPTY : read();

function write(next: BagItem[]) {
  items = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode or storage full: the bag still works for this page view.
  }
  listeners.forEach((listener) => listener());
}

// Keep tabs in sync: adding in one tab updates the counter in the others.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY) return;
    items = read();
    listeners.forEach((listener) => listener());
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function addToBag(slug: string, size: string, color = '') {
  const existing = items.find((item) => sameLine(item, slug, size, color));
  write(
    existing
      ? items.map((item) => (item === existing ? { ...item, quantity: item.quantity + 1 } : item))
      : [...items, { slug, size, color, quantity: 1 }]
  );
}

export function removeFromBag(slug: string, size: string, color = '') {
  write(items.filter((item) => !sameLine(item, slug, size, color)));
}

export function useBag() {
  return useSyncExternalStore(subscribe, () => items, () => EMPTY);
}

export function bagCount(bag: BagItem[]) {
  return bag.reduce((sum, item) => sum + item.quantity, 0);
}
