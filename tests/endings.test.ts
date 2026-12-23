import { describe, expect, it } from 'vitest';
import { tierOf, tiersOf } from '../src/engine/endings';
import { Evaluator } from '../src/engine/logic';
import { Planner } from '../src/engine/planner';
import { applyGrants, normalizeState, setMilestone, setOpening } from '../src/engine/state';
import { data, fresh, status, statuses } from './helpers';

const GOD_GROUPS = ['orthodox', 'cult', 'dragoneye', 'godhood'];

describe('data set', () => {
  it('covers every ending of the wiki with at least one variant', () => {
    expect(data.endings).toHaveLength(120);
    for (const e of data.endings) expect(e.variants.length, e.name).toBeGreaterThan(0);
  });

  it('only references groups, milestones and steps that exist', () => {
    const groups = new Set(data.groups.map((g) => g.id));
    for (const e of data.endings) {
      expect(groups.has(e.group), e.name).toBe(true);
      for (const v of e.variants) for (const s of v.steps) expect(data.milestones[s], `${e.name}: ${s}`).toBeTruthy();
    }
  });

  it('has a wiki condition text for every ending', () => {
    for (const e of data.endings) expect(e.wikiCond.length, e.name).toBeGreaterThan(0);
  });
});

describe('reachability', () => {
  it('blocks nothing at the start of a normal run except the hard-mode ending', () => {
    const blocked = [...statuses(fresh()).values()].filter((r) => r.status === 'blocked').map((r) => r.ending.name);
    expect(blocked).toEqual(['跌落']);
  });

  it('closes every god route when the run was started without 神之侧身像', () => {
    const res = statuses(fresh({ shopConfirmed: true }));
    for (const e of data.endings) {
      if (GOD_GROUPS.includes(e.group)) expect(res.get(e.name)!.status, e.name).toBe('blocked');
    }
    expect(res.get('征服者的奖赏')!.status).toBe('open');
    expect(res.get('幸福')!.status).toBe('open');
  });

  it('keeps the god routes open when 神之侧身像 is active', () => {
    const res = statuses(fresh({ shopConfirmed: true, shop: { 神之侧身像: true } }));
    for (const name of ['弑神者', '无尽的旅途', '完美幻梦', '诸神的面容', '重归纯净']) expect(res.get(name)!.status, name).toBe('open');
    // 马尔基娜 only exists when bought in the shop
    expect(res.get('无情轮回')!.status).toBe('blocked');
    // 小圆 is one of the three slaves of the 保守 opening, not a shop purchase
    expect(res.get('愿望之神')!.status).toBe('open');
  });

  it('ties the opening companions to the opening choice', () => {
    const god = { shopConfirmed: true, shop: { 神之侧身像: true } };
    expect(status(fresh({ ...god, opening: '保守' }), '愿望之神')).toBe('open');
    expect(status(fresh({ ...god, opening: '激进' }), '愿望之神')).toBe('blocked');
    // a bond of the other opening's companion can never be earned
    const ev = (opening: '保守' | '激进') => new Evaluator(data, fresh({ opening }));
    expect(ev('激进').eval({ char: '小圆', tag: '命运的羁绊' })).toBe('never');
    expect(ev('激进').eval({ char: '法拉杰', tag: '命运的羁绊' })).toBe('later');
    expect(ev('保守').eval({ char: '法拉杰', tag: '命运的羁绊' })).toBe('never');
    expect(setOpening(fresh(), '保守').chars['小圆'].status).toBe('follower');
  });

  it('does not count the bond of a dead character, and never takes 梅姬 as the speaker', () => {
    const base = { shopConfirmed: true, shop: { 神之侧身像: true }, ms: { '神.入圣': true, '龙眼.雕琢': true }, items: { '正神的面容（3 级以上）': true } };
    const speaker = (chars: Record<string, { status: 'unknown' | 'follower' | 'dead'; tags: string[] }>) =>
      statuses(fresh({ ...base, chars })).get('重归纯净')!.best.reqs.find((r) => r.req.label.includes('代言人'))!.truth;
    expect(speaker({})).toBe('later');
    expect(speaker({ 梅姬: { status: 'follower', tags: ['命运的羁绊'] } })).toBe('later');
    expect(speaker({ 鲁梅拉: { status: 'follower', tags: ['命运的羁绊'] } })).toBe('now');
    expect(speaker({ 鲁梅拉: { status: 'dead', tags: ['命运的羁绊'] } })).toBe('later');
    expect(speaker({ 热娜: { status: 'follower', tags: ['命运的羁绊'] } })).toBe('now');
  });

  it('turns the last polish into 篡夺之罪 only once 觐见苏丹 or 受孕 is done', () => {
    const god = { shopConfirmed: true, shop: { 神之侧身像: true } };
    const leader = fresh({ ...god, ms: { '神.初梦': true, '正教.神降开始': true, '正教.成为教领': true } });
    expect(status(leader, '完美幻梦')).toBe('open');
    const audience = fresh({ ...god, ms: { '神.初梦': true, '正教.神降开始': true, '正教.成为教领': true, '正教.觐见苏丹': true } });
    expect(status(audience, '完美幻梦')).toBe('blocked');
    expect(status(audience, '篡夺之罪')).toBe('open');
  });

  it('carries version 1 saves over to the split orthodox steps', () => {
    const early = normalizeState({ version: 1, ms: { '神.初梦': true, '正教.成为教领': true } });
    expect(early.ms).toMatchObject({ '神.初梦': true, '正教.神降开始': true });
    expect(early.ms['正教.成为教领']).toBeUndefined();
    const built = normalizeState({ version: 1, ms: { '正教.成为教领': true, '正教.神临之塔': true } });
    expect(built.ms).toMatchObject({ '正教.神降开始': true, '正教.成为教领': true, '正教.觐见苏丹': true, '正教.神临之塔': true });
    const current = normalizeState({ version: 2, ms: { '正教.神降开始': true, '正教.成为教领': true } });
    expect(current.ms['正教.成为教领']).toBe(true);
  });

  it('loses the revolution when 奈费勒 dies', () => {
    const s = fresh({ chars: { 奈费勒: { status: 'dead', tags: [] } } });
    for (const name of ['贤者之国', '伟业之国', '均衡之国', '千廊之国', '人之国']) expect(status(s, name), name).toBe('blocked');
    expect(status(s, '征服者的奖赏')).toBe('open');
    expect(status(s, '新日之书')).toBe('open');
  });

  it('follows the gold conquest card', () => {
    const s = fresh();
    s.deck!.left.征服.金 = 0;
    expect(status(s, '征服者的奖赏')).toBe('blocked');
    expect(status(s, '凯旋尸骸')).toBe('open'); // any conquest card will do for the demon ending
    expect(status(s, '一国二王')).toBe('open'); // also reachable with 弑君的计划
    s.deck!.left.征服 = { 金: 0, 银: 0, 铜: 0, 石: 0 };
    expect(status(s, '凯旋尸骸')).toBe('blocked');
  });

  it('locks the other legitimacies once one has been handed in', () => {
    let s = fresh({ ms: { '造反.密会': true } });
    s = setMilestone(s, data, '造反.正当性·金征服', true);
    expect(s.legitimacy).toBe('金征服');
    expect(status(s, '征服者的奖赏')).toBe('open');
    expect(status(s, '新日之书')).toBe('blocked');
    expect(status(s, '贤者之国')).toBe('blocked');
    expect(status(s, '追忆之国')).toBe('blocked');
    expect(status(s, '一国二王')).toBe('open');
    // finishing the last polish is impossible once the rebellion has started
    expect(status(s, '完美幻梦')).toBe('blocked');
    s = setMilestone(s, data, '造反.正当性·金征服', false);
    expect(s.legitimacy).toBeNull();
    expect(status(s, '新日之书')).toBe('open');
  });

  it('tracks the card-count endings', () => {
    const none = fresh();
    for (const t of ['纵欲', '奢靡', '征服', '杀戮'] as const) none.deck!.left[t] = { 金: 0, 银: 0, 铜: 0, 石: 0 };
    expect(status(none, '无数次')).toBe('ready');
    expect(status(none, '逃往中国')).toBe('blocked');
    expect(status(none, '交媾罗网')).toBe('blocked');
    expect(status(fresh({ day: 15 }), '收集者')).toBe('blocked');
    expect(status(fresh({ day: 9 }), '收集者')).toBe('open');
  });

  it('lets the escape leave with cards still in the box', () => {
    // 出发！ takes the one card in hand; the wiki never asks for the box to be emptied first
    const full = fresh({ ms: { '逃亡.接受逃离': true } });
    expect(status(full, '逃往中国')).toBe('open');
    expect(status(full, '逃往遥远的绿洲')).toBe('open');
    const ev = new Evaluator(data, fresh({ ms: { '逃亡.接受逃离': true, '逃亡.打开城门的方法': true, '逃亡.目的地·中国': true, '逃亡.逃离苏丹的游戏': true } }));
    expect(ev.milestone('逃亡.出发')).toBe('later');
    const hazard = data.hazards.find((h) => h.id === '逃亡.苏丹卡过多')!;
    expect(ev.eval(hazard.when!)).toBe('now');
    const gone = new Evaluator(data, fresh({ ms: { '逃亡.逃离苏丹的游戏': true, '逃亡.出发': true } }));
    expect(gone.eval(hazard.when!)).toBe('never');
  });

  it('follows the concubine lines past the card that opens them', () => {
    const noSilver = fresh();
    noSilver.deck!.left.纵欲 = { 金: 1, 银: 0, 铜: 0, 石: 2 };
    expect(status(noSilver, '顺水推舟')).toBe('blocked');
    expect(status(noSilver, '温柔乡')).toBe('blocked');
    // the card is broken when the line opens, and 萨达尔尼 is gone before either ending
    expect(status(noSilver, '一时大意')).toBe('blocked');
    const asked = { ...noSilver, ms: { '其他.索要萨达尔尼': true, '其他.一尸两命': true }, chars: { 萨达尔尼: { status: 'dead' as const, tags: [] } } };
    expect(status(asked, '顺水推舟')).toBe('ready');
    expect(status(asked, '一时大意')).toBe('open');
    const noGold = { ...asked, deck: { ...asked.deck!, left: { ...asked.deck!.left, 杀戮: { 金: 0, 银: 2, 铜: 2, 石: 2 } } } };
    expect(status(noGold, '顺水推舟')).toBe('ready');
    expect(status(noGold, '一时大意')).toBe('blocked');
    // the gold card is broken by the acquittal itself
    const acquitted = { ...noGold, ms: { ...asked.ms, '其他.欢愉的代价脱罪': true } };
    expect(status(acquitted, '顺水推舟')).toBe('blocked');
    expect(status(acquitted, '一时大意')).toBe('ready');
    const ansuya = { ...noSilver, ms: { '造反.索要安苏亚': true } };
    expect(status(ansuya, '温柔乡')).toBe('ready');
    expect(status({ ...ansuya, ms: { '造反.索要安苏亚': true, '造反.安苏亚来访': true } }, '温柔乡')).toBe('blocked');
  });

  it('needs 梅姬 for the escape', () => {
    const s = fresh({ chars: { 梅姬: { status: 'dead', tags: [] } } });
    expect(status(s, '逃往中国')).toBe('blocked');
    expect(status(s, '逃往遥远的绿洲')).toBe('blocked');
    expect(status(s, '热闹的小家')).toBe('blocked');
    expect(status(s, '长夜将尽')).toBe('blocked');
    expect(status(s, '无尽夜')).toBe('open');
  });

  it('separates the three dragon lines', () => {
    const single = fresh({ ms: { '屠龙.与龙相关的会面': true, '屠龙.单人线': true }, shop: { 神之侧身像: true } });
    expect(status(single, '英雄之国')).toBe('blocked');
    expect(status(single, '幸福')).toBe('blocked');
    expect(status(single, '完美幻梦')).toBe('open');
    const double = fresh({ ms: { '屠龙.与龙相关的会面': true, '屠龙.双人线': true }, shop: { 神之侧身像: true } });
    expect(status(double, '英雄之国')).toBe('open');
    expect(status(double, '完美幻梦')).toBe('blocked');
  });

  it('ends the double dragon line when the dragon gets away', () => {
    const ms = { '屠龙.与龙相关的会面': true, '屠龙.双人线': true, '屠龙.屠龙之书': true, '屠龙.梦中的考验': true, '屠龙.双人准备': true };
    expect(status(fresh({ ms }), '神圣的牺牲')).toBe('open');
    expect(status(fresh({ ms }), '屠龙的莽行')).toBe('open');
    const fled = fresh({ ms, facts: { '屠龙.火龙未死': true } });
    for (const name of ['幸福', '孤星', '神圣的牺牲', '屠龙的莽行', '英雄之国']) expect(status(fled, name), name).toBe('blocked');
  });

  it('keeps the lily line for a 酒与肉 with 梅姬 alone, and the star line for the right answers', () => {
    const ev = new Evaluator(data, fresh({ ms: { '屠龙.酒与肉': true }, facts: { '屠龙.百合前提已错过': true } }));
    expect(ev.milestone('屠龙.百合线')).toBe('never');
    expect(ev.milestone('屠龙.单人线')).toBe('later');
    // 酒与肉 only needs 阿迪莱 in the party, not both of her self-examinations
    expect(new Evaluator(data, fresh()).milestone('屠龙.酒与肉')).toBe('later');
    const lost = fresh({ facts: { 鲁梅拉星灵线已断: true } });
    expect(status(lost, '幸福')).toBe('blocked');
    expect(status(lost, '孤星')).toBe('blocked');
    expect(status(lost, '神圣的牺牲')).toBe('open');
  });

  it('makes the two god descents mutually exclusive', () => {
    const s = fresh({ shop: { 神之侧身像: true }, ms: { '神.初梦': true, '正教.神降开始': true } });
    expect(status(s, '弑神者')).toBe('open');
    expect(status(s, '无尽的旅途')).toBe('blocked');
    expect(status(s, '腐化')).toBe('blocked');
  });
});

