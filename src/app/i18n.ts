/**
 * All data and UI source strings are Simplified Chinese (the wiki's language).  The table in
 * src/generated/s2t.json is derived at build time with OpenCC from exactly the text this site ships,
 * so the runtime converter is a character map plus a handful of phrase overrides.
 */
import table from '../generated/s2t.json';

const chars = new Map<string, string>();
const back = new Map<string, string>();
{
  const s = table.chars;
  for (let i = 0; i + 1 < s.length; i += 2) {
    chars.set(s[i], s[i + 1]);
    if (!back.has(s[i + 1])) back.set(s[i + 1], s[i]);
  }
}
const phrases = new Map<string, string>(Object.entries(table.phrases as Record<string, string>));
let maxPhrase = 1;
for (const k of phrases.keys()) {
  maxPhrase = Math.max(maxPhrase, k.length);
  // phrase overrides may introduce traditional characters the plain map never produces
  const v = phrases.get(k)!;
  for (let i = 0; i < k.length && i < v.length; i++) if (k[i] !== v[i] && !back.has(v[i])) back.set(v[i], k[i]);
}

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

/** Traditional → Simplified, good enough to match what a player types against the Simplified data. */
export function toCN(s: string): string {
  let out = '';
  for (const ch of s) out += back.get(ch) ?? ch;
  return out;
}

export type Lang = 'tw' | 'cn';
export const translate = (lang: Lang, s: string) => (lang === 'tw' ? toTW(s) : s);
