import { useState, type ReactNode } from 'react';
import { useEncyclopedia, type Rite } from '../app/data';
import { href } from '../app/router';
import { EndingLink, Icon, Link, Names, Rich, WikiLink, useT } from './common';

export const riteSlug = (r: Rite, index: number) => (r.id != null ? String(r.id) : 'x' + index);

function Row({ label, children }: { label: string; children: ReactNode }) {
  const t = useT();
  return (
    <div className="rite-row">
      <dt>{t(label)}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const yes = (v?: string) => v === '是' || v === '1' || v === 'T' || v === '可';

/** Everything the wiki's rite / event template says, with the story text already stripped. */
export function RiteBody({ rite }: { rite: Rite }) {
  const t = useT();
  const limit = rite.limit && rite.limit !== '0' ? `${rite.limit} ${t('天内必须处理')}` : null;
  return (
    <dl className="rite-body">
      {rite.pre && <Row label="前置"><Rich text={rite.pre} /></Row>}
      {rite.trigger && <Row label="触发"><Rich text={rite.trigger} /></Row>}
      {rite.cond && <Row label="条件"><Rich text={rite.cond} /></Row>}
      {(limit || rite.cost || yes(rite.auto) || yes(rite.repeat)) && (
        <Row label="时间">
          {[limit, rite.cost && rite.cost !== '0' ? `${t('耗时')} ${rite.cost} ${t('天')}` : null, yes(rite.auto) ? t('自动开始') : null, yes(rite.repeat) ? t('可重复') : null]
            .filter(Boolean)
            .join(' · ') || t('无时限')}
        </Row>
      )}
      {rite.prejudge && <Row label="前判"><Rich text={rite.prejudge} /></Row>}
      {rite.slots && rite.slots.length > 0 && (
        <Row label="槽位">
          <ul className="slots">
            {rite.slots.map((s, i) => (
              <li key={i}>
                <span className={'slot-kind slot-' + (s.k === '需要' ? 'need' : s.k === '吸入' ? 'pull' : 'opt')}>
                  {t(s.k)}
                  {s.n}
                </span>
                <Rich text={s.v} />
                {s.d && s.d !== s.v && <small><Names text={s.d} /></small>}
              </li>
            ))}
          </ul>
        </Row>
      )}
      {rite.enemy && <Row label="敌方"><Rich text={rite.enemy} /></Row>}
      {rite.checks && rite.checks.length > 0 && (
        <Row label="检定">
          <ul className="plain">
            {rite.checks.map((c, i) => (
              <li key={i}><Rich text={c} /></li>
            ))}
          </ul>
        </Row>
      )}
      {rite.options && rite.options.length > 0 && (
        <Row label="选项">
          <ul className="options">
            {rite.options.map((o, i) => (
              <li key={i}>
                <b><Rich text={o.t} /></b>
                {o.r && <span><Rich text={o.r} /></span>}
              </li>
            ))}
          </ul>
        </Row>
      )}
      {rite.result && <Row label="结果"><Rich text={rite.result} /></Row>}
      {rite.timeout && <Row label="超时"><Rich text={rite.timeout} /></Row>}
      {rite.tips && rite.tips.length > 0 && (
        <Row label="提示">
          <ul className="plain">
            {rite.tips.map((c, i) => (
              <li key={i}><Rich text={c} /></li>
            ))}
          </ul>
        </Row>
      )}
      {rite.note && <Row label="备注"><Rich text={rite.note} /></Row>}
      {rite.ends && rite.ends.length > 0 && (
        <Row label="可能进入的结局">
          <span className="chips">
            {rite.ends.map((n) => (
              <EndingLink key={n} name={n} className="chip chip-link" />
            ))}
          </span>
        </Row>
      )}
      {rite.alt && rite.alt.length > 0 && (
        <Row label="另有写法">
          <span className="alt-note">{t('维基的这些页面也写了这个条目，内容与这里不完全相同，有出入时请两边对照：')}</span>
          <span className="chips">
            {rite.alt.map((p) => (
              <WikiLink key={p} page={p + '#' + rite.title} className="chip chip-link">{t(p)}</WikiLink>
            ))}
          </span>
        </Row>
      )}
    </dl>
  );
}

export function RiteCard({ rite, index, open: initial }: { rite: Rite; index: number; open?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(!!initial);
  return (
    <div className={'rite' + (open ? ' open' : '')}>
      <button type="button" className="rite-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="chevron" className="fold-arrow" />
        <span className={'kind kind-' + rite.kind}>{t(rite.kind === 'rite' ? '仪式' : '事件')}</span>
        <span className="rite-title">{t(rite.title)}</span>
        {rite.limit && rite.limit !== '0' && (
          <span className="rite-limit">
            <Icon name="clock" />
            {rite.limit}
            {t('天')}
          </span>
        )}
      </button>
      {open && (
        <div className="rite-open">
          <RiteBody rite={rite} />
          <p className="rite-foot">
            <Link to={href('wiki', riteSlug(rite, index))} className="inlink">{t('在百科中查看前后关联')}</Link>
            <WikiLink page={rite.page + (rite.sec || rite.title ? '#' + rite.title : '')}>{t('维基原文')}</WikiLink>
          </p>
        </div>
      )}
    </div>
  );
}

/** The parsed wiki entries behind a guide step, loaded on demand. */
export function RiteList({ ids }: { ids: number[] }) {
  const t = useT();
  const [enc, retry] = useEncyclopedia(ids.length > 0);
  if (!ids.length) return null;
  if (enc.status === 'error')
    return (
      <p className="hint">
        {t('百科资料载入失败。')}
        <button type="button" className="btn btn-mini" onClick={retry}>{t('重试')}</button>
      </p>
    );
  if (enc.status !== 'ready') return <p className="hint">{t('载入仪式资料中…')}</p>;
  const found = ids.map((id) => enc.value.byKey.get(String(id))).filter((r): r is Rite => !!r);
  return (
    <div className="rite-list">
      {found.map((r) => (
        <RiteCard key={r.key} rite={r} index={enc.value.rites.indexOf(r)} />
      ))}
    </div>
  );
}
