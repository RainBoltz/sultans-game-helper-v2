import { useCallback, useState, type MouseEvent, type ReactNode } from 'react';
import { cardIn, cardOf, cardOfLink, findNames, isQuiet } from '../app/cards';
import { ENDING_BY_NAME, endingSlug, wikiUrl } from '../app/data';
import type { DisplayStatus } from '../app/derive';
import { translate } from '../app/i18n';
import { href, navigate } from '../app/router';
import { useSettings } from '../app/store';
import type { Truth } from '../engine/logic';
import type { Tier } from '../engine/types';

/** Returns the display-language converter: every visible string goes through it. */
export function useT() {
  const { lang } = useSettings();
  return useCallback((s: string) => translate(lang, s), [lang]);
}

export function Link(props: { to: string; className?: string; children: ReactNode; title?: string; onNavigate?: () => void }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    props.onNavigate?.();
    navigate(props.to);
  };
  return (
    <a href={props.to} className={props.className} title={props.title} onClick={onClick}>
      {props.children}
    </a>
  );
}

export function EndingLink({ name, children, className }: { name: string; children?: ReactNode; className?: string }) {
  const t = useT();
  const e = ENDING_BY_NAME.get(name);
  if (!e) return <span>{children ?? t(name)}</span>;
  return (
    <Link to={href('ending', endingSlug(e))} className={className ?? 'inlink'}>
      {children ?? t(name)}
    </Link>
  );
}

