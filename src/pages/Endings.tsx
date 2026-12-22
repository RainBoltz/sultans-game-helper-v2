import { useMemo, useState } from 'react';
import { DATA, endingSlug } from '../app/data';
import { displayStatus, useDerived, type Derived, type DisplayStatus } from '../app/derive';
import { toCN } from '../app/i18n';
import { href } from '../app/router';
import { togglePinned, useApp } from '../app/store';
import type { EndingResult } from '../engine/endings';
import type { EndingGroup, Tier } from '../engine/types';
import { Icon, Link, Segmented, StatusPill, TierBadge, useT } from '../ui/common';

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
          <TierBadge tier={r.ending.tier} />
          <StatusPill status={status} detail={detail} risk={r.ending.tier === '失败'} />
        </span>
        <span className="ecard-name">{t(r.ending.name)}</span>
        <span className="ecard-how">
          {status === 'blocked' ? (
            <>
              <Icon name="x" />
              {t(v.blockers[0] ?? '')}
              {r.variants.length > 1 && t(`（${r.variants.length} 种走法都不行）`)}
            </>
          ) : v.variant.fruit ? (
            <span className="ecard-fruit">
              <span className="muted">{t(v.variant.fruit.legit.join('／'))}</span>
              <span>
                <em>{t('苏丹')}</em>
                {t(v.variant.fruit.sultan)}
                <em>{t('宰相')}</em>
                {t(v.variant.fruit.vizier === '*' ? '任意' : v.variant.fruit.vizier)}
              </span>
              {v.variant.fruit.lean && <b className={'lean-' + v.variant.fruit.lean}>{t(v.variant.fruit.lean)}</b>}
            </span>
          ) : (
            t(v.variant.how)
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
      <p className="egroup-blurb">{t(group.blurb)}</p>
      <ul className="ecards">
        {list.map((r) => (
          <EndingCard key={r.ending.name} r={r} d={d} collected={!!collected[r.ending.name]} />
        ))}
      </ul>
    </section>
  );
}

const ORDER: Record<DisplayStatus, number> = { ready: 0, open: 1, anytime: 2, blocked: 3 };

export function Endings() {
  const t = useT();
  const d = useDerived();
  const { collected } = useApp();
  const [status, setStatus] = useState<StatusFilter>(memory.status);
  const [tier, setTier] = useState<TierFilter>(memory.tier);
  const [q, setQ] = useState(memory.q);
  const [hideCollected, setHide] = useState(memory.hideCollected);
  Object.assign(memory, { status, tier, q, hideCollected });

  const needle = toCN(q.trim());
  const groups = useMemo(() => {
    const match = (r: EndingResult) => {
      if (tier !== 'all' && r.ending.tier !== (tier as Tier)) return false;
      if (status === 'live' && r.status === 'blocked') return false;
      if (status === 'ready' && r.status !== 'ready') return false;
      if (status === 'blocked' && r.status !== 'blocked') return false;
      if (hideCollected && collected[r.ending.name]) return false;
      if (needle) {
        const hay = r.ending.name + r.variants.map((v) => v.variant.how + (v.variant.label ?? '')).join('') + r.ending.wikiCond.map((w) => w.cond).join('');
        if (!hay.includes(needle)) return false;
      }
      return true;
    };
    return DATA.groups
      .map((g) => ({
        group: g,
        list: d.results
          .filter((r) => r.ending.group === g.id && match(r))
          .sort((a, b) => ORDER[displayStatus(a)] - ORDER[displayStatus(b)] || (b.best.total ? b.best.met / b.best.total : 0) - (a.best.total ? a.best.met / a.best.total : 0)),
      }))
      .filter((x) => x.list.length > 0);
  }, [d, status, tier, needle, hideCollected, collected]);

  const shown = groups.reduce((a, g) => a + g.list.length, 0);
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
          <input id="ending-search" type="search" value={q} placeholder={t('搜寻结局名称或条件，例如「奈费勒」「陶土钥匙」')} onChange={(e) => setQ(e.target.value)} />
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
      {shown === 0 && <p className="empty">{t('没有符合筛选条件的结局。')}</p>}
      {groups.map((g) => (
        <Group key={g.group.id} group={g.group} list={g.list} d={d} collected={collected} />
      ))}
    </div>
  );
}
