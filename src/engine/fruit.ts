import { Evaluator, isTrue } from './logic';
import type { Cond, CoreData, FruitRule, GameState, LadderOption, Lean, Legitimacy } from './types';

export interface LadderPick {
  name: string;
  action: 'promote' | 'execute';
  /** index into the character's options of that action (some characters have conditional variants) */
  variant: number;
}

export interface FruitInput {
  legit: Legitimacy;
  sultan: string;
  vizier: string;
  faith: string | null;
  fear: string | null;
  picks: LadderPick[];
  /** which of the twin protagonists sat in 阶梯: false means the one placed in 果实 carries no ladder points */
  protagonistDidLadder: boolean;
}

export interface LeanLine {
  source: string;
  reform: number;
  tradition: number;
}

export interface FruitResult {
  reform: number;
  tradition: number;
  diff: number;
  lean: Lean;
  forcedBalance: boolean;
  lines: LeanLine[];
  ending: string | null;
  rule: FruitRule | null;
  /** problems with the chosen combination (slot rules of 果实) */
  problems: string[];
  /** characters executed/promoted that end the game on the spot */
  shortCircuit: string | null;
}

export const PROTAGONIST = '主角';

export function ladderOptions(data: CoreData, name: string, action: 'promote' | 'execute'): LadderOption[] {
  const c = data.ladder.chars.find((x) => x.name === name || x.name.split('/').includes(name));
  return c ? c.options.filter((o) => o.action === action) : [];
}

export function leanOf(diff: number): Lean {
  if (diff > 2) return '改革';
  if (diff < -2) return '传统';
  return '平衡';
}

function matches(rule: FruitRule, input: FruitInput, lean: Lean, ev: Evaluator, named: Set<string>): boolean {
  if (!rule.legit.includes(input.legit)) return false;
  if (rule.sultan !== '*' && rule.sultan !== input.sultan) return false;
  if (rule.vizier === '其他') {
    if (named.has(input.vizier)) return false;
  } else if (rule.vizier !== '*' && rule.vizier !== input.vizier) return false;
  if (rule.lean !== '*' && rule.lean !== lean) return false;
  if (rule.when && !rule.when.every((c) => isTrue(ev.eval(c)))) return false;
  if (rule.promote && !rule.promote.every((p) => input.picks.some((k) => k.name === p && k.action === 'promote'))) return false;
  return true;
}

