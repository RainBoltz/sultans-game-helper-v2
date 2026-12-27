import { Fragment } from 'react';
import { DATA, ENDING_BY_NAME, MS_BY_ROUTE, ROUTE_SLUG, endingSlug } from '../app/data';
import { displayStatus, handDeadlines, isVictory, setupProgress, useDerived, type Derived } from '../app/derive';
import { href } from '../app/router';
import { setSettings, togglePinned, update, useSettings } from '../app/store';
import { DIFFICULTY_NAME } from '../engine/describe';
import { tiersOf, type EndingResult } from '../engine/endings';
import { cardDeadline, patch } from '../engine/state';
import type { Hazard } from '../engine/types';
import { tickMilestone } from '../ui/CondView';
import { Check, EndingLink, Fold, Icon, Link, Names, Panel, Rich, StatusPill, TierBadges, useT } from '../ui/common';
import { DeckStrip } from '../ui/editors';

const STARTERS = ['无数次', '逃往遥远的绿洲', '征服者的奖赏', '幸福'];

function Hero({ d }: { d: Derived }) {
  const t = useT();
  const s = d.state;
  const limit = cardDeadline(s.difficulty);
  return (
    <section className="hero">
      <div className="hero-run">
        <p className="eyebrow">{t(s.name)} · {t(DIFFICULTY_NAME[s.difficulty])}</p>
        <div className="hero-day">
          <span className="day-num">{s.day == null ? '?' : s.day}</span>
          <span className="day-label">{t(s.day == null ? '还没填天数' : '第几天')}</span>
          <button type="button" className="btn btn-mini" onClick={() => update((x) => patch(x, { day: (x.day ?? 0) + 1 }), '已进入下一天')}>
            <Icon name="plus" />
            {t('过了一天')}
          </button>
        </div>
        <Link to={href('deck')} className="hero-deck" title={t('调整牌盒')}>
          <DeckStrip compact />
          <span className="deck-caption">
            {d.cards == null
              ? t('牌盒还没设定，先当作 28 张全在')
              : t(`还有 ${d.cards} 张苏丹卡没折断，最多还能撑约 ${d.cards * limit} 天`)}
          </span>
        </Link>
      </div>
      <div className="hero-count">
        <p className="eyebrow">{t('这一局还走得到')}</p>
        <p className="big">
          <b>{d.counts.reachable}</b>
          <span>{t(`／${d.counts.total} 个胜利结局`)}</span>
        </p>
        <ul className="hero-break">
          <li><i className="sw sw-big" />{t(`大胜 ${d.counts.big}`)}</li>
          <li><i className="sw sw-small" />{t(`小胜 ${d.counts.small}`)}</li>
          <li><i className="sw sw-ready" />{t(`条件已齐 ${d.counts.ready}`)}</li>
          <li><i className="sw sw-blocked" />{t(`已无缘 ${d.counts.blocked}`)}</li>
        </ul>
        <Link to={href('endings')} className="btn btn-primary">
          {t('看看是哪些结局')}
          <Icon name="chevron" />
        </Link>
      </div>
    </section>
  );
}

function Welcome({ d }: { d: Derived }) {
  const t = useT();
  const settings = useSettings();
  const steps = setupProgress(d.state);
  const missing = steps.filter((x) => !x.done);
  if (settings.welcomed && missing.length === 0) return null;
  if (!settings.welcomed) {
    return (
      <section className="welcome">
        <div>
          <h2>{t('先告诉我这一局的状况')}</h2>
          <p>
            {t('难度、天数、命运商店、还剩哪些苏丹卡——大约一分钟。之后你点开任何一个结局，都可以在条件旁边直接补上还没说的细节，不需要一次填完。')}
          </p>
        </div>
        <div className="welcome-actions">
          <Link to={href('setup')} className="btn btn-primary" onNavigate={() => setSettings({ welcomed: true })}>{t('开始设定')}</Link>
          <button type="button" className="btn btn-quiet" onClick={() => setSettings({ welcomed: true })}>{t('先随便看看')}</button>
        </div>
      </section>
    );
  }
  return (
    <section className="todo-strip">
      <span>{t('还没告诉我：')}</span>
      {missing.map((m) => (
        <Link key={m.id} to={href('setup', m.id)} className="chip chip-link">{t(m.label)}</Link>
      ))}
      <small>{t('没填的部分一律往「还来得及」的方向估。')}</small>
    </section>
  );
}

