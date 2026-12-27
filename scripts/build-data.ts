/**
 * Merges the hand-written route files (data/routes, data/curated) with the parser output
 * (data/generated) into what the site ships:
 *
 *   src/generated/core.json   everything the engine needs (bundled)
 *   src/generated/s2t.json    Simplified → Traditional table covering exactly the shipped text
 *   public/data/rites.json    encyclopedia of rites / events (lazy-loaded)
 *   public/data/cards.json    card database (lazy-loaded)
 *
 * The pictures of the cards (public/cards) come from `npm run wiki:images`; the lexicon in core.json says which words of
 * the text they belong to.
 *
 * Run with `npm run data`.  Fails loudly when a route file references something that does not exist.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';
import { cardNames } from '../data/curated/cardnames';
import { fruit, ladderOverrides } from '../data/curated/fruit';
import { groups } from '../data/curated/groups';
import { shopEffects } from '../data/curated/shop';
import type { EndingDef, RouteFile, VariantDef } from '../data/dsl';
import { all, any, alive, legit, M, need, plan, avoid } from '../data/dsl';
import cards from '../data/routes/cards';
import dragon from '../data/routes/dragon';
import dragoneye from '../data/routes/dragoneye';
import escape from '../data/routes/escape';
import gods from '../data/routes/gods';
import misc from '../data/routes/misc';
import rebellion from '../data/routes/rebellion';
import { describe, leaves } from '../src/engine/describe';
import { leanRange } from '../src/engine/fruit';
import { cardKind } from '../src/engine/names';
import type { CardFace, CardLexicon, CardLook, Cond, CoreData, Ending, EndingVariant, FruitRule, Hazard, Milestone, Requirement, Tier } from '../src/engine/types';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GEN = path.join(ROOT, 'data/generated');
const read = <T>(name: string): T => JSON.parse(fs.readFileSync(path.join(GEN, name), 'utf8')) as T;

interface GenEnding {
  name: string;
  tier: Tier;
  ids: number[];
  variants: { label: string | null; cond: string; tier?: Tier }[];
}
interface GenRite {
  id: number | string | null;
  key: string;
  title: string;
  page: string;
  kind: string;
  [k: string]: unknown;
}
interface GenCard {
  id: number;
  name: string;
  type: string;
  rare?: number;
  title?: string;
  tags?: Record<string, number>;
}

const genEndings = read<GenEnding[]>('endings.json');
const genRites = read<GenRite[]>('rites.json');
const genCards = read<GenCard[]>('cards.json');
const genLadder = read<CoreData['ladder']>('ladder.json');
const genShop = read<{ name: string; kind: string; target: string; price: number | null; note: string }[]>('shop.json');
const genSolutions = read<CoreData['sultan']['solutions']>('sultan_solutions.json');
const genMeta = read<{ source: string; latestRevision: string; counts: Record<string, number> }>('meta.json');
const genGodhood = read<CoreData['godhood']>('godhood.json');
/** looks: [label, rarity, picture, name on the card] */
const genArt = read<{ art: Record<string, string>; looks: Record<string, [string, number, string, string][]> }>('card_art.json');
const redirects = read<Record<string, string>>('redirects.json');
const wikiTitles = new Set(read<string[]>('titles.json'));
const pageExists = (title: string) => wikiTitles.has(title) || title in redirects;

const files: RouteFile[] = [rebellion, dragon, escape, cards, gods, dragoneye, misc];
const problems: string[] = [];
const warn: string[] = [];

for (const o of ladderOverrides) {
  const opts = genLadder.chars.find((c) => c.name === o.name)?.options.filter((x) => x.action === o.action) ?? [];
  if (opts.length !== 1) problems.push(`ladder override ${o.name}/${o.action}: expected one option, found ${opts.length}`);
  else Object.assign(opts[0], o.set);
}

/* ------------------------------------------------------------------ milestones, facts, hazards */

const milestones: Record<string, Milestone> = {};
const facts: CoreData['facts'] = {};
const hazards: Hazard[] = [];
for (const f of files) {
  for (const m of f.milestones) {
    if (milestones[m.id]) problems.push(`duplicate milestone ${m.id}`);
    milestones[m.id] = {
      id: m.id,
      route: f.route.id,
      title: m.title,
      how: m.how,
      requires: m.requires ?? null,
      closedBy: m.closedBy ?? null,
      window: m.window ?? null,
      rites: m.rites ?? [],
      wiki: m.wiki ?? f.route.sources[0],
      grants: m.grants ?? [],
      risk: m.risk ?? null,
      ...(m.optional ? { optional: true } : {}),
    };
  }
  for (const x of f.facts ?? []) facts[x.id] = { ...x, route: f.route.id };
  for (const h of f.hazards ?? []) hazards.push({ ...h, route: f.route.id });
}
const names = { milestones, facts };

/* ------------------------------------------------------------------ endings */

