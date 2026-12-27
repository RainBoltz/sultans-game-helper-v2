import { useState } from 'react';
import { DATA, ROUTE_SLUG } from '../app/data';
import { useDerived } from '../app/derive';
import { href } from '../app/router';
import { describe } from '../engine/describe';
import type { PlanStep, StepState } from '../engine/planner';
import type { Milestone } from '../engine/types';
import { CondTree, tickMilestone } from './CondView';
import { Check, Icon, Link, Names, Rich, WikiLink, useT } from './common';
import { RiteList } from './RiteCard';

export const STEP_LABEL: Record<StepState, string> = { done: '已完成', available: '现在可做', waiting: '等前置', lost: '已失效' };

export function StepDetail({ ms, showRoute }: { ms: Milestone; showRoute?: boolean }) {
  const t = useT();
  const { state } = useDerived();
  const done = !!state.ms[ms.id];
  const route = DATA.routes.find((r) => r.id === ms.route);
  return (
    <div className="step-detail">
      <p className="step-how"><Rich text={ms.how} /></p>
      {ms.window && (
        <p className="step-note note-time">
          <Icon name="clock" />
          <span><Rich text={ms.window} /></span>
        </p>
      )}
      {ms.risk && (
        <p className="step-note note-risk">
          <Icon name="alert" />
          <span><Rich text={ms.risk} /></span>
        </p>
      )}
      {ms.requires && !done && (
        <div className="step-req">
          <h4>{t('前置条件')}</h4>
          <CondTree cond={ms.requires} />
        </div>
      )}
      {ms.closedBy && !done && (
        <p className="step-note note-lock">
          <Icon name="lock" />
          <span>
            {t('一旦发生就不能再做：')}
            <Names text={describe(ms.closedBy, DATA)} />
          </span>
        </p>
      )}
      {ms.rites.length > 0 && (
        <div className="step-rites">
          <h4>{t('相关仪式与事件（来自维基）')}</h4>
          <RiteList ids={ms.rites} />
        </div>
      )}
      <p className="step-links">
        <WikiLink page={ms.wiki}>{t('维基：') + t(ms.wiki)}</WikiLink>
        {showRoute && route && (
          <Link to={href('route', ROUTE_SLUG[route.id])} className="inlink">{t('路线：') + t(route.title)}</Link>
        )}
      </p>
    </div>
  );
}

export function StepItem({ step, defaultOpen, showRoute }: { step: PlanStep; defaultOpen?: boolean; showRoute?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(!!defaultOpen);
  const ms = step.ms;
  if (!ms) return null;
  return (
    <li className={'step step-' + step.state + (open ? ' open' : '')}>
      <div className="step-head">
        <Check
          checked={step.state === 'done'}
          disabled={step.state === 'lost'}
          label={t(ms.title)}
          onChange={(v) => tickMilestone(ms.id, v)}
        />
        <button type="button" className="step-title" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span><Names text={ms.title} title /></span>
          {step.optional && <span className="chip">{t('可选')}</span>}
        </button>
        <span className={'step-state state-' + step.state}>{t(STEP_LABEL[step.state])}</span>
        <button type="button" className="step-toggle" aria-label={t(open ? '收起' : '展开')} onClick={() => setOpen(!open)}>
          <Icon name="down" className={open ? 'flip' : ''} />
        </button>
      </div>
      {open && <StepDetail ms={ms} showRoute={showRoute} />}
    </li>
  );
}

/** Ordered guide: what is done, what can be done now, what waits, what is lost. */
export function StepList({ steps, openFirst, showRoute }: { steps: PlanStep[]; openFirst?: boolean; showRoute?: boolean }) {
  const firstOpen = openFirst ? steps.find((s) => s.state === 'available')?.id : undefined;
  return (
    <ol className="steps">
      {steps.map((s) => (
        <StepItem key={s.id} step={s} defaultOpen={s.id === firstOpen} showRoute={showRoute} />
      ))}
    </ol>
  );
}
