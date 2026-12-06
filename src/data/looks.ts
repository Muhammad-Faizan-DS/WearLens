import { useEffect, useState } from 'react';

// "My Looks": snapshots from the live try-on, kept in this browser. Photos are too big for
// localStorage, so they live in IndexedDB. Nothing is uploaded anywhere.
export interface Look {
  id: string;
  slug: string; // product the photo was taken in, or 'custom' for an uploaded top
  name?: string; // shown for uploaded tops, which aren't shop products
  color?: string; // colour key of the shop product; missing or '' is its main colour
  createdAt: number;
  image: Blob; // JPEG
}

// Slug used for looks taken in an uploaded top rather than a shop product.
export const CUSTOM_KEY = 'custom';

const DB_NAME = 'wearlens';
const STORE = 'looks';
// Downscaled before saving so a gallery of looks stays small.
const MAX_WIDTH = 900;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

let dbPromise: Promise<IDBDatabase> | null = null;
function openDb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = action(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = () => reject(tx.error);
      })
  );
}

async function downscale(image: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  if (bitmap.width <= MAX_WIDTH) {
    bitmap.close();
    return image;
  }
  const canvas = document.createElement('canvas');
  canvas.width = MAX_WIDTH;
  canvas.height = Math.round((bitmap.height / bitmap.width) * MAX_WIDTH);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? image), 'image/jpeg', 0.88));
}

export async function saveLook(slug: string, image: Blob, name?: string, color?: string) {
  const look: Look = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    slug,
    name,
    color,
    createdAt: Date.now(),
    image: await downscale(image),
  };
  await run('readwrite', (store) => store.put(look));
  notify();
  return look;
}

export async function listLooks() {
  const looks = await run<Look[]>('readonly', (store) => store.getAll());
  return looks.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteLook(id: string) {
  await run('readwrite', (store) => store.delete(id));
  notify();
}

export async function clearLooks() {
  await run('readwrite', (store) => store.clear());
  notify();
}

// All saved looks, newest first; `null` while loading. Updates when looks are added or removed.
export function useLooks() {
  const [looks, setLooks] = useState<Look[] | null>(null);
  useEffect(() => {
    let active = true;
    const load = () =>
      listLooks()
        .then((all) => active && setLooks(all))
        .catch(() => active && setLooks([]));
    load();
    listeners.add(load);
    return () => {
      active = false;
      listeners.delete(load);
    };
  }, []);
  return looks;
}

// Object URLs for showing looks as <img>, freed when the looks change or the page unmounts.
export function useLookUrls(looks: Look[] | null) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!looks) return;
    const next = Object.fromEntries(looks.map((look) => [look.id, URL.createObjectURL(look.image)]));
    setUrls(next);
    return () => Object.values(next).forEach((url) => URL.revokeObjectURL(url));
  }, [looks]);
  return urls;
}
