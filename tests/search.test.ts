import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameCard, Rite } from '../src/app/data';
import { toTW } from '../src/app/i18n';
import { endingText, fold, hasAll, nameMatches, plain, queryTerms, riteFields, riteIndex, riteSnippet, searchCards, searchRites } from '../src/app/search';
import { data } from './helpers';

const load = <T>(name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, '../public/data/' + name), 'utf8')) as T;
const rites = load<Rite[]>('rites.json');
const cards = load<GameCard[]>('cards.json');
const index = riteIndex(rites);

const riteTitles = (q: string, kind: 'all' | 'rite' | 'event' = 'all') => searchRites(rites, q, kind).map((h) => h.rite.title);
const cardNames = (q: string) => searchCards(cards, q).map((c) => c.name);
const endingIndex = new Map(
  data.endings.map((e) => [
    e.name,
    endingText(e, [data.groups.find((g) => g.id === e.group)?.title ?? '', ...e.variants.flatMap((v) => v.steps.map((id) => data.milestones[id]?.title ?? ''))]),
  ]),
);
const endings = (q: string) => {
  const terms = queryTerms(q);
  return data.endings.filter((e) => hasAll(endingIndex.get(e.name)!, terms)).map((e) => e.name);
};

describe('folding', () => {
  it('treats Simplified, Traditional and regional variants as the same character', () => {
    for (const forms of [
      ['天文台', '天文臺'],
      ['这里', '這裡', '這裏'],
      ['为了', '為了', '爲了'],
      ['开启', '開啟', '開啓'],
      ['项链', '項鍊', '項鏈'],
      ['炼金', '鍊金', '煉金'],
      ['皇后', '皇後'],
      ['线索', '線索', '綫索'],
      ['游戏', '遊戲'],
      ['苏丹', '蘇丹'],
    ]) {
      const folded = new Set(forms.map(fold));
      expect(folded.size, forms.join(' / ')).toBe(1);
    }
  });

  it('ignores case, width, spaces and punctuation', () => {
    expect(fold('ＡＢｃ１２')).toBe('abc12');
    expect(fold('暗潮涌动•1')).toBe(fold('暗潮涌动1'));
    expect(fold('《黄沙的背后》')).toBe(fold('黄沙的背后'));
    expect(fold('阿木剌·图斯')).toBe(fold('阿木剌图斯'));
    expect(fold('  ？！  ')).toBe('');
  });

  it('keeps signs that change the meaning', () => {
    expect(fold('战斗+1')).not.toBe(fold('战斗1'));
    expect(fold('灵视≥5')).not.toBe(fold('灵视5'));
  });

  it('reads Roman numerals as numbers', () => {
    expect(fold('心灵之战Ⅵ')).toBe(fold('心灵之战6'));
    expect(fold('心灵之战 Ⅵ')).toBe(fold('心灵之战6'));
    expect(fold('心灵之战ⅩⅥ')).toBe(fold('心灵之战16'));
    expect(fold('心灵之战Ⅸ')).toBe(fold('心灵之战9'));
    expect(fold('心灵之战ⅩⅣ')).toBe(fold('心灵之战14'));
    expect(fold('心灵之战Ⅻ')).toBe(fold('心灵之战12'));
    // one numeral is not found inside another
    expect(fold('心灵之战Ⅷ')).not.toContain(fold('心灵之战Ⅵ'));
  });

  it('splits a query into words, each with the forms it may match in', () => {
    expect(queryTerms('  奈费勒　宰相 ')).toEqual([[fold('奈费勒')], [fold('宰相')]]);
    expect(queryTerms(' 　 ')).toEqual([]);
    expect(queryTerms('？')).toEqual([]);
    // Roman numerals typed as letters also count as the number
    expect(queryTerms('心灵之战VI')).toEqual([[fold('心灵之战vi'), fold('心灵之战6')]]);
    expect(queryTerms('xvi')).toEqual([['xvi', '16']]);
    // … but ordinary words made of the same letters are left alone
    expect(queryTerms('mix')).toEqual([['mix']]);
    expect(queryTerms('天象A')).toEqual([[fold('天象a')]]);
    expect(queryTerms('iiii')).toEqual([['iiii']]);
  });

  // The promise the whole search rests on: whatever the site displays can be typed back in.
  it('finds every name by the Traditional form the site displays', () => {
    const shown: string[] = [
      ...rites.flatMap((r) => [r.title, r.page]),
      ...cards.flatMap((c) => [c.name, c.title ?? '', ...Object.keys(c.tags ?? {})]),
      ...data.endings.map((e) => e.name),
      ...data.ladder.chars.map((c) => c.name),
      ...Object.values(data.milestones).map((m) => m.title),
      ...data.chars.map((c) => c.name),
      ...data.items.map((i) => i.name),
    ];
    const lost = [...new Set(shown)].filter((s) => fold(toTW(s)) !== fold(s));
    expect(lost).toEqual([]);
  });

  it('finds every sentence of the encyclopedia by its Traditional form', () => {
    const lost: string[] = [];
    for (const r of rites) for (const [, text] of riteFields(r)) if (fold(toTW(text)) !== fold(text)) lost.push(text.slice(0, 40));
    expect(lost).toEqual([]);
  });

  it('finds every ending by the Traditional form of its text', () => {
    for (const e of data.endings) {
      const parts = [e.name, ...e.variants.flatMap((v) => [v.how, ...v.requires.map((r) => r.label), ...v.avoid.map((a) => a.label), ...v.tips]), ...e.wikiCond.map((w) => w.cond)];
      for (const p of parts) expect(fold(toTW(plain(p))), `${e.name}: ${p.slice(0, 30)}`).toBe(fold(plain(p)));
    }
  });
});

