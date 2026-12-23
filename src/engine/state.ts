import { OPENING_FOLLOWERS, SULTAN_RANKS, SULTAN_TYPES } from './logic';
import type { CharStatus, Cond, CoreData, DeckState, GameState, Legitimacy, Opening, SultanRank, SultanType } from './types';

export const STAT_NAMES = ['权势', '善名', '恶名', '侠名', '灵视', '金币'] as const;

/** Card limit per sultan card: 7 days, 5 on the hardest difficulty (wiki: 游戏难度). */
export function cardDeadline(difficulty: GameState['difficulty']): number {
  return difficulty === 'hard' ? 5 : 7;
}

/** Base deck: per type 1 gold, 2 silver, 2 bronze, 2 stone (wiki: 牌盒); each 苏丹卡+ shop item adds one per type. */
export function defaultDeck(shop: Record<string, boolean> = {}): DeckState {
  const extra: Record<SultanRank, string> = { 金: '黄金苏丹卡+', 银: '白银苏丹卡+', 铜: '青铜苏丹卡+', 石: '岩石苏丹卡+' };
  const base: Record<SultanRank, number> = { 金: 1, 银: 2, 铜: 2, 石: 2 };
  const left = {} as DeckState['left'];
  for (const t of SULTAN_TYPES) {
    left[t] = {} as Record<SultanRank, number>;
    for (const r of SULTAN_RANKS) left[t][r] = base[r] + (shop[extra[r]] ? 1 : 0);
  }
  return { left, hand: [] };
}

export function emptyState(name = '我的存档'): GameState {
  return {
    version: 2,
    name,
    difficulty: 'normal',
    opening: null,
    day: null,
    stats: { 权势: 0, 善名: 0, 恶名: 0, 侠名: 0, 灵视: 0, 金币: 0 },
    shop: {},
    shopConfirmed: false,
    deck: null,
    chars: {},
    items: {},
    ms: {},
    facts: {},
    legitimacy: null,
    pinned: [],
    updatedAt: Date.now(),
  };
}

/**
 * Version 1 had one step for "正教.成为教领" (getting 纯净之神, which starts the descent) and one for the whole
 * tower.  They are now 神降开始 → 成为教领 → 觐见苏丹 → 神临之塔: carry the old ticks over to what they meant.
 */
function migrateV1(ms: Record<string, boolean>) {
  const tower = !!ms['正教.神临之塔'];
  if (ms['正教.成为教领'] || tower) {
    ms['正教.神降开始'] = true;
    if (tower) {
      ms['正教.成为教领'] = true;
      ms['正教.觐见苏丹'] = true;
    } else delete ms['正教.成为教领'];
  }
}

