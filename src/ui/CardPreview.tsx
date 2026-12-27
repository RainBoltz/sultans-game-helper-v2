import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { faceOf, layersOf, pictureUrl, warmUp } from '../app/cards';
import { wikiUrl } from '../app/data';
import { arrange, EDGE, type Box, type Sizes } from '../app/place';
import type { CardFace, CardKind, CardLook } from '../engine/types';
import { Icon, useT } from './common';

/** The pointer has to rest on a name this long before its picture comes up, so that crossing a paragraph shows nothing. */
const SHOW_AFTER = 130;
const HIDE_AFTER = 70;

/** width : height of a card */
const RATIO = 194 / 422;
/** width of the card in pixels; the pictures have a little under twice the largest */
const SIZES: Sizes = { full: 150, good: 122, least: 88 };
/** as in the style sheet: border and padding of the panel on both sides, space between cards, the line under a small one */
const FRAME = 20;
const GAP = 7;
const LABEL = 18;

const KIND_NAME: Record<CardKind, string> = { char: '角色', ruler: '角色', gear: '装备', thing: '物品', sultan: '苏丹卡' };
const RARITY = ['', '岩石', '青铜', '白银', '黄金'];

interface Shown {
  /** counts up with every name, so that each gets a panel of its own */
  id: number;
  card: string;
  word: HTMLElement;
  /** which line of a name that wraps the pointer is on */
  line: number;
  /** opened by a click: stays until something else is clicked */
  pinned: boolean;
  /** opened from the keyboard: the focus goes inside */
  focus: boolean;
}

const wordAt = (x: EventTarget | null) => (x instanceof Element ? x.closest<HTMLElement>('[data-card]') : null);
/** the control a name is part of, if a click on it already means something */
const controlOf = (word: HTMLElement) => {
  const control = word.closest('a, button, label, summary, select');
  return control === word ? null : control;
};
/** a click that ends a drag over the text selects it */
const selecting = (word: HTMLElement) => {
  const sel = window.getSelection();
  return !!sel && !sel.isCollapsed && sel.containsNode(word, true);
};

function lineOf(word: HTMLElement, y: number): number {
  const i = [...word.getClientRects()].findIndex((r) => y >= r.top - 2 && y <= r.bottom + 2);
  return Math.max(0, i);
}
function boxOf({ word, line }: Shown): Box {
  return word.getClientRects()[line] ?? word.getBoundingClientRect();
}
/** The part of the page that can be seen, also while zoomed in or with the keyboard of a phone open. */
function viewBox(): Box {
  const v = window.visualViewport;
  const left = v?.offsetLeft ?? 0;
  const top = v?.offsetTop ?? 0;
  const root = document.documentElement;
  return { left, top, right: left + Math.min(v?.width ?? Infinity, root.clientWidth), bottom: top + (v?.height ?? root.clientHeight) };
}

interface Row {
  card: number;
  /** the cards with the other looks, and how many of them stand on top of each other */
  small: number;
  rows: number;
  /** of the whole row */
  width: number;
}
/** How wide to draw the cards: the main one with its other looks beside it, or the members of a group next to each other. */
function rowOf(face: CardFace, size: number, widest: number): Row {
  const n = face.looks?.length ?? 0;
  if (face.group) {
    const card = Math.min(size, n > 2 ? 116 : 136, Math.floor((widest + GAP) / n) - GAP);
    return { card, small: 0, rows: 1, width: n * (card + GAP) - GAP };
  }
  for (let card = Math.min(size, widest); ; card -= 2)
    for (const rows of [2, 3]) {
      const small = n ? Math.floor(((card / RATIO - (rows - 1) * GAP) / rows - LABEL) * RATIO) : 0;
      const width = card + (n ? Math.ceil(n / rows) * (small + GAP) : 0);
      if (width <= widest || (card <= SIZES.least && rows === 3)) return { card, small, rows, width };
    }
}

function Picture({ look, name }: { look: CardLook; name?: string }) {
  const t = useT();
  const [missing, setMissing] = useState(false);
  const { plate, art, rail } = layersOf(look);
  return (
    <span className={'card-pic' + (missing ? ' missing' : '')}>
      {[plate, art, rail].map(
        (file) => file && <img key={file} src={pictureUrl(file)} alt="" draggable={false} onError={file === art ? () => setMissing(true) : undefined} />,
      )}
      {missing && name && <span className="card-pic-note">{t('图片载入不了，可能是没有连上网')}</span>}
      {name && <b className={'card-pic-name' + (look.gold ? ' gold' : look.kind === 'ruler' ? ' ruler' : '')}>{t(name)}</b>}
    </span>
  );
}

