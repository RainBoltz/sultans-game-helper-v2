/**
 * The three text searches of the site (endings, encyclopedia, ladder characters) as plain functions.
 *
 * Text is compared in a folded form, so that a search works however the words are typed:
 *   - Simplified, Traditional and regional variants of a character are one character (see foldChar);
 *   - compatibility forms are unfolded: full-width letters and digits become plain ones;
 *   - letter case, spaces and punctuation are ignored: 「暗潮涌动•1」 is found by 「暗潮涌动1」;
 *   - Roman numerals are numbers: 「心灵之战Ⅵ」 is found by 「心灵之战6」, 「心灵之战VI」 or 「心灵之战Ⅵ」,
 *     and not by 「心灵之战Ⅷ」 just because VIII starts with VI.
 * A query may hold several words separated by spaces; every word has to be found, in any order.
 */
import type { Ending } from '../engine/types';
import type { GameCard, Rite } from './data';
import { foldChar } from './i18n';

const SKIP = /[\s\p{P}]/u;
const skipMemo = new Map<string, boolean>();
function skipped(ch: string): boolean {
  let v = skipMemo.get(ch);
  if (v === undefined) {
    v = SKIP.test(ch);
    skipMemo.set(ch, v);
  }
  return v;
}

/** Ⅰ … ⅿ, the Roman numerals that are characters of their own */
const isRoman = (cp: number) => cp >= 0x2160 && cp <= 0x217f;
const ROMAN_VALUE: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
function romanToNumber(letters: string): string {
  let total = 0;
  for (let i = 0; i < letters.length; i++) {
    const v = ROMAN_VALUE[letters[i]];
    if (!v) return letters;
    total += v < (ROMAN_VALUE[letters[i + 1]] ?? 0) ? -v : v;
  }
  return String(total);
}

/**
 * The folded form of `text`.  Line breaks are kept: they stop a word from matching across two fields.
 * With `at`, also records for every UTF-16 unit of the result the index in `text` it came from.
 */
function scan(text: string, at?: number[]): string {
  let out = '';
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!;
    if (cp >= 0x3400 && cp <= 0x9fff) {
      out += foldChar(text[i]);
      at?.push(i);
      i++;
    } else if (cp === 10) {
      out += '\n';
      at?.push(i);
      i++;
    } else if (isRoman(cp)) {
      let end = i + 1;
      while (end < text.length && isRoman(text.charCodeAt(end))) end++;
      const number = romanToNumber(text.slice(i, end).normalize('NFKC').toLowerCase());
      out += number;
      // the first digit stands for the first numeral, the last digit for the last one
      if (at) for (let k = 0; k < number.length; k++) at.push(k === number.length - 1 ? end - 1 : Math.min(i + k, end - 1));
      i = end;
    } else {
      const len = cp > 0xffff ? 2 : 1;
      const ch = text.slice(i, i + len);
      for (const c of cp < 0x80 ? ch : ch.normalize('NFKC')) {
        if (skipped(c)) continue;
        const f = foldChar(c).toLowerCase();
        out += f;
        if (at) for (let k = 0; k < f.length; k++) at.push(i);
      }
      i += len;
    }
  }
  return out;
}

export const fold = (text: string): string => scan(text);

/** One word of a query, in every form it may match in: as typed, and with typed Roman numerals as numbers. */
export type Term = string[];

const SMALL_ROMAN = /^x{0,3}(ix|iv|v?i{0,3})$/;
function alternatives(word: string): Term {
  const literal = fold(word);
  if (!literal) return [];
  // 「心灵之战VI」: letters that read as a Roman numeral (up to 39) and stand apart from other letters
  const numeric = literal.replace(/(^|[^a-z])([ivx]+)(?![a-z])/g, (m, lead: string, run: string) => (SMALL_ROMAN.test(run) ? lead + romanToNumber(run) : m));
  return numeric === literal ? [literal] : [literal, numeric];
}

export function queryTerms(q: string): Term[] {
  return q
    .split(/\s+/)
    .map(alternatives)
    .filter((t) => t.length > 0);
}

const has = (hay: string, term: Term) => term.some((form) => hay.includes(form));
export const hasAll = (hay: string, terms: Term[]) => terms.every((t) => has(hay, t));