describe('ending search', () => {
  it('finds every ending by its own name, in Simplified and in Traditional', () => {
    for (const e of data.endings) {
      expect(endings(e.name), e.name).toContain(e.name);
      expect(endings(toTW(e.name)), toTW(e.name)).toContain(e.name);
    }
  });

  it('finds an ending whose name is typed exactly, first of all by that name', () => {
    expect(endings('幸福')).toContain('幸福');
    expect(endings('贤者之国')).toEqual(expect.arrayContaining(['贤者之国']));
  });

  it('searches the conditions, not only the names', () => {
    // 陶土钥匙 is a requirement of 梦幻宫殿 and appears in no ending name
    expect(data.endings.some((e) => e.name.includes('陶土钥匙'))).toBe(false);
    expect(endings('陶土钥匙')).toContain('梦幻宫殿');
    expect(endings('陶土鑰匙')).toEqual(endings('陶土钥匙'));
  });

  it('requires every word of the query', () => {
    for (const [x, y] of [
      ['奈费勒', '宰相'],
      ['梅姬', '龙眼宝石'],
      ['苏丹卡', '失败'],
    ]) {
      const a = endings(x);
      const b = new Set(endings(y));
      const both = endings(`${x} ${y}`);
      expect(both, `${x} ${y}`).toEqual(a.filter((name) => b.has(name)));
      expect(endings(`${y}　${x}`), `${y} ${x}`).toEqual(both);
      expect(both.length, `${x} ${y}`).toBeGreaterThan(0);
    }
    // the second word really narrows the list
    expect(endings('梅姬 龙眼宝石').length).toBeLessThan(endings('梅姬').length);
  });

  it('gives the same result however the words are written', () => {
    for (const [cn, tw] of [
      ['奈费勒', '奈費勒'],
      ['龙眼宝石', '龍眼寶石'],
      ['苏丹卡', '蘇丹卡'],
      ['邪恶化身', '邪惡化身'],
      ['誓言之证', '誓言之證'],
      ['心灵之战', '心靈之戰'],
    ]) {
      expect(endings(cn).length, cn).toBeGreaterThan(0);
      expect(endings(tw), tw).toEqual(endings(cn));
    }
  });

  it('finds nothing for words that appear nowhere', () => {
    expect(endings('不存在的东西')).toEqual([]);
    expect(endings('奈费勒 不存在的东西')).toEqual([]);
  });

  it('lists everything for an empty query', () => {
    expect(endings('')).toHaveLength(data.endings.length);
    expect(endings('   ')).toHaveLength(data.endings.length);
  });
});

