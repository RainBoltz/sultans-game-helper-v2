/** Data model shared by the build script output (src/generated/core.json) and the engine. */

export type CmpOp = '>=' | '>' | '<=' | '<' | '==' | '!=';
export type StatName = '权势' | '善名' | '恶名' | '侠名' | '灵视' | '金币';
export type SultanType = '纵欲' | '奢靡' | '征服' | '杀戮';
export type SultanRank = '金' | '银' | '铜' | '石';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type Legitimacy = '金征服' | '弑君的计划' | '革命的计划' | '誓言之证' | '火龙头颅';
/** The companions chosen in the opening: 保守 = the three slaves (铁头, 快脚, 小圆), 激进 = the young noble 法拉杰. */
export type Opening = '保守' | '激进';

/** Condition expression (see docs/data-model.md). */
export type Cond =
  | { all: Cond[]; label?: string }
  | { any: Cond[]; label?: string }
  | { not: Cond }
  | { count: { of: Cond[]; op: CmpOp; value: number } }
  | { ms: string }
  | { fact: string }
  | { char: string; is: 'alive' | 'dead' | 'follower' | 'notFollower' }
  /** `living`: a dead character's tag no longer counts (someone who has to act, not a memory of what happened) */
  | { char: string; tag: string; living?: boolean }
  | { item: string; rank?: SultanRank }
  | { stat: StatName; op: CmpOp; value: number }
  | { sum: StatName[]; op: CmpOp; value: number }
  | { shop: string }
  | { day: { op: CmpOp; value: number } }
  | { sultanCard: { type: SultanType | '任意'; rank: SultanRank | '任意' } }
  | { cardsLeft: { op: CmpOp; value: number } }
  | { difficulty: Difficulty }
  | { opening: Opening };

export interface Milestone {
  id: string;
  route: string;
  title: string;
  how: string;
  requires: Cond | null;
  closedBy: Cond | null;
  window: string | null;
  rites: number[];
  wiki: string;
  /**
   * what ticking this step implies: `fact:<id>`, `item:<name>`, `ms:<id>`, `char:<name>=follower|dead`,
   * `tag:<name>=<tag>`, `legit:<Legitimacy>` (the legitimacy handed in at 于黎明前)
   */
  grants: string[];
  risk: string | null;
  /** optional steps are shown in guides but never block anything */
  optional?: boolean;
}

export interface FactDef {
  id: string;
  label: string;
  desc?: string;
  wiki?: string;
  route: string;
}

export interface Requirement {
  label: string;
  kind: 'state' | 'plan';
  cond: Cond | null;
}

export interface AvoidRule {
  label: string;
  cond: Cond | null;
}

export interface EndingVariant {
  label: string | null;
  /** set when the wiki rates this way of reaching the ending differently from the ending as a whole */
  tier?: Tier;
  how: string;
  requires: Requirement[];
  avoid: AvoidRule[];
  steps: string[];
  tips: string[];
  /** wiki pages this variant was written from (besides the ending's own page) */
  sources: string[];
  /** set for endings decided in 果实: lets the UI open the calculator pre-filled */
  fruit?: { legit: Legitimacy[]; sultan: string; vizier: string; lean: Lean | null; promote?: string[] };
}

export type Tier = '大胜' | '小胜' | '失败' | '其他';

export interface Ending {
  name: string;
  tier: Tier;
  group: string;
  route: string;
  /** game-internal ending numbers as listed on the wiki */
  ids: number[];
  /** the wiki's own wording of the conditions, one entry per 结局差分 */
  wikiCond: { label: string | null; cond: string; tier?: Tier }[];
  variants: EndingVariant[];
}

export interface Hazard {
  id: string;
  route: string;
  title: string;
  trigger: string;
  deadline?: string;
  consequence: string;
  fix: string;
  wiki?: string;
  /** when present the hazard is highlighted only while this holds */
  when?: Cond | null;
  /** endings this hazard leads to */
  endings?: string[];
}

export interface RouteInfo {
  id: string;
  title: string;
  summary: string;
  sources: string[];
  notes: string[];
}

export interface EndingGroup {
  id: string;
  title: string;
  blurb: string;
  /** shop item that gates the whole group, if any */
  gate?: string;
}

export interface ShopItem {
  name: string;
  kind: string;
  target: string;
  price: number | null;
  note: string;
  /** true when it changes what is reachable in a run */
  relevant: boolean;
  /** why it matters (empty for cosmetic / stat items) */
  why: string;
}

export type Lean = '传统' | '平衡' | '改革';

export interface LadderOption {
  action: 'promote' | 'execute';
  when: string;
  title: string;
  reform: number;
  tradition: number;
  effect: string;
  ending?: string;
  /** where the wiki disagrees with itself about this option */
  note?: string;
}

export interface LadderChar {
  name: string;
  options: LadderOption[];
  unusable?: boolean;
}

export interface LeanItem {
  name: string;
  reform: number;
  tradition: number;
}

