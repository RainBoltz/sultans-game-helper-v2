import { DATA, MS_BY_ROUTE, ROUTE_BY_SLUG, ROUTE_SLUG, endingSlug } from '../app/data';
import { displayStatus, isVictory, useDerived } from '../app/derive';
import { href } from '../app/router';
import { tiersOf } from '../engine/endings';
import type { PlanStep } from '../engine/planner';
import { Empty, Icon, Link, Names, Panel, Rich, StatusPill, TierBadges, WikiLink, useT } from '../ui/common';
import { StepList } from '../ui/StepList';

export function RoutesPage() {
  const t = useT();
  const d = useDerived();
  return (
    <div className="page routes">
      <header className="page-head">
        <h1>{t('路线')}</h1>
        <p className="lead">{t('每条路线是一串关键步骤。在这里勾选已经发生的事，结局的可达性会跟着更新。')}</p>
      </header>
      <ul className="route-list">
        {DATA.routes.map((r) => {
          const list = (MS_BY_ROUTE.get(r.id) ?? []).filter((m) => !m.optional);
          const done = list.filter((m) => d.state.ms[m.id]).length;
          const ends = d.results.filter((x) => x.ending.route === r.id);
          const wins = ends.filter((x) => isVictory(x.ending));
          const open = wins.filter((x) => x.status !== 'blocked').length;
          return (
            <li key={r.id}>
              <Link to={href('route', ROUTE_SLUG[r.id])} className="route-row">
                <span className="route-row-main">
                  <b>{t(r.title)}</b>
                  <span><Names text={r.summary} /></span>
                </span>
                <span className="route-row-meta">
                  {list.length > 0 && <span>{t(`步骤 ${done}／${list.length}`)}</span>}
                  <span>{wins.length > 0 ? t(`胜利结局 ${open}／${wins.length}`) : t(`${ends.length} 个结局`)}</span>
                  <Icon name="chevron" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function RouteDetail({ slug }: { slug: string }) {
  const t = useT();
  const d = useDerived();
  const route = ROUTE_BY_SLUG.get(slug);
  if (!route) {
    return (
      <div className="page">
        <Empty>{t('找不到这条路线。')}</Empty>
        <Link to={href('routes')} className="btn">{t('回到路线列表')}</Link>
      </div>
    );
  }
  const list = MS_BY_ROUTE.get(route.id) ?? [];
  const steps: PlanStep[] = list.map((ms) => ({
    id: ms.id,
    ms,
    state: d.state.ms[ms.id] ? 'done' : d.ev.milestone(ms.id) === 'never' ? 'lost' : d.ev.available(ms.id) ? 'available' : 'waiting',
    optional: !!ms.optional,
  }));
  const done = steps.filter((s) => s.state === 'done').length;
  const hazards = d.hazards.filter((h) => h.hazard.route === route.id);
  const ends = d.results.filter((x) => x.ending.route === route.id).sort((a, b) => Number(isVictory(b.ending)) - Number(isVictory(a.ending)));
  return (
    <div className="page route">
      <p className="crumbs">
        <Link to={href('routes')} className="inlink">{t('路线')}</Link>
        <Icon name="chevron" />
      </p>
      <header className="page-head">
        <h1>{t(route.title)}</h1>
        <p className="lead"><Names text={route.summary} /></p>
      </header>
      <div className="ending-grid">
        <div className="ending-main">
          {steps.length > 0 && (
            <Panel className="p-steps" title={t('关键步骤')} aside={<span className="count">{done}／{steps.length}</span>}>
              <p className="hint">{t('勾选已经完成的；点标题看做法、时限、风险与相关仪式。')}</p>
              <StepList steps={steps} />
            </Panel>
          )}
          {route.notes.length > 0 && (
            <Panel title={t('要知道的事')}>
              <ul className="tips">
                {route.notes.map((n, i) => (
                  <li key={i}><Rich text={n} /></li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
        <div className="ending-side">
          <Panel title={t('这条路线的结局')} aside={<span className="count">{ends.length}</span>}>
            <ul className="mini-endings">
              {ends.map((r) => (
                <li key={r.ending.name}>
                  <Link to={href('ending', endingSlug(r.ending))} className="mini-ending">
                    <TierBadges tiers={tiersOf(r)} />
                    <span>{t(r.ending.name)}</span>
                    <StatusPill status={displayStatus(r)} risk={r.ending.tier === '失败'} />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
          {hazards.length > 0 && (
            <Panel className="p-avoid" title={t('这条路线的风险')}>
              <ul className="hazards">
                {hazards.map(({ hazard, active }) => (
                  <li key={hazard.id} className={'hazard' + (active ? ' active' : '')}>
                    <div className="hazard-head">
                      <Icon name="alert" />
                      <b><Names text={hazard.title} title /></b>
                    </div>
                    <p><Rich text={hazard.trigger} /></p>
                    <p className="hazard-bad"><Rich text={hazard.consequence} /></p>
                    <p className="hazard-fix"><em>{t('对策')}</em><Rich text={hazard.fix} /></p>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel title={t('资料来源')}>
            <p className="sources">
              {route.sources.map((s) => (
                <WikiLink key={s} page={s} />
              ))}
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
