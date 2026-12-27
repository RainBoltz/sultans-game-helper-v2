import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cardIn, cardOf, cardOfEntry, cardOfLink, faceOf, findNames, isQuiet, layersOf } from '../src/app/cards';
import type { GameCard, Rite } from '../src/app/data';
import { toTW } from '../src/app/i18n';
import { arrange, EDGE, GAP, type Box } from '../src/app/place';
import type { CardFace } from '../src/engine/types';
import { data } from './helpers';

const root = path.resolve(__dirname, '..');
const pictures = new Set(fs.readdirSync(path.join(root, 'public/cards')).map((f) => f.replace(/\.webp$/, '')));
const cards = JSON.parse(fs.readFileSync(path.join(root, 'public/data/cards.json'), 'utf8')) as GameCard[];
const rites = JSON.parse(fs.readFileSync(path.join(root, 'public/data/rites.json'), 'utf8')) as Rite[];
const lex = data.lexicon;
const strings = (x: unknown): string[] => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);

/** 「words → cards」 as found in a text */
const found = (text: string, title = false) => findNames(text, title).map((h) => [text.slice(h.start, h.end), h.card].filter((x, i, a) => i === 0 || x !== a[0]).join('→'));

describe('pictures', () => {
  const files = (f: CardFace) => (f.group ? f.looks! : [f, ...(f.looks ?? [])]).flatMap((x) => Object.values(layersOf(x)).filter((y): y is string => !!y));

  it('has every file that a preview can ask for', () => {
    const missing = Object.keys(lex.faces).flatMap((k) => files(faceOf(k)!).filter((f) => !pictures.has(f)).map((f) => `${k}: ${f}`));
    for (const type of data.sultan.types) for (const rank of data.sultan.ranks) missing.push(...files(faceOf(`${type}@${rank}`)!).filter((f) => !pictures.has(f)));
    for (const c of cards) if (c.art && !pictures.has(c.art)) missing.push(`${c.id} ${c.name}`);
    expect(missing).toEqual([]);
  });

  it('ships no file that nothing uses', () => {
    const used = new Set([...cards.flatMap((c) => (c.art ? [c.art] : [])), ...Object.keys(lex.faces).flatMap((k) => files(faceOf(k)!))]);
    // the other looks of cards that no text mentions are kept as well
    const spare = [...pictures].filter((f) => !used.has(f) && !/^(plate|rail)-/.test(f) && !used.has(f.replace(/-\d+$/, '')));
    expect(spare).toEqual([]);
  });

  it('knows a card for every name that the forms list', () => {
    const without = (names: string[]) => names.filter((n) => !cardIn(n));
    expect(without(data.chars.map((c) => c.name))).toEqual([]);
    expect(without(data.ladder.chars.map((c) => c.name))).toEqual([]);
    // the wiki has no picture of this one
    expect(without(data.items.map((i) => i.name))).toEqual(['金血之证']);
    expect(without(data.fruit.legitimacies)).toEqual([]);
    // not cards: whoever joined fourth, and any other follower
    expect(without([...data.fruit.sultans, ...data.fruit.viziers].map((x) => x.id)).sort()).toEqual(['其他追随者', '屠龙第四人'].sort());
  });

  it('gives an entry of the encyclopedia its own picture and rarity', () => {
    for (const c of cards) {
      const card = cardOfEntry(c);
      if (!c.art) expect(card).toBeNull();
      else if (card![0] !== '#') expect(faceOf(card!)).toMatchObject({ art: c.art, rare: c.rare ?? 4 });
      else expect(card).toBe('#' + c.id);
    }
    const ranked = [1, 2, 3, 4].map((rare) => cardOfEntry(cards.find((c) => c.name === '纵欲' && c.type === 'sudan' && c.rare === rare)!));
    expect(new Set(ranked).size).toBe(4);
  });
});

