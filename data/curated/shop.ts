/**
 * Fate-shop purchases that change what is reachable in a run (wiki: 命运商店).
 * `grants` uses the same syntax as Milestone.grants and is applied when the player ticks the item.
 * 身怀绝技的奴隶（＋／＋＋） are not here on purpose: they only raise the attributes of 铁头／快脚／小圆, who come
 * from choosing 保守 in the opening, not from the shop.
 */
export const shopEffects: Record<string, { why: string; grants?: string[] }> = {
  神之侧身像: { why: '解锁心灵之战、正教、密教与打磨龙眼的全部结局。' },
  陶土钥匙: { why: '开局持有陶土钥匙：完美幻梦、梦幻宫殿、往新世界都要用到。', grants: ['item:陶土钥匙'] },
  绣娘的报恩: { why: '开局获得马尔基娜：成为新神需要她的命运的羁绊，她还能化妆消除苏丹的猜忌。', grants: ['char:马尔基娜=follower'] },
  血浓于水: { why: '开局获得阿图娜尔（可获得命运的羁绊；失败结局「无路可逃」）。', grants: ['char:阿图娜尔=follower'] },
  最后的酒肉朋友: { why: '开局获得哈桑（写诗可得谋反的意图、古老的信仰；失败结局「胆挺肥」）。', grants: ['char:哈桑=follower'] },
  钻石般的友谊: { why: '开局获得热娜（可获得命运的羁绊，能担任代言人或神的侍从）。', grants: ['char:热娜=follower'] },
  '岩石苏丹卡+': { why: '牌盒里每种类型多一张岩石苏丹卡。' },
  '青铜苏丹卡+': { why: '牌盒里每种类型多一张青铜苏丹卡。' },
  '白银苏丹卡+': { why: '牌盒里每种类型多一张白银苏丹卡。' },
  '黄金苏丹卡+': { why: '牌盒里每种类型多一张黄金苏丹卡。' },
};
