import { useState } from 'react';
import { DATA } from '../app/data';
import { useDerived } from '../app/derive';
import { href } from '../app/router';
import { setShopItem, update } from '../app/store';
import { describe } from '../engine/describe';
import { isTrue, type Truth } from '../engine/logic';
import { patch, setCharStatus, setFact, setItem, setMilestone, setOpening, setStat, toggleCharTag } from '../engine/state';
import type { CharStatus, Cond, GameState, Legitimacy, Opening, Requirement } from '../engine/types';
import { Check, Icon, Link, Names, Segmented, Stepper, TruthMark, useT } from './common';

const isGroup = (c: Cond) => 'all' in c || 'any' in c || 'count' in c || 'not' in c;

export function tickMilestone(id: string, done: boolean) {
  const title = DATA.milestones[id]?.title ?? id;
  update((s) => setMilestone(s, DATA, id, done), done ? `已完成：${title}` : `取消完成：${title}`);
}

const STATUS_OPTIONS: { value: CharStatus; label: string; tone?: string }[] = [
  { value: 'unknown', label: '未入队' },
  { value: 'follower', label: '在队' },
  { value: 'dead', label: '已故', tone: 'tone-bad' },
];

export function CharStatusControl({ name }: { name: string }) {
  const { state } = useDerived();
  if (name === '主角') return null;
  return (
    <Segmented
      small
      label={`${name}的状态`}
      value={state.chars[name]?.status ?? 'unknown'}
      options={STATUS_OPTIONS}
      onChange={(v) => update((s) => setCharStatus(s, name, v))}
    />
  );
}

const OPENING_OPTIONS: { value: Opening | 'unknown'; label: string }[] = [
  { value: 'unknown', label: '没说' },
  { value: '保守', label: '保守（三奴隶）' },
  { value: '激进', label: '激进（法拉杰）' },
];

/** The opening choice of companions: 保守 gives 铁头、快脚、小圆, 激进 gives 法拉杰 (wiki: 开场演出). */
export function OpeningControl({ small = true }: { small?: boolean }) {
  const { state } = useDerived();
  return (
    <Segmented
      small={small}
      label="开场的初始追随者"
      value={state.opening ?? 'unknown'}
      options={OPENING_OPTIONS}
      onChange={(v) => update((s) => setOpening(s, v === 'unknown' ? null : v))}
    />
  );
}

/** The inline editor for one leaf condition: answering it right where the question comes up. */
export function LeafControl({ cond }: { cond: Cond }) {
  const t = useT();
  const { state, ev } = useDerived();
  if ('ms' in cond) {
    const done = !!state.ms[cond.ms];
    const lost = !done && ev.milestone(cond.ms) === 'never';
    return (
      <Check checked={done} disabled={lost} onChange={(v) => tickMilestone(cond.ms, v)}>
        {t(lost ? '已失效' : '已完成')}
      </Check>
    );
  }
  if ('fact' in cond) {
    const lm = /^正当性=(.+)$/.exec(cond.fact);
    if (lm) {
      const l = lm[1] as Legitimacy;
      const granter = Object.values(DATA.milestones).find((m) => m.grants.includes('legit:' + l));
      const on = state.legitimacy === l;
      const locked = state.legitimacy != null && !on;
      return (
        <Check
          checked={on}
          disabled={locked}
          onChange={(v) => (granter ? tickMilestone(granter.id, v) : update((s) => patch(s, { legitimacy: v ? l : null })))}
        >
          {t(locked ? `已放入${state.legitimacy}` : '已放入')}
        </Check>
      );
    }
    return (
      <Check checked={!!state.facts[cond.fact] || ev.fact(cond.fact) === 'yes'} onChange={(v) => update((s) => setFact(s, cond.fact, v))}>
        {t('是')}
      </Check>
    );
  }
  if ('char' in cond) {
    if ('tag' in cond) {
      const on = !!state.chars[cond.char]?.tags.includes(cond.tag);
      return (
        <Check checked={on} onChange={(v) => update((s) => toggleCharTag(s, cond.char, cond.tag, v))}>
          {t('有')}
        </Check>
      );
    }
    return <CharStatusControl name={cond.char} />;
  }
  if ('item' in cond) {
    return (
      <Check checked={!!state.items[cond.item]} onChange={(v) => update((s) => setItem(s, cond.item, v))}>
        {t('持有')}
      </Check>
    );
  }
  if ('stat' in cond) {
    return <Stepper value={state.stats[cond.stat]} label={cond.stat} onChange={(v) => update((s) => setStat(s, cond.stat, v))} />;
  }
  if ('shop' in cond) {
    const v = state.shop[cond.shop];
    return (
      <Segmented
        small
        label={cond.shop}
        value={v === true ? 'yes' : v === false || state.shopConfirmed ? 'no' : 'unknown'}
        options={[
          { value: 'unknown', label: '没说' },
          { value: 'yes', label: '有买' },
          { value: 'no', label: '没买', tone: 'tone-bad' },
        ]}
        onChange={(x) => setShopItem(cond.shop, x === 'unknown' ? null : x === 'yes')}
      />
    );
  }
  if ('opening' in cond) return <OpeningControl />;
  if ('day' in cond) {
    return <Stepper value={state.day ?? 1} min={1} label="天数" onChange={(v) => update((s) => patch(s, { day: v }))} />;
  }
  if ('sultanCard' in cond || 'cardsLeft' in cond) {
    return (
      <Link to={href('deck')} className="btn btn-mini">
        {t('调整牌盒')}
      </Link>
    );
  }
  return null;
}