export function WikiLink({ page, children, className }: { page: string; children?: ReactNode; className?: string }) {
  const t = useT();
  return (
    <a href={wikiUrl(page)} target="_blank" rel="noreferrer noopener" className={className ?? 'wikilink'}>
      {children ?? t(page.replace(/#.*/, ''))}
      <Icon name="external" />
    </a>
  );
}

/* ------------------------------------------------------------------ names of cards */

/**
 * Text with the cards it names marked: hovering or clicking such a name brings up its picture (see CardPreview).
 * `title`: the text is the title of something, where an item's name is only part of the wording.
 */
export function markNames(text: string, t: (s: string) => string, title = false): ReactNode {
  const hits = findNames(text, title);
  if (!hits.length) return t(text);
  // convert the passage as a whole, so that every word reads as it would without the marks
  const full = t(text);
  const cut = (a: number, b: number) => (full.length === text.length ? full.slice(a, b) : t(text.slice(a, b)));
  const out: ReactNode[] = [];
  let last = 0;
  for (const h of hits) {
    if (h.start > last) out.push(cut(last, h.start));
    out.push(
      <span key={h.start} className={'card-ref' + (isQuiet(text.slice(h.start, h.end)) ? ' quiet' : '')} data-card={h.card}>
        {cut(h.start, h.end)}
      </span>,
    );
    last = h.end;
  }
  if (last < text.length) out.push(cut(last, text.length));
  return out;
}

/** Running text: every card it names has its preview. */
export function Names({ text, title }: { text: string; title?: boolean }) {
  return <>{markNames(text, useT(), title)}</>;
}

/** The name of a card on its own, as in a list: it has its preview even where running text would not count the word. */
export function CardName({ name }: { name: string }) {
  const t = useT();
  const card = cardOf(name);
  return card ? <span className="card-ref" data-card={card}>{t(name)}</span> : <Names text={name} />;
}

/** A small button that shows the picture, for names that already do something else when clicked. */
export function CardPeek({ name }: { name: string }) {
  const t = useT();
  const card = cardIn(name);
  if (!card) return null;
  return (
    <button type="button" className="card-peek" data-card={card} aria-label={t(`看图：${name}`)}>
      <Icon name="picture" />
    </button>
  );
}

const LINK = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g;

/**
 * Wiki-flavoured text: `[[页面|显示]]` links and line breaks.  Ending names link inside the app; the name of a card brings up
 * its picture, and the way to the wiki is in the preview.
 */
export function Rich({ text, className }: { text: string; className?: string }) {
  const t = useT();
  const lines = text.split('\n');
  return (
    <span className={className}>
      {lines.map((line, li) => {
        const parts: ReactNode[] = [];
        let last = 0;
        let m: RegExpExecArray | null;
        LINK.lastIndex = 0;
        while ((m = LINK.exec(line))) {
          if (m.index > last) parts.push(<Names key={'t' + last} text={line.slice(last, m.index)} />);
          const target = m[1].trim();
          const label = (m[2] ?? '').trim() || target.replace(/^[^#]*#/, '') || target;
          const page = target.split('#')[0];
          const card = cardOfLink(target, label);
          if (ENDING_BY_NAME.has(page) && !target.includes('#')) parts.push(<EndingLink key={m.index} name={page}>{t(label)}</EndingLink>);
          else if (!page) parts.push(<Names key={m.index} text={label} />);
          else
            parts.push(
              <a key={m.index} href={wikiUrl(target)} target="_blank" rel="noreferrer noopener" className={card ? 'card-ref' : 'wikiref'} data-card={card ?? undefined}>
                {card ? t(label) : <Names text={label} title />}
              </a>,
            );
          last = m.index + m[0].length;
        }
        if (last < line.length) parts.push(<Names key={'t' + last} text={line.slice(last)} />);
        return (
          <span key={li}>
            {li > 0 && <br />}
            {parts}
          </span>
        );
      })}
    </span>
  );
}

/* ------------------------------------------------------------------ icons */

const PATHS: Record<string, string> = {
  check: 'M4 10.5l4 4 8-9',
  x: 'M5 5l10 10M15 5L5 15',
  star: 'M10 2.5l2.3 4.8 5.2.7-3.8 3.7.9 5.2L10 14.4l-4.6 2.5.9-5.2L2.5 8l5.2-.7z',
  clock: 'M10 5.5V10l3 2M10 2.5a7.5 7.5 0 100 15 7.5 7.5 0 000-15z',
  chevron: 'M7 4l6 6-6 6',
  down: 'M4 7l6 6 6-6',
  external: 'M8 4H4v12h12v-4M11 3h6v6M17 3l-8 8',
  search: 'M8.5 14a5.5 5.5 0 100-11 5.5 5.5 0 000 11zM13 13l4.5 4.5',
  undo: 'M4 8h8a4 4 0 010 8H8M4 8l3.5-3.5M4 8l3.5 3.5',
  alert: 'M10 3l8 14H2zM10 8v4M10 14.5v.5',
  home: 'M3 9.5L10 3l7 6.5V17h-4.5v-5h-5v5H3z',
  list: 'M7 5h10M7 10h10M7 15h10M3.5 5h.5M3.5 10h.5M3.5 15h.5',
  map: 'M3 5l4.5-2 5 2L17 3v12l-4.5 2-5-2L3 17zM7.500 3v12M12.500 5v12',
  user: 'M10 10a3.5 3.500 0 100-7 3.500 3.500 0 000 7zM3.500 17c.5-3.500 3-5 6.500-5s6 1.500 6.500 5',
  deck: 'M5 3h8a1 1 0 011 1v11a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1zM16 6v10a1 1 0 01-1 1H7',
  scale: 'M10 3v14M5 17h10M4 6h12M4 6l-2 5a2.500 2.500 0 005 0zM16 6l-2 5a2.500 2.500 0 005 0z',
  book: 'M4 4a1 1 0 011-1h10v12H5a1 1 0 00-1 1zM4 16a1 1 0 001 1h10',
  save: 'M4 3h9l3 3v11H4zM7 3v4h5V3M7 17v-5h6v5',
  plus: 'M10 4v12M4 10h12',
  minus: 'M4 10h12',
  flag: 'M5 17V3M5 4h9l-1.500 3L14 10H5',
  lock: 'M6 9V6.500a4 4 0 018 0V9M5 9h10v8H5z',
  info: 'M10 9v5M10 6v.5M10 2.500a7.500 7.500 0 100 15 7.500 7.500 0 000-15z',
  picture: 'M4 3h12a1 1 0 011 1v12a1 1 0 01-1 1H4a1 1 0 01-1-1V4a1 1 0 011-1zM3.500 14l4-4.500 3.500 4 2-2 3.500 3.500M12.500 7v.5',
};

export function Icon({ name, className }: { name: keyof typeof PATHS | string; className?: string }) {
  return (
    <svg className={'icon ' + (className ?? '')} viewBox="0 0 20 20" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}

/* ------------------------------------------------------------------ small pieces */

const TIER_CLASS: Record<Tier, string> = { 大胜: 'tier-big', 小胜: 'tier-small', 失败: 'tier-fail', 其他: 'tier-fail' };
export function TierBadge({ tier }: { tier: Tier }) {
  const t = useT();
  return <span className={'tier ' + TIER_CLASS[tier]}>{t(tier)}</span>;
}

/** The rating of an ending in a list: two badges where the variants still open are rated apart. */
export function TierBadges({ tiers }: { tiers: Tier[] }) {
  if (tiers.length === 1) return <TierBadge tier={tiers[0]} />;
  return (
    <span className="tiers">
      {tiers.map((x) => (
        <TierBadge key={x} tier={x} />
      ))}
    </span>
  );
}

export const STATUS_LABEL: Record<DisplayStatus, string> = { ready: '条件已齐', open: '可达成', blocked: '已无缘', anytime: '随时可能' };
/** A failure ending is something that happens to you, so it gets its own words. */
export const RISK_LABEL: Record<DisplayStatus, string> = { ready: '随时可能', open: '之后可能', blocked: '不会发生', anytime: '随时可能' };
/** `risk`: the ending is a failure, so "ready" is a warning rather than good news. */
export function StatusPill({ status, detail, risk }: { status: DisplayStatus; detail?: string; risk?: boolean }) {
  const t = useT();
  return (
    <span className={'pill pill-' + status + (risk ? ' pill-risk' : '')}>
      <i className="dot" />
      {t((risk ? RISK_LABEL : STATUS_LABEL)[status])}
      {detail && <b>{detail}</b>}
    </span>
  );
}

export function TruthMark({ truth, plan }: { truth: Truth; plan?: boolean }) {
  const t = useT();
  if (plan) return <span className="mark mark-plan" title={t('到时候再做的选择')}>◇</span>;
  if (truth === 'yes' || truth === 'now') return <span className="mark mark-ok" title={t('已满足')}><Icon name="check" /></span>;
  if (truth === 'never') return <span className="mark mark-no" title={t('这一局已经做不到')}><Icon name="x" /></span>;
  return <span className="mark mark-todo" title={t('还没满足')} />;
}

export function Stepper(props: { value: number; onChange: (v: number) => void; min?: number; max?: number; id?: string; label?: string; step?: number; unset?: boolean }) {
  const { value, onChange, min = 0, max = 999, step = 1, unset = false } = props;
  const t = useT();
  const clamp = (v: number) => Math.max(min, Math.min(max, Math.round(v)));
  return (
    <span className="stepper">
      <button type="button" onClick={() => onChange(clamp(value - step))} disabled={unset || value <= min} aria-label="−">
        <Icon name="minus" />
      </button>
      <input
        id={props.id}
        aria-label={props.label ? t(props.label) : undefined}
        inputMode="numeric"
        value={unset ? '' : String(value)}
        placeholder={unset ? '?' : undefined}
        onChange={(e) => {
          const v = parseInt(e.target.value.replace(/[^\d-]/g, ''), 10);
          onChange(Number.isFinite(v) ? clamp(v) : min);
        }}
        onFocus={(e) => e.target.select()}
      />
      <button type="button" onClick={() => onChange(unset ? clamp(value) : clamp(value + step))} disabled={!unset && value >= max} aria-label="+">
        <Icon name="plus" />
      </button>
    </span>
  );
}

export function Segmented<T extends string>(props: { value: T; options: { value: T; label: string; tone?: string }[]; onChange: (v: T) => void; label?: string; small?: boolean }) {
  const t = useT();
  return (
    <span className={'seg' + (props.small ? ' seg-s' : '')} role="radiogroup" aria-label={props.label ? t(props.label) : undefined}>
      {props.options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={props.value === o.value}
          className={(props.value === o.value ? 'on ' : '') + (o.tone ?? '')}
          onClick={() => props.onChange(o.value)}
        >
          {t(o.label)}
        </button>
      ))}
    </span>
  );
}

export function Check(props: { checked: boolean; onChange: (v: boolean) => void; children?: ReactNode; id?: string; disabled?: boolean; label?: string }) {
  return (
    <label className={'check' + (props.checked ? ' on' : '') + (props.disabled ? ' disabled' : '')}>
      <input id={props.id} type="checkbox" checked={props.checked} disabled={props.disabled} aria-label={props.label} onChange={(e) => props.onChange(e.target.checked)} />
      <span className="box">{props.checked && <Icon name="check" />}</span>
      {props.children != null && <span className="check-label">{props.children}</span>}
    </label>
  );
}

export function Panel(props: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={'panel ' + (props.className ?? '')} id={props.id}>
      {(props.title || props.aside) && (
        <header className="panel-head">
          {props.title && <h2>{props.title}</h2>}
          {props.aside && <div className="panel-aside">{props.aside}</div>}
        </header>
      )}
      {props.children}
    </section>
  );
}

export function Fold(props: { summary: ReactNode; children: ReactNode; open?: boolean; className?: string }) {
  const [open, setOpen] = useState(!!props.open);
  return (
    <div className={'fold ' + (open ? 'open ' : '') + (props.className ?? '')}>
      <button type="button" className="fold-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="chevron" className="fold-arrow" />
        <span className="fold-summary">{props.summary}</span>
      </button>
      {open && <div className="fold-body">{props.children}</div>}
    </div>
  );
}

/** Destructive actions ask once more, in place (no browser dialogs). */
export function ConfirmButton(props: { label: string; confirm: string; onConfirm: () => void; className?: string }) {
  const t = useT();
  const [armed, setArmed] = useState(false);
  if (!armed)
    return (
      <button type="button" className={props.className ?? 'btn btn-quiet'} onClick={() => setArmed(true)}>
        {t(props.label)}
      </button>
    );
  return (
    <span className="confirm">
      <span>{t(props.confirm)}</span>
      <button type="button" className="btn btn-danger" onClick={() => { setArmed(false); props.onConfirm(); }}>
        {t('确定')}
      </button>
      <button type="button" className="btn btn-quiet" onClick={() => setArmed(false)}>
        {t('取消')}
      </button>
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
