import type { CmpOp, Cond, CoreData, GameState, Legitimacy, Opening, SultanRank, SultanType } from './types';

/**
 * Four-valued truth used everywhere in the engine:
 *
 *  yes   – true and cannot become false any more (a finished step, a dead character…)
 *  now   – true at the moment, but the player could still lose it
 *  later – not true yet, still achievable
 *  never – can no longer become true in this run
 */
export type Truth = 'yes' | 'now' | 'later' | 'never';

export const isTrue = (t: Truth) => t === 'yes' || t === 'now';

export function and(list: Truth[]): Truth {
  if (list.includes('never')) return 'never';
  if (list.includes('later')) return 'later';
  return list.includes('now') ? 'now' : 'yes';
}

export function or(list: Truth[]): Truth {
  if (list.includes('yes')) return 'yes';
  if (list.includes('now')) return 'now';
  return list.includes('later') ? 'later' : 'never';
}

export function not(t: Truth): Truth {
  switch (t) {
    case 'yes':
      return 'never';
    case 'now':
      return 'later';
    case 'later':
      return 'now';
    case 'never':
      return 'yes';
  }
}

export function cmp(a: number, op: CmpOp, b: number): boolean {
  switch (op) {
    case '>=':
      return a >= b;
    case '>':
      return a > b;
    case '<=':
      return a <= b;
    case '<':
      return a < b;
    case '==':
      return a === b;
    case '!=':
      return a !== b;
  }
}

/** A quantity that can only grow (the day counter). */
function growing(value: number, op: CmpOp, target: number): Truth {
  const ok = cmp(value, op, target);
  switch (op) {
    case '>=':
    case '>':
      return ok ? 'yes' : 'later';
    case '<=':
    case '<':
      return ok ? 'now' : 'never';
    case '==':
      return ok ? 'now' : value < target ? 'later' : 'never';
    case '!=':
      return ok ? (value > target ? 'yes' : 'now') : 'later';
  }
}

/** A quantity that can only shrink (unbroken sultan cards). */
function shrinking(value: number, op: CmpOp, target: number): Truth {
  const ok = cmp(value, op, target);
  switch (op) {
    case '<=':
    case '<':
      return ok ? 'yes' : 'later';
    case '>=':
    case '>':
      return ok ? 'now' : 'never';
    case '==':
      return ok ? 'now' : value > target ? 'later' : 'never';
    case '!=':
      return ok ? (value < target ? 'yes' : 'now') : 'later';
  }
}

export const SULTAN_TYPES: SultanType[] = ['纵欲', '奢靡', '征服', '杀戮'];
export const SULTAN_RANKS: SultanRank[] = ['金', '银', '铜', '石'];

export function cardsLeft(state: GameState): number | null {
  if (!state.deck) return null;
  let n = 0;
  for (const t of SULTAN_TYPES) for (const r of SULTAN_RANKS) n += state.deck.left[t]?.[r] ?? 0;
  return n;
}

function countCards(state: GameState, type: SultanType | '任意', rank: SultanRank | '任意'): number | null {
  if (!state.deck) return null;
  let n = 0;
  for (const t of SULTAN_TYPES) {
    if (type !== '任意' && t !== type) continue;
    for (const r of SULTAN_RANKS) {
      if (rank !== '任意' && r !== rank) continue;
      n += state.deck.left[t]?.[r] ?? 0;
    }
  }
  return n;
}

/** Who each opening choice puts in your hand on day one (wiki: 开场演出 · 初始追随者). */
export const OPENING_FOLLOWERS: Record<Opening, string[]> = { 保守: ['铁头', '快脚', '小圆'], 激进: ['法拉杰'] };
/** The two sets never appear among the followers of the same run (wiki: 主角). */
const OPENING_OF: Record<string, Opening> = Object.fromEntries(
  (Object.keys(OPENING_FOLLOWERS) as Opening[]).flatMap((o) => OPENING_FOLLOWERS[o].map((name) => [name, o])),
);

const LEGIT_FACT = /^正当性=(.+)$/;

/**
 * Evaluates conditions against one player state.  Create one per (data, state) pair:
 * results are memoised, so re-create it whenever the state changes.
 */
export class Evaluator {
  private msMemo = new Map<string, Truth>();
  private msStack = new Set<string>();
  private cycleHit = false;
  private factGranters = new Map<string, string[]>();
  private itemGranters = new Map<string, string[]>();

  constructor(
    readonly data: CoreData,
    readonly state: GameState,
  ) {
    for (const m of Object.values(data.milestones)) {
      for (const g of m.grants ?? []) {
        if (g.startsWith('fact:')) push(this.factGranters, g.slice(5), m.id);
        else if (g.startsWith('item:')) push(this.itemGranters, g.slice(5), m.id);
      }
    }
  }

  /** Has this milestone been reported as done? */
  done(id: string): boolean {
    return !!this.state.ms[id];
  }

  /** Is the milestone done / still doable / lost? */
  milestone(id: string): Truth {
    if (this.state.ms[id]) return 'yes';
    const memo = this.msMemo.get(id);
    if (memo) return memo;
    const m = this.data.milestones[id];
    if (!m) return 'later'; // referenced but not described: stay optimistic
    if (this.msStack.has(id)) {
      this.cycleHit = true; // dependency cycle: do not let it block anything
      return 'later';
    }
    this.msStack.add(id);
    let result: Truth = 'later';
    if (m.closedBy && isTrue(this.eval(m.closedBy))) result = 'never';
    else if (m.requires && this.eval(m.requires) === 'never') result = 'never';
    this.msStack.delete(id);
    // results computed while a cycle was being cut may be too optimistic for inner nodes: only cache clean ones
    if (!this.cycleHit || this.msStack.size === 0) this.msMemo.set(id, result);
    if (this.msStack.size === 0) this.cycleHit = false;
    return result;
  }

