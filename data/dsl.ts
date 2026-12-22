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
export const legit = (l: Legitimacy): Cond => ({ fact: `正当性=${l}` });

/** A requirement with its own wording (otherwise the build script words the condition itself). */
export const need = (label: string, cond: Cond | null): Requirement => ({ label, kind: 'state', cond });
/** A choice to make when the time comes: listed in the guide, never counted as "missing". */
export const plan = (label: string, cond: Cond | null = null): Requirement => ({ label, kind: 'plan', cond });
export const avoid = (label: string, cond: Cond | null = null): AvoidRule => ({ label, cond });

/** Characters that can carry 命运的羁绊 (wiki: 逃离苏丹的游戏#命运的羁绊, 龙眼宝石). */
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
];
export const BOND = '命运的羁绊';
/** "at least n followers with 命运的羁绊" */
export const bonds = (n: number, except: string[] = []): Cond =>
  count(
    '>=',
    n,
    BOND_CHARS.filter((c) => !except.includes(c)).map((c) => tag(c, BOND)),
  );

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
  fruit?: { legit: Legitimacy[]; sultan: string; vizier: string; lean: Lean | null };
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