const Labelled = ({ look, text }: { look: CardLook; text: string }) => (
  <span className="card-look">
    <Picture look={look} />
    <small>{text}</small>
  </span>
);

/** The line under the picture: what the card is, and the rarities it comes in. */
function captionOf(face: CardFace): string {
  if (face.group) return `${face.name}：任何一张都算`;
  const rares = face.kind === 'sultan' && !face.rares ? '各品级图案相同' : (face.rares ?? [face.rare]).map((r) => RARITY[r]).join('／');
  const what = face.kind === 'sultan' ? '' : face.title ?? '';
  const kind = face.kind === 'thing' && what ? '' : KIND_NAME[face.kind];
  return [what, what === kind ? '' : kind, rares].filter(Boolean).join(' · ');
}

function Panel({ shown, face, panel }: { shown: Shown; face: CardFace; panel: React.RefObject<HTMLDivElement> }) {
  const t = useT();
  const { word, pinned, focus } = shown;
  const [size, setSize] = useState(SIZES.full);
  const view = viewBox();
  const widest = Math.min(560, view.right - view.left - 2 * EDGE - FRAME);
  const row = rowOf(face, size, widest);

  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    const text = el.offsetHeight - row.card / RATIO; // everything below the card, as it is laid out now
    const measure = (x: number): [number, number] => {
      const r = rowOf(face, x, widest);
      return [r.width + FRAME, r.card / RATIO + text];
    };
    const spot = arrange(boxOf(shown), measure, viewBox(), { ...SIZES, full: size, good: Math.min(size, SIZES.good) }, !!word.closest('[data-names="list"]'));
    if (spot.size < size) return setSize(spot.size); // and measure again: the text may need another line
    el.style.left = `${Math.round(spot.left + window.scrollX)}px`;
    el.style.top = `${Math.round(spot.top + window.scrollY)}px`;
    el.dataset.side = spot.side;
    el.style.visibility = 'visible';
  }, [shown, word, face, size, widest, row.card, t, panel]);

  useEffect(() => {
    word.dataset.shown = pinned ? 'pinned' : 'hover';
    return () => void delete word.dataset.shown;
  }, [word, pinned]);

  useEffect(() => {
    if (pinned && focus) (panel.current?.querySelector('a') ?? panel.current)?.focus({ preventScroll: true });
  }, [pinned, focus, panel]);

  const href = word instanceof HTMLAnchorElement ? word.href : face.page ? wikiUrl(face.page) : null;
  return (
    <div
      ref={panel}
      className={'card-preview' + (pinned ? ' pinned' : '')}
      role={pinned ? 'dialog' : undefined}
      aria-label={pinned ? t(face.name) : undefined}
      aria-hidden={pinned ? undefined : true}
      tabIndex={-1}
      style={{ '--card': `${row.card}px`, '--small': `${row.small}px`, '--rows': row.rows } as CSSProperties}
    >
      <div className="card-preview-row">
        {face.group ? (
          face.looks!.map((x) => <Labelled key={x.art} look={x} text={t(x.label ?? '')} />)
        ) : (
          <>
            <Picture look={face} name={face.name} />
            {face.looks && (
              <span className="card-looks">
                {face.looks.map((x) => (
                  <Labelled key={x.art} look={x} text={t(x.label ?? '')} />
                ))}
              </span>
            )}
          </>
        )}
      </div>
      <p className="card-preview-what">{t(captionOf(face))}</p>
      {!controlOf(word) && (
        <p className="card-preview-foot">
          {pinned && href ? (
            <a href={href} target="_blank" rel="noreferrer noopener" className="wikilink">
              {t('维基页面')}
              <Icon name="external" />
            </a>
          ) : (
            t(pinned ? '点别处关闭' : '点一下固定')
          )}
        </p>
      )}
    </div>
  );
}

/**
 * The picture of the card whose name (any element with `data-card`) the pointer rests on, the keyboard focus is on, or was
 * clicked.  Hovering shows it until the pointer leaves the name; a click keeps it until something else is clicked, or Esc.
 * Hovering means that the pointer moves there, not that the page scrolls below it.
 * A name inside a link, button or checkbox label is previewed by hovering only, because the click belongs to the control.
 */
