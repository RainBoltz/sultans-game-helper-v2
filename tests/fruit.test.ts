import { describe, expect, it } from 'vitest';
import { leanOf, resolveFruit, suggestPicks, type FruitInput } from '../src/engine/fruit';
import { data, fresh } from './helpers';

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