function toRequirement(r: Cond | Requirement): Requirement {
  if ('kind' in r && 'label' in r && 'cond' in r) return r as Requirement;
  return { label: describe(r as Cond, names), kind: 'state', cond: r as Cond };
}

function toVariant(v: VariantDef): EndingVariant {
  return {
    label: v.label ?? null,
    how: v.how,
    requires: (v.requires ?? []).map(toRequirement),
    avoid: v.avoid ?? [],
    steps: v.steps ?? [],
    tips: v.tips ?? [],
    sources: v.sources ?? [],
    ...(v.fruit ? { fruit: v.fruit } : {}),
  };
}

const REBEL_CHAIN = ['造反.于黎明前', '造反.集结部队', '造反.誓师', '造反.攻城', '造反.击败苏丹', '造反.帷幕之后', '造反.阶梯', '造反.果实'];
const DRAGON_CHAIN = [
  '屠龙.阿迪莱留队',
  '屠龙.酒与肉',
  '屠龙.与龙相关的会面',
  '屠龙.双人线',
  '屠龙.屠龙之书',
  '屠龙.梦中的考验',
  '屠龙.双人准备',
  '屠龙.屠龙的勇行',
  '屠龙.致命一击',
  '屠龙.龙头的归属',
  '屠龙.试刃之锋',
  '造反.帷幕之后',
  '造反.阶梯',
  '造反.果实',
];
const LEGIT_MS: Record<string, string> = {
  金征服: '造反.正当性·金征服',
  弑君的计划: '造反.正当性·弑君的计划',
  革命的计划: '造反.正当性·革命的计划',
  誓言之证: '造反.正当性·誓言之证',
};
const GROUP_OF: Record<string, string> = { 金征服: 'rebel-conquest', 弑君的计划: 'rebel-conquest', 革命的计划: 'rebel-revolution', 誓言之证: 'rebel-oath', 火龙头颅: 'dragon' };
const display = (who: string) => (who === '流浪剑客' ? '希尔希纳（流浪剑客）' : who);

const sameCond = (a: Cond, b: Cond) => JSON.stringify(a) === JSON.stringify(b);
const opposite = (a: Cond, b: Cond) =>
  'char' in a && 'char' in b && 'is' in a && 'is' in b && a.char === b.char && [a.is, b.is].sort().join() === 'alive,dead';
const say = (c: Cond) => ('char' in c && 'tag' in c ? `${c.char}是${c.tag}` : describe(c, names));

/**
 * Rules are matched top to bottom, so a row is only reached when the conditional rows above it (same seats, same
 * lean) do not apply: 征服之末 needs the protagonist not to be 邪恶化身, 终点的笑声 needs 善名 below 30, and so on.
 */
function complements(rule: FruitRule) {
  const mine = rule.when ?? [];
  const out = [];
  for (const p of fruit.rules.slice(0, fruit.rules.indexOf(rule))) {
    if (p.sultan !== rule.sultan || p.vizier !== rule.vizier || p.lean !== rule.lean || p.legit.join() !== rule.legit.join()) continue;
    if (!p.when && !p.promote) continue;
    if ((p.when ?? []).some((c) => mine.some((m) => opposite(c, m)))) continue;
    const rest = (p.when ?? []).filter((c) => !mine.some((m) => sameCond(c, m)));
    const text = rest.map(say).join('，且');
    if (p.promote?.length) out.push(avoid(`${text ? text + '时' : ''}在阶梯晋升${p.promote.map(display).join('、')}（会改走「${p.ending}」）`));
    else if (rest.length) out.push(avoid(`${text}（会改走「${p.ending}」）`, rest.length > 1 ? all(...rest) : rest[0]));
  }
  return out;
}

