/**
 * All data and UI source strings are Simplified Chinese (the wiki's language).  The table in
 * src/generated/s2t.json is derived at build time with OpenCC from exactly the text this site ships,
 * so the runtime converter is a character map plus a handful of phrase overrides.
 */
import table from '../generated/s2t.json';

const pairsOf = (s: string) => {
  const m = new Map<string, string>();
  const cs = [...s];
  for (let i = 0; i + 1 < cs.length; i += 2) m.set(cs[i], cs[i + 1]);
  return m;
};
const chars = pairsOf(table.chars);
const folds = pairsOf(table.fold);
const phrases = new Map<string, string>(Object.entries(table.phrases as Record<string, string>));
let maxPhrase = 1;
for (const k of phrases.keys()) maxPhrase = Math.max(maxPhrase, k.length);

const memo = new Map<string, string>();

export function toTW(s: string): string {
  if (!s) return s;
  const hit = memo.get(s);
  if (hit !== undefined) return hit;
  let out = '';
  for (let i = 0; i < s.length; ) {
    let done = false;
    for (let len = Math.min(maxPhrase, s.length - i); len >= 2; len--) {
      const p = phrases.get(s.substr(i, len));
      if (p !== undefined) {
        out += p;
        i += len;
        done = true;
        break;
      }
    }
    if (!done) {
      out += chars.get(s[i]) ?? s[i];
      i++;
    }
  }
  if (memo.size < 20000) memo.set(s, out);
  return out;
}

/**
 * One representative for every written form of a character: Simplified, the Traditional this site
 * displays and other regional variants (台 臺 檯 颱) all give the same one.  Used by the search.
 */
export const foldChar = (ch: string): string => folds.get(ch) ?? ch;

export type Lang = 'tw' | 'cn';
export const translate = (lang: Lang, s: string) => (lang === 'tw' ? toTW(s) : s);
