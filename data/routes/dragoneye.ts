import { M, alive, all, any, avoid, bonds, item, need, plan, shop, tag, type EndingDef, type RouteFile } from '../dsl';
import type { Cond, Requirement } from '../../src/engine/types';

const GATE = need('本局购买了神之侧身像', shop('神之侧身像'));
const DESCENT = any(M('正教.神临之塔'), M('密教.受孕'));
const REBEL = any(M('造反.正当性·金征服'), M('造反.正当性·弑君的计划'), M('造反.正当性·革命的计划'), M('造反.正当性·誓言之证'));
const NO_DESCENT = avoid('已完成觐见苏丹或受孕（最后的打磨会变成「篡夺之罪」）', DESCENT);
const NO_REBEL = avoid('已开始改朝换代（最后的打磨会被退回）', REBEL);
const ORTHO_FACE = item('正神的面容（3 级以上）');
const CULT_FACE = item('密神的面容（3 级以上）');
const SAINT = need('主角已入圣（完成心灵之战ⅩⅥ）', M('神.入圣'));
const EYE = need('已雕琢出完美的龙眼', M('龙眼.雕琢'));
const BASE = ['龙眼.研究', '龙眼.魔力熔炉', '龙眼.雕琢', '龙眼.最后的打磨'];
const GOD_STEPS = ['神.初梦', '神.心灵之战', '神.入圣', ...BASE, '龙眼.成神', '龙眼.代言人', '龙眼.圣战'];

function godEnding(name: string, kind: '正神' | '密神' | '新神', side: '神性' | '人性'): EndingDef {
  const face = kind === '密神' ? CULT_FACE : kind === '正神' ? ORTHO_FACE : any(ORTHO_FACE, CULT_FACE);
  const legit = kind === '正神' ? '君权神授' : kind === '密神' ? '昼夜契约' : '轮回纪元';
  const faceLabel = kind === '正神' ? '持有纯净之神／毁灭之神' : kind === '密神' ? '持有创造之神／腐化之神' : '持有任意一张 3 级以上的神的面容';
  const reqs: (Cond | Requirement)[] = [GATE, EYE, SAINT, need(faceLabel, face), need('至少一位拥有命运的羁绊的角色可任代言人', bonds(1))];
  if (kind === '新神') {
    reqs.push(need('命运商店购买了「绣娘的报恩」（马尔基娜）', shop('绣娘的报恩')));
    reqs.push(alive('马尔基娜'), need('拥有马尔基娜的命运的羁绊', tag('马尔基娜', '命运的羁绊')));
    reqs.push(plan('成神时选「我对禁欲系的人设有点不能接受」（正神见证）或「这个发臭的便盆休想困住我」（密神见证）'));
  } else {
    reqs.push(plan(`最后的打磨：入圣主角主持，只放入一张${kind}的面容`));
    reqs.push(plan(kind === '正神' ? '若已拥有马尔基娜的命运的羁绊，额外选「我将成为更好的守护者」' : '若已拥有马尔基娜的命运的羁绊，额外选「坐上这个宝座」'));
  }
  reqs.push(plan(side === '神性' ? '神与人：让神性高于人性' : '神与人：让人性不低于神性'));
  return {
    name,
    group: 'godhood',
    variants: [
      {
        how: `入圣的主角主持最后的打磨并由${kind === '新神' ? '一位神' : kind}见证，成为${kind}（神的正当性：${legit}）；赢下圣战后，在「神与人」中${side === '神性' ? '神性＞人性' : '人性≥神性'}。`,
        requires: reqs,
        avoid: [NO_DESCENT, NO_REBEL],
        steps: GOD_STEPS,
        tips: [
          '「神与人」里每位放入的角色按神的正当性给人性或神性＋1，可用本站「神与人」对照表挑人。',
          '代言人必须拥有命运的羁绊，且之后不能死亡（否则 → 断绝）。',
        ],
        sources: ['成神线', '最后的打磨', '神与人', '结局路线'],
      },
    ],
  };
}