export function CardPreview({ page }: { page: string }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<() => void>(() => {});

  useEffect(() => {
    let now: Shown | null = null;
    let timer = 0;
    let count = 0;
    let press: { x: number; y: number } | null = null;
    /** where the pointer is, and the name that the page was scrolled to under it */
    let mouse = { x: -1, y: -1 };
    let under: HTMLElement | null = null;
    let returning = false;
    let width = window.innerWidth;

    const set = (next: Shown | null) => {
      window.clearTimeout(timer);
      now = next;
      setShown(next);
    };
    const later = (ms: number, act: () => void) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(act, ms);
    };
    const open = (word: HTMLElement, how: { y?: number; pinned: boolean; focus?: boolean }) => {
      const card = word.dataset.card!;
      if (!faceOf(card)) return;
      const same = now?.word === word && now.card === card;
      set({
        id: same ? now!.id : ++count,
        card,
        word,
        line: how.y === undefined ? (same ? now!.line : 0) : lineOf(word, how.y),
        pinned: how.pinned,
        focus: !!how.focus,
      });
    };
    close.current = () => {
      if (now) set(null);
    };

    const enter = (word: HTMLElement, y: number) => {
      warmUp(word.dataset.card!);
      const show = () => open(word, { y, pinned: false });
      if (now) show();
      else later(SHOW_AFTER, show);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || now?.pinned) return;
      const word = wordAt(e.target);
      // names are everywhere in the text: one that is scrolled under the resting pointer is not being pointed at
      const resting = e.clientX === mouse.x && e.clientY === mouse.y;
      under = resting && word !== now?.word ? word : null;
      if (word && word === now?.word) window.clearTimeout(timer);
      else if (word && !resting) enter(word, e.clientY);
      else if (now) later(HIDE_AFTER, () => set(null));
      else window.clearTimeout(timer);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || (e.clientX === mouse.x && e.clientY === mouse.y)) return;
      mouse = { x: e.clientX, y: e.clientY };
      if (under && !now?.pinned) enter(under, e.clientY);
      under = null;
    };
    const out = (e: PointerEvent) => {
      if (e.relatedTarget || e.pointerType === 'touch' || now?.pinned) return;
      later(HIDE_AFTER, () => now && set(null)); // the pointer left the window
    };

    const click = (e: MouseEvent) => {
      const word = wordAt(e.target);
      if (!word) return;
      if (controlOf(word)) return now && !now.pinned ? set(null) : undefined;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!(word instanceof HTMLAnchorElement) && selecting(word)) return;
      e.preventDefault();
      if (e.detail > 1) return; // the second half of a double click
      if (now?.pinned && now.word === word) set(null);
      else open(word, { y: e.detail ? e.clientY : undefined, pinned: true, focus: e.detail === 0 });
    };
    // pressing anywhere else closes a pinned preview; scrolling with a finger does not
    const down = (e: PointerEvent) => {
      press = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
    };
    const up = (e: PointerEvent) => {
      const from = press;
      press = null;
      if (!now?.pinned || !from || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 10) return;
      const at = e.target as Node;
      if (!panel.current?.contains(at) && !now.word.contains(at)) set(null);
    };

    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !now) return;
      const back = panel.current?.contains(document.activeElement) ? now.word : null;
      set(null);
      if (!back) return;
      returning = true;
      back.focus();
      returning = false;
    };
    const focusIn = (e: FocusEvent) => {
      const word = wordAt(e.target);
      if (word && word === e.target && !returning && !now?.pinned && word.matches(':focus-visible')) open(word, { pinned: false });
    };
    const focusOut = (e: FocusEvent) => {
      if (!now) return;
      const to = e.relatedTarget as Node | null;
      if (!now.pinned) return e.target === now.word ? set(null) : undefined;
      if (to && panel.current?.contains(e.target as Node) && !panel.current.contains(to)) set(null);
    };
    // the name is somewhere else after turning the phone; the bars of its browser coming and going do not matter
    const resize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      if (now) set(null);
    };

    const on: [string, (e: never) => void][] = [
      ['pointerover', over], ['pointermove', move], ['pointerout', out], ['click', click], ['pointerdown', down],
      ['pointerup', up], ['keydown', key], ['focusin', focusIn], ['focusout', focusOut],
    ];
    for (const [type, act] of on) document.addEventListener(type, act as EventListener);
    window.addEventListener('resize', resize);
    return () => {
      window.clearTimeout(timer);
      for (const [type, act] of on) document.removeEventListener(type, act as EventListener);
      window.removeEventListener('resize', resize);
    };
  }, []);

  useEffect(() => {
    close.current(); // the names of the page before are gone
  }, [page]);

  const face = shown && faceOf(shown.card);
  return face ? createPortal(<Panel key={shown.id} shown={shown} face={face} panel={panel} />, document.body) : null;
}
