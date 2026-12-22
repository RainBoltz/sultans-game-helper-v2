import { evalAll, type EndingResult, type VariantResult } from '../engine/endings';
import { cardsLeft, Evaluator, isTrue } from '../engine/logic';
import { Planner, type Plan } from '../engine/planner';
import { cardDeadline } from '../engine/state';
import type { Ending, GameState, Hazard } from '../engine/types';
import { DATA } from './data';
import { useGame } from './store';

/** `anytime`: a failure with nothing to prepare, it can simply happen */
export type DisplayStatus = 'ready' | 'open' | 'blocked' | 'anytime';

export interface Derived {
  state: GameState;
  ev: Evaluator;
  planner: Planner;
  results: EndingResult[];
  byName: Map<string, EndingResult>;
  /** victory endings only */
  counts: { reachable: number; ready: number; blocked: number; total: number; big: number; small: number };
  hazards: { hazard: Hazard; active: boolean }[];
  cards: number | null;
  plan(ending: Ending, variant: VariantResult): Plan;
}

export const isVictory = (e: Ending) => e.tier === '大胜' || e.tier === '小胜';

export function displayStatus(r: EndingResult): DisplayStatus {
  if (r.status === 'ready' && r.ending.tier === '失败' && r.best.total === 0) return 'anytime';
  return r.status;
}

const cache = new WeakMap<GameState, Derived>();

export function derive(state: GameState): Derived {
  const hit = cache.get(state);
  if (hit) return hit;
  const ev = new Evaluator(DATA, state);
  const planner = new Planner(ev);
  const results = evalAll(ev);
  const byName = new Map(results.map((r) => [r.ending.name, r]));
  const wins = results.filter((r) => isVictory(r.ending));
  const open = wins.filter((r) => r.status !== 'blocked');
  const plans = new Map<string, Plan>();
  const d: Derived = {
    state,
    ev,
    planner,
    results,
    byName,
    counts: {
      total: wins.length,
      reachable: open.length,
      ready: wins.filter((r) => r.status === 'ready').length,
      blocked: wins.length - open.length,
      big: open.filter((r) => r.ending.tier === '大胜').length,
      small: open.filter((r) => r.ending.tier === '小胜').length,
    },
    hazards: DATA.hazards.map((hazard) => ({ hazard, active: !!hazard.when && isTrue(ev.eval(hazard.when)) })),
    cards: cardsLeft(state),
    plan(ending, variant) {
      const key = `${ending.name}#${variant.index}`;
      let p = plans.get(key);
      if (!p) {
        p = planner.planVariant(variant.variant);
        plans.set(key, p);
      }
      return p;
    },
  };
  cache.set(state, d);
  return d;
}

export const useDerived = () => derive(useGame());

/** Days left for each card in hand (null when the player has not said when it was drawn). */
export function handDeadlines(state: GameState): { type: string; rank: string; left: number | null; index: number }[] {
  const limit = cardDeadline(state.difficulty);
  return (state.deck?.hand ?? []).map((h, index) => ({
    type: h.type,
    rank: h.rank,
    index,
    left: h.drawnDay != null && state.day != null ? limit - (state.day - h.drawnDay) : null,
  }));
}

/** How much of the quick setup has been filled in. */
export function setupProgress(state: GameState) {
  const anyChar = Object.values(state.chars).some((c) => c.status !== 'unknown');
  return [
    { id: 'basics', label: '难度与天数', done: state.day != null },
    { id: 'shop', label: '命运商店', done: state.shopConfirmed },
    { id: 'deck', label: '苏丹卡牌盒', done: state.deck != null },
    { id: 'people', label: '角色与数值', done: anyChar || Object.values(state.stats).some((v) => v > 0) },
    { id: 'progress', label: '主线进度', done: Object.keys(state.ms).length > 0 },
  ];
}
