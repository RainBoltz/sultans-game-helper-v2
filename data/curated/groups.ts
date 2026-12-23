import type { EndingGroup } from '../../src/engine/types';

export const groups: EndingGroup[] = [
  { id: 'rebel-conquest', title: '改朝换代：金征服／弑君的计划', blurb: '用黄金征服卡或弑君的计划推翻苏丹。可以自己登基，也可以扶莎姬或萨达尔尼上位。' },
  { id: 'rebel-revolution', title: '改朝换代：革命的计划', blurb: '与奈费勒共建苗圃得到革命的构思，合成革命的计划。结局取决于谁当苏丹、谁当宰相。' },
  { id: 'rebel-oath', title: '改朝换代：誓言之证', blurb: '流浪剑客希尔希纳的复国线，把誓言之证升到黄金品级后作为正当性。' },
  { id: 'rebel-common', title: '改朝换代：共通结局与失败', blurb: '任何正当性都能走到的结局，以及造反途中的失败。' },
  { id: 'dragon', title: '屠龙线', blurb: '阿迪莱与哲巴尔的双人屠龙：与龙交易烧毁苏丹卡，或斩下龙头单挑苏丹。' },
  { id: 'escape', title: '逃亡线', blurb: '和梅姬一起逃离苏丹的游戏，目的地是中国或遥远的绿洲。' },
  { id: 'cards', title: '折卡与成魔', blurb: '折完所有苏丹卡，或以邪恶化身的身份回应深渊的邀请。' },
  { id: 'orthodox', title: '心灵之战与正教', blurb: '心灵之战的终局，以及纯净之神的神降与弑神。', gate: '神之侧身像' },
  { id: 'cult', title: '密教', blurb: '创造之神的受孕、降生与弑神。', gate: '神之侧身像' },
  { id: 'dragoneye', title: '打磨龙眼：凡人结局', blurb: '把龙眼宝石雕琢成完美的龙眼后留在凡间的几种收场：无神见证的打磨、交给玛希尔的造物，以及神降开始后才打磨的「篡夺之罪」。', gate: '神之侧身像' },
  { id: 'godhood', title: '成神、臣服与创世', blurb: '入圣主角由神见证而成神；或由两位神同时见证，前往新世界。', gate: '神之侧身像' },
  { id: 'fail', title: '其他失败结局', blurb: '各种中途暴毙的方式，也是一份避雷清单。' },
];
