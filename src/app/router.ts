import { useSyncExternalStore } from 'react';

/**
 * Hash routing with plain names only (`#endings`, `#ending-e283`, `#route-dragon`): a bare #name survives
 * every host this site may be embedded in, and needs no server configuration.
 */
export interface Route {
  name: string;
  arg: string;
}

const PAGES = ['home', 'setup', 'endings', 'ending', 'routes', 'route', 'state', 'deck', 'fruit', 'wiki', 'saves'];

export function parseHash(hash: string): Route {
  const h = decodeURIComponent(hash.replace(/^#\/?/, ''));
  if (!h) return { name: 'home', arg: '' };
  const i = h.indexOf('-');
  const name = i < 0 ? h : h.slice(0, i);
  if (!PAGES.includes(name)) return { name: 'home', arg: '' };
  return { name, arg: i < 0 ? '' : h.slice(i + 1) };
}

let current: Route = parseHash(typeof location === 'undefined' ? '' : location.hash);
const listeners = new Set<() => void>();
const scrollMemo = new Map<string, number>();
const keyOf = (r: Route) => (r.arg ? `${r.name}-${r.arg}` : r.name);

function apply(next: Route, restore: boolean) {
  if (next.name === current.name && next.arg === current.arg) return;
  scrollMemo.set(keyOf(current), window.scrollY);
  current = next;
  listeners.forEach((l) => l());
  const y = restore ? (scrollMemo.get(keyOf(next)) ?? 0) : 0;
  requestAnimationFrame(() => window.scrollTo(0, y));
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => apply(parseHash(location.hash), true));
}

export function navigate(to: string) {
  const hash = to.startsWith('#') ? to : '#' + to;
  const next = parseHash(hash);
  apply(next, false);
  try {
    // assigning the hash (rather than pushState) keeps embedding hosts that mirror the fragment in sync
    if (location.hash !== hash) location.hash = hash;
  } catch {
    /* sandboxed frames may refuse: routing still works in memory */
  }
}

export function useRoute(): Route {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}

export const href = (name: string, arg = '') => '#' + (arg ? `${name}-${arg}` : name);