const LINK = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g;
/** Wiki markup → the words a reader sees: `[[页面#节|显示]]` becomes `显示`. */
export function plain(s: string): string {
  return s.replace(LINK, (_m, target: string, label?: string) => (label ?? '').trim() || target.replace(/^[^#]*#/, '') || target);
}

/* ------------------------------------------------------------------ endings */

/**
 * Everything an ending can be looked up by: its name, how to get it, every condition, warning and tip,
 * and the wiki's own wording of the conditions.  `extra` is for what lives outside the ending itself
 * (the name of its group, the titles of its steps).
 */
export function endingText(e: Ending, extra: string[] = []): string {
  const parts: string[] = [e.name, e.tier, ...extra];
  for (const v of e.variants) {
    parts.push(v.label ?? '', v.tier ?? '', v.how, ...v.requires.map((r) => r.label), ...v.avoid.map((a) => a.label), ...v.tips);
    if (v.fruit) parts.push(v.fruit.legit.join('\n'), v.fruit.sultan, v.fruit.vizier, v.fruit.lean ?? '');
  }
  for (const w of e.wikiCond) parts.push(w.label ?? '', w.cond);
  return fold(plain(parts.filter(Boolean).join('\n')));
}

/* ------------------------------------------------------------------ encyclopedia */

export interface RiteIndex {
  title: string;
  page: string;
  /** every other field of the entry */
  body: string;
}

/** The labelled text of a rite, in the order the detail view shows it. */
export function riteFields(r: Rite): [label: string, text: string][] {
  const out: [string, string][] = [];
  const add = (label: string, text?: string | null) => {
    if (text) out.push([label, plain(text)]);
  };
  add('前置', r.pre);
  add('触发', r.trigger);
  add('条件', r.cond);
  add('前判', r.prejudge);
  for (const s of r.slots ?? []) add('槽位', `${s.k}${s.n} ${s.v}${s.d && s.d !== s.v ? ' ' + s.d : ''}`);
  add('敌方', r.enemy);
  for (const c of r.checks ?? []) add('检定', c);
  for (const o of r.options ?? []) add('选项', o.r ? `${o.t}：${o.r}` : o.t);
  add('结果', r.result);
  add('超时', r.timeout);
  for (const c of r.tips ?? []) add('提示', c);
  add('备注', r.note);
  if (r.ends?.length) add('可能进入的结局', r.ends.join('、'));
  return out;
}

export function indexRite(r: Rite): RiteIndex {
  return {
    title: fold(r.title),
    page: fold(r.page),
    body: fold(
      riteFields(r)
        .map(([, text]) => text)
        .join('\n'),
    ),
  };
}

const indexMemo = new WeakMap<Rite[], RiteIndex[]>();
/** The index of a list of rites, built the first time somebody searches it. */
export function riteIndex(rites: Rite[]): RiteIndex[] {
  let index = indexMemo.get(rites);
  if (!index) {
    index = rites.map(indexRite);
    indexMemo.set(rites, index);
  }
  return index;
}

export interface Snippet {
  label: string;
  before: string;
  hit: string;
  after: string;
}

/** Where in the entry a word was found, with a little of the text on both sides. */
export function riteSnippet(r: Rite, terms: Term[]): Snippet | null {
  const fields = riteFields(r);
  for (const term of terms) {
    for (const [label, text] of fields) {
      const at: number[] = [];
      const folded = scan(text, at);
      for (const form of term) {
        const pos = folded.indexOf(form);
        if (pos < 0) continue;
        const from = at[pos];
        const last = at[pos + form.length - 1];
        const to = last + (text.codePointAt(last)! > 0xffff ? 2 : 1);
        const start = Math.max(0, from - 14);
        const end = Math.min(text.length, to + 30);
        const clean = (x: string) => x.replace(/\s+/g, ' ');
        return {
          label,
          before: (start > 0 ? '…' : '') + clean(text.slice(start, from)),
          hit: clean(text.slice(from, to)),
          after: clean(text.slice(to, end)) + (end < text.length ? '…' : ''),
        };
      }
    }
  }
  return null;
}

export interface RiteHit {
  rite: Rite;
  index: number;
  /** 0 the title is exactly the query · 1 the title starts with it · 2 in the title · 3 in the wiki page name · 4 in the text */
  rank: number;
}

/** 0 the name is the whole query · 1 it starts with the first word · 2 it holds every word · -1 it does not */
function nameRank(name: string, terms: Term[]): number {
  const asTyped = terms.map((t) => t[0]).join('');
  const asNumbers = terms.map((t) => t[t.length - 1]).join('');
  if (name === asTyped || name === asNumbers) return 0;
  if (!hasAll(name, terms)) return -1;
  return terms[0].some((form) => name.startsWith(form)) ? 1 : 2;
}

export function searchRites(rites: Rite[], q: string, kind: 'all' | 'rite' | 'event' = 'all'): RiteHit[] {
  const terms = queryTerms(q);
  if (!terms.length) return [];
  const index = riteIndex(rites);
  const hits: RiteHit[] = [];
  for (let i = 0; i < rites.length; i++) {
    const rite = rites[i];
    if (kind !== 'all' && rite.kind !== kind) continue;
    const ix = index[i];
    let rank = nameRank(ix.title, terms);
    if (rank < 0) {
      if (terms.every((t) => has(ix.title, t) || has(ix.page, t))) rank = 3;
      else if (terms.every((t) => has(ix.title, t) || has(ix.page, t) || has(ix.body, t))) rank = 4;
      else continue;
    }
    hits.push({ rite, index: i, rank });
  }
  return hits.sort((a, b) => a.rank - b.rank || a.rite.title.length - b.rite.title.length || a.index - b.index);
}

const cardMemo = new WeakMap<GameCard, { name: string; rest: string }>();
function cardIndex(c: GameCard) {
  let ix = cardMemo.get(c);
  if (!ix) {
    ix = { name: fold(c.name), rest: fold([c.title ?? '', ...Object.keys(c.tags ?? {})].join('\n')) };
    cardMemo.set(c, ix);
  }
  return ix;
}

/** Cards by name first, then by what the card is called on its face or by tag (「贵族」 lists everyone who carries it). */
export function searchCards(cards: GameCard[], q: string): GameCard[] {
  const terms = queryTerms(q);
  if (!terms.length) return [];
  const hits: { c: GameCard; rank: number }[] = [];
  for (const c of cards) {
    const ix = cardIndex(c);
    let rank = nameRank(ix.name, terms);
    if (rank < 0) {
      if (!terms.every((t) => has(ix.name, t) || has(ix.rest, t))) continue;
      rank = 3;
    }
    hits.push({ c, rank });
  }
  return hits.sort((a, b) => a.rank - b.rank || a.c.name.length - b.c.name.length || a.c.id - b.c.id).map((h) => h.c);
}

/* ------------------------------------------------------------------ ladder */

export function nameMatches(name: string, terms: Term[]): boolean {
  return terms.length === 0 || hasAll(fold(name), terms);
}