function ruleVariant(rule: FruitRule): VariantDef {
  const dragonHead = rule.legit.includes('火龙头颅');
  const legitCond = rule.legit.length > 1 ? any(...rule.legit.map(legit)) : legit(rule.legit[0]);
  const vizierText = rule.vizier === '*' ? '任意宰相' : rule.vizier === '其他' ? '其他角色任宰相' : `${display(rule.vizier)}任宰相`;
  const requires: (Cond | Requirement)[] = [need(`正当性：${rule.legit.join(' 或 ')}`, legitCond)];
  requires.push(need('打倒苏丹，完成「帷幕之后」', dragonHead ? all(M('屠龙.试刃之锋'), M('造反.帷幕之后')) : M('造反.帷幕之后')));
  for (const who of [rule.sultan, rule.vizier]) {
    if (who === '主角' || who === '*' || who === '其他') continue;
    requires.push(alive(who));
  }
  for (const c of rule.when ?? []) requires.push(c);
  for (const p of rule.promote ?? []) requires.push(plan(`阶梯：晋升${display(p)}`));
  requires.push(plan(`果实：${display(rule.sultan)}任苏丹，${vizierText}`));
  if (rule.lean !== '*') requires.push(plan(`阶梯＋果实的倾向落在「${rule.lean}」（${leanRange(rule.lean)}）`));
  const avoids = [];
  if (rule.sultan === '主角') avoids.push(avoid('信仰位不要放入百科全书目录（会改走「尽在书中」）'));
  if (dragonHead) avoids.push(avoid('龙的最期选了「与龙进行交易」', M('屠龙.与龙交易')));
  avoids.push(...complements(rule));
  const tips: string[] = [];
  if (rule.note) tips.push(rule.note);
  if (rule.vizier === '其他') tips.push('「其他角色」指奈费勒、梅姬、芮尔、阿里木以外的追随者。');
  if (dragonHead) tips.push('火龙头颅作正当性时只有主角能当苏丹，宰相只能是哲巴尔／阿迪莱／奈费勒／阿卜德／屠龙第四人。');
  const legitSteps = rule.legit.length === 1 && LEGIT_MS[rule.legit[0]] ? [LEGIT_MS[rule.legit[0]]] : [];
  return {
    label: `${rule.legit.join('／')}｜${display(rule.sultan)}苏丹＋${rule.vizier === '*' ? '任意宰相' : rule.vizier === '其他' ? '其他宰相' : display(rule.vizier) + '宰相'}`,
    how: `以${rule.legit.join('或')}为正当性造反成功；在「果实」让${display(rule.sultan)}任苏丹、${vizierText}，并使改革与传统的差值落在「${rule.lean}」。`,
    requires,
    avoid: avoids,
    steps: dragonHead ? DRAGON_CHAIN : [...legitSteps, ...REBEL_CHAIN],
    tips,
    sources: ['果实', '阶梯', '结局路线'],
    ...(rule.variant ? { wikiVariant: rule.variant } : {}),
    fruit: { legit: rule.legit, sultan: rule.sultan, vizier: rule.vizier, lean: rule.lean === '*' ? null : rule.lean, ...(rule.promote ? { promote: rule.promote } : {}) },
  };
}

const authored = new Map<string, EndingDef>();
for (const f of files) for (const e of f.endings) {
  if (authored.has(e.name)) problems.push(`ending authored twice: ${e.name}`);
  authored.set(e.name, e);
}
const routeOfEnding = new Map<string, string>();
for (const f of files) for (const e of f.endings) routeOfEnding.set(e.name, f.route.id);
for (const rule of fruit.rules) {
  const def = authored.get(rule.ending) ?? { name: rule.ending, group: GROUP_OF[rule.legit[0]], variants: [] };
  def.variants.push(ruleVariant(rule));
  authored.set(rule.ending, def);
  if (!routeOfEnding.has(rule.ending)) routeOfEnding.set(rule.ending, rule.legit.includes('火龙头颅') ? '屠龙' : '造反');
}

for (const rule of fruit.rules) {
  if (!rule.variant) continue;
  const g = genEndings.find((x) => x.name === rule.ending);
  const tier = g?.variants.find((w) => w.label === rule.variant)?.tier;
  if (g && tier && tier !== g.tier) rule.tier = tier;
}

const endings: Ending[] = [];
for (const g of genEndings) {
  const def = authored.get(g.name);
  if (!def) warn.push(`no authored data for ending ${g.name}`);
  // a page that rates its 差分 apart (人之国: 大胜 with 芮尔, 小胜 with 阿里木) passes the rating on to the matching variant
  const rated = new Map(g.variants.filter((w) => w.label && w.tier && w.tier !== g.tier).map((w) => [w.label as string, w.tier as Tier]));
  const variants = (def?.variants ?? []).map((v) => {
    const tier = v.wikiVariant ? rated.get(v.wikiVariant) : undefined;
    if (v.wikiVariant && !g.variants.some((w) => w.label === v.wikiVariant)) problems.push(`ending ${g.name}: the wiki page has no ${v.wikiVariant}`);
    return { ...toVariant(v), ...(tier ? { tier } : {}) };
  });
  for (const [label] of rated) {
    if (!(def?.variants ?? []).some((v) => v.wikiVariant === label)) problems.push(`ending ${g.name}: ${label} has a tier of its own but no variant is tied to it`);
  }
  endings.push({
    name: g.name,
    tier: g.tier,
    group: def?.group ?? 'fail',
    route: routeOfEnding.get(g.name) ?? '其他',
    ids: g.ids,
    wikiCond: g.variants,
    variants,
  });
}
for (const name of authored.keys()) if (!genEndings.some((g) => g.name === name)) problems.push(`authored ending not on the wiki: ${name}`);

/* ------------------------------------------------------------------ validation + reference collection */

