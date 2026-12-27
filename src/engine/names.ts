import type { CardKind, CardLexicon } from './types';

/**
 * Finds the cards named in a piece of (Simplified Chinese) text, so that their pictures can be shown.
 *
 * The lexicon says which names count; this file knows how a name reads in context: 苏丹 is the man but not the office,
 * 纵欲 is a Sultan card only next to 卡, a rarity or another type, and an item's name inside the title of an event is
 * part of the title.
 */
export interface NameHit {
  start: number;
  end: number;
  /** a key of `lexicon.faces`, or a Sultan card of a given rarity such as 征服@金 */
  card: string;
}

const RANK: Record<string, string> = { 黄金: '金', 白银: '银', 青铜: '铜', 岩石: '石' };
const TYPE = '纵欲|奢靡|征服|杀戮';
const SULTAN_CARD = new RegExp(`(?:(黄金|白银|青铜|岩石|[金银铜石])(?:品级|品质|色)?的?)?(${TYPE})(卡)?`, 'y');
/** 金／银征服卡, 铜或银品级的征服卡: more than one rarity, so the card is shown without one */
const MORE_RANKS = /(?:金|银|铜|石)(?:品级|品质|色)?(?:[／/、～~\-]|或者?|和|与|及|至|到)?$/;
/** 纵欲的痕迹, 征服者, 杀戮计数 … have the word but not the card */
const NOT_THE_CARD = /^(?:者|之末|的痕迹|的尝试|的行为|计数)/;
/** something is done with the card named next, or it is counted */
const HANDLED = /(?:放入|放|投入|献上|上交|交出|使用|折断|折掉|打出|抽到|抽出|获得|得到|持有|拥有|收集|消耗|失去|生成|张|枚|份)(?:了|过|一|[0-9]+)?(?:张|枚|份)?$/;
const LISTED_BEFORE = new RegExp(`(?:${TYPE})卡?(?:[／/、，,]|或者?|和|与)(?:[金银铜石])?$`);
const LISTED_AFTER = new RegExp(`^(?:[／/、，,]|或者?|和|与)(?:[金银铜石])?(?:${TYPE})`);
/** 苏丹 as an office: 当苏丹, 任苏丹、奈费勒任宰相, 苏丹之位 … */
const OFFICE_BEFORE = /(?:当|任|任命|成为|新|做|选|立|为|前|位|旧|称|担任|坐上|推举|登基|下一任|末代|历代|谁是)$/;
const OFFICE_AFTER = /^(?:之位|位|宰相|[与和或／/、＋+]宰相|＋|\+|人选|[：:])/;
const QUOTED = /「([^「」]*)」|『([^『』]*)』|《([^《》]*)》|“([^“”]*)”/g;

export type NameFinder = (text: string, inTitle?: boolean) => NameHit[];

interface Entry {
  word: string;
  /** null: a phrase that is only skipped */
  card: string | null;
  careful?: boolean;
}