describe('planner', () => {
  const stepsFor = (state: ReturnType<typeof fresh>, ending: string, variant = 0) => {
    const ev = new Evaluator(data, state);
    const e = data.endings.find((x) => x.name === ending)!;
    return new Planner(ev).planVariant(e.variants[variant]);
  };

  it('orders prerequisites before the steps that need them', () => {
    const ids = stepsFor(fresh(), '贤者之国').steps.map((s) => s.id);
    const pos = (id: string) => {
      expect(ids, id).toContain(id);
      return ids.indexOf(id);
    };
    expect(pos('造反.密会')).toBeLessThan(pos('造反.秘誓'));
    expect(pos('造反.革命的构思')).toBeLessThan(pos('造反.革命的计划'));
    expect(pos('造反.革命的计划')).toBeLessThan(pos('造反.正当性·革命的计划'));
    expect(pos('造反.正当性·革命的计划')).toBeLessThan(pos('造反.于黎明前'));
    expect(pos('造反.于黎明前')).toBeLessThan(pos('造反.果实'));
    expect(ids).not.toContain('造反.正当性·金征服');
  });

  it('offers the first undone step as the next thing to do', () => {
    const plan = stepsFor(fresh({ ms: { '造反.初见奈费勒': true } }), '征服者的奖赏');
    expect(plan.next.map((s) => s.id)).toContain('造反.字条');
    expect(plan.steps.find((s) => s.id === '造反.初见奈费勒')!.state).toBe('done');
    expect(plan.steps.find((s) => s.id === '造反.果实')!.state).toBe('waiting');
  });

  it('marks steps that can no longer be done', () => {
    const s = fresh({ chars: { 奈费勒: { status: 'dead', tags: [] } } });
    const plan = stepsFor(s, '贤者之国');
    expect(plan.steps.find((x) => x.id === '造反.秘誓')!.state).toBe('lost');
  });

  it('routes the dragon-head endings through the dragon line', () => {
    const ids = stepsFor(fresh(), '英雄之国').steps.map((s) => s.id);
    expect(ids).toContain('屠龙.致命一击');
    expect(ids).not.toContain('造反.于黎明前');
  });

  it('leaves a dead branch out of the guide while the ending is still within reach', () => {
    // the dragon head is the legitimacy: the siege chain is closed, 帷幕之后 is reached through 试刃之锋
    const head = fresh({ legitimacy: '火龙头颅', ms: { '屠龙.龙头的归属': true } });
    expect(status(head, '罪己')).toBe('open');
    const plan = stepsFor(head, '罪己');
    expect(plan.steps.filter((s) => s.state === 'lost').map((s) => s.id)).toEqual([]);
    expect(plan.steps.map((s) => s.id)).toContain('屠龙.试刃之锋');
    expect(plan.steps.map((s) => s.id)).not.toContain('造反.攻城');
    // only the protagonist may rule with the dragon head: stepping aside is impossible
    expect(status(head, '长夜将尽')).toBe('blocked');
    expect(status(head, '无尽夜')).toBe('blocked');
    expect(status(fresh(), '长夜将尽')).toBe('open');
  });

  it('keeps showing where the chain broke once the ending is out of reach', () => {
    const s = fresh({ chars: { 奈费勒: { status: 'dead', tags: [] } } });
    expect(status(s, '贤者之国')).toBe('blocked');
    expect(stepsFor(s, '贤者之国').steps.some((x) => x.state === 'lost')).toBe(true);
  });

  it('lets another follower carry the sword once 剑之名 is done', () => {
    const s = fresh({ ms: { '誓言.纠纷的任务': true, '誓言.烂纸头': true, '誓言.剑之名': true }, chars: { 流浪剑客: { status: 'dead', tags: [] } } });
    const ev = new Evaluator(data, s);
    expect(ev.milestone('誓言.誓言的呼唤')).not.toBe('never');
    expect(ev.milestone('造反.正当性·誓言之证')).toBe('never');
  });

  it('closes the oath line when 鲁梅拉 ascends before 烂纸头', () => {
    const before = fresh({ ms: { '誓言.纠纷的任务': true }, facts: { 鲁梅拉已飞升: true } });
    expect(new Evaluator(data, before).milestone('誓言.剑之名')).toBe('never');
    const after = fresh({ ms: { '誓言.纠纷的任务': true, '誓言.烂纸头': true }, facts: { 鲁梅拉已飞升: true } });
    expect(new Evaluator(data, after).milestone('誓言.剑之名')).not.toBe('never');
  });

  it('counts the secret passage as having got past the sieges', () => {
    const base = fresh({ legitimacy: '金征服', ms: { '造反.正当性·金征服': true, '造反.于黎明前': true, '造反.集结部队': true, '造反.准备部队': true, '造反.誓师': true } });
    expect(status(base, '战败者之血')).not.toBe('blocked');
    const through = setMilestone(base, data, '造反.古老的道路', true);
    expect(through.ms['造反.攻城']).toBe(true);
    expect(status(through, '战败者之血')).toBe('blocked');
    expect(status(through, '谋逆者之血')).toBe('blocked');
    expect(new Evaluator(data, through).available('造反.击败苏丹')).toBe(true);
  });

  it('loses 革命的构思 when the nursery was built through another line first', () => {
    const s = fresh({ facts: { '造反.苗圃已另建': true } });
    expect(status(s, '贤者之国')).toBe('blocked');
    expect(status(s, '征服者的奖赏')).toBe('open');
  });

  it('calls a step optional only when the ending does not depend on it', () => {
    const rumeila = (ending: string) => stepsFor(fresh(), ending).steps.find((s) => s.id === '屠龙.鲁梅拉飞升');
    expect(data.milestones['屠龙.鲁梅拉飞升'].optional).toBe(true);
    // 幸福 needs 鲁梅拉 to have ascended, so there the step is part of the plan proper
    expect(rumeila('幸福')!.optional).toBe(false);
    const key = stepsFor(fresh(), '征服者的奖赏').steps.find((s) => s.ms?.optional);
    if (key) expect(key.optional).toBe(true);
  });
});

