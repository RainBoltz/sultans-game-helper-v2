import { describe, expect, it } from 'vitest';
import { and, Evaluator, not, or } from '../src/engine/logic';
import { data, fresh } from './helpers';

describe('truth algebra', () => {
  it('and takes the weakest value', () => {
    expect(and(['yes', 'now'])).toBe('now');
    expect(and(['yes', 'later', 'now'])).toBe('later');
    expect(and(['yes', 'never', 'later'])).toBe('never');
    expect(and([])).toBe('yes');
  });
  it('or takes the strongest value', () => {
    expect(or(['never', 'later'])).toBe('later');
    expect(or(['later', 'now'])).toBe('now');
    expect(or(['now', 'yes'])).toBe('yes');
    expect(or([])).toBe('never');
  });
  it('not swaps certainty', () => {
    expect(not('yes')).toBe('never');
    expect(not('never')).toBe('yes');
    expect(not('now')).toBe('later');
    expect(not('later')).toBe('now');
  });
});

describe('Evaluator', () => {
  it('treats the day counter as growing', () => {
    const ev = new Evaluator(data, fresh({ day: 10 }));
    expect(ev.eval({ day: { op: '<=', value: 14 } })).toBe('now');
    expect(ev.eval({ day: { op: '<=', value: 9 } })).toBe('never');
    expect(ev.eval({ day: { op: '>=', value: 12 } })).toBe('later');
    expect(ev.eval({ day: { op: '>=', value: 10 } })).toBe('yes');
  });

  it('treats sultan cards as shrinking', () => {
    const s = fresh();
    const ev = new Evaluator(data, s);
    expect(ev.eval({ cardsLeft: { op: '==', value: 28 } })).toBe('now');
    expect(ev.eval({ cardsLeft: { op: '==', value: 1 } })).toBe('later');
    expect(ev.eval({ cardsLeft: { op: '>=', value: 29 } })).toBe('never');
    expect(ev.eval({ sultanCard: { type: '征服', rank: '金' } })).toBe('now');
    s.deck!.left.征服.金 = 0;
    expect(new Evaluator(data, s).eval({ sultanCard: { type: '征服', rank: '金' } })).toBe('never');
  });

  it('is optimistic about what the player has not told us', () => {
    const ev = new Evaluator(data, { ...fresh(), deck: null, day: null });
    expect(ev.eval({ cardsLeft: { op: '==', value: 1 } })).toBe('later');
    expect(ev.eval({ day: { op: '<=', value: 14 } })).toBe('later');
    expect(ev.eval({ shop: '神之侧身像' })).toBe('later');
    expect(ev.eval({ char: '奈费勒', is: 'alive' })).toBe('now');
  });

  it('knows the fate shop is fixed once the run has started', () => {
    expect(new Evaluator(data, fresh({ shopConfirmed: true })).eval({ shop: '神之侧身像' })).toBe('never');
    expect(new Evaluator(data, fresh({ shopConfirmed: true, shop: { 神之侧身像: true } })).eval({ shop: '神之侧身像' })).toBe('yes');
  });

  it('follows character status and tags', () => {
    const s = fresh({ chars: { 奈费勒: { status: 'dead', tags: [] }, 梅姬: { status: 'follower', tags: ['命运的羁绊'] } } });
    const ev = new Evaluator(data, s);
    expect(ev.eval({ char: '奈费勒', is: 'alive' })).toBe('never');
    expect(ev.eval({ char: '奈费勒', is: 'dead' })).toBe('yes');
    expect(ev.eval({ char: '奈费勒', tag: '秘誓' })).toBe('never');
    expect(ev.eval({ char: '梅姬', tag: '命运的羁绊' })).toBe('now');
    expect(ev.eval({ char: '梅姬', is: 'follower' })).toBe('now');
  });

  it('counts with an upper bound on what is still possible', () => {
    const tagOf = (c: string) => ({ char: c, tag: '命运的羁绊' });
    const s = fresh({ chars: { 甲: { status: 'dead', tags: [] }, 乙: { status: 'follower', tags: ['命运的羁绊'] } } });
    const ev = new Evaluator(data, s);
    expect(ev.eval({ count: { of: [tagOf('甲'), tagOf('乙')], op: '>=', value: 2 } })).toBe('never');
    expect(ev.eval({ count: { of: [tagOf('甲'), tagOf('乙')], op: '>=', value: 1 } })).toBe('now');
    expect(ev.eval({ count: { of: [tagOf('乙'), tagOf('丙')], op: '>=', value: 2 } })).toBe('later');
  });

  it('closes a milestone when its closedBy holds, and propagates through requirements', () => {
    const s = fresh({ ms: { '屠龙.与龙相关的会面': true, '屠龙.单人线': true } });
    const ev = new Evaluator(data, s);
    expect(ev.milestone('屠龙.单人线')).toBe('yes');
    expect(ev.milestone('屠龙.双人线')).toBe('never');
    expect(ev.closedReason('屠龙.双人线')).toBe('closedBy');
    expect(ev.milestone('屠龙.屠龙的勇行')).toBe('never');
    expect(ev.closedReason('屠龙.屠龙的勇行')).toBe('requires');
    expect(ev.available('屠龙.单人屠龙')).toBe(true);
  });

  it('derives the legitimacy from what is still obtainable', () => {
    const s = fresh();
    expect(new Evaluator(data, s).legitimacy('金征服')).toBe('later');
    s.deck!.left.征服.金 = 0;
    expect(new Evaluator(data, s).legitimacy('金征服')).toBe('never');
    expect(new Evaluator(data, s).legitimacy('弑君的计划')).toBe('later');
    const chosen = fresh({ legitimacy: '弑君的计划' });
    expect(new Evaluator(data, chosen).legitimacy('弑君的计划')).toBe('yes');
    expect(new Evaluator(data, chosen).legitimacy('金征服')).toBe('never');
    expect(new Evaluator(data, chosen).milestone('造反.正当性·金征服')).toBe('never');
  });
});