const route: RouteFile = {
  route: {
    id: '龙眼',
    title: '打磨龙眼线：凡人、成神、臣服与创世',
    summary:
      '单人或百合屠龙得到的龙眼宝石可以交给玛希尔研究、雕琢成完美的龙眼。「最后的打磨」由谁主持、放入几张神的面容，决定了后续走向：无神见证是凡人结局，入圣主角加一位神是成神线，两位神同时见证则通往臣服线或创世线。',
    sources: ['打磨龙眼线', '最后的打磨', '成神线', '臣服线', '创世线', '神与人', '你的代言人', '结局路线'],
    notes: [
      '本线需要神之侧身像。',
      '已经完成觐见苏丹（正教）或受孕（密教）之后再进行最后的打磨，会进入失败结局「篡夺之罪」；已经开始改朝换代时，最后的打磨会被直接退回。',
      '「扮演过神」时成神会多出成为新神的选项；维基的结局页把它写作「拥有马尔基娜命运的羁绊」。',
    ],
  },
  milestones: [
    {
      id: '龙眼.研究',
      title: '处置龙眼宝石：研究一下它能做什么',
      how: '把龙眼宝石拖入俺寻思，选「研究一下它能做什么」，在「龙眼的研究」放入玛希尔：获得一份乙太与金预兆，开启「魔力熔炉」。',
      requires: all(shop('神之侧身像'), any(M('屠龙.单人屠龙'), M('屠龙.百合屠龙')), alive('玛希尔')),
      window: '「龙眼的研究」限时 1 天，超时退回宝石（可重来）',
      rites: [5320528, 5010065],
      wiki: '打磨龙眼线',
      risk: '选「这将是一件非凡的礼物」会把宝石送给追随者（换来命运的羁绊），就不能再打磨了。',
    },
    {
      id: '龙眼.魔力熔炉',
      title: '魔力熔炉',
      how: '放入玛希尔与乙太，按提示投入角色、物品或消耗品作为燃料（投入的卡牌会被销毁）。',
      requires: all(M('龙眼.研究'), alive('玛希尔')),
      rites: [5010066],
      wiki: '魔力熔炉',
    },
    {
      id: '龙眼.雕琢',
      title: '龙眼的雕琢：得到完美的龙眼',
      how: '放入玛希尔、乙太、一件黄金品级武器，以及两名智慧≥10 的助手。完成后获得完美的龙眼，并触发「玛希尔的问题」。',
      requires: all(M('龙眼.魔力熔炉'), alive('玛希尔')),
      rites: [5010067, 5310852],
      wiki: '打磨龙眼线',
      risk: '「玛希尔的问题」的回答只影响由玛希尔主持打磨时的结果：权力的象征／强大的武器／探究世界的秘密／这取决于它的制造者你啊。',
    },
    {
      id: '龙眼.最后的打磨',
      title: '最后的打磨',
      how: '放入完美的龙眼、主持者（主角或玛希尔）、乙太、1 颗大钻石／3 颗小钻石／60 金币，以及 0～2 张神的面容。无神、单神、双神见证分别通往不同的线。',
      requires: M('龙眼.雕琢'),
      closedBy: REBEL,
      rites: [5010068],
      wiki: '最后的打磨',
      risk: '已开始神降（觐见苏丹／受孕之后）→ 篡夺之罪。主角未入圣时单神见证只会白白失去所有神的面容。',
    },
    {
      id: '龙眼.成神',
      title: '成神（或疏离感）→ 神座',
      how: '入圣主角由一位神见证后触发成为正神／邪神（或新神）的事件，完成「成神」／「疏离感」，主角升金。「神座」会反复出现直到完成倾覆之塔。',
      requires: all(M('龙眼.最后的打磨'), M('神.入圣')),
      rites: [5310856, 5310855, 5310853, 5310854, 5010070, 5010071, 5010086],
      wiki: '成神线',
    },
    {
      id: '龙眼.代言人',
      title: '你的代言人',
      how: '放入一名拥有命运的羁绊的角色作为代言人（若是玛希尔主持的打磨，只能放玛希尔）。',
      requires: all(M('龙眼.成神'), bonds(1)),
      window: '限时 1 天，超时 → 在真空之中',
      rites: [5010072],
      wiki: '你的代言人',
      risk: '代言人此后死亡 → 断绝。',
    },
    {
      id: '龙眼.圣战',
      title: '布道 → 蚁群 → 土丘 → 宝盒 → 倾覆之塔 → 神与人',
      how: '依次完成圣战的各个仪式；最后在「神与人」放入代言人与最多 6 名追随者，每人按神的正当性提供人性或神性＋1，仪式结束后直接结算结局。',
      requires: M('龙眼.代言人'),
      window: '布道限时 3 天、蚁群限时 1 天，超时 → 在真空之中',
      rites: [5010073, 5010074, 5010075, 5010076, 5010078, 5010080, 5010087],
      wiki: '成神线',
    },
    {
      id: '龙眼.往新世界',
      title: '往新世界：放入陶土钥匙 → 是否臣服',
      how: '双神见证后出现「往新世界」，放入陶土钥匙触发「是否臣服」：选「羊肉炉大人，请听我说……」进入臣服线，选「不能信任这只羊」进入创世线。',
      requires: all(M('龙眼.最后的打磨'), item('陶土钥匙')),
      rites: [5010201, 5311002],
      wiki: '创世线',
      risk: '没有放入陶土钥匙 → 循环回响。',
    },
    {
      id: '龙眼.臣服',
      title: '臣服线：臣服 → 期待 → 敌人 → 蓝图',
      how: '四个仪式每个都要放入物品；「蓝图」里献上的读物决定结局：百科全书目录 → 宇宙图书馆，其他读物 → 神的仆人。',
      requires: M('龙眼.往新世界'),
      closedBy: M('龙眼.创世'),
      rites: [5008257, 5008258, 5008259, 5008260],
      wiki: '臣服线',
      risk: '任何一个仪式没有放入物品 → 循环回响。',
    },
    {
      id: '龙眼.创世',
      title: '创世线：羊肉炉的飞升 → 四道关卡 → 终极问题',
      how: '依次完成尘世墨水（飞升之梯×3）、虚空之火（虚空护盾×3）、造化之风（造物的工具×3）、陶土之门（第一推动力×3），再回答「终极问题」。',
      requires: M('龙眼.往新世界'),
      closedBy: M('龙眼.臣服'),
      window: '七回合内没有完成陶土之门 → 羊肉炉的胜利 → 循环回响',
      rites: [5010202, 5010203, 5010205, 5010206, 5010207, 5010208],
      wiki: '创世线',
    },
  ],
  endings: [
    {
      name: '篡夺之罪',
      group: 'dragoneye',
      variants: [
        {
          how: '神降已经开始（完成觐见苏丹或受孕）之后进行最后的打磨。',
          requires: [GATE, EYE, need('已完成觐见苏丹或受孕', DESCENT), plan('进行最后的打磨')],
          steps: BASE,
        },
      ],
    },
    {
      name: '寂静黎明',
      group: 'dragoneye',
      variants: [
        {
          how: '「玛希尔的问题」选「权力的象征」，由玛希尔主持最后的打磨，不放入任何神的面容。',
          requires: [GATE, EYE, alive('玛希尔'), plan('玛希尔的问题：选「权力的象征」'), plan('最后的打磨：玛希尔主持，不放神的面容')],
          avoid: [NO_DESCENT, NO_REBEL],
          steps: BASE,
        },
      ],
    },
    {
      name: '终极造物',
      group: 'dragoneye',
      variants: [
        {
          how: '「玛希尔的问题」选「这取决于它的制造者你啊」，由玛希尔主持最后的打磨，并只放入一张神的面容（纯净之神／毁灭之神／创造之神／腐化之神）。',
          requires: [
            GATE,
            EYE,
            alive('玛希尔'),
            need('持有一张 3 级以上的神的面容', any(ORTHO_FACE, CULT_FACE)),
            plan('玛希尔的问题：选「这取决于它的制造者你啊」'),
            plan('最后的打磨：玛希尔主持，只放一张神的面容'),
          ],
          avoid: [NO_DESCENT, NO_REBEL],
          steps: ['神.初梦', '神.心灵之战', ...BASE],
        },
      ],
    },
    {
      name: '完美幻梦',
      group: 'dragoneye',
      variants: [
        {
          how: '主角主持最后的打磨且不放任何神的面容，在「趁生命气息逗留」放入陶土钥匙（可以同时放入梅姬）。',
          requires: [GATE, EYE, item('陶土钥匙'), plan('最后的打磨：主角主持，不放神的面容'), plan('趁生命气息逗留：放入陶土钥匙')],
          avoid: [NO_DESCENT, NO_REBEL],
          steps: BASE,
          tips: ['陶土钥匙可在命运商店购买（需先解锁），或在心灵之战ⅩⅥ放入理性／思考的人像获得。'],
        },
      ],
    },
    {
      name: '热闹的小家',
      group: 'dragoneye',
      variants: [
        {
          how: '主角主持最后的打磨且不放任何神的面容，在「趁生命气息逗留」只放入梅姬（不放陶土钥匙）。',
          requires: [GATE, EYE, alive('梅姬'), plan('最后的打磨：主角主持，不放神的面容'), plan('趁生命气息逗留：放入梅姬，不放陶土钥匙')],
          avoid: [NO_DESCENT, NO_REBEL],
          steps: BASE,
        },
      ],
    },
    {
      name: '寂静的林地',
      group: 'dragoneye',
      variants: [
        {
          how: '主角主持最后的打磨且不放任何神的面容，在「趁生命气息逗留」什么都不放。',
          requires: [GATE, EYE, plan('最后的打磨：主角主持，不放神的面容'), plan('趁生命气息逗留：什么都不放')],
          avoid: [NO_DESCENT, NO_REBEL],
          steps: BASE,
        },
      ],
    },
    godEnding('重归纯净', '正神', '神性'),
    godEnding('安宁', '正神', '人性'),
    godEnding('梦的神话', '密神', '神性'),
    godEnding('梦境之王', '密神', '人性'),
    godEnding('无情轮回', '新神', '神性'),
    godEnding('无数次·再会', '新神', '人性'),
    {
      name: '在真空之中',
      group: 'godhood',
      variants: [
        {
          how: '成神之后，「你的代言人」「布道」或「蚁群」超时未处理。',
          requires: [GATE, EYE, SAINT, need('持有任意一张 3 级以上的神的面容', any(ORTHO_FACE, CULT_FACE)), plan('成神后让代言人／布道／蚁群超时')],
          avoid: [NO_DESCENT, NO_REBEL],
          steps: GOD_STEPS.slice(0, 8),
        },
      ],
    },
    {
      name: '断绝',
      group: 'godhood',
      variants: [
        {
          how: '成神并选定代言人之后，代言人死亡。',
          requires: [GATE, EYE, SAINT, need('持有任意一张 3 级以上的神的面容', any(ORTHO_FACE, CULT_FACE)), need('至少一位拥有命运的羁绊的角色可任代言人', bonds(1)), plan('让选定的代言人死亡')],
          avoid: [NO_DESCENT, NO_REBEL],
          steps: GOD_STEPS.slice(0, 9),
        },
      ],
    },
    {
      name: '神的仆人(结局)',
      group: 'godhood',
      variants: [
        {
          how: '最后的打磨由两位神同时见证，「往新世界」放入陶土钥匙并选「羊肉炉大人，请听我说……」，完成臣服线，在「蓝图」献上百科全书目录以外的读物。',
          requires: [GATE, EYE, need('持有正神的面容', ORTHO_FACE), need('持有密神的面容', CULT_FACE), item('陶土钥匙'), plan('是否臣服：选「羊肉炉大人，请听我说……」'), plan('蓝图：献上百科全书目录以外的读物')],
          avoid: [NO_DESCENT, NO_REBEL],
          steps: ['神.初梦', '神.心灵之战', ...BASE, '龙眼.往新世界', '龙眼.臣服'],
        },
      ],
    },
    {
      name: '宇宙图书馆',
      group: 'godhood',
      variants: [
        {
          how: '同上走完臣服线，并在「蓝图」献上百科全书目录。',
          requires: [
            GATE,
            EYE,
            need('持有正神的面容', ORTHO_FACE),
            need('持有密神的面容', CULT_FACE),
            item('陶土钥匙'),
            need('持有百科全书目录（百科全书全收集）', item('百科全书目录')),
            plan('是否臣服：选「羊肉炉大人，请听我说……」'),
            plan('蓝图：献上百科全书目录'),
          ],
          avoid: [NO_DESCENT, NO_REBEL],
          steps: ['神.初梦', '神.心灵之战', ...BASE, '龙眼.往新世界', '龙眼.臣服'],
        },
      ],
    },
    {
      name: '诸神的面容',
      group: 'godhood',
      variants: [
        {
          how: '最后的打磨由两位神同时见证，「往新世界」放入陶土钥匙并选「不能信任这只羊」，成功飞升后在「终极问题」放入主角。',
          requires: [GATE, EYE, need('持有正神的面容', ORTHO_FACE), need('持有密神的面容', CULT_FACE), item('陶土钥匙'), plan('是否臣服：选「不能信任这只羊」'), plan('终极问题：放入主角')],
          avoid: [NO_DESCENT, NO_REBEL],
          steps: ['神.初梦', '神.心灵之战', ...BASE, '龙眼.往新世界', '龙眼.创世'],
        },
      ],
    },
    {
      name: '纠正一切',
      group: 'godhood',
      variants: [
        {
          how: '同上走完创世线并成功飞升，在「终极问题」放入梅姬或幸福感。',
          requires: [GATE, EYE, need('持有正神的面容', ORTHO_FACE), need('持有密神的面容', CULT_FACE), item('陶土钥匙'), plan('是否臣服：选「不能信任这只羊」'), plan('终极问题：放入梅姬或幸福感')],
          avoid: [NO_DESCENT, NO_REBEL],
          steps: ['神.初梦', '神.心灵之战', ...BASE, '龙眼.往新世界', '龙眼.创世'],
        },
      ],
    },
    {
      name: '循环回响',
      group: 'godhood',
      variants: [
        {
          how: '双神见证后：「往新世界」没有放入陶土钥匙；或臣服线的臣服／期待／敌人／蓝图中没有放入物品；或创世线飞升失败（七回合内未完成陶土之门）。',
          requires: [GATE, EYE, need('持有正神的面容', ORTHO_FACE), need('持有密神的面容', CULT_FACE), plan('不放陶土钥匙，或在臣服／创世线中失败')],
          avoid: [NO_DESCENT, NO_REBEL],
          steps: ['神.初梦', '神.心灵之战', ...BASE],
        },
      ],
    },
  ],
  hazards: [
    {
      id: '龙眼.先后顺序',
      title: '打磨龙眼要赶在神降与造反之前',
      trigger: '完成觐见苏丹／受孕，或已经在改朝换代放入正当性。',
      consequence: '前者让最后的打磨变成失败结局「篡夺之罪」，后者会把打磨直接退回。',
      fix: '想走龙眼结局，就先完成最后的打磨。',
      wiki: '最后的打磨',
      when: all(M('龙眼.研究'), { not: M('龙眼.最后的打磨') }),
      endings: ['篡夺之罪'],
    },
  ],
};

export default route;
