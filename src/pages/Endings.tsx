import { useMemo, useState } from 'react';
import { DATA, GROUP_BY_ID, endingSlug } from '../app/data';
import { displayStatus, useDerived, type Derived, type DisplayStatus } from '../app/derive';
import { endingText, hasAll, queryTerms, type Term } from '../app/search';
import { href } from '../app/router';
import { togglePinned, useApp } from '../app/store';
import { tiersOf, type EndingResult } from '../engine/endings';
import type { Ending, EndingGroup, Tier } from '../engine/types';
import { Icon, Link, Names, Segmented, StatusPill, TierBadges, useT } from '../ui/common';

type StatusFilter = 'all' | 'live' | 'ready' | 'blocked';
type TierFilter = 'all' | '大胜' | '小胜' | '失败';

// remembered while the tab stays open, so coming back from a detail page keeps the filters
const memory: { status: StatusFilter; tier: TierFilter; q: string; hideCollected: boolean } = { status: 'all', tier: 'all', q: '', hideCollected: false };

function EndingCard({ r, d, collected }: { r: EndingResult; d: Derived; collected: boolean }) {
  const t = useT();
  const status = displayStatus(r);
  const pinned = d.state.pinned.includes(r.ending.name);
  const v = r.best;
  const detail = status === 'open' && v.total > 0 ? `${v.met}/${v.total}` : undefined;
  return (
    <li className={'ecard ecard-' + status + (r.ending.tier === '失败' ? ' ecard-risk' : '') + (collected ? ' collected' : '')}>
      <Link to={href('ending', endingSlug(r.ending))} className="ecard-link">
        <span className="ecard-top">
          <TierBadges tiers={tiersOf(r)} />
          <StatusPill status={status} detail={detail} risk={r.ending.tier === '失败'} />
        </span>
        <span className="ecard-name">{t(r.ending.name)}</span>
        <span className="ecard-how">
          {status === 'blocked' ? (
            <>
              <Icon name="x" />
              <Names text={v.blockers[0] ?? ''} />
              {r.variants.length > 1 && t(`（${r.variants.length} 种走法都不行）`)}
            </>
          ) : v.variant.fruit ? (
            <span className="ecard-fruit">
              <span className="muted"><Names text={v.variant.fruit.legit.join('／')} /></span>
              <span>
                <em>{t('苏丹')}</em>
                <Names text={v.variant.fruit.sultan} />
                <em>{t('宰相')}</em>
                <Names text={v.variant.fruit.vizier === '*' ? '任意' : v.variant.fruit.vizier} />
              </span>
              {v.variant.fruit.lean && <b className={'lean-' + v.variant.fruit.lean}>{t(v.variant.fruit.lean)}</b>}
            </span>
          ) : (
            <Names text={v.variant.how} />
          )}
        </span>
        {collected && <span className="ecard-collected"><Icon name="check" />{t('已收集')}</span>}
      </Link>
      <button type="button" className={'icon-btn pin' + (pinned ? ' on' : '')} title={t(pinned ? '取消钉选' : '钉选为目标')} aria-pressed={pinned} onClick={() => togglePinned(r.ending.name)}>
        <Icon name="star" />
      </button>
    </li>
  );
}

function Group({ group, list, d, collected }: { group: EndingGroup; list: EndingResult[]; d: Derived; collected: Record<string, true> }) {
  const t = useT();
  const live = list.filter((r) => r.status !== 'blocked').length;
  const gateOff = group.gate && d.ev.eval({ shop: group.gate }) === 'never';
  return (
    <section className="egroup" id={'g-' + group.id}>
      <header className="egroup-head">
        <h2>{t(group.title)}</h2>
        <span className="count">{t(`${live}／${list.length} ${list.every((r) => r.ending.tier === '失败') ? '可能发生' : '可达成'}`)}</span>
        {group.gate && <span className={'chip' + (gateOff ? ' chip-bad' : '')}><Icon name="lock" />{t(`需要「${group.gate}」`)}</span>}
      </header>
      <p className="egroup-blurb"><Names text={group.blurb} /></p>
      <ul className="ecards">
        {list.map((r) => (
          <EndingCard key={r.ending.name} r={r} d={d} collected={!!collected[r.ending.name]} />
        ))}
      </ul>
    </section>
  );
}

const ORDER: Record<DisplayStatus, number> = { ready: 0, open: 1, anytime: 2, blocked: 3 };

/** What each ending can be found by, built the first time somebody searches. */
let endingIndex: Map<string, string> | null = null;
function endingMatches(e: Ending, terms: Term[]): boolean {
  if (!terms.length) return true;
  endingIndex ??= new Map(
    DATA.endings.map((x) => [
      x.name,
      endingText(x, [GROUP_BY_ID.get(x.group)?.title ?? '', ...x.variants.flatMap((v) => v.steps.map((id) => DATA.milestones[id]?.title ?? ''))]),
    ]),
  );
  return hasAll(endingIndex.get(e.name) ?? '', terms);
}