describe('encyclopedia search', () => {
  it('finds every rite and event by its title, written either way', () => {
    const seen = new Set<string>();
    for (const r of rites) {
      if (seen.has(r.title) || !fold(r.title)) continue;
      seen.add(r.title);
      const found = searchRites(rites, r.title);
      expect(found.some((h) => h.rite.title === r.title && h.rank === 0), r.title).toBe(true);
      const tw = searchRites(rites, toTW(r.title));
      expect(tw.some((h) => h.rite.title === r.title && h.rank === 0), toTW(r.title)).toBe(true);
    }
  });

  it('puts the exact title first, then titles that start with the query, then the rest', () => {
    const hits = searchRites(rites, '于黎明前');
    expect(hits[0].rite.title).toBe('于黎明前');
    expect(hits[0].rank).toBe(0);
    const ranks = hits.map((h) => h.rank);
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
  });

  it('searches the text of an entry as well as its title', () => {
    const hits = searchRites(rites, '谋逆者之血');
    const inText = hits.filter((h) => h.rank === 4);
    expect(inText.length).toBeGreaterThan(0);
    expect(inText.map((h) => h.rite.title)).toContain('于黎明前');
    for (const h of inText) expect(h.rite.title.includes('谋逆者之血')).toBe(false);
  });

  it('shows where in the text the words were found', () => {
    const rite = rites.find((r) => r.title === '于黎明前')!;
    const snip = riteSnippet(rite, queryTerms('謀逆者之血'))!;
    expect(snip.hit).toBe('谋逆者之血');
    expect(snip.label).toBe('超时');
    expect(plain(rite.timeout!)).toContain(snip.before.replace(/^…/, '') + snip.hit + snip.after.replace(/…$/, ''));
  });

  it('gives a snippet for every result found only in the text', () => {
    for (const q of ['谋逆者之血', '陶土钥匙', '灵视', '金币 奈费勒', '梅姬', '战斗+1', '心灵之战6', '心靈之戰vi', '心灵之战ⅩⅥ']) {
      const terms = queryTerms(q);
      const hits = searchRites(rites, q).filter((h) => h.rank === 4);
      expect(hits.length, q).toBeGreaterThan(0);
      for (const h of hits.slice(0, 80)) {
        const snip = riteSnippet(h.rite, terms);
        expect(snip, `${q} in ${h.rite.title}`).not.toBeNull();
        expect(terms.some((term) => term.includes(fold(snip!.hit))), `${q}: ${snip!.hit}`).toBe(true);
      }
    }
  });

  it('finds Roman-numbered entries by numeral, by letters or by number', () => {
    for (const q of ['心灵之战Ⅵ', '心靈之戰VI', '心灵之战vi', '心灵之战6', '心灵之战 6', '心靈之戰　Ⅵ', '心靈之戰 vi']) expect(riteTitles(q)[0], q).toBe('心灵之战Ⅵ');
    expect(riteTitles('心灵之战16')[0]).toBe('心灵之战ⅩⅥ');
    expect(riteTitles('心靈之戰XVI')[0]).toBe('心灵之战ⅩⅥ');
    expect(riteTitles('心灵之战1')[0]).toBe('心灵之战Ⅰ');
    // Ⅵ is not Ⅶ or Ⅷ: nothing else may match by title
    const six = searchRites(rites, '心灵之战Ⅵ').filter((h) => h.rank < 4).map((h) => h.rite.title);
    expect(six).toEqual(['心灵之战Ⅵ']);
    // every one of the sixteen is found by its own number, first
    const numerals = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ', 'Ⅺ', 'Ⅻ', 'ⅩⅢ', 'ⅩⅣ', 'ⅩⅤ', 'ⅩⅥ'];
    numerals.forEach((n, i) => expect(riteTitles(`心靈之戰${i + 1}`)[0], String(i + 1)).toBe('心灵之战' + n));
  });

  it('ignores punctuation in titles and names', () => {
    expect(riteTitles('暗潮涌动1')).toContain('暗潮涌动•1');
    expect(riteTitles('暗潮涌動·1')).toContain('暗潮涌动•1');
    expect(cardNames('黄沙的背后')).toContain('《黄沙的背后》');
    expect(cardNames('阿木剌图斯')).toContain('阿木剌·图斯');
    expect(cardNames('阿木剌‧圖斯')).toContain('阿木剌·图斯');
  });

  it('filters by kind', () => {
    const all = searchRites(rites, '苏丹');
    const onlyRites = searchRites(rites, '苏丹', 'rite');
    const onlyEvents = searchRites(rites, '苏丹', 'event');
    expect(onlyRites.every((h) => h.rite.kind === 'rite')).toBe(true);
    expect(onlyEvents.every((h) => h.rite.kind === 'event')).toBe(true);
    expect(onlyRites.length + onlyEvents.length).toBe(all.length);
    expect(onlyRites.length).toBeGreaterThan(0);
    expect(onlyEvents.length).toBeGreaterThan(0);
  });

  it('requires every word, wherever each one is found', () => {
    const hits = searchRites(rites, '于黎明前 追随者');
    expect(hits.map((h) => h.rite.title)).toContain('于黎明前');
    for (const h of hits) {
      const ix = index[h.index];
      expect(hasAll(ix.title + '\n' + ix.page + '\n' + ix.body, queryTerms('于黎明前 追随者'))).toBe(true);
    }
    expect(searchRites(rites, '于黎明前 不存在的东西')).toEqual([]);
  });

  it('finds every card by its name, written either way', () => {
    const seen = new Set<string>();
    for (const c of cards) {
      if (seen.has(c.name) || !fold(c.name)) continue;
      seen.add(c.name);
      expect(cardNames(c.name), c.name).toContain(c.name);
      expect(cardNames(toTW(c.name)), toTW(c.name)).toContain(c.name);
    }
  });

  it('lists an exact card name before longer names, and names before tags', () => {
    expect(cardNames('奈费勒')[0]).toBe('奈费勒');
    const byTag = searchCards(cards, '贵族');
    const firstTagOnly = byTag.findIndex((c) => !fold(c.name).includes(fold('贵族')));
    expect(firstTagOnly).toBeGreaterThan(-1);
    expect(byTag.slice(firstTagOnly).every((c) => !fold(c.name).includes(fold('贵族')))).toBe(true);
    expect(byTag.slice(firstTagOnly).every((c) => '贵族' in (c.tags ?? {}) || (c.title ?? '').includes('贵族'))).toBe(true);
  });

  it('finds a card by what it is called on its face', () => {
    expect(cardNames('你的妻子')).toContain('梅姬');
    expect(cardNames('禁衛隊長')).toContain('赛里曼');
  });

  it('answers the sample queries offered on the page', () => {
    for (const q of ['于黎明前', '心灵之战', '受孕', '龙眼', '逃离', '苏丹的猜忌']) {
      expect(riteTitles(q).length + cardNames(q).length, q).toBeGreaterThan(0);
      expect(riteTitles(toTW(q)), q).toEqual(riteTitles(q));
    }
  });
});

describe('ladder search', () => {
  it('finds every character of the ladder by name, written either way', () => {
    for (const c of data.ladder.chars) {
      expect(nameMatches(c.name, queryTerms(c.name)), c.name).toBe(true);
      expect(nameMatches(c.name, queryTerms(toTW(c.name))), toTW(c.name)).toBe(true);
    }
  });

  it('matches part of a name and nothing else', () => {
    const names = data.ladder.chars.map((c) => c.name);
    const found = names.filter((n) => nameMatches(n, queryTerms('奈費')));
    expect(found).toEqual(names.filter((n) => n.includes('奈费')));
    expect(names.filter((n) => nameMatches(n, queryTerms('不存在的人')))).toEqual([]);
    expect(names.filter((n) => nameMatches(n, queryTerms('')))).toEqual(names);
  });
});
