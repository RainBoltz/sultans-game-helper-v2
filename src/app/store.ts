import { useSyncExternalStore } from 'react';
import { applyGrants, defaultDeck, emptyState, normalizeState } from '../engine/state';
import type { GameState } from '../engine/types';
import { DATA } from './data';
import type { Lang } from './i18n';

export interface Settings {
  lang: Lang;
  theme: 'auto' | 'light' | 'dark';
  /** the welcome panel has been dismissed */
  welcomed: boolean;
}

export interface AppState {
  saves: Record<string, GameState>;
  order: string[];
  active: string;
  settings: Settings;
  /** endings the player has already collected in earlier runs */
  collected: Record<string, true>;
}

const KEY = 'sultan-game-helper:v1';
const DEFAULT_SETTINGS: Settings = { lang: 'tw', theme: 'auto', welcomed: false };

/** A fresh run: the wife is with you from day one, and base tags from the card database are pre-applied. */
export function newGame(name: string): GameState {
  const s = emptyState(name);
  for (const c of DATA.chars) if (c.base.length) s.chars[c.name] = { status: 'unknown', tags: [...c.base] };
  return s;
}

function initial(): AppState {
  const id = 's1';
  return { saves: { [id]: newGame('第一局') }, order: [id], active: id, settings: DEFAULT_SETTINGS, collected: {} };
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return initial();
    const p = JSON.parse(raw) as Partial<AppState>;
    const saves: Record<string, GameState> = {};
    for (const [id, s] of Object.entries(p.saves ?? {})) saves[id] = normalizeState(s);
    const order = (p.order ?? []).filter((id) => saves[id]);
    for (const id of Object.keys(saves)) if (!order.includes(id)) order.push(id);
    if (!order.length) return initial();
    const collected: Record<string, true> = {};
    for (const k of Object.keys(p.collected ?? {})) collected[k] = true;
    return {
      saves,
      order,
      active: p.active && saves[p.active] ? p.active : order[0],
      settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) },
      collected,
    };
  } catch {
    return initial();
  }
}

let app: AppState = load();
let storageOk = true;
const listeners = new Set<() => void>();
interface UndoEntry {
  save: string;
  state: GameState;
  label: string;
}
let undoStack: UndoEntry[] = [];
let toast: { id: number; text: string; undo: boolean } | null = null;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function emit() {
  try {
    localStorage.setItem(KEY, JSON.stringify(app));
    storageOk = true;
  } catch {
    storageOk = false;
  }
  listeners.forEach((l) => l());
}

function set(next: AppState) {
  app = next;
  emit();
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export const useApp = () => useSyncExternalStore(subscribe, () => app);
export const useGame = () => useSyncExternalStore(subscribe, () => app.saves[app.active]);
export const useSettings = () => useSyncExternalStore(subscribe, () => app.settings);
export const useToast = () => useSyncExternalStore(subscribe, () => toast);
export const useStorageOk = () => useSyncExternalStore(subscribe, () => storageOk);
export const getGame = () => app.saves[app.active];

function showToast(text: string, undo: boolean) {
  toast = { id: Date.now(), text, undo };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast = null;
    listeners.forEach((l) => l());
  }, 6000);
}

export function dismissToast() {
  toast = null;
  clearTimeout(toastTimer);
  listeners.forEach((l) => l());
}

/** Change the active save.  With a label the change is announced and can be undone. */
export function update(fn: (s: GameState) => GameState, label?: string) {
  const before = app.saves[app.active];
  const after = fn(before);
  if (after === before) return;
  if (label) {
    undoStack.push({ save: app.active, state: before, label });
    if (undoStack.length > 30) undoStack.shift();
    showToast(label, true);
  }
  set({ ...app, saves: { ...app.saves, [app.active]: after } });
}

export function undo() {
  const last = undoStack.pop();
  if (!last || !app.saves[last.save]) return;
  toast = null;
  set({ ...app, saves: { ...app.saves, [last.save]: last.state } });
}