const charNames = new Set(genCards.filter((c) => c.type === 'char').map((c) => c.name));
const itemNames = new Set(genCards.filter((c) => c.type !== 'char').map((c) => c.name));
const riteIds = new Set(genRites.map((r) => String(r.id)));
const shopNames = new Set(genShop.map((s) => s.name));
const groupIds = new Set(groups.map((g) => g.id));
const endingNames = new Set(genEndings.map((e) => e.name));
/** things the player ticks that are not literal cards */
const PSEUDO_ITEMS = new Set(['正神的面容（3 级以上）', '密神的面容（3 级以上）', '亘誓戒（革命）', '亘誓戒（星神）', '金血之证']);
const PSEUDO_CHARS = new Set(['主角', '屠龙第四人', '其他追随者']);

const charRefs = new Map<string, { tags: Set<string>; routes: Set<string> }>();
const itemRefs = new Map<string, Set<string>>();
const shopRefs = new Set<string>();

function check(c: Cond | null | undefined, where: string, route: string) {
  for (const leaf of leaves(c)) {
    if ('ms' in leaf && !milestones[leaf.ms]) problems.push(`${where}: unknown milestone ${leaf.ms}`);
    if ('fact' in leaf && !facts[leaf.fact] && !/^正当性=/.test(leaf.fact)) problems.push(`${where}: unknown fact ${leaf.fact}`);
    if ('char' in leaf) {
      if (!charNames.has(leaf.char) && !PSEUDO_CHARS.has(leaf.char)) problems.push(`${where}: unknown character ${leaf.char}`);
      const ref = charRefs.get(leaf.char) ?? { tags: new Set<string>(), routes: new Set<string>() };
      if ('tag' in leaf) ref.tags.add(leaf.tag);
      ref.routes.add(route);
      charRefs.set(leaf.char, ref);
    }
    if ('item' in leaf) {
      if (!itemNames.has(leaf.item) && !PSEUDO_ITEMS.has(leaf.item)) problems.push(`${where}: unknown item ${leaf.item}`);
      const set = itemRefs.get(leaf.item) ?? new Set<string>();
      set.add(route);
      itemRefs.set(leaf.item, set);
    }
    if ('shop' in leaf) {
      if (!shopNames.has(leaf.shop)) problems.push(`${where}: unknown shop item ${leaf.shop}`);
      shopRefs.add(leaf.shop);
    }
  }
}

for (const m of Object.values(milestones)) {
  check(m.requires, `milestone ${m.id}`, m.route);
  check(m.closedBy, `milestone ${m.id}`, m.route);
  for (const r of m.rites) if (!riteIds.has(String(r))) problems.push(`milestone ${m.id}: unknown rite ${r}`);
  for (const g of m.grants) {
    const [kind, rest] = [g.slice(0, g.indexOf(':')), g.slice(g.indexOf(':') + 1)];
    if (!['fact', 'item', 'ms', 'char', 'tag', 'legit'].includes(kind)) problems.push(`milestone ${m.id}: bad grant ${g}`);
    if (kind === 'fact' && !facts[rest]) problems.push(`milestone ${m.id}: grants unknown fact ${rest}`);
    if (kind === 'ms' && !milestones[rest]) problems.push(`milestone ${m.id}: grants unknown milestone ${rest}`);
    if (kind === 'item') {
      if (!itemNames.has(rest) && !PSEUDO_ITEMS.has(rest)) problems.push(`milestone ${m.id}: grants unknown item ${rest}`);
      const set = itemRefs.get(rest) ?? new Set<string>();
      set.add(m.route);
      itemRefs.set(rest, set);
    }
    if (kind === 'tag' || kind === 'char') {
      const [who, what] = rest.split('=');
      if (!charNames.has(who) && !PSEUDO_CHARS.has(who)) problems.push(`milestone ${m.id}: grants for unknown character ${who}`);
      const ref = charRefs.get(who) ?? { tags: new Set<string>(), routes: new Set<string>() };
      if (kind === 'tag') ref.tags.add(what);
      ref.routes.add(m.route);
      charRefs.set(who, ref);
    }
    if (kind === 'legit' && !fruit.legitimacies.includes(rest as never)) problems.push(`milestone ${m.id}: bad legitimacy ${rest}`);
  }
  if (m.wiki && !pageExists(m.wiki)) problems.push(`milestone ${m.id}: wiki page not found: ${m.wiki}`);
}
for (const f of files) {
  for (const s of f.route.sources) if (!pageExists(s)) problems.push(`route ${f.route.id}: wiki page not found: ${s}`);
  for (const h of f.hazards ?? []) if (h.wiki && !pageExists(h.wiki)) problems.push(`hazard ${h.id}: wiki page not found: ${h.wiki}`);
  for (const x of f.facts ?? []) if (x.wiki && !pageExists(x.wiki)) problems.push(`fact ${x.id}: wiki page not found: ${x.wiki}`);
}
for (const e of endings) {
  if (!groupIds.has(e.group)) problems.push(`ending ${e.name}: unknown group ${e.group}`);
  e.variants.forEach((v, i) => {
    const where = `ending ${e.name}#${i}`;
    for (const r of v.requires) check(r.cond, where, e.route);
    for (const a of v.avoid) check(a.cond, where, e.route);
    for (const s of v.steps) if (!milestones[s]) problems.push(`${where}: unknown step ${s}`);
    for (const s of v.sources) if (!pageExists(s)) problems.push(`${where}: wiki page not found: ${s}`);
  });
}
for (const h of hazards) {
  check(h.when, `hazard ${h.id}`, h.route);
  for (const n of h.endings ?? []) if (!endingNames.has(n)) problems.push(`hazard ${h.id}: unknown ending ${n}`);
}
for (const l of fruit.legitimacies) check(fruit.legitimacySource[l], `legitimacy ${l}`, '造反');
for (const s of fruit.sultans) check(s.cond, `sultan ${s.id}`, '造反');
for (const v of fruit.viziers) check(v.cond, `vizier ${v.id}`, '造反');
for (const r of fruit.rules) {
  if (!endingNames.has(r.ending)) problems.push(`fruit rule: unknown ending ${r.ending}`);
  for (const c of r.when ?? []) check(c, `fruit rule ${r.ending}`, '造反');
}
for (const f of fruit.fears) if (!itemNames.has(f.item) && !PSEUDO_ITEMS.has(f.item)) warn.push(`fear item not a card: ${f.item}`);
for (const f of fruit.faiths) if (!itemNames.has(f.item)) warn.push(`faith item not a card: ${f.item}`);


