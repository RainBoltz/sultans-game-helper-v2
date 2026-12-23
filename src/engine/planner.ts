import { Evaluator, isTrue } from './logic';
import type { Cond, EndingVariant, Milestone } from './types';

export type StepState = 'done' | 'available' | 'waiting' | 'lost';

export interface PlanStep {
  id: string;
  ms: Milestone | null;
  state: StepState;
  /** nice to have for this plan: nothing the target needs depends on it */
  optional: boolean;
}

/** Does `c` name milestone `m` directly, or something only `m` hands out? */
function mentions(c: Cond | null | undefined, m: Milestone): boolean {
  if (!c) return false;
  if ('all' in c) return c.all.some((x) => mentions(x, m));
  if ('any' in c) return c.any.some((x) => mentions(x, m));
  if ('count' in c) return c.count.of.some((x) => mentions(x, m));
  if ('ms' in c) return c.ms === m.id;
  if ('fact' in c) return !!m.grants?.includes('fact:' + c.fact);
  if ('item' in c) return !!m.grants?.includes('item:' + c.item);
  return false;
}

export interface Plan {
  steps: PlanStep[];
  done: number;
  total: number;
  /** undone steps whose prerequisites are all met: what to do next */
  next: PlanStep[];
}

/**
 * Orders everything that still has to happen for a set of target conditions.
 * Curated step lists are respected where they agree with the dependency graph; prerequisites
 * that the list forgot are inserted in front of the step needing them.
 */
export class Planner {
  private costMemo = new Map<string, number>();
  private costStack = new Set<string>();

  constructor(private ev: Evaluator) {}

  /** Rough number of undone milestones needed to make `c` true (Infinity if impossible). */
  cost(c: Cond | null | undefined): number {
    if (!c) return 0;
    const t = this.ev.eval(c);
    if (isTrue(t)) return 0;
    if (t === 'never') return Infinity;
    if ('all' in c) return c.all.reduce((a, x) => a + this.cost(x), 0);
    if ('any' in c) return Math.min(...c.any.map((x) => this.cost(x)));
    if ('ms' in c) return this.msCost(c.ms);
    if ('fact' in c) return this.cheapestGranter('fact:' + c.fact) ?? this.cheapestGranter('legit:' + c.fact.replace(/^正当性=/, '')) ?? 1;
    if ('item' in c) return this.cheapestGranter('item:' + c.item) ?? 1;
    if ('count' in c) {
      const costs = c.count.of.map((x) => this.cost(x)).sort((a, b) => a - b);
      return costs.slice(0, c.count.value).reduce((a, x) => a + x, 0);
    }
    return 1;
  }

  private msCost(id: string): number {
    if (this.ev.done(id)) return 0;
    const memo = this.costMemo.get(id);
    if (memo != null) return memo;
    if (this.costStack.has(id)) return 0;
    if (this.ev.milestone(id) === 'never') return Infinity;
    this.costStack.add(id);
    const m = this.ev.data.milestones[id];
    const value = 1 + (m ? this.cost(m.requires) : 0);
    this.costStack.delete(id);
    this.costMemo.set(id, value);
    return value;
  }

  private cheapestGranter(key: string): number | null {
    const g = this.granters(key);
    return g.length ? Math.min(...g.map((x) => this.msCost(x))) : null;
  }

  private granterIndex: Map<string, string[]> | null = null;
  private granters(key: string): string[] {
    if (!this.granterIndex) {
      this.granterIndex = new Map();
      for (const m of Object.values(this.ev.data.milestones)) {
        for (const g of m.grants ?? []) {
          const list = this.granterIndex.get(g);
          if (list) list.push(m.id);
          else this.granterIndex.set(g, [m.id]);
        }
      }
    }
    return (this.granterIndex.get(key) ?? []).filter((g) => this.ev.milestone(g) !== 'never');
  }

  plan(targets: (Cond | null)[], curatedSteps: string[] = []): Plan {
    const order: string[] = [];
    const seen = new Set<string>();
    const visitMs = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      const m = this.ev.data.milestones[id];
      // lost steps are expanded too, so the guide shows where exactly the chain broke
      if (m && !this.ev.done(id)) visitCond(m.requires);
      order.push(id);
    };
    const planned = (c: Cond): boolean => {
      if ('ms' in c) return seen.has(c.ms);
      if ('all' in c) return c.all.length > 0 && c.all.every(planned);
      if ('any' in c) return c.any.some(planned);
      return false;
    };
    const cheapest = (ids: string[]) => [...ids].sort((a, b) => this.msCost(a) - this.msCost(b))[0];
    const visitCond = (c: Cond | null | undefined) => {
      if (!c) return;
      if ('all' in c) return c.all.forEach(visitCond);
      if ('any' in c) {
        if (isTrue(this.ev.eval(c))) return;
        // an alternative that is already part of the plan (e.g. the legitimacy this ending needs) wins
        if (c.any.some(planned)) return;
        const ranked = c.any.map((x) => ({ x, cost: this.cost(x) })).sort((a, b) => a.cost - b.cost);
        if (ranked.length && ranked[0].cost !== Infinity) visitCond(ranked[0].x);
        return;
      }
      if ('count' in c) {
        const ranked = c.count.of.map((x) => ({ x, cost: this.cost(x) })).sort((a, b) => a.cost - b.cost);
        ranked.slice(0, c.count.value).forEach((r) => r.cost !== Infinity && visitCond(r.x));
        return;
      }
      if ('ms' in c) return visitMs(c.ms);
      if ('fact' in c && !isTrue(this.ev.eval(c))) {
        const g = [...this.granters('fact:' + c.fact), ...this.granters('legit:' + c.fact.replace(/^正当性=/, ''))];
        if (g.some((x) => seen.has(x))) return;
        if (g.length) visitMs(cheapest(g));
        return;
      }
      if ('item' in c && !isTrue(this.ev.eval(c))) {
        const g = this.granters('item:' + c.item);
        if (g.length) visitMs(cheapest(g));
      }
    };
    // A lost step of the usual chain says where a blocked ending broke.  While the ending can still be
    // reached it only means "another way round is being taken": leave it out and let the targets below
    // pull in the branch that is still alive.
    const reachable = targets.every((c) => this.ev.eval(c) !== 'never');
    const usual = reachable ? curatedSteps.filter((id) => this.ev.done(id) || this.ev.milestone(id) !== 'never') : curatedSteps;
    usual.forEach(visitMs);
    targets.forEach(visitCond);
    const steps: PlanStep[] = order.map((id) => {
      const ms = this.ev.data.milestones[id] ?? null;
      let state: StepState;
      if (this.ev.done(id)) state = 'done';
      else if (this.ev.milestone(id) === 'never') state = 'lost';
      else if (!ms || this.ev.available(id)) state = 'available';
      else state = 'waiting';
      const needed = !!ms && (targets.some((c) => mentions(c, ms)) || order.some((other) => other !== id && mentions(this.ev.data.milestones[other]?.requires, ms)));
      return { id, ms, state, optional: !!ms?.optional && !needed };
    });
    const live = steps.filter((s) => s.state !== 'lost');
    return {
      steps,
      done: live.filter((s) => s.state === 'done').length,
      total: live.length,
      next: steps.filter((s) => s.state === 'available'),
    };
  }

  planVariant(variant: EndingVariant): Plan {
    return this.plan(
      variant.requires.map((r) => r.cond),
      variant.steps,
    );
  }
}