describe('ratings', () => {
  const tiers = (state = fresh()) => tiersOf(statuses(state).get('人之国')!);
  const dead = (name: string) => fresh({ chars: { [name]: { status: 'dead' as const, tags: [] } } });

  it('rates 人之国 by its vizier, as the wiki does: 大胜 with 芮尔, 小胜 with 阿里木', () => {
    const e = data.endings.find((x) => x.name === '人之国')!;
    expect(e.tier).toBe('大胜');
    expect(e.variants.map((v) => [v.fruit!.vizier, v.tier ?? e.tier])).toEqual([['芮尔', '大胜'], ['阿里木', '小胜']]);
    expect(e.wikiCond.map((w) => w.tier ?? e.tier)).toEqual(['大胜', '小胜']);
    expect(data.fruit.rules.filter((r) => r.ending === '人之国').map((r) => [r.vizier, r.tier ?? e.tier])).toEqual([['芮尔', '大胜'], ['阿里木', '小胜']]);
  });

  it('lists the ratings still open, best first', () => {
    expect(tiers()).toEqual(['大胜', '小胜']);
    expect(tiers(dead('芮尔'))).toEqual(['小胜']);
    expect(tiers(dead('阿里木'))).toEqual(['大胜']);
    expect(tierOf(statuses(dead('芮尔')).get('人之国')!)).toBe('小胜');
  });

  it('gives every other ending the one rating of its wiki category', () => {
    for (const r of statuses(fresh()).values()) {
      if (r.ending.name !== '人之国') expect(tiersOf(r), r.ending.name).toEqual([r.ending.tier]);
    }
  });
});

describe('wording', () => {
  it('phrases things to avoid as actions, so they read well under any heading', () => {
    for (const e of data.endings) {
      for (const v of e.variants) for (const a of v.avoid ?? []) expect(a.label, `${e.name}: ${a.label}`).not.toMatch(/^已/);
    }
  });
});

describe('state changes', () => {
  it('ticks certain prerequisites and applies grants', () => {
    const s = setMilestone(fresh(), data, '屠龙.致命一击', true);
    expect(s.ms['屠龙.屠龙的勇行']).toBe(true);
    expect(s.ms['屠龙.双人线']).toBe(true);
    expect(s.items['火龙头颅']).toBe(true);
    expect(s.chars['阿迪莱']).toBeUndefined(); // "阿迪莱留队" is implied, but her follower status is only set by ticking that step itself
    expect(new Evaluator(data, s).milestone('屠龙.与龙交易')).toBe('never');
  });

  it('applies fate-shop grants', () => {
    const s = applyGrants(fresh(), data.shopGrants['绣娘的报恩']);
    expect(s.chars['马尔基娜'].status).toBe('follower');
    expect(applyGrants(fresh(), data.shopGrants['陶土钥匙']).items['陶土钥匙']).toBe(true);
  });
});
