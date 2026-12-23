/**
 * Authoring helpers for the hand-written route files in data/routes.
 * Everything here is build-time only: scripts/build-data.ts turns the route files into src/generated/core.json.
 */
import type {
  AvoidRule,
  CmpOp,
  Cond,
  Difficulty,
  FactDef,
  Hazard,
  Lean,
  Legitimacy,
  Opening,
  Requirement,
  RouteInfo,
  StatName,
  SultanRank,
  SultanType,
} from '../src/engine/types';

export const M = (id: string): Cond => ({ ms: id });
export const F = (id: string): Cond => ({ fact: id });
export const all = (...c: Cond[]): Cond => ({ all: c });
export const any = (...c: Cond[]): Cond => ({ any: c });
export const not = (c: Cond): Cond => ({ not: c });
export const count = (op: CmpOp, value: number, of: Cond[]): Cond => ({ count: { of, op, value } });
export const alive = (name: string): Cond => ({ char: name, is: 'alive' });
export const dead = (name: string): Cond => ({ char: name, is: 'dead' });
export const follower = (name: string): Cond => ({ char: name, is: 'follower' });
export const tag = (name: string, t: string): Cond => ({ char: name, tag: t });
export const item = (name: string): Cond => ({ item: name });
export const stat = (s: StatName, op: CmpOp, value: number): Cond => ({ stat: s, op, value });
export const sum = (stats: StatName[], op: CmpOp, value: number): Cond => ({ sum: stats, op, value });
export const shop = (name: string): Cond => ({ shop: name });
export const day = (op: CmpOp, value: number): Cond => ({ day: { op, value } });
export const card = (type: SultanType | '任意' = '任意', rank: SultanRank | '任意' = '任意'): Cond => ({
  sultanCard: { type, rank },
});
export const cardsLeft = (op: CmpOp, value: number): Cond => ({ cardsLeft: { op, value } });
export const difficulty = (d: Difficulty): Cond => ({ difficulty: d });
/** the companions chosen in the opening (保守: 铁头、快脚、小圆; 激进: 法拉杰) */
export const opening = (o: Opening): Cond => ({ opening: o });
export const legit = (l: Legitimacy): Cond => ({ fact: `正当性=${l}` });

/** A requirement with its own wording (otherwise the build script words the condition itself). */
export const need = (label: string, cond: Cond | null): Requirement => ({ label, kind: 'state', cond });
/** A choice to make when the time comes: listed in the guide, never counted as "missing". */
export const plan = (label: string, cond: Cond | null = null): Requirement => ({ label, kind: 'plan', cond });
export const avoid = (label: string, cond: Cond | null = null): AvoidRule => ({ label, cond });

/** Characters that can carry 命运的羁绊 (wiki: 逃离苏丹的游戏#命运的羁绊, 龙眼宝石, 热娜人物事件, 最后的打磨). */
export const BOND_CHARS = [
  '梅姬',
  '鲁梅拉',
  '扎齐伊',
  '法图娜',
  '盖斯',
  '娜依拉',
  '法拉杰',
  '小圆',
  '铁头',
  '阿图娜尔',
  '法尔达克',
  '伊曼',
  '拜铃耶',
  '阿迪莱',
  '玛希尔',
  '马尔基娜',
  '热娜',
];
export const BOND = '命运的羁绊';
/** A bond that can still be used: the character has to be alive to be put into a rite. */
export const bond = (name: string): Cond => ({ char: name, tag: BOND, living: true });
/** "at least n living characters with 命运的羁绊" */
export const bonds = (n: number, except: string[] = []): Cond =>
  count(
    '>=',
    n,
    BOND_CHARS.filter((c) => !except.includes(c)).map(bond),
  );
/**
 * 你的代言人 has an outcome for these fourteen only: 梅姬 refuses, 阿迪莱's branch is marked as impossible
 * to trigger and 阿图娜尔 has none (wiki: 你的代言人).
 */
export const SPEAKER_CHARS = ['伊曼', '拜铃耶', '娜依拉', '盖斯', '法图娜', '扎齐伊', '鲁梅拉', '法尔达克', '铁头', '小圆', '法拉杰', '玛希尔', '马尔基娜', '热娜'];
export const speaker = (): Cond => count('>=', 1, SPEAKER_CHARS.map(bond));

export interface MsDef {
  id: string;
  title: string;
  how: string;
  requires?: Cond | null;
  closedBy?: Cond | null;
  window?: string;
  rites?: number[];
  wiki?: string;
  grants?: string[];
  risk?: string;
  optional?: boolean;
}

export interface VariantDef {
  label?: string;
  how: string;
  requires?: (Cond | Requirement)[];
  avoid?: AvoidRule[];
  steps?: string[];
  tips?: string[];
  sources?: string[];
  fruit?: { legit: Legitimacy[]; sultan: string; vizier: string; lean: Lean | null; promote?: string[] };
  /** the 结局差分 heading of the ending's wiki page this variant stands for, where the page rates its variants apart */
  wikiVariant?: string;
}

export interface EndingDef {
  name: string;
  group: string;
  variants: VariantDef[];
}

export interface RouteFile {
  route: RouteInfo;
  facts?: Omit<FactDef, 'route'>[];
  milestones: MsDef[];
  endings: EndingDef[];
  hazards?: Omit<Hazard, 'route'>[];
}
