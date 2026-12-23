import { Evaluator, isTrue, type Truth } from './logic';
import type { AvoidRule, Ending, EndingVariant, Requirement, Tier } from './types';

/**
 * ready   – every checkable prerequisite holds; only the final choices are left
 * open    – still reachable, prerequisites missing
 * blocked – some prerequisite can no longer be met in this run
 */
export type EndingStatus = 'ready' | 'open' | 'blocked';

export interface RequirementResult {
  req: Requirement;
  truth: Truth;
}

export interface AvoidResult {
  rule: AvoidRule;
  /** yes = violated for good, now = currently violated but can be undone */
  truth: Truth;
}

export interface VariantResult {
  variant: EndingVariant;
  index: number;
  status: EndingStatus;
  reqs: RequirementResult[];
  avoids: AvoidResult[];
  /** checkable requirements currently satisfied / total */
  met: number;
  total: number;
  /** labels of what makes it impossible (requirements that are `never`, avoid rules broken for good) */
  blockers: string[];
  /** avoid rules currently broken but recoverable */
  warnings: string[];
}

export interface EndingResult {
  ending: Ending;
  status: EndingStatus;
  best: VariantResult;
  variants: VariantResult[];
}

const TIER_ORDER: Tier[] = ['大胜', '小胜', '其他', '失败'];

/**
 * The ratings an ending can still get in this run, best first.  There is one, except where the wiki rates the
 * variants apart: 人之国 is a 大胜 with 芮尔 as vizier and a 小胜 with 阿里木.
 */
export function tiersOf(r: EndingResult): Tier[] {
  const live = r.variants.filter((v) => v.status !== 'blocked');
  const seen = new Set((live.length ? live : r.variants).map((v) => v.variant.tier ?? r.ending.tier));
  if (!seen.size) seen.add(r.ending.tier);
  return TIER_ORDER.filter((x) => seen.has(x));
}

/** The best of them: what the ending counts as when every ending is counted once. */
export const tierOf = (r: EndingResult): Tier => tiersOf(r)[0];

export function evalVariant(ev: Evaluator, variant: EndingVariant, index = 0): VariantResult {
  const reqs = variant.requires.map((req) => ({ req, truth: ev.eval(req.cond) }));
  const avoids = variant.avoid.map((rule) => ({ rule, truth: rule.cond ? ev.eval(rule.cond) : ('later' as Truth) }));
  const blockers = [
    ...reqs.filter((r) => r.truth === 'never').map((r) => `已做不到：${r.req.label}`),
    ...avoids.filter((a) => a.truth === 'yes').map((a) => `已经发生：${a.rule.label}`),
  ];
  const warnings = avoids.filter((a) => a.truth === 'now').map((a) => a.rule.label);
  const checkable = reqs.filter((r) => r.req.kind === 'state');
  const met = checkable.filter((r) => isTrue(r.truth)).length;
  let status: EndingStatus;
  if (blockers.length) status = 'blocked';
  else if (reqs.every((r) => isTrue(r.truth)) && warnings.length === 0) status = 'ready';
  else status = 'open';
  return { variant, index, status, reqs, avoids, met, total: checkable.length, blockers, warnings };
}

const RANK: Record<EndingStatus, number> = { ready: 0, open: 1, blocked: 2 };

export function evalEnding(ev: Evaluator, ending: Ending): EndingResult {
  const variants = ending.variants.map((v, i) => evalVariant(ev, v, i));
  if (variants.length === 0) {
    const empty: VariantResult = {
      variant: { label: null, how: '', requires: [], avoid: [], steps: [], tips: [], sources: [] },
      index: 0,
      status: 'open',
      reqs: [],
      avoids: [],
      met: 0,
      total: 0,
      blockers: [],
      warnings: [],
    };
    return { ending, status: 'open', best: empty, variants: [empty] };
  }
  const best = [...variants].sort((a, b) => {
    if (RANK[a.status] !== RANK[b.status]) return RANK[a.status] - RANK[b.status];
    const pa = a.total ? a.met / a.total : 1;
    const pb = b.total ? b.met / b.total : 1;
    return pb - pa || a.index - b.index;
  })[0];
  return { ending, status: best.status, best, variants };
}

export function evalAll(ev: Evaluator): EndingResult[] {
  return ev.data.endings.map((e) => evalEnding(ev, e));
}