function HazardItem({ hazard, active }: { hazard: Hazard; active: boolean }) {
  const t = useT();
  return (
    <li className={'hazard' + (active ? ' active' : '')}>
      <div className="hazard-head">
        <Icon name="alert" />
        <b><Names text={hazard.title} title /></b>
        {hazard.deadline && <span className="chip">{t(hazard.deadline)}</span>}
      </div>
      <p><Rich text={hazard.trigger} /></p>
      <p className="hazard-bad"><Rich text={hazard.consequence} /></p>
      <p className="hazard-fix"><em>{t('对策')}</em><Rich text={hazard.fix} /></p>
      {hazard.endings && hazard.endings.length > 0 && (
        <p className="chips">
          {hazard.endings.map((n) => (
            <EndingLink key={n} name={n} className="chip chip-link" />
          ))}
        </p>
      )}
    </li>
  );
}

function Hazards({ d }: { d: Derived }) {
  const t = useT();
  const hand = handDeadlines(d.state);
  const active = d.hazards.filter((h) => h.active);
  const standing = d.hazards.filter((h) => !h.hazard.when);
  const urgent = hand.filter((h) => h.left != null && h.left <= 2);
  return (
    <Panel title={t('需要留意')} aside={active.length + urgent.length > 0 ? <span className="count warn">{active.length + urgent.length}</span> : undefined}>
      {hand.length > 0 && (
        <ul className="hand">
          {hand.map((h) => (
            <li key={h.index} className={h.left != null && h.left <= 2 ? 'urgent' : ''}>
              <Icon name="clock" />
              <span><Names text={`手上的${h.rank}${h.type}卡`} /></span>
              <b>{h.left == null ? t('没记抽到的日子') : h.left < 0 ? t('期限已过') : t(`还有 ${h.left} 天`)}</b>
              <Link to={href('deck')} className="inlink">{t('怎么折')}</Link>
            </li>
          ))}
        </ul>
      )}
      {active.length === 0 && hand.length === 0 && <p className="hint">{t('依照你填的状态，目前没有正在倒数的风险。')}</p>}
      {active.length > 0 && (
        <ul className="hazards">
          {active.map((h) => (
            <HazardItem key={h.hazard.id} {...h} />
          ))}
        </ul>
      )}
      <Fold summary={t(`整局都在的风险（${standing.length}）`)}>
        <ul className="hazards">
          {standing.map((h) => (
            <HazardItem key={h.hazard.id} {...h} />
          ))}
        </ul>
      </Fold>
    </Panel>
  );
}