/* ------------------------------------------------------------------ shop */

const shopGrants: Record<string, string[]> = {};
for (const [name, eff] of Object.entries(shopEffects)) {
  if (!shopNames.has(name)) problems.push(`shop effect for unknown item ${name}`);
  if (eff.grants) shopGrants[name] = eff.grants;
  for (const g of eff.grants ?? []) {
    const rest = g.slice(g.indexOf(':') + 1).split('=')[0];
    if (g.startsWith('char:') && !charNames.has(rest)) problems.push(`shop effect ${name}: unknown character ${rest}`);
    if (g.startsWith('item:') && !itemNames.has(rest)) problems.push(`shop effect ${name}: unknown item ${rest}`);
  }
}
for (const name of shopRefs) if (!shopEffects[name]) problems.push(`shop item ${name} is used in a condition but has no entry in data/curated/shop.ts`);
const shop = genShop.map((s) => ({ ...s, relevant: !!shopEffects[s.name], why: shopEffects[s.name]?.why ?? '' }));

/* ------------------------------------------------------------------ output */

const srcDir = path.join(ROOT, 'src');
const sourceText = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((ent) => {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) return ent.name === 'generated' ? [] : sourceText(p);
    return /\.(tsx?|css)$/.test(ent.name) ? [fs.readFileSync(p, 'utf8')] : [];
  });
