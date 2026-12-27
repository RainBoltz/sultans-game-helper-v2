/**
 * Which words of the site's text name a card, so that its picture can be shown for them.
 *
 * Names of three or more characters are taken for the card wherever they stand.  Shorter ones are ordinary words more
 * often than not (秘密, 自由, 妻子 …), so only those listed here count.  Links to a card's own page always count.
 * The build fails when something listed here is not a card with a picture.
 */
export const cardNames = {
  /** names of one or two characters that mean the card wherever they stand */
  short: [
    '梅姬', '莎姬', '热娜', '伊曼', '盖斯', '朱娜', '夏玛', '小圆', '芮尔', '铁头', '快脚', '哈桑', '小薇', '小安', '小留',
    '魅魔', '近卫', '星灵', '火龙', '新月', '月牙', '山狮', '野狗',
    '金币', '信誉', '乙太', '医典', '血池', '中国', '罪证', '谗言', '迷药', '牛骨', '盛怒',
    '洞察', '机遇', '内幕', '秘氛', '战术', '预兆',
  ],
  /** names that are taken for the card only when something is done with it: 放入理性, 获得疯狂, 3 张秘密 */
  careful: ['理性', '疯狂', '秘密', '军队', '匕首'],
  /** longer names that are ordinary words in the text */
  generic: ['倒计时', '追求者', '质疑者'],
  /** names that come up so often, and for somebody the player knows so well, that they are not marked in the text */
  quiet: ['苏丹', '主角'],
  /** other wordings -> card */
  aliases: {
    主角: '阿尔图',
    希尔希纳: '流浪剑客',
    小筹: '古老的镜子',
    双胞胎兄弟: '主角兄弟',
    石妃: '法德耶',
    铜妃: '安苏亚',
    银妃: '萨达尔尼',
    金妃: '莎姬',
    税务官: '齐亚德',
    绣娘: '马尔基娜',
    御医: '萨米尔',
    卡雅: '年老的女奴',
    猜忌: '苏丹的猜忌',
    双头龙: '奇巧双头龙',
    打包的财物: '被打包的财物',
    大钻石: '大颗钻石',
    小钻石: '小颗钻石',
    '亘誓戒（革命）': '亘誓戒',
    '亘誓戒（星神）': '亘誓戒·星神',
  } as Record<string, string>,
  /** a look of a card that the text calls by a name of its own; `card` says which card, `rest` what to call its usual look */
  looks: {
    拉伊德娜: { card: '拉伊德', look: '拉伊德娜公主', rest: '拉伊德' },
    镜中的生灵: { card: '古老的镜子', look: '变形中', rest: '古老的镜子' },
    超级贝姬夫人: { card: '贝姬夫人', look: '超级形态', rest: '贝姬夫人' },
    '亘誓戒·星神': { card: '亘誓戒', look: '传统', rest: '改革', name: '亘誓戒' },
  } as Record<string, { card: string; look: string; rest: string; name?: string }>,
  /** cards whose other looks the wiki keeps under a second entry: the twin as 教领, 宰相 … belongs to the card 「？」 */
  more: { 主角兄弟: 2000861 } as Record<string, number>,
  /** wordings that stand for several cards, shown side by side */
  groups: {
    正神的面容: { cards: ['纯净之神', '毁灭之神'], page: '神的面容' },
    密神的面容: { cards: ['创造之神', '腐化之神'], page: '神的面容' },
    神的面容: { cards: ['纯净之神', '毁灭之神', '创造之神', '腐化之神'], page: '神的面容' },
  } as Record<string, { cards: string[]; page: string }>,
  /** wiki pages without a card of the same name, for links that point there */
  pages: { 苏丹的近卫: '近卫', 秘密双胞胎: '主角兄弟', 圣主: '高原的圣主' } as Record<string, string>,
  /** phrases that contain a card's name without meaning it */
  skip: [
    '苏丹卡', '苏丹的游戏', '苏丹的精兵', '苏丹人选', '小苏丹', '风暴预兆', '新月升起', '罪证据', '中国王', '小圆满', '小安静', '女邪术师',
    '自由民', '自由之花', '黑暗知识', '茉莉花', '星灵之夜', '近卫队', '双头龙工作室',
  ],
};
