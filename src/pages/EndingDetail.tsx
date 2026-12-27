import { useEffect, useState } from 'react';
import { ENDING_BY_SLUG, GROUP_BY_ID } from '../app/data';
import { displayStatus, useDerived } from '../app/derive';
import { href, navigate } from '../app/router';
import { toggleCollected, togglePinned, useApp } from '../app/store';
import type { VariantResult } from '../engine/endings';
import { RequirementRow } from '../ui/CondView';
import { Empty, Fold, Icon, Link, Names, Panel, Rich, StatusPill, TierBadge, WikiLink, useT } from '../ui/common';
import { StepList } from '../ui/StepList';
import { setFruitPrefill } from './FruitPage';

/** For a victory these are things not to do; for a failure they are what rules it out. */
function Avoids({ v, failure }: { v: VariantResult; failure: boolean }) {
  const t = useT();
  if (!v.avoids.length) return null;
  if (failure) {
    return (
      <Panel className="p-avoid" title={t('出现这些就不会再触发')}>
        <ul className="avoid">
          {v.avoids.map((a, i) => (
            <li key={i} className={a.truth === 'yes' ? 'safe' : 'idle'}>
              <Icon name={a.truth === 'yes' ? 'check' : 'lock'} />
              <span>
                <Names text={a.rule.label} />
                {a.truth === 'yes' && <b className="req-flag good">{t('已经发生')}</b>}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    );
  }
  return (
    <Panel className="p-avoid" title={t('不要做')}>
      <ul className="avoid">
        {v.avoids.map((a, i) => (
          <li key={i} className={a.truth === 'yes' ? 'broken' : a.truth === 'now' ? 'warn' : ''}>
            <Icon name={a.truth === 'yes' ? 'x' : 'alert'} />
            <span>
              <Names text={a.rule.label} />
              {a.truth === 'yes' && <b className="req-flag">{t('已经发生，无法挽回')}</b>}
              {a.truth === 'now' && <b className="req-flag warn">{t('目前踩到了，还能挽回')}</b>}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function EndingDetail({ slug }: { slug: string }) {
  const t = useT();
  const d = useDerived();
  const { collected } = useApp();
  const ending = ENDING_BY_SLUG.get(slug);
  const result = ending ? d.byName.get(ending.name) : undefined;
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => setPicked(null), [slug]);
  if (!ending || !result) {
    return (
      <div className="page">
        <Empty>{t('找不到这个结局。')}</Empty>
        <Link to={href('endings')} className="btn">{t('回到结局列表')}</Link>
      </div>
    );
  }
  const v = result.variants[picked ?? result.best.index] ?? result.best;
  const status = displayStatus(result);
  const vStatus = result.variants.length > 1 ? (v.status === 'ready' && status === 'anytime' ? 'anytime' : v.status) : status;
  const plan = d.plan(ending, v);
  const group = GROUP_BY_ID.get(ending.group);
  const pinned = d.state.pinned.includes(ending.name);
  const got = !!collected[ending.name];
  const failure = ending.tier === '失败';
  const stateReqs = v.reqs.filter((r) => r.req.kind === 'state');
  const planReqs = v.reqs.filter((r) => r.req.kind === 'plan');
  const others = result.variants.filter((x) => x.index !== v.index && x.status !== 'blocked');
  return (
    <div className="page ending">
      <p className="crumbs">
        <Link to={href('endings')} className="inlink">{t('结局')}</Link>
        <Icon name="chevron" />
        <span>{group ? t(group.title) : ''}</span>
      </p>
      <header className="ending-head">
        <div className="ending-title">
          <TierBadge tier={v.variant.tier ?? ending.tier} />
          <h1>{t(ending.name)}</h1>
        </div>
        <div className="ending-actions">
          <StatusPill status={status} risk={failure} detail={status === 'open' && result.best.total ? `${result.best.met}/${result.best.total}` : undefined} />
          <button type="button" className={'btn btn-toggle' + (pinned ? ' on' : '')} aria-pressed={pinned} onClick={() => togglePinned(ending.name)}>
            <Icon name="star" />
            {t(pinned ? '已钉选' : '钉选为目标')}
          </button>
          <button type="button" className={'btn btn-toggle' + (got ? ' on' : '')} aria-pressed={got} onClick={() => toggleCollected(ending.name)}>
            <Icon name="check" />
            {t(got ? '已收集' : '标记为已收集')}
          </button>
        </div>
      </header>

      {result.variants.length > 1 && (
        <div className="variants" role="tablist" aria-label={t('走法')}>
          {result.variants.map((x) => (
            <button key={x.index} type="button" role="tab" aria-selected={x.index === v.index} className={'variant-tab st-' + x.status + (x.index === v.index ? ' on' : '')} onClick={() => setPicked(x.index)}>
              <i className="dot" />
              <span><Names text={x.variant.label ?? `走法 ${x.index + 1}`} /></span>
            </button>
          ))}
        </div>
      )}

      <p className="ending-how"><Rich text={v.variant.how} /></p>

      {v.status === 'blocked' && (
        <div className={'banner ' + (failure ? 'banner-info' : 'banner-bad')}>
          <Icon name={failure ? 'lock' : 'x'} />
          <div>
            <b>{t(failure ? '这一局不会再发生这个结局' : result.variants.length > 1 ? '这个走法这一局已经走不到' : '这一局已经走不到这个结局')}</b>
            <ul>
              {v.blockers.map((b, i) => (
                <li key={i}><Names text={b} /></li>
              ))}
            </ul>
            {others.length > 0 && <p>{t(failure ? '不过它还可能这样发生：' : '不过另一种走法还可行：')}<Names text={others.map((o) => o.variant.label ?? '').join('、')} /></p>}
            <p className="hint">{t('如果是状态填错了，直接在下面的条件旁边改回来。')}</p>
          </div>
        </div>
      )}
      {!failure && v.status !== 'blocked' && v.warnings.length > 0 && (
        <div className="banner banner-warn">
          <Icon name="alert" />
          <div>
            <b>{t('目前踩到了要避免的事')}</b>
            <ul>
              {v.warnings.map((b, i) => (
                <li key={i}><Names text={b} /></li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {vStatus === 'ready' && !failure && (
        <div className="banner banner-good">
          <Icon name="flag" />
          <div>
            <b>{t('条件已经齐备')}</b>
            <p>{t('剩下的是到时候要做的选择，照下面「届时选择」的项目去做。')}</p>
          </div>
        </div>
      )}
      {failure && (vStatus === 'ready' || vStatus === 'anytime') && (
        <div className="banner banner-warn">
          <Icon name="alert" />
          <div>
            <b>{t('这个失败结局现在就可能发生')}</b>
            <p>{t('想避开它，留意上面的触发方式和下面的提示；想收集它，照着触发方式做就行。')}</p>
          </div>
        </div>
      )}

      <div className="ending-grid">
        <div className="ending-main">
          {plan.steps.length > 0 && (
            <Panel className="p-steps" title={t(failure ? '怎么触发' : '怎么走')} aside={<span className="count">{t(`${plan.done}／${plan.total} 步`)}</span>}>
              <StepList steps={plan.steps} openFirst showRoute />
            </Panel>
          )}
          {v.variant.tips.length > 0 && (
            <Panel title={t('提示')}>
              <ul className="tips">
                {v.variant.tips.map((x, i) => (
                  <li key={i}><Rich text={x} /></li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
        <div className="ending-side">
          {v.reqs.length > 0 && (
            <Panel className="p-reqs" title={t('条件')} aside={stateReqs.length > 0 ? <span className="count">{t(`已满足 ${v.met}／${v.total}`)}</span> : undefined}>
              {stateReqs.length > 0 && (
                <ul className="reqs">
                  {stateReqs.map((r, i) => (
                    <RequirementRow key={i} req={r.req} truth={r.truth} />
                  ))}
                </ul>
              )}
              {planReqs.length > 0 && (
                <ul className="reqs reqs-plan">
                  {planReqs.map((r, i) => (
                    <RequirementRow key={i} req={r.req} truth={r.truth} />
                  ))}
                </ul>
              )}
              {v.variant.fruit && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setFruitPrefill(v.variant.fruit!, ending.name);
                    navigate(href('fruit'));
                  }}
                >
                  <Icon name="scale" />
                  {t('用阶梯与果实计算机配出这个结果')}
                </button>
              )}
            </Panel>
          )}
          <Avoids v={v} failure={failure} />
          <Panel title={t('维基上的原文条件')}>
            <ul className="wikicond">
              {ending.wikiCond.map((w, i) => (
                <li key={i}>
                  {w.label && <b><Names text={w.label + (ending.wikiCond.some((x) => x.tier) ? `（${w.tier ?? ending.tier}）` : '')} /></b>}
                  <Rich text={w.cond} />
                </li>
              ))}
            </ul>
            <Fold summary={t('资料来源')}>
              <p className="sources">
                <WikiLink page={ending.name} />
                {v.variant.sources.map((s) => (
                  <WikiLink key={s} page={s} />
                ))}
              </p>
              <p className="hint">{t(`游戏内结局编号：${ending.ids.join('、')}`)}</p>
            </Fold>
          </Panel>
        </div>
      </div>
    </div>
  );
}