export interface FruitRule {
  legit: Legitimacy[];
  sultan: string;
  /** a character name, '主角', '*' (anyone) or '其他' (anyone not named by a more specific rule) */
  vizier: string;
  lean: Lean | '*';
  when?: Cond[];
  /** characters that must be promoted in 阶梯 */
  promote?: string[];
  ending: string;
  /** which 结局差分 of the ending's wiki page this row is */
  variant?: string;
  /** filled in by the build when that 差分 is rated differently from the ending as a whole */
  tier?: Tier;
  note?: string;
}

export interface FruitData {
  legitimacies: Legitimacy[];
  legitimacySource: Record<Legitimacy, Cond>;
  sultans: { id: string; legit: Legitimacy[]; cond?: Cond | null; note?: string }[];
  viziers: { id: string; cond?: Cond | null; note?: string; onlyLegit?: Legitimacy[] }[];
  intrinsic: LeanItem[];
  fears: (LeanItem & { forceBalance?: boolean; item: string; note?: string })[];
  faiths: (LeanItem & { item: string; note?: string })[];
  statRules: { cond: string; title: string; reform: number; tradition: number; test: Cond }[];
  rules: FruitRule[];
}

export interface SultanSolutions {
  [type: string]: { intro: string; ranks: Record<string, string[]> };
}

export type CardKind = 'char' | 'gear' | 'thing' | 'sultan' | 'ruler';

/** One picture as the preview draws it: a figure on the plate of its rarity. */
export interface CardLook {
  /** file in public/cards */
  art: string;
  /** 1 石, 2 铜, 3 银, 4 金 */
  rare: number;
  /** decides the plate and the frame: people and equipment share theirs, 苏丹 himself (ruler) has a frame of his own */
  kind: CardKind;
  /** what tells this look apart: 宰相, 囚犯, 金 …; for a group the name of the card */
  label?: string;
  /** the name on the card is written in gold */
  gold?: boolean;
}

export interface CardFace extends CardLook {
  name: string;
  /** the card's own second line: 你的妻子, 消耗品 … */
  title?: string;
  /** the wiki has a page for it */
  page?: string;
  /** every rarity the card comes in with this same picture, when there is more than one */
  rares?: number[];
  /** other pictures the same card takes on in the course of a game */
  looks?: CardLook[];
  /** a wording for several cards: `looks` are its members, shown side by side */
  group?: boolean;
}

/** Everything needed to find card names in running text and to show their pictures (see src/engine/names.ts). */
export interface CardLexicon {
  /** cards that have a picture and are named somewhere on the site */
  faces: Record<string, CardFace>;
  /** names that mean the card wherever they stand */
  auto: string[];
  /** names that mean the card only when something is done with it (放入理性) */
  careful: string[];
  /** other wordings -> card */
  aliases: Record<string, string>;
  /** wiki pages that belong to a card but are called something else -> card (for links only) */
  pages: Record<string, string>;
  /** phrases that contain a name without meaning the card */
  skip: string[];
  /** names that are previewed but not marked in the text */
  quiet: string[];
}

export interface CoreData {
  meta: { source: string; latestRevision: string; builtAt: string; counts: Record<string, number> };
  routes: RouteInfo[];
  groups: EndingGroup[];
  milestones: Record<string, Milestone>;
  facts: Record<string, FactDef>;
  endings: Ending[];
  hazards: Hazard[];
  /** characters / items / tags that some condition depends on (drives the state editor) */
  chars: { name: string; tags: string[]; routes: string[]; base: string[] }[];
  items: { name: string; routes: string[] }[];
  shop: ShopItem[];
  /** what owning a fate-shop item implies at the start of a run (same syntax as Milestone.grants) */
  shopGrants: Record<string, string[]>;
  ladder: { stats: unknown[]; chars: LadderChar[]; tables: Record<string, LeanItem[]> };
  fruit: FruitData;
  /** 神与人: which side each character adds to, per divine legitimacy ('人' = 人性, '神' = 神性) */
  godhood: { legitimacies: string[]; chars: { name: string; v: string[] }[] };
  sultan: { solutions: SultanSolutions; ranks: SultanRank[]; types: SultanType[] };
  lexicon: CardLexicon;
}

/* ------------------------------------------------------------------ player state */

export type CharStatus = 'unknown' | 'follower' | 'dead';

export interface DeckState {
  /** unbroken cards still in the box or in hand, per type and rank */
  left: Record<SultanType, Record<SultanRank, number>>;
  /** the card currently drawn (must be broken before its deadline) */
  hand: { type: SultanType; rank: SultanRank; drawnDay: number | null }[];
}

export interface GameState {
  version: 2;
  name: string;
  difficulty: Difficulty;
  /** which companions the run started with; null = not answered yet */
  opening: Opening | null;
  day: number | null;
  stats: Record<StatName, number>;
  /** fate-shop items: true = active this run, false = not active, missing = not answered yet */
  shop: Record<string, boolean>;
  shopConfirmed: boolean;
  deck: DeckState | null;
  chars: Record<string, { status: CharStatus; tags: string[] }>;
  items: Record<string, boolean>;
  ms: Record<string, boolean>;
  facts: Record<string, boolean>;
  legitimacy: Legitimacy | null;
  /** endings the player is aiming for (shown on the dashboard) */
  pinned: string[];
  updatedAt: number;
}
