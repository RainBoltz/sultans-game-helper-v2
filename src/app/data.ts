import { useEffect, useState } from 'react';
import raw from '../generated/core.json?raw';
import type { CoreData, Ending, Milestone } from '../engine/types';

export const DATA = JSON.parse(raw) as CoreData;

export const WIKI_BASE = DATA.meta.source;
export function wikiUrl(page: string): string {
  const [title, anchor] = page.split('#');
  return WIKI_BASE + encodeURIComponent(title).replace(/%2F/g, '/') + (anchor ? '#' + encodeURIComponent(anchor) : '');
}

/** ASCII ids for the address bar */
export const endingSlug = (e: Ending) => 'e' + e.ids[0];
export const ENDING_BY_NAME = new Map(DATA.endings.map((e) => [e.name, e]));
export const ENDING_BY_SLUG = new Map(DATA.endings.map((e) => [endingSlug(e), e]));
export const ROUTE_SLUG: Record<string, string> = { 造反: 'rebellion', 屠龙: 'dragon', 逃亡: 'escape', 折卡: 'cards', 神: 'gods', 龙眼: 'dragoneye', 其他: 'misc' };
export const ROUTE_BY_SLUG = new Map(DATA.routes.map((r) => [ROUTE_SLUG[r.id] ?? r.id, r]));
export const GROUP_BY_ID = new Map(DATA.groups.map((g) => [g.id, g]));

export const MS_BY_ROUTE = new Map<string, Milestone[]>();
for (const m of Object.values(DATA.milestones)) {
  const list = MS_BY_ROUTE.get(m.route) ?? [];
  list.push(m);
  MS_BY_ROUTE.set(m.route, list);
}

/* ------------------------------------------------------------------ lazily loaded encyclopedia */

export interface RiteSlot {
  k: string;
  n: string;
  v: string;
  d?: string;
}
export interface Rite {
  kind: 'rite' | 'event';
  id: number | null;
  key: string;
  title: string;
  page: string;
  sec?: string;
  pre?: string;
  trigger?: string;
  cond?: string;
  limit?: string;
  cost?: string;
  auto?: string;
  repeat?: string;
  tips?: string[];
  slots?: RiteSlot[];
  checks?: string[];
  options?: { t: string; r: string }[];
  result?: string;
  timeout?: string;
  note?: string;
  prejudge?: string;
  enemy?: string;
  next?: string[];
  prev?: string[];
  ends?: string[];
  /** other wiki pages that describe the same entry, in words that differ from the ones kept here */
  alt?: string[];
}
export interface GameCard {
  id: number;
  name: string;
  type: 'char' | 'item' | 'sudan';
  title?: string;
  rare?: number;
  tags?: Record<string, number>;
  /** its picture, a file in public/cards */
  art?: string;
}
export interface Encyclopedia {
  rites: Rite[];
  byKey: Map<string, Rite>;
  cards: GameCard[];
}

let pending: Promise<Encyclopedia> | null = null;
let cardsById: Map<number, GameCard> | null = null;
/** A card of the encyclopedia by its number, once the encyclopedia has been loaded. */
export const loadedCard = (id: number): GameCard | undefined => cardsById?.get(id);

export function loadEncyclopedia(): Promise<Encyclopedia> {
  if (!pending) {
    const base = import.meta.env.BASE_URL;
    const get = async <T,>(file: string): Promise<T> => {
      // the single-file offline build carries the data inside the page (see scripts/build-single.ts)
      const inline = document.getElementById('inline-' + file.replace(/\.json$/, ''))?.textContent;
      if (inline) return JSON.parse(inline) as T;
      const res = await fetch(`${base}data/${file}`);
      if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
      return (await res.json()) as T;
    };
    pending = Promise.all([get<Rite[]>('rites.json'), get<GameCard[]>('cards.json')])
      .then(([rites, cards]) => {
        cardsById = new Map(cards.map((c) => [c.id, c]));
        return { rites, cards, byKey: new Map(rites.map((r) => [r.key, r])) };
      })
      .catch((err) => {
        pending = null; // allow a retry
        throw err;
      });
  }
  return pending;
}

export type Loadable<T> = { status: 'idle' | 'loading' } | { status: 'ready'; value: T } | { status: 'error'; message: string };

/** Loads the encyclopedia the first time `want` is true; the second value retries after a failure. */
export function useEncyclopedia(want: boolean): [Loadable<Encyclopedia>, () => void] {
  const [state, setState] = useState<Loadable<Encyclopedia>>({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!want) return;
    let alive = true;
    setState((s) => (s.status === 'ready' ? s : { status: 'loading' }));
    loadEncyclopedia().then(
      (value) => alive && setState({ status: 'ready', value }),
      (err: unknown) => alive && setState({ status: 'error', message: err instanceof Error ? err.message : String(err) }),
    );
    return () => {
      alive = false;
    };
  }, [want, attempt]);
  return [state, () => setAttempt((n) => n + 1)];
}