/** Accepts anything that was once saved/exported and returns a well-formed state. */
export function normalizeState(raw: unknown): GameState {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<GameState>;
  const out: GameState = {
    ...base,
    name: typeof r.name === 'string' ? r.name : base.name,
    difficulty: r.difficulty === 'easy' || r.difficulty === 'hard' ? r.difficulty : 'normal',
    opening: r.opening === '保守' || r.opening === '激进' ? r.opening : null,
    day: typeof r.day === 'number' && r.day >= 1 ? Math.floor(r.day) : null,
    stats: { ...base.stats },
    shop: {},
    shopConfirmed: !!r.shopConfirmed,
    deck: null,
    chars: {},
    items: {},
    ms: {},
    facts: {},
    legitimacy: (r.legitimacy as GameState['legitimacy']) ?? null,
    pinned: Array.isArray(r.pinned) ? r.pinned.filter((x) => typeof x === 'string') : [],
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : Date.now(),
  };
  for (const s of STAT_NAMES) {
    const v = (r.stats as Record<string, unknown> | undefined)?.[s];
    if (typeof v === 'number' && Number.isFinite(v)) out.stats[s] = v;
  }
  const bools = (src: unknown, dst: Record<string, boolean>, keepFalse: boolean) => {
    if (!src || typeof src !== 'object') return;
    for (const [k, v] of Object.entries(src as Record<string, unknown>)) {
      if (v === true) dst[k] = true;
      else if (v === false && keepFalse) dst[k] = false;
    }
  };
  bools(r.shop, out.shop, true);
  bools(r.items, out.items, false);
  bools(r.ms, out.ms, false);
  bools(r.facts, out.facts, false);
  if ((r as { version?: number }).version !== 2) migrateV1(out.ms);
  if (r.chars && typeof r.chars === 'object') {
    for (const [k, v] of Object.entries(r.chars as Record<string, { status?: CharStatus; tags?: unknown }>)) {
      if (!v || typeof v !== 'object') continue;
      const status: CharStatus = v.status === 'follower' || v.status === 'dead' ? v.status : 'unknown';
      const tags = Array.isArray(v.tags) ? v.tags.filter((x): x is string => typeof x === 'string') : [];
      if (status !== 'unknown' || tags.length) out.chars[k] = { status, tags };
    }
  }
  if (r.deck && typeof r.deck === 'object' && (r.deck as DeckState).left) {
    const d = defaultDeck();
    for (const t of SULTAN_TYPES)
      for (const k of SULTAN_RANKS) {
        const v = (r.deck as DeckState).left?.[t]?.[k];
        d.left[t][k] = typeof v === 'number' && v >= 0 ? Math.floor(v) : 0;
      }
    const hand = Array.isArray((r.deck as DeckState).hand) ? (r.deck as DeckState).hand : [];
    d.hand = hand
      .filter((h) => h && SULTAN_TYPES.includes(h.type) && SULTAN_RANKS.includes(h.rank))
      .map((h) => ({ type: h.type, rank: h.rank, drawnDay: typeof h.drawnDay === 'number' ? h.drawnDay : null }));
    out.deck = d;
  }
  return out;
}

/* ---------------------------------------------------------------- mutations (all return a new state) */

function touch(s: GameState): GameState {
  return { ...s, updatedAt: Date.now() };
}

/** Milestones that must already be done if `id` is done (only unambiguous prerequisites). */
export function impliedBy(data: CoreData, id: string, acc = new Set<string>()): Set<string> {
  const walk = (c: Cond | null | undefined) => {
    if (!c) return;
    if ('all' in c) c.all.forEach(walk);
    else if ('ms' in c && !acc.has(c.ms)) {
      acc.add(c.ms);
      walk(data.milestones[c.ms]?.requires);
    }
  };
  walk(data.milestones[id]?.requires);
  return acc;
}

/** Tick / untick a milestone.  Ticking also ticks its certain prerequisites and applies its `grants`. */
export function setMilestone(state: GameState, data: CoreData, id: string, done: boolean): GameState {
  const ms = { ...state.ms };
  if (!done) {
    delete ms[id];
    const undoLegit = (data.milestones[id]?.grants ?? []).some((g) => g === `legit:${state.legitimacy}`);
    return touch({ ...state, ms, legitimacy: undoLegit ? null : state.legitimacy });
  }
  const ids = [id, ...impliedBy(data, id)];
  let items = state.items;
  let chars = state.chars;
  let facts = state.facts;
  let legitimacy = state.legitimacy;
  for (const mid of ids) {
    if (ms[mid]) continue;
    ms[mid] = true;
    for (const g of data.milestones[mid]?.grants ?? []) {
      if (g.startsWith('ms:')) ms[g.slice(3)] = true;
      else if (g.startsWith('fact:')) facts = { ...facts, [g.slice(5)]: true };
      else if (g.startsWith('legit:')) legitimacy = g.slice(6) as Legitimacy;
      else if (mid === id && g.startsWith('item:')) items = { ...items, [g.slice(5)]: true };
      else if (g.startsWith('char:')) {
        const [name, st] = g.slice(5).split('=');
        const cur = chars[name] ?? { status: 'unknown' as CharStatus, tags: [] };
        if (st === 'dead') chars = { ...chars, [name]: { ...cur, status: 'dead' } };
        else if (st === 'follower' && cur.status !== 'dead' && mid === id) chars = { ...chars, [name]: { ...cur, status: 'follower' } };
      } else if (g.startsWith('tag:') && mid === id) {
        const [name, tag] = g.slice(4).split('=');
        const cur = chars[name] ?? { status: 'unknown' as CharStatus, tags: [] };
        if (!cur.tags.includes(tag)) chars = { ...chars, [name]: { ...cur, tags: [...cur.tags, tag] } };
      }
    }
  }
  return touch({ ...state, ms, items, chars, facts, legitimacy });
}