function Target({ r, d }: { r: EndingResult; d: Derived }) {
  const t = useT();
  const plan = d.plan(r.ending, r.best);
  const status = displayStatus(r);
  const next = plan.next.filter((s) => s.ms && !s.optional).slice(0, 3);
  const pct = plan.total ? Math.round((plan.done / plan.total) * 100) : 0;
  return (
    <li className={'target target-' + status}>
      <div className="target-head">
        <TierBadges tiers={tiersOf(r)} />
        <EndingLink name={r.ending.name} className="target-name" />
        <StatusPill status={status} risk={r.ending.tier === '失败'} />
        <button type="button" className="icon-btn on" title={t('取消钉选')} onClick={() => togglePinned(r.ending.name)}>
          <Icon name="star" />
        </button>
      </div>
      {status === 'blocked' ? (
        <p className="blockers">
          <Icon name="x" />
          <span><Names text={r.best.blockers.join('；')} /></span>
        </p>
      ) : (
        <>
          {plan.total > 0 && (
            <div className="bar" aria-label={t(`步骤 ${plan.done}/${plan.total}`)}>
              <i style={{ width: pct + '%' }} />
              <span>{t(`步骤 ${plan.done}／${plan.total}`)}</span>
            </div>
          )}
          {next.length > 0 ? (
            <ul className="next">
              {next.map((s) => (
                <li key={s.id}>
                  <Check checked={false} onChange={() => tickMilestone(s.id, true)} label={t('标记完成')} />
                  <span><Names text={s.ms!.title} title /></span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint">{t(status === 'ready' ? '条件都齐了，照着结局页的最后选择去做。' : '下一步还在等前置条件，点进去看卡在哪里。')}</p>
          )}
        </>
      )}
    </li>
  );
}

function Targets({ d }: { d: Derived }) {
  const t = useT();
  const pinned = d.state.pinned.map((n) => d.byName.get(n)).filter((r): r is EndingResult => !!r);
  const starters = STARTERS.map((n) => d.byName.get(n)).filter((r): r is EndingResult => !!r && r.status !== 'blocked');
  return (
    <Panel title={t('我的目标')} aside={<Link to={href('endings')} className="inlink">{t('挑选结局')}</Link>}>
      {pinned.length > 0 ? (
        <ul className="targets">
          {pinned.map((r) => (
            <Target key={r.ending.name} r={r} d={d} />
          ))}
        </ul>
      ) : (
        <div className="targets-empty">
          <p>{t('在结局页按星号钉选想走的结局，这里就会列出它的进度和下一步。不知道选什么的话，可以从这几个开始：')}</p>
          <ul className="starter">
            {starters.map((r) => (
              <li key={r.ending.name}>
                <TierBadges tiers={tiersOf(r)} />
                <EndingLink name={r.ending.name} />
                <button type="button" className="btn btn-mini" onClick={() => togglePinned(r.ending.name)}>
                  <Icon name="star" />
                  {t('钉选')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

function RouteProgress({ d }: { d: Derived }) {
  const t = useT();
  return (
    <Panel title={t('各条路线走到哪了')} aside={<Link to={href('routes')} className="inlink">{t('全部路线')}</Link>}>
      <ul className="route-cards">
        {DATA.routes
          .filter((r) => (MS_BY_ROUTE.get(r.id) ?? []).length > 0)
          .map((r) => {
            const list = (MS_BY_ROUTE.get(r.id) ?? []).filter((m) => !m.optional);
            const done = list.filter((m) => d.state.ms[m.id]).length;
            const lost = list.filter((m) => !d.state.ms[m.id] && d.ev.milestone(m.id) === 'never').length;
            const next = list.filter((m) => d.ev.available(m.id)).slice(0, 2);
            const wins = d.results.filter((x) => x.ending.route === r.id && isVictory(x.ending));
            const open = wins.filter((x) => x.status !== 'blocked').length;
            return (
              <li key={r.id} className={open === 0 && wins.length > 0 ? 'closed' : ''}>
                <Link to={href('route', ROUTE_SLUG[r.id])} className="route-card">
                  <b>{t(r.title)}</b>
                  <span className="route-meta">
                    {wins.length > 0 && <span>{t(`可通往 ${open}／${wins.length} 个胜利结局`)}</span>}
                    <span>{t(`步骤 ${done}／${list.length}`)}{lost > 0 && t(`，${lost} 步已失效`)}</span>
                  </span>
                  <span className="bar thin">
                    <i style={{ width: (list.length ? (done / list.length) * 100 : 0) + '%' }} />
                  </span>
                  {next.length > 0 && done > 0 && (
                    <span className="route-next">
                      {t('下一步：')}
                      {next.map((m, i) => (
                        <Fragment key={m.id}>
                          {i > 0 && '、'}
                          <Names text={m.title} title />
                        </Fragment>
                      ))}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
      </ul>
    </Panel>
  );
}

export function Dashboard() {
  const d = useDerived();
  const t = useT();
  const ready = d.results.filter((r) => isVictory(r.ending) && r.status === 'ready');
  return (
    <div className="page dashboard">
      <Hero d={d} />
      <Welcome d={d} />
      {ready.length > 0 && (
        <section className="ready-strip">
          <Icon name="flag" />
          <span>{t('条件已经齐备，只差最后的选择：')}</span>
          {ready.slice(0, 8).map((r) => (
            <Link key={r.ending.name} to={href('ending', endingSlug(ENDING_BY_NAME.get(r.ending.name)!))} className="chip chip-link">{t(r.ending.name)}</Link>
          ))}
        </section>
      )}
      <div className="dash-grid">
        <div className="dash-main">
          <Targets d={d} />
          <RouteProgress d={d} />
        </div>
        <div className="dash-side">
          <Hazards d={d} />
        </div>
      </div>
    </div>
  );
}