describe('finding names', () => {
  it('finds characters and items in running text', () => {
    expect(found('放入梅姬、奈费勒与革命的计划')).toEqual(['梅姬', '奈费勒', '革命的计划']);
    expect(found('持有正神的面容（3 级以上）')).toEqual(['正神的面容']);
    expect(found('正当性为火龙头颅')).toEqual(['火龙头颅']); // not 火龙
    expect(found('杰莫尔/哈马尔')).toEqual(['杰莫尔', '哈马尔']);
  });

  it('knows other names of the same card', () => {
    expect(found('希尔希纳（流浪剑客）')).toEqual(['希尔希纳→流浪剑客', '流浪剑客']);
    expect(found('消除猜忌')).toEqual(['猜忌→苏丹的猜忌']);
    expect(found('把亘誓戒（星神）放进槽位')).toEqual(['亘誓戒（星神）→亘誓戒·星神']);
    expect(found('主角死亡')).toEqual(['主角→阿尔图']);
  });

  it('tells the man from the office', () => {
    expect(found('把莎姬献给苏丹')).toEqual(['莎姬', '苏丹']);
    expect(found('让莎姬任苏丹、主角任宰相')).toEqual(['莎姬', '主角→阿尔图']);
    expect(found('谁坐上苏丹之位')).toEqual([]);
    expect(found('苏丹的游戏里每张苏丹卡都要折断')).toEqual([]);
  });

  it('recognises Sultan cards by rarity, by the word 卡, or by what is done with them', () => {
    expect(found('放入黄金征服卡')).toEqual(['黄金征服卡→征服@金']);
    expect(found('金征服造反')).toEqual(['金征服→征服@金']);
    expect(found('一张不高于白银品级的杀戮卡')).toEqual(['白银品级的杀戮卡→杀戮@银']);
    expect(found('折断纵欲卡／奢靡卡')).toEqual(['纵欲卡→纵欲', '奢靡卡→奢靡']);
    expect(found('放入杀戮')).toEqual(['杀戮']);
    expect(found('荣誉杀戮之后')).toEqual([]);
    expect(found('征服者的奖赏')).toEqual([]);
    expect(faceOf('征服@铜')).toMatchObject({ name: '征服', rare: 2, kind: 'sultan' });
  });

  it('leaves ordinary words alone', () => {
    expect(found('小圆已成为自由民')).toEqual(['小圆']);
    expect(found('倒计时结束')).toEqual([]);
    expect(found('一切都是秘密，直到最后的疯狂')).toEqual([]);
    expect(found('放入理性，超时获得疯狂')).toEqual(['理性', '疯狂']);
    expect(found('版权属于游戏开发商双头龙工作室')).toEqual([]);
  });

  it('takes the title of an event as a title', () => {
    // a person in a title is still that person, an item is part of the wording
    expect(found('完成「安苏亚的来访」与「陶土钥匙的去处」')).toEqual(['安苏亚']);
    expect(found('获得「陶土钥匙」')).toEqual(['陶土钥匙']);
    expect(found('陶土钥匙的去处', true)).toEqual([]);
    expect(found('陶土钥匙的去处')).toEqual(['陶土钥匙']);
  });

  it('marks the same characters whichever way the text is written', () => {
    // the marks are found in the Simplified source and cut out of the Traditional display: both must be equally long
    const texts = strings([data.routes, data.groups, data.endings, data.milestones, data.hazards, data.facts, rites]).filter((s) => findNames(s).length > 0);
    expect(texts.length).toBeGreaterThan(3000);
    expect(texts.filter((s) => toTW(s).length !== s.length)).toEqual([]);
  });

  it('refers only to cards that exist, and never overlaps', () => {
    for (const r of rites) {
      const text = [r.trigger, r.cond, r.result, r.timeout, r.note].join('\n');
      let last = 0;
      for (const h of findNames(text)) {
        expect(faceOf(h.card), h.card).not.toBeNull();
        expect(h.start).toBeGreaterThanOrEqual(last);
        last = h.end;
      }
    }
  });

  it('does not mark the two names that come up all the time', () => {
    expect(isQuiet('苏丹') && isQuiet('主角')).toBe(true);
    expect(isQuiet('奈费勒')).toBe(false);
  });
});