/** Forward calculation of 阶梯 + 果实: which ending does this set of choices produce? */
export function resolveFruit(data: CoreData, state: GameState, input: FruitInput): FruitResult {
  const ev = new Evaluator(data, state);
  const f = data.fruit;
  const lines: LeanLine[] = [];
  const problems: string[] = [];
  let shortCircuit: string | null = null;
  const protagonistIn = input.sultan === PROTAGONIST || input.vizier === PROTAGONIST;

  // 阶梯: the protagonist in the "手握大权" seat collects the points
  const ladder: LeanLine[] = [];
  for (const r of f.statRules) {
    if (isTrue(ev.eval(r.test))) ladder.push({ source: `阶梯·${r.cond}`, reform: r.reform, tradition: r.tradition });
  }
  for (const p of input.picks) {
    const opts = ladderOptions(data, p.name, p.action);
    const o = opts[Math.min(p.variant, opts.length - 1)];
    if (!o) continue;
    if (o.ending) shortCircuit = shortCircuit ?? o.ending;
    ladder.push({ source: `${p.action === 'promote' ? '晋升' : '处刑'}·${p.name}${o.when ? `（${o.when}）` : ''}`, reform: o.reform, tradition: o.tradition });
  }
  if (protagonistIn && input.protagonistDidLadder) lines.push(...ladder);

  for (const who of [input.sultan, input.vizier]) {
    const alias = who === '流浪剑客' ? '希尔希纳' : who;
    const it = f.intrinsic.find((x) => x.name === who || x.name === alias);
    if (it) lines.push({ source: `${who}（人物倾向）`, reform: it.reform, tradition: it.tradition });
  }
  const faith = input.faith ? f.faiths.find((x) => x.item === input.faith) : null;
  if (faith) lines.push({ source: `信仰·${faith.name}`, reform: faith.reform, tradition: faith.tradition });
  const fear = input.fear ? f.fears.find((x) => x.item === input.fear) : null;
  if (fear) lines.push({ source: `${fear.name}`, reform: fear.reform, tradition: fear.tradition });

  const reform = lines.reduce((a, l) => a + l.reform, 0);
  const tradition = lines.reduce((a, l) => a + l.tradition, 0);
  const diff = reform - tradition;
  const forcedBalance = !!fear?.forceBalance && protagonistIn;
  const lean: Lean = forcedBalance ? '平衡' : leanOf(diff);

  // slot rules of 果实
  const sultanDef = f.sultans.find((s) => s.id === input.sultan);
  if (!sultanDef) problems.push(`${input.sultan} 不能担任苏丹`);
  else if (!sultanDef.legit.includes(input.legit)) problems.push(`以「${input.legit}」为正当性时，${input.sultan} 不能担任苏丹`);
  if (input.sultan === input.vizier) problems.push('苏丹与宰相不能是同一人');
  if (input.legit === '火龙头颅' && !['哲巴尔', '阿迪莱', '奈费勒', '阿卜德', '屠龙第四人'].includes(input.vizier))
    problems.push('火龙头颅：宰相只能是哲巴尔／阿迪莱／奈费勒／阿卜德／屠龙第四人');
  if (input.sultan === '流浪剑客' && ![PROTAGONIST, '伊曼', '拜铃耶'].includes(input.vizier))
    problems.push('希尔希纳（流浪剑客）为苏丹时，宰相只能是主角／伊曼／拜铃耶');
  if (input.vizier === '伊曼' && input.faith !== '完美世界' && input.legit !== '火龙头颅') problems.push('伊曼任宰相时信仰位必须放入完美世界');
  if (input.vizier === '拜铃耶' && input.faith !== '新世界' && input.legit !== '火龙头颅') problems.push('拜铃耶任宰相时信仰位必须放入新世界');
  if (input.faith === '新世界' && [input.sultan, input.vizier].some((x) => x === '奈费勒' || x === '伊曼')) problems.push('新世界与奈费勒、伊曼互斥');
  if (input.faith === '完美世界' && [input.sultan, input.vizier].includes('拜铃耶')) problems.push('完美世界与拜铃耶互斥');
  if (input.faith === '理性' && [input.sultan, input.vizier].some((x) => x === '伊曼' || x === '拜铃耶')) problems.push('理性与伊曼、拜铃耶互斥');
  if (input.faith === '星神的信仰' && input.legit !== '誓言之证') problems.push('只有正当性为誓言之证时才能放入星神的信仰');
  if (input.sultan !== PROTAGONIST && (fear?.forceBalance || input.faith === '百科全书目录'))
    problems.push('只有主角在苏丹位时，才能放入光明之眼、黑暗之眼或百科全书目录');
  if (!input.fear) problems.push('「让所有人都害怕你的东西」为必需槽位');

  let ending: string | null = null;
  let rule: FruitRule | null = null;
  if (shortCircuit) ending = shortCircuit;
  else if (!protagonistIn) ending = isTrue(ev.eval({ char: '梅姬', is: 'alive' })) ? '长夜将尽' : '无尽夜';
  else if (input.faith === '百科全书目录' && input.sultan === PROTAGONIST) ending = '尽在书中';
  else {
    const named = new Set(
      f.rules.filter((r) => r.legit.includes(input.legit) && r.sultan === input.sultan && !['*', '其他'].includes(r.vizier)).map((r) => r.vizier),
    );
    rule = f.rules.find((r) => matches(r, input, lean, ev, named)) ?? null;
    ending = rule?.ending ?? null;
  }
  return { reform, tradition, diff, lean, forcedBalance, lines, ending, rule, problems, shortCircuit };
}

/** Human-readable threshold description for a lean class. */
export function leanRange(lean: Lean): string {
  return lean === '改革' ? '改革 − 传统 > 2' : lean === '传统' ? '传统 − 改革 > 2' : '改革与传统相差 ≤ 2';
}

/** A simple suggestion: which promotions/executions move the balance toward `target` using living followers. */
export function suggestPicks(
  data: CoreData,
  state: GameState,
  base: Omit<FruitInput, 'picks'>,
  target: Lean,
  candidates: string[],
  keep: string[] = [],
): LadderPick[] {
  const picks: LadderPick[] = [];
  const result = () => resolveFruit(data, state, { ...base, picks });
  const want = (d: number) => (target === '改革' ? d > 2 : target === '传统' ? d < -2 : Math.abs(d) <= 2);
  const usable = candidates.filter((c) => c !== base.sultan && c !== base.vizier && c !== PROTAGONIST);
  const score = (o: LadderOption) => o.reform - o.tradition;
  for (const action of ['promote', 'execute'] as const) {
    if (action === 'execute' && target === '平衡') break; // do not kill people just to fine-tune a balance
    let r = result();
    while (!want(r.diff) && picks.filter((p) => p.action === action).length < 5) {
      const dir = target === '改革' ? 1 : target === '传统' ? -1 : r.diff > 0 ? -1 : 1;
      let best: { pick: LadderPick; gain: number } | null = null;
      for (const name of usable) {
        if (picks.some((p) => p.name === name)) continue;
        if (action === 'execute' && keep.includes(name)) continue;
        ladderOptions(data, name, action).forEach((o, variant) => {
          if (o.ending || o.when) return; // conditional variants need the player's judgement
          const gain = score(o) * dir;
          if (gain > 0 && (!best || gain > best.gain)) best = { pick: { name, action, variant }, gain };
        });
      }
      if (!best) break;
      picks.push((best as { pick: LadderPick }).pick);
      r = result();
    }
    if (want(result().diff)) break;
  }
  return picks;
}

export type { Cond };