const uiText = [...sourceText(srcDir), fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')];

const tagsOf = (name: string) => Object.keys(genCards.find((c) => c.type === 'char' && c.name === name)?.tags ?? {});
const parts: Omit<CoreData, 'lexicon'> = {
  meta: {
    source: genMeta.source,
    latestRevision: genMeta.latestRevision,
    builtAt: new Date().toISOString().slice(0, 10),
    counts: { ...genMeta.counts, milestones: Object.keys(milestones).length, hazards: hazards.length },
  },
  routes: files.map((f) => f.route),
  groups,
  milestones,
  facts,
  endings,
  hazards,
  chars: [...charRefs.entries()]
    .map(([name, ref]) => ({ name, tags: [...ref.tags], routes: [...ref.routes], base: tagsOf(name).filter((t) => ref.tags.has(t)) }))
    .sort((a, b) => b.routes.length - a.routes.length || a.name.localeCompare(b.name, 'zh')),
  items: [...itemRefs.entries()].map(([name, routes]) => ({ name, routes: [...routes] })).sort((a, b) => a.name.localeCompare(b.name, 'zh')),
  shop,
  shopGrants,
  ladder: genLadder,
  fruit,
  godhood: genGodhood,
  sultan: { solutions: genSolutions, ranks: ['金', '银', '铜', '石'], types: ['纵欲', '奢靡', '征服', '杀戮'] },
};
const core: CoreData = { ...parts, lexicon: buildLexicon([JSON.stringify(parts), JSON.stringify(genRites), ...uiText].join('\n')) };

/** Which cards the shipped text names, and the pictures to show for them. */
function buildLexicon(text: string): CardLexicon {
  const RARITY = ['', '石', '铜', '银', '金'];
  const pictures = new Set(fs.readdirSync(path.join(ROOT, 'public/cards')).map((f) => f.replace(/\.webp$/, '')));
  const needPicture = (art: string, who: string) => {
    if (!pictures.has(art)) problems.push(`${who}: public/cards/${art}.webp is missing (npm run wiki:images)`);
  };
  /** 战士（男） → 男战士, 双胞胎（教领） → 教领, 铜品级B → 铜 */
  const label = (tab: string) => tab.replace(/^双胞胎（(.+)）$/, '$1').replace(/^(.+)（(男|女)）$/, '$2$1').replace(/品[级质][A-Z]?$/, '');

  const byName = new Map<string, GenCard[]>();
  for (const c of [...genCards].sort((a, b) => a.id - b.id)) {
    if (c.title === '未启用' || !genArt.art[c.id] || c.name === '？') continue; // cut from the game, nothing to show, or no name
    byName.set(c.name, [...(byName.get(c.name) ?? []), c]);
  }
  const faceOf = (name: string): CardFace | undefined => {
    const same = byName.get(name);
    if (!same) return undefined;
    const main = same[0];
    const kind = cardKind(main.type, main.tags);
    const face: CardFace = { name, art: genArt.art[main.id], rare: main.rare ?? 4, kind };
    if (main.title && main.title !== name) face.title = main.title;
    if (main.tags && '金色文字' in main.tags) face.gold = true;
    if (pageExists(name)) face.page = name;
    if (kind === 'sultan') return { ...face, rare: 4 }; // one picture on four plates
    const rares = [...new Set(same.filter((c) => genArt.art[c.id] === face.art).map((c) => c.rare ?? 4))].sort();
    if (rares.length > 1) face.rares = rares;
    const looks: CardLook[] = [];
    const seen = new Set([face.art]);
    const add = (tab: string, rare: number, art: string) => {
      if (seen.has(art)) return;
      seen.add(art);
      looks.push({ art, rare, kind, label: label(tab) });
    };
    for (const c of same) {
      add(RARITY[c.rare ?? 4], c.rare ?? 4, genArt.art[c.id]);
      for (const [tab, rare, art] of genArt.looks[c.id] ?? []) add(tab, rare, art);
    }
    for (const [tab, rare, art] of genArt.looks[cardNames.more[name]] ?? []) add(tab, rare, art);
    if (looks.length) face.looks = looks;
    return face;
  };

  const faces: Record<string, CardFace> = {};
  const put = (key: string, face: CardFace) => {
    for (const x of [face, ...(face.looks ?? [])]) needPicture(x.art, key);
    faces[key] = face;
  };
  const wanted = new Set([...Object.values(cardNames.aliases), ...Object.values(cardNames.pages)]);
  for (const name of byName.keys()) if (wanted.has(name) || text.includes(name)) put(name, faceOf(name)!);
  for (const [name, id] of Object.entries(cardNames.more)) if (!faces[name] || !genArt.looks[id]) problems.push(`cardnames: more looks for ${name}: nothing under ${id}`);
  for (const [key, x] of Object.entries(cardNames.looks)) {
    const base = faceOf(x.card);
    const look = base?.looks?.find((l) => l.label === x.look);
    if (!base || !look) {
      problems.push(`cardnames: ${key}: ${x.card} has no look ${x.look}`);
      continue;
    }
    const rest: CardLook = { art: base.art, rare: base.rare, kind: base.kind, label: x.rest };
    put(key, { ...base, name: x.name ?? key, art: look.art, rare: look.rare, looks: [rest, ...base.looks!.filter((l) => l !== look)] });
  }
  for (const [key, g] of Object.entries(cardNames.groups)) {
    const members = g.cards.map((n) => faceOf(n)).filter((f): f is CardFace => !!f);
    if (members.length !== g.cards.length) problems.push(`cardnames: group ${key} lists a card without a picture`);
    const looks = members.map(({ art, rare, kind, gold, name }): CardLook => ({ art, rare, kind, label: name, ...(gold ? { gold } : {}) }));
    put(key, { ...looks[0], name: key, page: g.page, group: true, looks, label: undefined });
  }

  const listed = (names: string[], what: string) =>
    names.filter((n) => {
      if (!faces[n] && !cardNames.aliases[n]) problems.push(`cardnames: ${what} ${n} is not a card with a picture that the text mentions`);
      return !!faces[n];
    });
  for (const [word, card] of Object.entries({ ...cardNames.aliases, ...cardNames.pages })) if (!faces[card]) problems.push(`cardnames: ${word} → ${card}: no such card`);
  const special = new Set([...cardNames.generic, ...cardNames.careful, ...Object.keys(cardNames.aliases)]);
  const auto = [...listed(cardNames.short, 'short name'), ...Object.keys(faces).filter((n) => n.length > 2 && !special.has(n))];
  if (faces['苏丹']) auto.push('苏丹');
  else problems.push('cardnames: 苏丹 has no picture');
  const careful = listed(cardNames.careful, 'careful name');
  listed(cardNames.quiet, 'quiet name');
  return { faces, auto, careful, aliases: cardNames.aliases, pages: cardNames.pages, skip: cardNames.skip, quiet: cardNames.quiet };
}

if (problems.length) {
  console.error(problems.map((p) => '  ✗ ' + p).join('\n'));
  throw new Error(`${problems.length} problem(s) in the route data`);
}

const outDir = path.join(ROOT, 'src/generated');
const pubDir = path.join(ROOT, 'public/data');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(pubDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'core.json'), JSON.stringify(core));
fs.writeFileSync(path.join(pubDir, 'rites.json'), JSON.stringify(genRites));
fs.writeFileSync(
  path.join(pubDir, 'cards.json'),
  JSON.stringify(genCards.map((c) => ({ ...c, ...(genArt.art[c.id] ? { art: genArt.art[c.id] } : {}) }))),
);

