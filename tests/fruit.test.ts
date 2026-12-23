import { describe, expect, it } from 'vitest';
import { LADDER_SEATS, leanOf, pickOption, resolveFruit, suggestPicks, type FruitInput, type LadderPick } from '../src/engine/fruit';
import { data, fresh, statuses } from './helpers';

const base: FruitInput = { legit: '金征服', sultan: '主角', vizier: '奈费勒', faith: null, fear: '苏丹的尸体', picks: [], protagonistDidLadder: true };

describe('果实', () => {
  it('classifies the lean by the difference', () => {
    expect(leanOf(3)).toBe('改革');
    expect(leanOf(2)).toBe('平衡');
    expect(leanOf(-2)).toBe('平衡');
    expect(leanOf(-3)).toBe('传统');
  });

  it('every rule points at a real ending', () => {
    const names = new Set(data.endings.map((e) => e.name));
    for (const r of data.fruit.rules) expect(names.has(r.ending), r.ending).toBe(true);
  });

  it('resolves the conquest matrix', () => {
    const r = resolveFruit(data, fresh(), base);
    expect(r.problems).toEqual([]);
    expect(['征服者的牢笼', '征服者的奖赏', '征服之末']).toContain(r.ending);
    const byLean = { 传统: '征服者的牢笼', 平衡: '征服者的奖赏', 改革: '征服之末' } as const;
    expect(r.ending).toBe(byLean[r.lean]);
  });

  it('sends a throne without the protagonist to 长夜将尽 / 无尽夜', () => {
    const input: FruitInput = { ...base, legit: '革命的计划', sultan: '奈费勒', vizier: '梅姬' };
    expect(resolveFruit(data, fresh(), input).ending).toBe('长夜将尽');
    const widowed = fresh({ chars: { 梅姬: { status: 'dead', tags: [] } } });
    expect(resolveFruit(data, widowed, { ...input, vizier: '芮尔' }).ending).toBe('无尽夜');
  });

  it('prefers the encyclopedia ending when the protagonist rules with 百科全书目录', () => {
    expect(resolveFruit(data, fresh(), { ...base, faith: '百科全书目录' }).ending).toBe('尽在书中');
  });

  it('reports slot rule violations', () => {
    const r = resolveFruit(data, fresh(), { ...base, legit: '誓言之证', sultan: '莎姬', vizier: '主角' });
    expect(r.problems.length).toBeGreaterThan(0);
    expect(resolveFruit(data, fresh(), { ...base, fear: null }).problems).toContain('「让所有人都害怕你的东西」为必需槽位');
  });

  it('uses stat conditions of the matrix', () => {
    const rich = fresh({ stats: { 权势: 0, 善名: 30, 恶名: 0, 侠名: 0, 灵视: 0, 金币: 0 } });
    const input: FruitInput = { ...base, legit: '革命的计划', sultan: '奈费勒', vizier: '主角' };
    const picks = suggestPicks(data, rich, input, '改革', data.ladder.chars.map((c) => c.name));
    const r = resolveFruit(data, rich, { ...input, picks });
    if (r.lean === '改革') expect(r.ending).toBe('命运之剪');
    const poor = resolveFruit(data, fresh(), { ...input, picks });
    if (poor.lean === '改革') expect(poor.ending).toBe('终点的笑声');
  });
});