  /** Why a milestone can no longer be done (closedBy true, or an impossible prerequisite). */
  closedReason(id: string): 'closedBy' | 'requires' | null {
    const m = this.data.milestones[id];
    if (!m || this.state.ms[id]) return null;
    if (m.closedBy && isTrue(this.eval(m.closedBy))) return 'closedBy';
    if (m.requires && this.eval(m.requires) === 'never') return 'requires';
    return null;
  }

  /** Can the player do this milestone right now (prerequisites met, not closed, not done)? */
  available(id: string): boolean {
    const m = this.data.milestones[id];
    if (!m || this.state.ms[id]) return false;
    if (this.milestone(id) === 'never') return false;
    return !m.requires || isTrue(this.eval(m.requires));
  }

  legitimacy(l: Legitimacy): Truth {
    const chosen = this.state.legitimacy;
    if (chosen) return chosen === l ? 'yes' : 'never';
    const src = this.data.fruit.legitimacySource[l];
    if (!src) return 'later';
    return this.eval(src) === 'never' ? 'never' : 'later';
  }

  fact(id: string): Truth {
    const lm = LEGIT_FACT.exec(id);
    if (lm) return this.legitimacy(lm[1] as Legitimacy);
    if (this.state.facts[id]) return 'yes';
    const granters = this.factGranters.get(id);
    if (!granters) return 'later'; // nothing describes how to get it: cannot rule it out
    if (granters.some((g) => this.state.ms[g])) return 'yes';
    return granters.some((g) => this.milestone(g) !== 'never') ? 'later' : 'never';
  }

  eval(c: Cond | null | undefined): Truth {
    if (!c) return 'yes';
    if ('all' in c) return and(c.all.map((x) => this.eval(x)));
    if ('any' in c) return or(c.any.map((x) => this.eval(x)));
    if ('not' in c) return not(this.eval(c.not));
    if ('count' in c) {
      const ts = c.count.of.map((x) => this.eval(x));
      const sure = ts.filter(isTrue).length;
      const possible = ts.filter((t) => t !== 'never').length;
      const { op, value } = c.count;
      if (op === '>=' || op === '>') {
        if (cmp(sure, op, value)) return 'now';
        return cmp(possible, op, value) ? 'later' : 'never';
      }
      return cmp(sure, op, value) ? 'now' : 'later';
    }
    if ('ms' in c) return this.milestone(c.ms);
    if ('fact' in c) return this.fact(c.fact);
    if ('char' in c) {
      const ch = this.state.chars[c.char];
      const status = ch?.status ?? 'unknown';
      // a companion of the other opening never joins this run (unless the player says they are with them)
      const absent = this.state.opening != null && OPENING_OF[c.char] != null && OPENING_OF[c.char] !== this.state.opening && status === 'unknown';
      if ('tag' in c) {
        if (c.living && status === 'dead') return 'never';
        if (ch?.tags.includes(c.tag)) return 'now';
        return status === 'dead' || absent ? 'never' : 'later';
      }
      switch (c.is) {
        case 'alive':
          return status === 'dead' ? 'never' : 'now';
        case 'dead':
          return status === 'dead' ? 'yes' : 'later';
        case 'follower':
          return status === 'follower' ? 'now' : status === 'dead' || absent ? 'never' : 'later';
        case 'notFollower':
          return status === 'follower' ? 'later' : 'now';
      }
    }
    if ('item' in c) {
      if (this.state.items[c.item]) return 'now';
      const granters = this.itemGranters.get(c.item);
      if (!granters) return 'later';
      return granters.some((g) => this.milestone(g) !== 'never') ? 'later' : 'never';
    }
    if ('stat' in c) return cmp(this.state.stats[c.stat] ?? 0, c.op, c.value) ? 'now' : 'later';
    if ('sum' in c) {
      const total = c.sum.reduce((a, s) => a + (this.state.stats[s] ?? 0), 0);
      return cmp(total, c.op, c.value) ? 'now' : 'later';
    }
    if ('shop' in c) {
      const v = this.state.shop[c.shop];
      if (v === true) return 'yes';
      if (v === false || this.state.shopConfirmed) return 'never';
      return 'later';
    }
    if ('day' in c) {
      if (this.state.day == null) return 'later';
      return growing(this.state.day, c.day.op, c.day.value);
    }
    if ('sultanCard' in c) {
      const n = countCards(this.state, c.sultanCard.type, c.sultanCard.rank);
      if (n == null) return 'later';
      return n > 0 ? 'now' : 'never';
    }
    if ('cardsLeft' in c) {
      const n = cardsLeft(this.state);
      if (n == null) return 'later';
      return shrinking(n, c.cardsLeft.op, c.cardsLeft.value);
    }
    if ('difficulty' in c) return this.state.difficulty === c.difficulty ? 'yes' : 'never';
    if ('opening' in c) return this.state.opening == null ? 'later' : this.state.opening === c.opening ? 'yes' : 'never';
    return 'later';
  }
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