/** Shop purchases change the starting deck and who is with you from day one. */
export function setShopItem(name: string, value: boolean | null) {
  update((s) => {
    const shop = { ...s.shop };
    if (value == null) delete shop[name];
    else shop[name] = value;
    let next: GameState = { ...s, shop, updatedAt: Date.now() };
    if (value && DATA.shopGrants[name]) next = applyGrants(next, DATA.shopGrants[name]);
    if (/苏丹卡\+$/.test(name) && s.deck) {
      // keep what the player already adjusted: only add / remove the extra card of that rank
      const rank = ({ 黄金: '金', 白银: '银', 青铜: '铜', 岩石: '石' } as const)[name.slice(0, 2) as '黄金'];
      const was = !!s.shop[name];
      const delta = (value ? 1 : 0) - (was ? 1 : 0);
      if (rank && delta) {
        const left = { ...s.deck.left };
        for (const t of Object.keys(left) as (keyof typeof left)[]) left[t] = { ...left[t], [rank]: Math.max(0, left[t][rank] + delta) };
        next = { ...next, deck: { ...s.deck, left } };
      }
    }
    return next;
  });
}

export function ensureDeck() {
  update((s) => (s.deck ? s : { ...s, deck: defaultDeck(s.shop), updatedAt: Date.now() }));
}

export function setSettings(p: Partial<Settings>) {
  set({ ...app, settings: { ...app.settings, ...p } });
}

export function toggleCollected(name: string) {
  const collected = { ...app.collected };
  if (collected[name]) delete collected[name];
  else collected[name] = true;
  set({ ...app, collected });
}

export function togglePinned(name: string) {
  update((s) => ({ ...s, pinned: s.pinned.includes(name) ? s.pinned.filter((x) => x !== name) : [...s.pinned, name], updatedAt: Date.now() }));
}

function freshId(): string {
  let n = app.order.length + 1;
  while (app.saves['s' + n]) n++;
  return 's' + n;
}

export function createSave(name: string, from?: GameState): string {
  const id = freshId();
  const state = from ? { ...normalizeState(from), name, updatedAt: Date.now() } : newGame(name);
  set({ ...app, saves: { ...app.saves, [id]: state }, order: [...app.order, id], active: id });
  undoStack = [];
  return id;
}

export function switchSave(id: string) {
  if (!app.saves[id] || id === app.active) return;
  undoStack = [];
  set({ ...app, active: id });
}

export function deleteSave(id: string) {
  if (!app.saves[id]) return;
  const saves = { ...app.saves };
  delete saves[id];
  const order = app.order.filter((x) => x !== id);
  if (!order.length) {
    const fresh = initial();
    set({ ...app, saves: fresh.saves, order: fresh.order, active: fresh.active });
    return;
  }
  set({ ...app, saves, order, active: app.active === id ? order[0] : app.active });
}

export function renameSave(id: string, name: string) {
  const s = app.saves[id];
  if (!s) return;
  set({ ...app, saves: { ...app.saves, [id]: { ...s, name: name.trim() || s.name } } });
}

export function exportSave(id: string): string {
  return JSON.stringify({ app: 'sultan-game-helper', version: 1, save: app.saves[id], collected: Object.keys(app.collected) }, null, 2);
}

/** Returns an error message, or null on success. */
export function importSave(text: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return '这不是有效的 JSON。请贴上从本站导出的内容。';
  }
  const obj = parsed as { app?: string; save?: unknown; collected?: unknown };
  const rawSave = obj && typeof obj === 'object' && 'save' in obj ? obj.save : parsed;
  if (!rawSave || typeof rawSave !== 'object' || !('ms' in (rawSave as object))) return '内容里找不到存档资料。';
  const state = normalizeState(rawSave);
  const id = freshId();
  const collected = { ...app.collected };
  if (Array.isArray(obj.collected)) for (const n of obj.collected) if (typeof n === 'string') collected[n] = true;
  set({ ...app, saves: { ...app.saves, [id]: state }, order: [...app.order, id], active: id, collected });
  undoStack = [];
  return null;
}

export function resetAll() {
  undoStack = [];
  set(initial());
}

export function notify(text: string) {
  showToast(text, false);
  listeners.forEach((l) => l());
}