export function Endings() {
  const t = useT();
  const d = useDerived();
  const { collected } = useApp();
  const [status, setStatus] = useState<StatusFilter>(memory.status);
  const [tier, setTier] = useState<TierFilter>(memory.tier);
  const [q, setQ] = useState(memory.q);
  const [hideCollected, setHide] = useState(memory.hideCollected);
  Object.assign(memory, { status, tier, q, hideCollected });

  const terms = useMemo(() => queryTerms(q), [q]);
  const groups = useMemo(() => {
    const match = (r: EndingResult) => {
      if (tier !== 'all' && !tiersOf(r).includes(tier as Tier)) return false;
      if (status === 'live' && r.status === 'blocked') return false;
      if (status === 'ready' && r.status !== 'ready') return false;
      if (status === 'blocked' && r.status !== 'blocked') return false;
      if (hideCollected && collected[r.ending.name]) return false;
      return endingMatches(r.ending, terms);
    };
    return DATA.groups
      .map((g) => ({
        group: g,
        list: d.results
          .filter((r) => r.ending.group === g.id && match(r))
          .sort((a, b) => ORDER[displayStatus(a)] - ORDER[displayStatus(b)] || (b.best.total ? b.best.met / b.best.total : 0) - (a.best.total ? a.best.met / a.best.total : 0)),
      }))
      .filter((x) => x.list.length > 0);
  }, [d, status, tier, terms, hideCollected, collected]);

  const shown = groups.reduce((a, g) => a + g.list.length, 0);
  const filtered = status !== 'all' || tier !== 'all' || hideCollected;
  // how many the words alone would find, so an empty list can say whether the filters are to blame
  const byWords = useMemo(
    () => (terms.length ? d.results.filter((r) => endingMatches(r.ending, terms)).length : 0),
    [d, terms],
  );
  const clearFilters = () => {
    setStatus('all');
    setTier('all');
    setHide(false);
  };
  const got = Object.keys(collected).length;
  return (
    <div className="page endings">
      <header className="page-head">
        <h1>{t('结局')}</h1>
        <p className="lead">
          {t(`全部 ${DATA.endings.length} 个结局，依你目前的状态标示还走不走得到。点开任何一个看条件与步骤。`)}
        </p>
      </header>
      <div className="filters">
        <label className="search">
          <Icon name="search" />
          <input id="ending-search" type="search" value={q} placeholder={t('搜寻结局名称或条件，例如「奈费勒 宰相」「陶土钥匙」')} onChange={(e) => setQ(e.target.value)} />
        </label>
        <Segmented<StatusFilter>
          label="状态"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: '全部' },
            { value: 'live', label: '还走得到' },
            { value: 'ready', label: '条件已齐' },
            { value: 'blocked', label: '已无缘' },
          ]}
        />
        <Segmented<TierFilter>
          label="类型"
          value={tier}
          onChange={setTier}
          options={[
            { value: 'all', label: '全部类型' },
            { value: '大胜', label: '大胜' },
            { value: '小胜', label: '小胜' },
            { value: '失败', label: '失败' },
          ]}
        />
        <label className="toggle">
          <input id="hide-collected" type="checkbox" checked={hideCollected} onChange={(e) => setHide(e.target.checked)} />
          <span>{t(`隐藏已收集（${got}）`)}</span>
        </label>
      </div>
      <nav className="group-jump" aria-label={t('结局分组')}>
        {groups.map((g) => (
          <a
            key={g.group.id}
            href={'#g-' + g.group.id}
            onClick={(e) => {
              e.preventDefault();
              document.getElementById('g-' + g.group.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          >
            {t(g.group.title.replace(/^改朝换代：/, ''))}
            <b>{g.list.length}</b>
          </a>
        ))}
      </nav>
      {terms.length > 0 && shown > 0 && (
        <p className="hint" role="status">
          {t(`找到 ${shown} 个结局`)}
          {filtered && byWords > shown && (
            <>
              {t(`（另有 ${byWords - shown} 个被上面的筛选排除）`)}
              <button type="button" className="linkish" onClick={clearFilters}>{t('清除筛选')}</button>
            </>
          )}
        </p>
      )}
      {shown === 0 && (
        <div className="empty" role="status">
          <p>{t(terms.length && byWords === 0 ? '没有结局的名称或条件包含这些字。试试更短的关键字，或用空格分开多个词。' : '没有符合筛选条件的结局。')}</p>
          {terms.length > 0 && byWords > 0 && (
            <p>
              {t(`有 ${byWords} 个结局符合关键字，但被上面的筛选排除了。`)}
              <button type="button" className="linkish" onClick={clearFilters}>{t('清除筛选')}</button>
            </p>
          )}
        </div>
      )}
      {groups.map((g) => (
        <Group key={g.group.id} group={g.group} list={g.list} d={d} collected={collected} />
      ))}
    </div>
  );
}