/** Applies grants that hold from the start of a run (fate-shop purchases). */
export function applyGrants(state: GameState, grants: string[]): GameState {
  let { items, chars } = state;
  for (const g of grants) {
    if (g.startsWith('item:')) items = { ...items, [g.slice(5)]: true };
    else if (g.startsWith('char:')) {
      const [name, st] = g.slice(5).split('=');
      const cur = chars[name] ?? { status: 'unknown' as CharStatus, tags: [] };
      if (st === 'follower' && cur.status === 'unknown') chars = { ...chars, [name]: { ...cur, status: 'follower' } };
    }
  }
  return touch({ ...state, items, chars });
}

/** Records the opening choice and marks its companions as followers (unless they were already answered). */
export function setOpening(state: GameState, opening: Opening | null): GameState {
  let chars = state.chars;
  for (const name of opening ? OPENING_FOLLOWERS[opening] : []) {
    const cur = chars[name] ?? { status: 'unknown' as CharStatus, tags: [] };
    if (cur.status === 'unknown') chars = { ...chars, [name]: { ...cur, status: 'follower' } };
  }
  return touch({ ...state, opening, chars });
}

export function setCharStatus(state: GameState, name: string, status: CharStatus): GameState {
  const cur = state.chars[name] ?? { status: 'unknown' as CharStatus, tags: [] };
  return touch({ ...state, chars: { ...state.chars, [name]: { ...cur, status } } });
}

export function toggleCharTag(state: GameState, name: string, tag: string, on: boolean): GameState {
  const cur = state.chars[name] ?? { status: 'unknown' as CharStatus, tags: [] };
  const tags = on ? [...new Set([...cur.tags, tag])] : cur.tags.filter((t) => t !== tag);
  return touch({ ...state, chars: { ...state.chars, [name]: { ...cur, tags } } });
}

export function setItem(state: GameState, name: string, on: boolean): GameState {
  const items = { ...state.items };
  if (on) items[name] = true;
  else delete items[name];
  return touch({ ...state, items });
}

export function setFact(state: GameState, id: string, on: boolean): GameState {
  const facts = { ...state.facts };
  if (on) facts[id] = true;
  else delete facts[id];
  return touch({ ...state, facts });
}

export function setShop(state: GameState, name: string, value: boolean | null): GameState {
  const shop = { ...state.shop };
  if (value == null) delete shop[name];
  else shop[name] = value;
  return touch({ ...state, shop });
}

export function setStat(state: GameState, stat: (typeof STAT_NAMES)[number], value: number): GameState {
  return touch({ ...state, stats: { ...state.stats, [stat]: Math.max(0, Math.round(value)) } });
}

export function setCardCount(state: GameState, type: SultanType, rank: SultanRank, n: number): GameState {
  const deck = state.deck ?? defaultDeck(state.shop);
  const left = { ...deck.left, [type]: { ...deck.left[type], [rank]: Math.max(0, Math.min(9, Math.round(n))) } };
  return touch({ ...state, deck: { ...deck, left } });
}

export function patch(state: GameState, p: Partial<GameState>): GameState {
  return touch({ ...state, ...p });
}
