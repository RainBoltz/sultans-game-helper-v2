import type { CmpOp, Cond, CoreData, Difficulty, Opening } from './types';

const OP: Record<CmpOp, string> = { '>=': '≥', '>': '＞', '<=': '≤', '<': '＜', '==': '＝', '!=': '≠' };
/** The game names its difficulties after the three court figures (wiki: 游戏难度). */
export const DIFFICULTY_NAME: Record<Difficulty, string> = { easy: '简单（梅姬）', normal: '普通（哈桑）', hard: '困难（女术士）' };
export const OPENING_NAME: Record<Opening, string> = { 保守: '保守（三名奴隶：铁头、快脚、小圆）', 激进: '激进（贵族追随者法拉杰）' };

type Names = Pick<CoreData, 'milestones' | 'facts'>;

/** One-line wording of a condition, in the game's own (Simplified Chinese) vocabulary. */
export function describe(c: Cond | null | undefined, data: Names): string {
  if (!c) return '无';
  if ('label' in c && c.label) return c.label;
  if ('all' in c) return c.all.map((x) => wrap(x, data, 'all')).join('，且');
  if ('any' in c) return c.any.map((x) => wrap(x, data, 'any')).join('，或');
  if ('not' in c) return `尚未：${describe(c.not, data)}`;
  if ('count' in c) {
    const tags = new Set(c.count.of.map((x) => ('char' in x && 'tag' in x ? x.tag : '')));
    if (tags.size === 1 && !tags.has('')) {
      const living = c.count.of.every((x) => 'char' in x && 'tag' in x && x.living);
      return `至少 ${c.count.value} 位${living ? '在世的' : ''}角色拥有「${[...tags][0]}」`;
    }
    return `以下至少满足 ${c.count.value} 项：${c.count.of.map((x) => describe(x, data)).join('、')}`;
  }
  if ('ms' in c) return `完成「${data.milestones[c.ms]?.title ?? c.ms}」`;
  if ('fact' in c) {
    const m = /^正当性=(.+)$/.exec(c.fact);
    if (m) return `正当性为${m[1]}`;
    return data.facts[c.fact]?.label ?? c.fact;
  }
  if ('char' in c) {
    if ('tag' in c) return `${c.char}：${c.tag}`;
    switch (c.is) {
      case 'alive':
        return `${c.char}存活`;
      case 'dead':
        return `${c.char}已死亡`;
      case 'follower':
        return `${c.char}是追随者`;
      case 'notFollower':
        return `${c.char}不是追随者`;
    }
  }
  if ('item' in c) return `持有${c.item}`;
  if ('stat' in c) return `${c.stat}${OP[c.op]}${c.value}`;
  if ('sum' in c) return `${c.sum.join('＋')}${OP[c.op]}${c.value}`;
  if ('shop' in c) return `命运商店：${c.shop}`;
  if ('day' in c) return `天数${OP[c.day.op]}${c.day.value}`;
  if ('sultanCard' in c) {
    const { type, rank } = c.sultanCard;
    return `还有未折断的${rank === '任意' ? '' : rank}${type === '任意' ? '苏丹' : type}卡`;
  }
  if ('cardsLeft' in c) return `剩余苏丹卡${OP[c.cardsLeft.op]}${c.cardsLeft.value}`;
  if ('difficulty' in c) return `难度：${DIFFICULTY_NAME[c.difficulty]}`;
  if ('opening' in c) return `开场选择了${OPENING_NAME[c.opening]}`;
  return '';
}

function wrap(c: Cond, data: Names, parent: 'all' | 'any'): string {
  const text = describe(c, data);
  const nested = ('all' in c && parent === 'any' && c.all.length > 1) || ('any' in c && parent === 'all' && c.any.length > 1);
  return nested ? `（${text}）` : text;
}

/** Leaves of a condition tree (for collecting what a condition talks about). */
export function leaves(c: Cond | null | undefined, out: Cond[] = []): Cond[] {
  if (!c) return out;
  if ('all' in c) c.all.forEach((x) => leaves(x, out));
  else if ('any' in c) c.any.forEach((x) => leaves(x, out));
  else if ('not' in c) leaves(c.not, out);
  else if ('count' in c) c.count.of.forEach((x) => leaves(x, out));
  else out.push(c);
  return out;
}