describe('阶梯', () => {
  const pick = (name: string, action: LadderPick['action'], variant = 0): LadderPick => ({ name, action, variant });
  const ending = (name: string) => data.endings.find((e) => e.name === name)!;

  it('ends in 受国之垢 instead of 罪己 when the executed protagonist is 入圣', () => {
    const input = { ...base, picks: [pick('主角', 'execute')] };
    expect(resolveFruit(data, fresh(), input).ending).toBe('罪己');
    const saint = fresh({ chars: { 主角: { status: 'unknown', tags: ['入圣'] } } });
    expect(resolveFruit(data, saint, input).ending).toBe('受国之垢');
  });

  it('takes the net 0 for executing 热娜, where the wiki pages disagree', () => {
    const before = resolveFruit(data, fresh(), base);
    const after = resolveFruit(data, fresh(), { ...base, picks: [pick('热娜', 'execute')] });
    expect(after.diff).toBe(before.diff);
    expect(pickOption(data, pick('热娜', 'execute'), '金征服')?.note).toMatch(/说法不一/);
  });

  it('counts a character executed on the ladder as dead in 果实', () => {
    // four plain reform promotions, so that the lean stays 改革 after the execution adds its 传统+1
    const reformers = data.ladder.chars
      .filter((c) => !c.unusable && !['赛里曼', '蒙面战士'].includes(c.name))
      .filter((c) => c.options.some((o) => o.action === 'promote' && !o.when && !o.ending && o.reform > 0 && o.tradition === 0))
      .slice(0, 4)
      .map((c) => pick(c.name, 'promote'));
    expect(reformers).toHaveLength(4);
    const input: FruitInput = { ...base, sultan: '萨达尔尼', vizier: '主角', fear: '被流放的苏丹', picks: reformers };
    const spared = resolveFruit(data, fresh(), input);
    expect(spared.lean).toBe('改革');
    expect(spared.ending).toBe('忠诚之刃');
    expect(spared.goneFor).toEqual([]);
    for (const who of ['赛里曼', '蒙面战士']) {
      const killed = resolveFruit(data, fresh(), { ...input, picks: [...input.picks, pick(who, 'execute')] });
      expect(killed.lean, who).toBe('改革');
      expect(killed.ending, who).toBe('冥府之约');
      expect(killed.goneFor, who).toEqual(['赛里曼']);
    }
    // nothing to report when he was dead already
    const dead = fresh({ chars: { 赛里曼: { status: 'dead', tags: [] } } });
    expect(resolveFruit(data, dead, input).ending).toBe('冥府之约');
    expect(resolveFruit(data, dead, input).goneFor).toEqual([]);
  });

  it('turns 长夜将尽 into 无尽夜 when 梅姬 is executed on the ladder', () => {
    const input: FruitInput = { ...base, legit: '革命的计划', sultan: '奈费勒', vizier: '芮尔' };
    expect(resolveFruit(data, fresh(), input).ending).toBe('长夜将尽');
    expect(resolveFruit(data, fresh(), { ...input, picks: [pick('梅姬', 'execute')] }).ending).toBe('无尽夜');
  });

  it('refuses an executed sultan or vizier, but lets a promoted one sit', () => {
    const input: FruitInput = { ...base, vizier: '梅姬' };
    expect(resolveFruit(data, fresh(), { ...input, picks: [pick('梅姬', 'promote')] }).problems).toEqual([]);
    expect(resolveFruit(data, fresh(), { ...input, picks: [pick('梅姬', 'execute')] }).problems.join()).toMatch(/梅姬 已在阶梯被处刑/);
  });

  it('has five seats for promotions and five for executions', () => {
    expect(LADDER_SEATS).toBe(5);
    const names = data.ladder.chars.filter((c) => !c.unusable && c.options.some((o) => o.action === 'promote' && !o.ending)).map((c) => c.name);
    const five = names.slice(0, 5).map((n) => pick(n, 'promote'));
    expect(resolveFruit(data, fresh(), { ...base, picks: five }).problems).toEqual([]);
    const six = names.slice(0, 6).map((n) => pick(n, 'promote'));
    expect(resolveFruit(data, fresh(), { ...base, picks: six }).problems.join()).toMatch(/只有 5 个晋升位/);
  });

  it('leaves out the characters the wiki says cannot be placed', () => {
    const unusable = data.ladder.chars.filter((c) => c.unusable).map((c) => c.name);
    expect(unusable.sort()).toEqual(['娜依拉的丈夫', '麦娜尔']);
    for (const lean of ['传统', '改革'] as const) {
      const picks = suggestPicks(data, fresh(), base, lean, data.ladder.chars.map((c) => c.name));
      expect(picks.length).toBeGreaterThan(0);
      for (const p of picks) expect(unusable, p.name).not.toContain(p.name);
      expect(picks.filter((p) => p.action === 'promote').length).toBeLessThanOrEqual(LADDER_SEATS);
      expect(picks.filter((p) => p.action === 'execute').length).toBeLessThanOrEqual(LADDER_SEATS);
    }
    expect(resolveFruit(data, fresh(), { ...base, picks: [pick('麦娜尔', 'promote')] }).problems.join()).toMatch(/无法放入阶梯/);
  });

  it('decides the execution of 流浪剑客 by the legitimacy, not by the chosen variant', () => {
    for (const variant of [0, 1]) {
      const oath = resolveFruit(data, fresh(), { ...base, legit: '誓言之证', picks: [pick('流浪剑客', 'execute', variant)] });
      expect(oath.ending).toBe('死兆星');
      const other = resolveFruit(data, fresh(), { ...base, legit: '金征服', picks: [pick('流浪剑客', 'execute', variant)] });
      expect(other.shortCircuit).toBeNull();
      expect(other.tradition - resolveFruit(data, fresh(), base).tradition).toBe(1);
    }
  });

  it('keeps the promotions an ending asks for when it suggests the rest', () => {
    const jungle = ending('丛林之国').variants.find((v) => v.fruit?.promote);
    expect(jungle?.fruit?.promote).toEqual(['流浪剑客']);
    const brave = fresh({ stats: { 权势: 0, 善名: 0, 恶名: 0, 侠名: 30, 灵视: 0, 金币: 0 } });
    const input: FruitInput = { ...base, legit: '誓言之证', sultan: '主角', vizier: '其他追随者', fear: '被流放的苏丹' };
    const fixed = [pick('流浪剑客', 'promote')];
    const picks = suggestPicks(data, brave, input, '改革', data.ladder.chars.map((c) => c.name), [], fixed);
    expect(picks[0]).toEqual(fixed[0]);
    const r = resolveFruit(data, brave, { ...input, picks });
    expect(r.lean).toBe('改革');
    expect(r.ending).toBe('丛林之国');
    // without the promotion the same lean ends in 星剑的遗言
    const without = resolveFruit(data, brave, { ...input, picks: picks.filter((p) => p.name !== '流浪剑客').concat(pick('奈费勒', 'promote')) });
    if (without.lean === '改革') expect(without.ending).toBe('星剑的遗言');
  });
});

