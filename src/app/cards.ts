/**
 * The cards behind the names in the text: which card a wording means, what to show for it, and where the pictures are.
 */
import { cardKind, cardLinked, cardNamed, nameFinder } from '../engine/names';
import type { CardFace, CardLook } from '../engine/types';
import { DATA, loadedCard, type GameCard } from './data';

const LEX = DATA.lexicon;

export const findNames = nameFinder(LEX);
/** The card a wording as a whole stands for: an entry of a list, a name in a form. */
export const cardOf = (wording: string): string | null => cardNamed(LEX, findNames, wording);
/** The first card a wording mentions: 正神的面容 in 正神的面容（3 级以上）. */
export const cardIn = (wording: string): string | null => cardOf(wording) ?? findNames(wording)[0]?.card ?? null;
/** The card a wiki link `[[target|label]]` stands for. */
export const cardOfLink = (target: string, label: string): string | null => cardLinked(LEX, findNames, target, label);
/** 苏丹 and 主角 come up in every other sentence: they have a preview like any other name, but no mark. */
export const isQuiet = (word: string): boolean => LEX.quiet.includes(word);

const RARE: Record<string, number> = { 石: 1, 铜: 2, 银: 3, 金: 4 };

/** The card of an entry in the encyclopedia: the one the text means by that name if they look the same, else this very one. */
export function cardOfEntry(c: GameCard): string | null {
  if (!c.art) return null;
  const face = LEX.faces[c.name];
  return face?.art === c.art && face.rare === (c.rare ?? 4) ? c.name : '#' + c.id;
}

/** What to show for a card: a name of the lexicon, a Sultan card of a rarity (征服@金), or an entry of the encyclopedia (#2000001). */
export function faceOf(card: string): CardFace | null {
  const ranked = /^(.+)@([金银铜石])$/.exec(card);
  if (ranked) {
    const face = LEX.faces[ranked[1]];
    return face ? { ...face, rare: RARE[ranked[2]], rares: [RARE[ranked[2]]] } : null;
  }
  if (card[0] !== '#') return LEX.faces[card] ?? null;
  const c = loadedCard(Number(card.slice(1)));
  if (!c?.art) return null;
  const tags = c.tags ?? {};
  const rare = c.rare ?? 4;
  return { name: c.name, title: c.title, page: c.name, art: c.art, rare, rares: [rare], kind: cardKind(c.type, tags), gold: '金色文字' in tags };
}

/* ------------------------------------------------------------------ pictures */

const PLATE = { char: 'person', gear: 'person', ruler: 'person', thing: 'thing', sultan: 'sultan' } as const;

/** The layers of a card from back to front: the plate of its rarity, the figure, and for people and equipment a frame. */
export function layersOf(look: CardLook): { plate: string; art: string; rail: string | null } {
  const framed = look.kind === 'char' || look.kind === 'gear';
  return {
    plate: `plate-${look.kind === 'ruler' ? 4 : look.rare}-${PLATE[look.kind]}`,
    art: look.art,
    rail: look.kind === 'ruler' ? 'rail-sultan' : framed ? `rail-${look.rare}` : null,
  };
}

// the single-file build has no folder beside it and takes the pictures from the published site (scripts/build-single.ts)
let base: string | null = null;
export function pictureUrl(file: string): string {
  base ??= document.querySelector<HTMLMetaElement>('meta[name="card-pictures"]')?.content ?? import.meta.env.BASE_URL + 'cards/';
  return `${base}${file}.webp`;
}

const asked = new Set<string>();
/** Fetches the pictures of a card ahead of time: called as soon as the pointer touches a name. */
export function warmUp(card: string) {
  const face = faceOf(card);
  if (!face) return;
  for (const look of face.group ? (face.looks ?? []) : [face, ...(face.looks ?? [])])
    for (const file of Object.values(layersOf(look)))
      if (file && !asked.has(file)) {
        asked.add(file);
        new Image().src = pictureUrl(file);
      }
}