/* ------------------------------------------------------------------ Simplified → Traditional table */

const openccTW = OpenCC.Converter({ from: 'cn', to: 'tw' });
/**
 * OpenCC splits some of the game's wording at the wrong place (已经折断 → 已經摺斷, 征服卡 → 徵服卡, N 天后 → 天后…).
 * These replacements, applied to its output, were collected by reading every suspicious conversion in the corpus;
 * 台 and 娘 are simply the forms people in Taiwan write.
 */
const TW_FIXES: [string, string][] = [
  ['已經摺', '已經折'], ['手摺半', '手折半'], ['徵服', '征服'], ['出徵', '出征'], ['孃', '娘'],
  ['天后', '天後'], ['大王后續', '大王後續'], ['乙太后', '乙太後'],
  ['最多隻能', '最多只能'], ['要是隻有', '要是只有'], ['還是隻給', '還是只給'], ['回答隻影響', '回答只影響'],
  ['沒有隻放入', '沒有只放入'], ['一隻只', '一隻隻'], ['大小隻看', '大小只看'], ['無首隻存在', '無首只存在'], ['不單隻', '不單只'],
  ['號角里', '號角裡'], ['溫柔鄉里', '溫柔鄉裡'], ['岔路里', '岔路裡'],
  ['重復', '重複'], ['復制', '複製'], ['更復雜', '更複雜'], ['制造', '製造'],
  ['神明瞭', '神明了'], ['道明瞭', '道明了'], ['拉麵前', '拉面前'], ['乾點好事', '幹點好事'], ['新發型', '新髮型'],
  ['大陸游歷', '大陸遊歷'], ['依拉昇金', '依拉升金'], ['“徵”', '“征”'], ['徵旗', '征旗'], ['臺', '台'], ['絃', '弦'],
  ['賽裡曼', '賽里曼'], ['克馬裡', '克馬里'],
  ['併入聖', '並入聖'], ['併成功', '並成功'], ['併不困難', '並不困難'], ['併成為', '並成為'], ['併為你', '並為你'], ['燬', '毀'],
  ['譭', '毀'],
  ['喂她草', '餵她草'], ['喂獅子', '餵獅子'], ['剋制', '克制'], ['鏈條卷在', '鏈條捲在'], ['負所托', '負所託'], ['驚歎', '驚嘆'], ['療愈', '療癒'],
];
const toTW = (s: string): string => TW_FIXES.reduce((acc, [a, b]) => (acc.includes(a) ? acc.split(a).join(b) : acc), openccTW(s));
const CJK = /[\u3400-\u9fff]+/g;
const corpus = new Set<string>();
const addText = (s: string) => {
  for (const m of s.match(CJK) ?? []) corpus.add(m);
};
const walk = (v: unknown) => {
  if (typeof v === 'string') addText(v);
  else if (Array.isArray(v)) v.forEach(walk);
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) {
      addText(k);
      walk(x);
    }
};
walk(core);
walk(genRites);
walk(genCards);
uiText.forEach(addText);

const charMap = new Map<string, string>();
for (const run of corpus) for (const ch of run) if (!charMap.has(ch)) charMap.set(ch, toTW(ch));
const naive = (s: string) => [...s].map((c) => charMap.get(c) ?? c).join('');
const phrases = new Map<string, string>();
let unequal = 0;
for (const run of corpus) {
  const full = toTW(run);
  if (full === naive(run)) continue;
  const a = [...run];
  const b = [...full];
  if (a.length !== b.length) {
    unequal++;
    phrases.set(run, full);
    continue;
  }
  for (let i = 0; i < a.length; i++) {
    if ((charMap.get(a[i]) ?? a[i]) === b[i]) continue;
    // smallest window around i that converts, on its own, to what the full conversion produced
    let found = false;
    for (let len = 2; len <= 6 && !found; len++) {
      for (let start = Math.max(0, i - len + 1); start <= i && start + len <= a.length; start++) {
        const piece = a.slice(start, start + len).join('');
        const want = b.slice(start, start + len).join('');
        if (toTW(piece) === want) {
          phrases.set(piece, want);
          found = true;
          break;
        }
      }
    }
    if (!found) phrases.set(run, full);
  }
}
const maxPhrase = Math.max(1, ...[...phrases.keys()].map((k) => [...k].length));
const convert = (s: string) => {
  const cs = [...s];
  let out = '';
  for (let i = 0; i < cs.length; ) {
    let hit = false;
    for (let len = Math.min(maxPhrase, cs.length - i); len >= 2; len--) {
      const t = phrases.get(cs.slice(i, i + len).join(''));
      if (t) {
        out += t;
        i += len;
        hit = true;
        break;
      }
    }
    if (!hit) {
      out += charMap.get(cs[i]) ?? cs[i];
      i++;
    }
  }
  return out;
};
let mismatches = 0;
for (const run of corpus) {
  if (convert(run) !== toTW(run)) {
    phrases.set(run, toTW(run));
    mismatches++;
  }
}
const pairs = [...charMap.entries()].filter(([s, t]) => s !== t);