describe('果实的加分', () => {
  it('adds the lean of 莎姬, 萨达尔尼 and 希尔希纳 when they are vizier', () => {
    const plain = resolveFruit(data, fresh(), { ...base, vizier: '其他追随者' });
    const expectDelta = (vizier: string, reform: number, tradition: number) => {
      const r = resolveFruit(data, fresh(), { ...base, vizier });
      expect(r.problems, vizier).toEqual([]);
      expect([r.reform - plain.reform, r.tradition - plain.tradition], vizier).toEqual([reform, tradition]);
      expect(r.ending, vizier).not.toBeNull();
    };
    expectDelta('莎姬', 1, 0);
    expectDelta('萨达尔尼', 0, 1);
    expectDelta('流浪剑客', 1, 0);
  });

  it('counts a worn 亘誓戒 without using the slot', () => {
    const plain = resolveFruit(data, fresh(), base);
    const worn = resolveFruit(data, fresh(), { ...base, ring: '亘誓戒（革命）' });
    expect(worn.reform - plain.reform).toBe(3);
    expect(worn.problems).toEqual([]);
    const blue = resolveFruit(data, fresh(), { ...base, ring: '亘誓戒（星神）' });
    expect(blue.tradition - plain.tradition).toBe(3);
    // one ring cannot be worn and placed at the same time
    expect(resolveFruit(data, fresh(), { ...base, ring: '亘誓戒（革命）', fear: '亘誓戒（革命）' }).problems.join()).toMatch(/亘誓戒只有一枚/);
    // anything that is not a ring is ignored
    expect(resolveFruit(data, fresh(), { ...base, ring: '苏丹的尸体' }).tradition).toBe(plain.tradition);
    for (const x of data.fruit.fears.filter((f) => f.item.startsWith('亘誓戒'))) expect(x.note).toMatch(/帷幕之后/);
  });
});

describe('果实结局的互斥条件', () => {
  const variants = (name: string) => data.endings.find((e) => e.name === name)!.variants.filter((v) => v.fruit);

  it('tells every fallback ending which condition would send it elsewhere', () => {
    const avoids = (name: string) => variants(name).map((v) => v.avoid.map((a) => a.label).join('｜'));
    for (const a of avoids('征服之末')) expect(a).toMatch(/主角是邪恶化身（会改走「游戏之国」）/);
    for (const a of avoids('金血之末')) expect(a).toMatch(/邪恶化身/);
    for (const a of avoids('冥府之约')) expect(a).toMatch(/邪恶化身/);
    for (const a of avoids('终点的笑声')) expect(a).toMatch(/善名≥30（会改走「命运之剪」）/);
    for (const a of avoids('有罪的石头')) expect(a).toMatch(/权势≥30/);
    for (const a of avoids('坠星冉升')) expect(a).toMatch(/侠名≥30/);
    for (const name of ['征服者的牢笼', '金血之囚', '血脉的囚笼']) for (const a of avoids(name)) expect(a, name).toMatch(/权势≥20，且持有陶土钥匙（会改走「梦幻宫殿」）/);
    for (const a of avoids('星剑的遗言')) expect(a).toMatch(/侠名≥30时在阶梯晋升希尔希纳/);
    // the conditional rows themselves are not told to avoid their own condition
    for (const a of avoids('忠诚之刃')) expect(a).not.toMatch(/会改走/);
    for (const a of avoids('命运之剪')) expect(a).not.toMatch(/会改走「命运之剪」/);
  });

  it('agrees with the calculator: an ending with a broken exclusion is not what the rules give', () => {
    // 善名 30 sends the reform lean of the revolution to 命运之剪, so 终点的笑声 must not read as ready
    const kind = fresh({ stats: { 权势: 0, 善名: 30, 恶名: 0, 侠名: 0, 灵视: 0, 金币: 0 } });
    const laugh = statuses(kind).get('终点的笑声')!;
    expect(laugh.status).not.toBe('ready');
    expect(laugh.variants.every((v) => v.avoids.some((a) => a.truth === 'now'))).toBe(true);
    expect(statuses(fresh()).get('终点的笑声')!.variants.some((v) => v.avoids.every((a) => a.truth !== 'now' && a.truth !== 'yes'))).toBe(true);
  });
});
