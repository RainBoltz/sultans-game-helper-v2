/** Finding room for a panel with a picture next to a word. */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export type Side = 'below' | 'above' | 'right' | 'left';
export interface Spot {
  left: number;
  top: number;
  side: Side;
  /** how large the picture can be there */
  size: number;
  /** nothing of the panel is cut off and it leaves the word visible */
  fits: boolean;
}
/** Sizes of the picture: as large as it gets, still good to look at, and the least that is of any use. */
export interface Sizes {
  full: number;
  good: number;
  least: number;
}

/** distance to the word, and to the edge of the window */
export const GAP = 8;
export const EDGE = 8;
const STEP = 2;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));

/**
 * The best place for a panel that measures `panel(size)` = [width, height] with a picture of that size.
 * In running text that is below or above the line, if necessary a little smaller; for an entry in a list of names
 * (`beside`) it is to the side, where the other entries stay readable.
 */
export function arrange(word: Box, panel: (size: number) => [number, number], view: Box, sizes: Sizes, beside = false): Spot {
  const within = { left: view.left + EDGE, top: view.top + EDGE, right: view.right - EDGE, bottom: view.bottom - EDGE };
  const wide = within.right - within.left;
  const tall = within.bottom - within.top;
  const room: Record<Side, [number, number]> = {
    below: [wide, within.bottom - word.bottom - GAP],
    above: [wide, word.top - GAP - within.top],
    right: [within.right - word.right - GAP, tall],
    left: [word.left - GAP - within.left, tall],
  };
  const spot = (side: Side, size: number, fits: boolean): Spot => {
    const [width, height] = panel(size);
    const middle = (a: number, b: number, length: number) => (a + b - length) / 2;
    const left = side === 'right' ? word.right + GAP : side === 'left' ? word.left - GAP - width : middle(word.left, word.right, width);
    const top = side === 'below' ? word.bottom + GAP : side === 'above' ? word.top - GAP - height : middle(word.top, word.bottom, height);
    return { left: clamp(left, within.left, within.right - width), top: clamp(top, within.top, within.bottom - height), side, size, fits };
  };
  const lines: Side[] = ['below', 'above'];
  const sides: Side[] = ['right', 'left'];
  const tries: [Side[], number, number][] = [
    [beside ? sides : lines, sizes.full, sizes.good],
    [beside ? lines : sides, sizes.full, sizes.good],
    [beside ? [...sides, ...lines] : [...lines, ...sides], sizes.good, sizes.least],
  ];
  for (const [where, from, to] of tries)
    for (let size = from; size >= to; size -= STEP) {
      const [width, height] = panel(size);
      const side = where.find((s) => room[s][0] >= width && room[s][1] >= height);
      if (side) return spot(side, size, true);
    }
  return spot(room.below[1] >= room.above[1] ? 'below' : 'above', sizes.least, false);
}