describe('links to the wiki', () => {
  it('goes by the words of the link first', () => {
    expect(cardOfLink('梅姬', '梅姬')).toBe('梅姬');
    expect(cardOfLink('阿里木#白肚皮', '白肚皮')).toBe('白肚皮');
    expect(cardOfLink('奢靡', '金奢靡卡')).toBe('奢靡@金');
  });
  it('then by the page', () => {
    expect(cardOfLink('梅姬', '妻子')).toBe('梅姬');
    expect(cardOfLink('铁头', '堕落铁头')).toBe('铁头');
    expect(cardOfLink('苏丹的近卫', '近卫们')).toBe('近卫');
  });
  it('leaves events, rules and other pages as links', () => {
    expect(cardOfLink('铁头#救济日', '救济日')).toBeNull();
    expect(cardOfLink('铁头#突袭贫民窟', '突袭铁头的贫民窟')).toBeNull();
    expect(cardOfLink('权力的游戏', '权力的游戏')).toBeNull();
  });
  it('takes a name on its own for the card, also where running text would not', () => {
    expect(found('理性')).toEqual([]);
    expect(cardOf('理性')).toBe('理性');
    expect(cardOf('权势')).toBeNull();
  });
});

describe('where the preview goes', () => {
  const view: Box = { left: 0, top: 0, right: 1280, bottom: 800 };
  const word = (x: number, y: number): Box => ({ left: x, top: y, right: x + 45, bottom: y + 20 });
  const panel = (size: number): [number, number] => [size + 20, size * 2.175 + 70];
  const sizes = { full: 150, good: 122, least: 88 };
  const covers = (s: { left: number; top: number; size: number }, w: Box) => {
    const [width, height] = panel(s.size);
    return s.left < w.right && s.left + width > w.left && s.top < w.bottom && s.top + height > w.top;
  };

  it('goes below the line, or above it near the bottom', () => {
    expect(arrange(word(600, 100), panel, view, sizes)).toMatchObject({ side: 'below', top: 120 + GAP, size: 150, fits: true });
    expect(arrange(word(600, 700), panel, view, sizes)).toMatchObject({ side: 'above', size: 150, fits: true });
  });
  it('stays inside at the edges', () => {
    expect(arrange(word(0, 100), panel, view, sizes).left).toBe(EDGE);
    expect(arrange(word(1235, 100), panel, view, sizes).left).toBe(1280 - EDGE - panel(150)[0]);
  });
  it('goes beside the entries of a list', () => {
    expect(arrange(word(300, 400), panel, view, sizes, true)).toMatchObject({ side: 'right', left: 345 + GAP });
    expect(arrange(word(1200, 400), panel, view, sizes, true)).toMatchObject({ side: 'left' });
  });
  it('gets a little smaller before it leaves the lines below and above, and goes to the side after that', () => {
    const low: Box = { ...view, bottom: 700 };
    expect(arrange(word(600, 250), panel, low, sizes)).toMatchObject({ side: 'below', size: 150 });
    const s = arrange(word(600, 300), panel, low, sizes);
    expect(s).toMatchObject({ side: 'below', fits: true });
    expect(s.size).toBeLessThan(150);
    expect(arrange(word(600, 330), panel, { ...view, bottom: 640 }, sizes)).toMatchObject({ side: 'right', size: 150, fits: true });
  });
  it('covers the name nowhere on common screens', () => {
    for (const [w, h] of [[1920, 1000], [1366, 640], [390, 844], [360, 600], [844, 390]])
      for (let x = 0; x <= w - 45; x += 29)
        for (let y = 0; y <= h - 20; y += 23) {
          const at = word(x, y);
          const s = arrange(at, panel, { left: 0, top: 0, right: w, bottom: h }, sizes, (x + y) % 2 === 0);
          const [width, height] = panel(s.size);
          expect(s.fits && !covers(s, at) && s.left >= EDGE && s.top >= EDGE && s.left + width <= w - EDGE && s.top + height <= h - EDGE, `${w}×${h} at ${x},${y}: ${JSON.stringify(s)}`).toBe(true);
        }
  });
  it('still shows something where there is no room at all', () => {
    expect(arrange(word(100, 100), panel, { left: 0, top: 0, right: 260, bottom: 220 }, sizes)).toMatchObject({ size: 88, fits: false });
  });
});
