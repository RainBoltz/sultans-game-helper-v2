/**
 * 果实: which ending each (legitimacy, sultan, vizier, lean) combination produces.
 * Sources: wiki pages 果实, 果实/结局表, 果实/正当性与领袖, 结局路线 and every ending page's 达成条件.
 * Rules are matched top to bottom; the first match wins, so conditional rules come first.
 */
import { M, alive, all, dead, item, stat, sum, tag } from '../dsl';
import type { Cond, FruitData, FruitRule, LadderOption, Lean, Legitimacy } from '../../src/engine/types';

const EVIL = tag('主角', '邪恶化身');
const PALACE: Cond[] = [stat('权势', '>=', 20), item('陶土钥匙')];

type Row = [lean: Lean, ending: string, when?: Cond[], extra?: Partial<FruitRule>];

function block(legit: Legitimacy[], sultan: string, vizier: string, rows: Row[]): FruitRule[] {
  return rows.map(([lean, ending, when, extra]) => ({ legit, sultan, vizier, lean, ending, ...(when ? { when } : {}), ...extra }));
}

/** wiki 亘誓戒: an unworn ring disappears with the other loose equipment at 帷幕之后 */
const RING_NOTE = '要先在「帷幕之后」之前把亘誓戒装备在角色身上，果实前再取下来，才能放进这个槽位；否则它会和其他未穿戴的装备一起消失。让苏丹或宰相一直戴着它也能得到同样的加成，槽位就可以留给别的东西。';

const rules: FruitRule[] = [
  // ---- 誓言之证
  ...block(['誓言之证'], '主角', '*', [
    ['传统', '红袍的叛星者'],
    ['平衡', '追忆之国'],
    ['改革', '丛林之国', [stat('侠名', '>=', 30)], { promote: ['流浪剑客'], variant: '结局差分A' }],
    ['改革', '星剑的遗言', undefined, { note: '结局页只写侠名＜30；各后日谈页的条件写作「侠名＜30 或未晋升流浪剑客」，所以侠名≥30 但没有在阶梯晋升希尔希纳时也是这个结局。' }],
  ]),
  ...block(['誓言之证'], '流浪剑客', '主角', [
    ['传统', '誓言的囚徒'],
    ['平衡', '星剑之国'],
    ['改革', '丛林之国', [stat('侠名', '>=', 30)], { variant: '结局差分B' }],
    ['改革', '坠星冉升'],
  ]),
  // ---- 金征服
  ...block(['金征服'], '主角', '*', [
    ['传统', '梦幻宫殿', PALACE],
    ['传统', '征服者的牢笼'],
    ['平衡', '征服者的奖赏'],
    ['改革', '游戏之国', [EVIL]],
    ['改革', '征服之末'],
  ]),
  // ---- 弑君的计划
  ...block(['弑君的计划'], '主角', '*', [
    ['传统', '日之牢笼'],
    ['平衡', '新日之书'],
    ['改革', '新日之坠'],
  ]),
  // ---- 金征服 / 弑君的计划 with a consort on the throne
  ...block(['金征服', '弑君的计划'], '莎姬', '主角', [
    ['传统', '梦幻宫殿', PALACE],
    ['传统', '金血之囚'],
    ['平衡', '一国二王'],
    ['改革', '游戏之国', [EVIL]],
    ['改革', '金血之末'],
  ]),
  ...block(['金征服', '弑君的计划'], '萨达尔尼', '主角', [
    ['传统', '梦幻宫殿', PALACE],
    ['传统', '血脉的囚笼'],
    ['平衡', '站着的苏丹'],
    [
      '改革',
      '忠诚之刃',
      [alive('赛里曼')],
      { note: '维基在这一格上说法不一：结局页与多数后日谈页要求「不是邪恶化身」，果实结局表则写赛里曼存活时邪恶化身也救不了你（仍是忠诚之刃），个别后日谈页又把邪恶化身一律归到游戏之国。稳妥起见不要成为邪恶化身。' },
    ],
    ['改革', '游戏之国', [dead('赛里曼'), EVIL]],
    ['改革', '冥府之约', [dead('赛里曼')]],
  ]),
  // ---- 革命的计划
  ...block(['革命的计划'], '奈费勒', '主角', [
    ['传统', '遭窃的果实'],
    ['平衡', '贤者之国'],
    ['改革', '命运之剪', [stat('善名', '>=', 30)]],
    ['改革', '终点的笑声'],
  ]),
  ...block(['革命的计划'], '主角', '奈费勒', [
    ['传统', '遭窃的果实'],
    ['平衡', '伟业之国'],
    ['改革', '命运之剪', [stat('善名', '>=', 30)]],
    ['改革', '终点的笑声'],
  ]),
  ...block(['革命的计划'], '主角', '梅姬', [
    ['传统', '低垂的果实'],
    ['平衡', '千廊之国'],
    ['改革', '命运的报偿', [stat('善名', '>=', 30)]],
    ['改革', '灯影下'],
  ]),
  ...block(['革命的计划'], '主角', '芮尔', [
    ['传统', '流浪欲'],
    ['平衡', '人之国', undefined, { variant: '结局差分A' }],
    ['改革', '荒野的呼号', [stat('权势', '>=', 30)]],
    ['改革', '有罪的石头'],
  ]),
  ...block(['革命的计划'], '主角', '阿里木', [
    ['传统', '流浪欲'],
    // the wiki rates this 差分 a 小胜, the one with 芮尔 a 大胜; the build reads that off the page
    ['平衡', '人之国', undefined, { variant: '结局差分B' }],
    ['改革', '不起眼的朋友', [sum(['权势', '善名', '侠名'], '>=', 80), stat('恶名', '<', 10)]],
    ['改革', '全城起火'],
  ]),
  ...block(['革命的计划'], '主角', '其他', [
    ['传统', '遭窃的果实'],
    ['平衡', '均衡之国'],
    ['改革', '命运之剪', [stat('善名', '>=', 30)]],
    ['改革', '终点的笑声'],
  ]),
  // ---- 火龙头颅
  ...block(['火龙头颅'], '主角', '*', [
    ['传统', '伯劳的森林'],
    ['平衡', '英雄之国'],
    ['改革', '征伐之国'],
  ]),
];