/* ---- search folding ---------------------------------------------------------------------------
 * A search must work whichever way the player writes a word: the Traditional text exactly as this
 * site displays it, Simplified, or another regional form (臺/台, 裏/裡, 爲/為 …).  So the text and the
 * query are both "folded": every character is replaced by one representative of all its written forms.
 * Two characters share a representative when
 *   1. this site's own conversion turns one into the other somewhere in the shipped text, or
 *   2. OpenCC converts one into the other as a single character, in any direction and region.
 * (1) makes "what you see is what you can search" hold by construction; tests/search.test.ts checks it.
 */
const parent = new Map<string, string>();
const find = (c: string): string => {
  let root = c;
  while (parent.has(root) && parent.get(root) !== root) root = parent.get(root)!;
  let cur = c;
  while (parent.has(cur) && parent.get(cur) !== root) {
    const next = parent.get(cur)!;
    parent.set(cur, root);
    cur = next;
  }
  return root;
};
const union = (a: string, b: string) => {
  const ra = find(a);
  const rb = find(b);
  if (ra === rb) return;
  // the smaller code point represents the class, so the table does not depend on visiting order
  if (ra.codePointAt(0)! < rb.codePointAt(0)!) parent.set(rb, ra);
  else parent.set(ra, rb);
};
const inCorpus = new Set<string>();
for (const run of corpus) {
  const a = [...run];
  const b = [...toTW(run)];
  for (const ch of a) inCorpus.add(ch);
  if (a.length !== b.length) continue;
  for (let i = 0; i < a.length; i++) {
    inCorpus.add(b[i]);
    if (a[i] !== b[i]) union(a[i], b[i]);
  }
}
const variantConverters = (
  [
    ['t', 'cn'],
    ['tw', 'cn'],
    ['hk', 'cn'],
    ['cn', 't'],
    ['cn', 'tw'],
    ['cn', 'hk'],
  ] as const
).map(([from, to]) => OpenCC.Converter({ from, to }));
for (const [lo, hi] of [
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
]) {
  for (let cp = lo; cp <= hi; cp++) {
    const ch = String.fromCodePoint(cp);
    for (const conv of variantConverters) {
      const out = conv(ch);
      if (out !== ch && [...out].length === 1) union(ch, out);
    }
  }
}
const classes = new Map<string, string[]>();
for (const ch of parent.keys()) {
  const root = find(ch);
  const list = classes.get(root);
  if (list) list.push(ch);
  else classes.set(root, [ch]);
}
let fold = '';
let foldClasses = 0;
for (const [root, members] of classes) {
  const all = members.includes(root) ? members : [root, ...members];
  if (!all.some((ch) => inCorpus.has(ch))) continue; // nothing in the shipped text is written with these
  foldClasses++;
  for (const ch of all) if (ch !== root) fold += ch + root;
}

fs.writeFileSync(
  path.join(outDir, 's2t.json'),
  JSON.stringify({ chars: pairs.map(([s, t]) => s + t).join(''), phrases: Object.fromEntries(phrases), fold }),
);

console.log(
  [
    `endings ${endings.length} (authored ${endings.filter((e) => e.variants.length).length}), milestones ${Object.keys(milestones).length}, hazards ${hazards.length}`,
    `characters ${core.chars.length}, items ${core.items.length}, shop-relevant ${shop.filter((s) => s.relevant).length}`,
    `s2t: ${pairs.length} characters, ${phrases.size} phrases (max ${maxPhrase}), ${unequal} unequal-length, ${mismatches} patched`,
    `search folding: ${foldClasses} groups of characters, ${[...fold].length / 2} variants`,
    `card names: ${Object.keys(core.lexicon.faces).length} with a picture, ${core.lexicon.auto.length} found in running text (${Math.round(JSON.stringify(core.lexicon).length / 1024)} KB)`,
    ...warn.map((w) => '  ! ' + w),
  ].join('\n'),
);