function leafNote(cond: Cond, truth: Truth, t: (s: string) => string, state: GameState): string | null {
  if ('sum' in cond) return null;
  if ('char' in cond && 'tag' in cond && cond.living && state.chars[cond.char]?.status === 'dead') return t('已故，不再计入');
  if ('cardsLeft' in cond && truth === 'later') return t('折到只剩这个数量时满足');
  return null;
}

/** A condition as a nested checklist with live truth marks and inline answers. */
export function CondTree({ cond }: { cond: Cond }) {
  const t = useT();
  const { ev } = useDerived();
  const truth = ev.eval(cond);
  if ('all' in cond) {
    return (
      <ul className="cond">
        {cond.all.map((c, i) => (
          <CondNode key={i} cond={c} />
        ))}
      </ul>
    );
  }
  if ('any' in cond || 'count' in cond) {
    const list = 'any' in cond ? cond.any : cond.count.of;
    const head = 'any' in cond ? '以下任一即可' : `以下至少 ${cond.count.value} 项`;
    return (
      <div className={'cond-any' + (isTrue(truth) ? ' met' : '')}>
        <div className="cond-op">{t(head)}</div>
        <ul className="cond">
          {list.map((c, i) => (
            <CondNode key={i} cond={c} />
          ))}
        </ul>
      </div>
    );
  }
  return (
    <ul className="cond">
      <CondNode cond={cond} />
    </ul>
  );
}

function CondNode({ cond }: { cond: Cond }) {
  const t = useT();
  const { ev, state } = useDerived();
  const truth = ev.eval(cond);
  if ('all' in cond || 'any' in cond || 'count' in cond) {
    return (
      <li className="cond-nest">
        <CondTree cond={cond} />
      </li>
    );
  }
  const note = leafNote(cond, truth, t, state);
  return (
    <li className={'cond-leaf truth-' + truth}>
      <TruthMark truth={truth} />
      <span className="cond-text">
        <Names text={describe(cond, DATA)} />
        {note && <small>{note}</small>}
      </span>
      {!('not' in cond) && (
        <span className="cond-ctl">
          <LeafControl cond={cond} />
        </span>
      )}
    </li>
  );
}

/** One requirement of an ending: its wording, whether it holds, and a way to answer it. */
export function RequirementRow({ req, truth }: { req: Requirement; truth: Truth }) {
  const t = useT();
  const cond = req.cond;
  const nested = !!cond && isGroup(cond);
  const [open, setOpen] = useState(nested && req.kind === 'state' && !isTrue(truth));
  const plan = req.kind === 'plan';
  return (
    <li className={'req truth-' + truth + (plan ? ' req-plan' : '')}>
      <div className="req-line">
        <TruthMark truth={truth} plan={plan && !cond} />
        <span className="req-label">
          {plan && <em>{t('届时选择')}</em>}
          <Names text={req.label} />
          {truth === 'never' && <b className="req-flag">{t('这一局已经做不到')}</b>}
        </span>
        {cond && !nested && (
          <span className="cond-ctl">
            <LeafControl cond={cond} />
          </span>
        )}
        {nested && (
          <button type="button" className="btn btn-mini" aria-expanded={open} onClick={() => setOpen(!open)}>
            {t(open ? '收起' : '细项')}
            <Icon name="down" className={open ? 'flip' : ''} />
          </button>
        )}
      </div>
      {nested && open && cond && (
        <div className="req-detail">
          <CondTree cond={cond} />
        </div>
      )}
    </li>
  );
}