export const fruit: FruitData = {
  legitimacies: ['金征服', '弑君的计划', '革命的计划', '誓言之证', '火龙头颅'],
  legitimacySource: {
    金征服: M('造反.正当性·金征服'),
    弑君的计划: M('造反.正当性·弑君的计划'),
    革命的计划: M('造反.正当性·革命的计划'),
    誓言之证: M('造反.正当性·誓言之证'),
    火龙头颅: M('屠龙.龙头的归属'),
  },
  sultans: [
    { id: '主角', legit: ['金征服', '弑君的计划', '革命的计划', '誓言之证', '火龙头颅'] },
    { id: '奈费勒', legit: ['革命的计划'], cond: alive('奈费勒'), note: '只有正当性为革命的计划时可以担任苏丹。' },
    { id: '莎姬', legit: ['金征服', '弑君的计划'], cond: alive('莎姬'), note: '只有正当性为弑君的计划或金征服时可以担任苏丹。' },
    { id: '萨达尔尼', legit: ['金征服', '弑君的计划'], cond: alive('萨达尔尼'), note: '只有正当性为弑君的计划或金征服时可以担任苏丹。' },
    { id: '流浪剑客', legit: ['誓言之证'], cond: alive('流浪剑客'), note: '即希尔希纳；只有正当性为誓言之证时可以担任苏丹，宰相只能是主角／伊曼／拜铃耶。' },
  ],
  viziers: [
    { id: '主角' },
    { id: '奈费勒', cond: alive('奈费勒') },
    { id: '梅姬', cond: alive('梅姬') },
    { id: '芮尔', cond: alive('芮尔') },
    { id: '阿里木', cond: alive('阿里木') },
    { id: '哲巴尔', cond: alive('哲巴尔') },
    { id: '阿迪莱', cond: alive('阿迪莱') },
    { id: '阿卜德', cond: alive('阿卜德') },
    { id: '屠龙第四人', onlyLegit: ['火龙头颅'], note: '双人屠龙时带去的第四名队友。' },
    { id: '伊曼', cond: alive('伊曼'), note: '信仰位必须放入完美世界。' },
    { id: '拜铃耶', cond: alive('拜铃耶'), note: '信仰位必须放入新世界。' },
    { id: '阿图娜尔', cond: alive('阿图娜尔'), note: '只有她是宫中支持者时才可以任宰相，且苏丹不能是希尔希纳。' },
    // 果实: every follower who meets the conditions can be vizier; these three carry a lean of their own (阶梯 · 人物倾向)
    { id: '莎姬', cond: alive('莎姬'), note: '莎姬存活时会在阶梯前入队；她自带改革＋1。' },
    { id: '萨达尔尼', cond: alive('萨达尔尼'), note: '萨达尔尼存活时会在阶梯前入队；她自带传统＋1。' },
    { id: '流浪剑客', cond: alive('流浪剑客'), note: '即希尔希纳；他自带改革＋1。' },
    { id: '其他追随者' },
  ],
  intrinsic: [
    { name: '萨达尔尼', reform: 0, tradition: 1 },
    { name: '莎姬', reform: 1, tradition: 0 },
    { name: '希尔希纳', reform: 1, tradition: 0 },
    { name: '奈费勒', reform: 3, tradition: 0 },
    { name: '阿卜德', reform: 0, tradition: 3 },
  ],
  fears: [
    { item: '苏丹的尸体', name: '苏丹的尸体', reform: 0, tradition: 2 },
    { item: '被囚禁的苏丹', name: '被囚禁的苏丹', reform: 0, tradition: 2 },
    { item: '被流放的苏丹', name: '被流放的苏丹', reform: 2, tradition: 0 },
    { item: '被侮辱的苏丹', name: '被侮辱的苏丹', reform: 2, tradition: 0 },
    { item: '亘誓戒（革命）', name: '亘誓戒（革命，橙色）', reform: 3, tradition: 0, note: RING_NOTE },
    { item: '亘誓戒（星神）', name: '亘誓戒（星神，蓝色）', reform: 0, tradition: 3, note: RING_NOTE },
    { item: '光明之眼', name: '光明之眼', reform: 0, tradition: 0, forceBalance: true },
    { item: '黑暗之眼', name: '黑暗之眼', reform: 0, tradition: 0, forceBalance: true },
  ],
  faiths: [
    { item: '完美世界', name: '完美世界', reform: 0, tradition: 2, note: '与拜铃耶互斥；伊曼任宰相时必须放入。' },
    { item: '星神的信仰', name: '星神的信仰', reform: 0, tradition: 4, note: '只有正当性为誓言之证时可以放入。' },
    { item: '理性', name: '理性', reform: 2, tradition: 0, note: '与伊曼、拜铃耶互斥。' },
    { item: '新世界', name: '新世界', reform: 2, tradition: 0, note: '与奈费勒、伊曼互斥；拜铃耶任宰相时必须放入。' },
    { item: '百科全书目录', name: '百科全书目录', reform: 0, tradition: 0, note: '主角任苏丹时放入会直接走向「尽在书中」。' },
  ],
  statRules: [
    { cond: '善名≥15，恶名≤10', title: '这个国家还有人在受苦', reform: 2, tradition: 0, test: all(stat('善名', '>=', 15), stat('恶名', '<=', 10)) },
    { cond: '恶名≥15，善名≤10', title: '我会保证大家的利益', reform: 0, tradition: 2, test: all(stat('恶名', '>=', 15), stat('善名', '<=', 10)) },
    { cond: '权势≥15，侠名≤10', title: '我善于统治', reform: 0, tradition: 2, test: all(stat('权势', '>=', 15), stat('侠名', '<=', 10)) },
    { cond: '侠名≥15，灵视≤10', title: '我充满勇气', reform: 2, tradition: 0, test: all(stat('侠名', '>=', 15), stat('灵视', '<=', 10)) },
  ],
  rules,
};

/**
 * Places where 《阶梯》 (the page the ladder table is parsed from) is contradicted by the rest of the wiki.
 * 热娜's execution: 《阶梯》 says 改革+1, her own page says 传统+1，改革+1 and the summary table 阶梯处刑晋升表 leaves the
 * cell empty, which is how it writes a net 0.  Two against one, so the calculator takes the net 0.
 */
export const ladderOverrides: { name: string; action: LadderOption['action']; set: Partial<LadderOption> }[] = [
  {
    name: '热娜',
    action: 'execute',
    set: { reform: 1, tradition: 1, note: '维基说法不一：阶梯页写改革＋1，热娜页写传统＋1、改革＋1，处刑晋升总表也是净 0；这里按净 0 计算。' },
  },
];