export function nameFinder(lex: CardLexicon): NameFinder {
  const byFirst = new Map<string, Entry[]>();
  const add = (e: Entry) => {
    const list = byFirst.get(e.word[0]);
    if (list) list.push(e);
    else byFirst.set(e.word[0], [e]);
  };
  for (const word of lex.skip) add({ word, card: null });
  for (const word of lex.auto) add({ word, card: word });
  for (const word of lex.careful) add({ word, card: word, careful: true });
  for (const [word, card] of Object.entries(lex.aliases)) add({ word, card });
  // the longest wording wins: 火龙头颅 before 火龙
  for (const list of byFirst.values()) list.sort((a, b) => b.word.length - a.word.length);

  const sultanCard = (text: string, i: number): NameHit | null => {
    SULTAN_CARD.lastIndex = i;
    const m = SULTAN_CARD.exec(text);
    if (!m) return null;
    const end = i + m[0].length;
    const type = m[2];
    if (m[1]) {
      const rank = RANK[m[1]] ?? m[1];
      if (!MORE_RANKS.test(text.slice(Math.max(0, i - 6), i))) return { start: i, end, card: `${type}@${rank}` };
      return { start: i + m[0].indexOf(type), end, card: type };
    }
    if (m[3]) return { start: i, end, card: type };
    const before = text.slice(Math.max(0, i - 6), i);
    const after = text.slice(end, end + 6);
    if (NOT_THE_CARD.test(after)) return null;
    return LISTED_BEFORE.test(before) || LISTED_AFTER.test(after) || HANDLED.test(before) ? { start: i, end, card: type } : null;
  };

  const find = (text: string, inTitle: boolean): NameHit[] => {
    const titles: [number, number][] = [];
    if (inTitle) titles.push([0, text.length]);
    else for (const m of text.matchAll(QUOTED)) titles.push([m.index! + 1, m.index! + m[0].length - 1]);
    const hits: NameHit[] = [];
    for (let i = 0; i < text.length; ) {
      const sultan = sultanCard(text, i);
      if (sultan) {
        hits.push(sultan);
        i = sultan.end;
        continue;
      }
      let step = 1;
      for (const e of byFirst.get(text[i]) ?? []) {
        if (!text.startsWith(e.word, i)) continue;
        const end = i + e.word.length;
        if (e.card === null) {
          step = e.word.length;
          break;
        }
        const kind = lex.faces[e.card]?.kind;
        const title = titles.find(([a, b]) => a <= i && end <= b);
        const whole = !!title && title[0] === i && title[1] === end;
        const before = text.slice(Math.max(0, i - 8), i);
        if (e.careful && !whole && !HANDLED.test(before)) continue;
        // the name of an item inside a longer title is part of the title; a person there is still that person
        if (title && !whole && kind !== 'char' && kind !== 'ruler') continue;
        if (e.word === '苏丹' && (OFFICE_BEFORE.test(before) || OFFICE_AFTER.test(text.slice(end, end + 4)))) continue;
        hits.push({ start: i, end, card: e.card });
        step = e.word.length;
        break;
      }
      i += step;
    }
    return hits;
  };

  const memo = [new Map<string, NameHit[]>(), new Map<string, NameHit[]>()];
  return (text, inTitle = false) => {
    const known = memo[inTitle ? 1 : 0];
    let hits = known.get(text);
    if (!hits) {
      hits = find(text, inTitle);
      if (known.size < 20000) known.set(text, hits);
    }
    return hits;
  };
}

/** How the game draws a card, from the type and the tags the wiki gives it. */
export const cardKind = (type: string, tags: Record<string, number> = {}): CardKind =>
  type === 'sudan' ? 'sultan' : '苏丹专属' in tags ? 'ruler' : type === 'char' ? 'char' : '装备' in tags ? 'gear' : 'thing';

/** The card a wording as a whole stands for; also where running text would not count it (an entry 妻子 in a list of cards). */
export function cardNamed(lex: CardLexicon, finder: NameFinder, wording: string): string | null {
  const [hit] = finder(wording);
  if (hit && hit.start === 0 && hit.end === wording.length) return hit.card;
  return lex.faces[wording] ? wording : null;
}

/** The card behind a wiki link `[[target|label]]`, if it leads to one. */
export function cardLinked(lex: CardLexicon, finder: NameFinder, target: string, label: string): string | null {
  const [page, anchor] = target.split('#');
  const ofPage = lex.faces[page] ? page : (lex.aliases[page] ?? lex.pages[page] ?? null);
  const [hit] = finder(label);
  // the words name a card outright: [[阿里木#白肚皮|白肚皮]], [[奢靡卡|金奢靡卡]]
  if (hit && hit.start === 0 && hit.end === label.length) return hit.card;
  // [[梅姬|妻子]] is 梅姬, not the card called 妻子; [[铁头#铁头的背叛|铁头的背叛]] is an event
  if (ofPage && anchor === undefined) return ofPage;
  return lex.faces[label] ? label : null;
}
