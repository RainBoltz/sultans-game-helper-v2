import { useMemo, useState } from 'react';
import { DATA } from '../app/data';
import { useDerived } from '../app/derive';
import { nameMatches, queryTerms } from '../app/search';
import { isTrue } from '../engine/logic';
import { LADDER_SEATS, ladderOptions, leanRange, pickOption, resolveFruit, suggestPicks, variantIsAutomatic, type FruitInput, type LadderPick } from '../engine/fruit';
import type { LadderOption, Lean, Legitimacy } from '../engine/types';
import { CardName, CardPeek, EndingLink, Icon, Names, Panel, Segmented, TierBadge, useT } from '../ui/common';
import { ENDING_BY_NAME } from '../app/data';

interface Target {
  ending: string;
  lean: Lean | null;
  /** promotions the ending itself asks for: kept when the picks are worked out automatically */
  promote: string[];
}

let form: FruitInput = { legit: '金征服', sultan: '主角', vizier: '其他追随者', faith: null, fear: '苏丹的尸体', picks: [], protagonistDidLadder: true, ring: null };
let target: Target | null = null;
let touched = false;

const DRAGON_VIZIERS = ['哲巴尔', '阿迪莱', '奈费勒', '阿卜德', '屠龙第四人'];

/** Called from an ending page: open the calculator set up for that ending. */
export function setFruitPrefill(f: { legit: Legitimacy[]; sultan: string; vizier: string; lean: Lean | null; promote?: string[] }, ending: string, current?: Legitimacy | null) {
  const legit = current && f.legit.includes(current) ? current : f.legit[0];
  const vizier = f.vizier === '*' || f.vizier === '其他' ? (legit === '火龙头颅' ? '哲巴尔' : f.sultan === '主角' ? '其他追随者' : '主角') : f.vizier;
  const promote = f.promote ?? [];
  form = { ...form, legit, sultan: f.sultan, vizier, picks: promote.map((name) => ({ name, action: 'promote', variant: 0 })), faith: null, ring: null };
  target = { ending, lean: f.lean, promote };
  touched = true;
}

const RINGS = ['亘誓戒（革命）', '亘誓戒（星神）'];
const delta = (o: LadderOption, t: (s: string) => string) =>
  [o.reform ? `${t('改革')}+${o.reform}` : '', o.tradition ? `${t('传统')}+${o.tradition}` : ''].filter(Boolean).join(' ') || '±0';

function Scale({ diff, lean }: { diff: number; lean: Lean }) {
  const t = useT();
  const clamp = Math.max(-9, Math.min(9, diff));
  const pos = ((clamp + 9) / 18) * 100;
  return (
    <div className="scale" role="img" aria-label={t(`改革减传统为 ${diff}，属于${lean}`)}>
      <div className="scale-track">
        <span className="zone zone-trad">{t('传统')}</span>
        <span className="zone zone-mid">{t('平衡')}</span>
        <span className="zone zone-ref">{t('改革')}</span>
        <i className="scale-mark" style={{ left: pos + '%' }}>
          <b>{diff > 0 ? '+' + diff : diff}</b>
        </i>
      </div>
      <div className="scale-ticks">
        <span>−9</span>
        <span>−3</span>
        <span>0</span>
        <span>+3</span>
        <span>+9</span>
      </div>
    </div>
  );
}

export function FruitPage() {
  const t = useT();
  const d = useDerived();
  const [, force] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [q, setQ] = useState('');
  if (!touched && d.state.legitimacy) {
    form = { ...form, legit: d.state.legitimacy };
    touched = true;
  }
  const set = (p: Partial<FruitInput>) => {
    form = { ...form, ...p };
    touched = true;
    force((n) => n + 1);
  };
  const f = DATA.fruit;
  const result = useMemo(() => resolveFruit(DATA, d.state, form), [d.state, form]);

  const sultans = f.sultans.filter((s) => s.legit.includes(form.legit));
  const viziers = f.viziers.filter((v) => (!v.onlyLegit || v.onlyLegit.includes(form.legit)) && (form.legit !== '火龙头颅' || DRAGON_VIZIERS.includes(v.id)));
  const unavailable = (cond?: unknown) => !!cond && !isTrue(d.ev.eval(cond as never)) && d.ev.eval(cond as never) === 'never';

  const followers = new Set(Object.entries(d.state.chars).filter(([, c]) => c.status === 'follower').map(([n]) => n));
  const terms = queryTerms(q);
  const picked = new Map(form.picks.map((p) => [p.name, p]));
  // a seated character can still be promoted first (the afterstories track 晋升 and 宰相 separately), only not executed
  const seated = (name: string) => name !== '主角' && (name === form.sultan || name === form.vizier);
  const chars = DATA.ladder.chars.filter((c) => {
    if (terms.length) return nameMatches(c.name, terms);
    if (showAll || picked.has(c.name)) return true;
    return c.name.split('/').some((n) => followers.has(n));
  });
  const setPick = (name: string, action: 'none' | 'promote' | 'execute', variant = 0) => {
    const rest = form.picks.filter((p) => p.name !== name);
    set({ picks: action === 'none' ? rest : [...rest, { name, action, variant }] });
  };
  const wantLean = target?.lean ?? null;
  const hit = target ? result.ending === target.ending : null;
  const auto = (lean: Lean) => {
    const candidates = DATA.ladder.chars.map((c) => c.name).filter((n) => showAll || followers.size === 0 || n.split('/').some((x) => followers.has(x)));
    const { picks: _drop, ...base } = form;
    void _drop;
    const fixed: LadderPick[] = (target?.promote ?? []).map((name) => ({ name, action: 'promote', variant: 0 }));
    const picks: LadderPick[] = suggestPicks(DATA, d.state, base, lean, candidates, [form.sultan, form.vizier], fixed);
    set({ picks });
  };

  return (
    <div className="page fruit">
      <header className="page-head">
        <h1>{t('阶梯与果实')}</h1>
        <p className="lead">{t('造反成功后的两个仪式决定最后的结局：正当性、谁当苏丹与宰相，再加上改革与传统谁多。先在这里把组合配好。')}</p>
      </header>
      {target && (
        <div className={'banner ' + (hit ? 'banner-good' : 'banner-info')}>
          <Icon name={hit ? 'check' : 'flag'} />
          <div>
            <b>
              {t('目标：')}
              <EndingLink name={target.ending} />
            </b>
            <p>
              {hit
                ? t('目前的组合会走到这个结局。')
                : wantLean
                  ? t(`需要倾向落在「${wantLean}」（${leanRange(wantLean)}），目前是「${result.lean}」。`)
                  : t('目前的组合还不会走到这个结局，看右边的结果与问题清单。')}
            </p>
          </div>
          <button type="button" className="btn btn-mini" onClick={() => { target = null; force((n) => n + 1); }}>{t('清除目标')}</button>
        </div>
      )}
      <div className="fruit-grid">
        <div className="fruit-form">
          <Panel title={t('果实：谁坐上王座')}>
            <div className="field">
              <span className="field-head"><span className="field-label">{t('正当性')}</span><CardPeek name={form.legit} /></span>
              <Segmented<Legitimacy> label="正当性" value={form.legit} options={f.legitimacies.map((l) => ({ value: l, label: l }))} onChange={(legit) => {
                const okSultan = f.sultans.some((s) => s.id === form.sultan && s.legit.includes(legit));
                set({ legit, sultan: okSultan ? form.sultan : '主角', vizier: legit === '火龙头颅' && !DRAGON_VIZIERS.includes(form.vizier) ? '哲巴尔' : form.vizier });
              }} />
              {d.state.legitimacy && d.state.legitimacy !== form.legit && <small className="warn-text">{t(`你这一局放入的正当性是「${d.state.legitimacy}」。`)}</small>}
            </div>
            <div className="form-grid">
              <div className="field">
                <span className="field-head"><label className="field-label" htmlFor="fr-sultan">{t('苏丹')}</label><CardPeek name={form.sultan} /></span>
                <select id="fr-sultan" value={form.sultan} onChange={(e) => set({ sultan: e.target.value })}>
                  {sultans.map((s) => (
                    <option key={s.id} value={s.id} disabled={unavailable(s.cond)}>
                      {t(s.id === '流浪剑客' ? '希尔希纳（流浪剑客）' : s.id)}
                      {unavailable(s.cond) ? t('（已故）') : ''}
                    </option>
                  ))}
                </select>
                <small><Names text={f.sultans.find((s) => s.id === form.sultan)?.note ?? ''} /></small>
              </div>
              <div className="field">
                <span className="field-head"><label className="field-label" htmlFor="fr-vizier">{t('宰相')}</label><CardPeek name={form.vizier} /></span>
                <select id="fr-vizier" value={form.vizier} onChange={(e) => set({ vizier: e.target.value })}>
                  {viziers.map((v) => (
                    <option key={v.id} value={v.id} disabled={v.id === form.sultan || unavailable(v.cond)}>
                      {t(v.id === '流浪剑客' ? '希尔希纳（流浪剑客）' : v.id)}
                      {unavailable(v.cond) ? t('（已故）') : ''}
                    </option>
                  ))}
                </select>
                <small><Names text={f.viziers.find((v) => v.id === form.vizier)?.note ?? ''} /></small>
              </div>
              <div className="field">
                <span className="field-head"><label className="field-label" htmlFor="fr-faith">{t('信仰（可不放）')}</label><CardPeek name={form.faith ?? ''} /></span>
                <select id="fr-faith" value={form.faith ?? ''} onChange={(e) => set({ faith: e.target.value || null })}>
                  <option value="">{t('不放')}</option>
                  {f.faiths.map((x) => (
                    <option key={x.item} value={x.item}>
                      {t(x.name)}
                      {x.reform ? `　${t('改革')}+${x.reform}` : ''}
                      {x.tradition ? `　${t('传统')}+${x.tradition}` : ''}
                    </option>
                  ))}
                </select>
                <small><Names text={f.faiths.find((x) => x.item === form.faith)?.note ?? ''} /></small>
              </div>
              <div className="field">
                <span className="field-head"><label className="field-label" htmlFor="fr-ring">{t('苏丹或宰相戴着亘誓戒')}</label><CardPeek name={form.ring ?? ''} /></span>
                <select id="fr-ring" value={form.ring ?? ''} onChange={(e) => set({ ring: e.target.value || null })}>
                  <option value="">{t('没有')}</option>
                  {f.fears.filter((x) => RINGS.includes(x.item)).map((x) => (
                    <option key={x.item} value={x.item}>
                      {t(x.name)}
                      {x.reform ? `　${t('改革')}+${x.reform}` : ''}
                      {x.tradition ? `　${t('传统')}+${x.tradition}` : ''}
                    </option>
                  ))}
                </select>
                <small><Names text="戴着亘誓戒的角色坐上苏丹或宰相位时，戒指的加成照算，不占用下面的槽位。" /></small>
              </div>
              <div className="field">
                <span className="field-head"><label className="field-label" htmlFor="fr-fear">{t('让所有人都害怕你的东西')}</label><CardPeek name={form.fear ?? ''} /></span>
                <select id="fr-fear" value={form.fear ?? ''} onChange={(e) => set({ fear: e.target.value || null })}>
                  <option value="">{t('（必须放一样）')}</option>
                  {f.fears.map((x) => (
                    <option key={x.item} value={x.item}>
                      {t(x.name)}
                      {x.reform ? `　${t('改革')}+${x.reform}` : ''}
                      {x.tradition ? `　${t('传统')}+${x.tradition}` : ''}
                      {x.forceBalance ? `　${t('强制平衡')}` : ''}
                    </option>
                  ))}
                </select>
                <small><Names text={f.fears.find((x) => x.item === form.fear)?.note ?? ''} /></small>
              </div>
            </div>
            <label className="toggle">
              <input id="fr-twin" type="checkbox" checked={!form.protagonistDidLadder} onChange={(e) => set({ protagonistDidLadder: !e.target.checked })} />
              <span><Names text="果实里放的是双胞胎兄弟，不是做阶梯的那位主角（阶梯的分数不计）" /></span>
            </label>
          </Panel>

          <Panel
            title={t('阶梯：晋升与处刑')}
            aside={
              <span className="auto">
                {(['传统', '平衡', '改革'] as Lean[]).map((l) => (
                  <button key={l} type="button" className={'btn btn-mini' + (wantLean === l ? ' btn-primary' : '')} onClick={() => auto(l)}>{t(`帮我配成${l}`)}</button>
                ))}
              </span>
            }
          >
            <p className="hint">{t(`每位追随者只能晋升或处刑其一，晋升与处刑各有 ${LADDER_SEATS} 个位置。预设只列出你标为「在队」的角色。带条件的选项请自己判断是否符合。`)}</p>
            <div className="ladder-tools">
              <label className="search">
                <Icon name="search" />
                <input id="ladder-search" type="search" value={q} placeholder={t('找角色')} onChange={(e) => setQ(e.target.value)} />
              </label>
              <label className="toggle">
                <input id="ladder-all" type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
                <span>{t(`显示全部 ${DATA.ladder.chars.length} 位`)}</span>
              </label>
              {form.picks.length > 0 && (
                <span className="seats" role="status">
                  {(['promote', 'execute'] as const).map((a) => {
                    const n = form.picks.filter((p) => p.action === a).length;
                    return (
                      <span key={a} className={n > LADDER_SEATS ? 'over' : ''}>
                        {t(a === 'promote' ? '晋升' : '处刑')} {n}/{LADDER_SEATS}
                      </span>
                    );
                  })}
                </span>
              )}
              {form.picks.length > 0 && <button type="button" className="btn btn-mini" onClick={() => set({ picks: [] })}>{t('清空选择')}</button>}
            </div>
            {chars.length === 0 && (
              <p className="empty" role="status">
                {t(terms.length ? '阶梯上没有名字包含这些字的角色。' : '没有可列出的角色。到「我的状态」把追随者标为在队，或勾选显示全部。')}
              </p>
            )}
            <ul className="ladder" data-names="list">
              {chars.map((c) => {
                const p = picked.get(c.name);
                const opts = p ? ladderOptions(DATA, c.name, p.action) : [];
                const o = p ? (pickOption(DATA, p, form.legit) ?? null) : null;
                const can = (a: 'promote' | 'execute') => ladderOptions(DATA, c.name, a).length > 0 && !(a === 'execute' && seated(c.name) && p?.action !== 'execute');
                if (c.unusable && !p) {
                  return (
                    <li key={c.name} className="unusable">
                      <span className="ladder-name"><CardName name={c.name} /></span>
                      <span className="ladder-note">{t('维基注明：这位角色在游戏里放不进阶梯，所以不列入计算。')}</span>
                    </li>
                  );
                }
                return (
                  <li key={c.name} className={p ? 'picked' : ''}>
                    <span className="ladder-name"><CardName name={c.name} /></span>
                    <Segmented
                      small
                      label={c.name}
                      value={p?.action ?? 'none'}
                      options={[
                        { value: 'none', label: '不动' },
                        ...(can('promote') ? [{ value: 'promote' as const, label: '晋升' }] : []),
                        ...(can('execute') ? [{ value: 'execute' as const, label: '处刑', tone: 'tone-bad' }] : []),
                      ]}
                      onChange={(a) => setPick(c.name, a)}
                    />
                    {p && opts.length > 1 && !variantIsAutomatic(DATA, c.name, p.action) && (
                      <select aria-label={t('情况')} value={p.variant} onChange={(e) => setPick(c.name, p.action, Number(e.target.value))}>
                        {opts.map((x, i) => (
                          <option key={i} value={i}>{t(x.when || `情况 ${i + 1}`)}</option>
                        ))}
                      </select>
                    )}
                    <span className="ladder-effect">
                      {o ? (
                        <>
                          {o.ending && <b className="req-flag">{t(`直接进入结局「${o.ending}」`)}</b>}
                          {o.reform > 0 && <i className="ref">{t('改革')}+{o.reform}</i>}
                          {o.tradition > 0 && <i className="trad">{t('传统')}+{o.tradition}</i>}
                          {o.reform === 0 && o.tradition === 0 && !o.ending && <i>{t('不影响倾向')}</i>}
                          {variantIsAutomatic(DATA, c.name, p!.action) && o.when && <i className="muted"><Names text={`（${o.when}）`} /></i>}
                          {o.note && <small className="ladder-note"><Names text={o.note} /></small>}
                        </>
                      ) : (
                        <i className="muted">
                          {(['promote', 'execute'] as const)
                            .map((a) => {
                              const x = pickOption(DATA, { name: c.name, action: a, variant: 0 }, form.legit);
                              if (!x) return null;
                              return `${t(a === 'promote' ? '晋升' : '处刑')} ${x.ending ? t(`→ ${x.ending}`) : delta(x, t)}`;
                            })
                            .filter(Boolean)
                            .join(' ／ ')}
                        </i>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>

        <div className="fruit-result">
          <Panel title={t('结果')} className="sticky">
            <Scale diff={result.diff} lean={result.lean} />
            <p className="lean-line">
              <span>{t('改革')} <b>{result.reform}</b></span>
              <span>{t('传统')} <b>{result.tradition}</b></span>
              <span className={'chip lean-' + result.lean}>{t(result.lean)}{result.forcedBalance ? t('（强制）') : ''}</span>
            </p>
            <div className="fruit-ending">
              {result.ending ? (
                <>
                  {ENDING_BY_NAME.get(result.ending) && <TierBadge tier={result.rule?.tier ?? ENDING_BY_NAME.get(result.ending)!.tier} />}
                  <EndingLink name={result.ending} className="fruit-ending-name" />
                </>
              ) : (
                <span className="muted">{t('这个组合在维基的结局表里没有对应的结局。')}</span>
              )}
            </div>
            {result.rule?.note && <p className="hint"><Names text={result.rule.note} /></p>}
            {result.goneFor.length > 0 && <p className="hint"><Names text={`${result.goneFor.join('、')}在阶梯被处刑，果实按已死亡计算。`} /></p>}
            {result.problems.length > 0 && (
              <ul className="problems">
                {result.problems.map((p, i) => (
                  <li key={i}><Icon name="alert" /><span><Names text={p} /></span></li>
                ))}
              </ul>
            )}
            <h3 className="sub">{t('分数明细')}</h3>
            {result.lines.length === 0 && <p className="hint">{t('还没有任何加分项。')}</p>}
            <table className="lines">
              <tbody>
                {result.lines.map((l, i) => (
                  <tr key={i}>
                    <td><Names text={l.source} /></td>
                    <td className="ref">{l.reform ? '+' + l.reform : ''}</td>
                    <td className="trad">{l.tradition ? '+' + l.tradition : ''}</td>
                  </tr>
                ))}
              </tbody>
              {result.lines.length > 0 && (
                <tfoot>
                  <tr>
                    <td>{t('合计（改革／传统）')}</td>
                    <td className="ref">{result.reform}</td>
                    <td className="trad">{result.tradition}</td>
                  </tr>
                </tfoot>
              )}
            </table>
            <p className="hint">{t('声望带来的阶梯加分依「我的状态」里的数值自动计算；差值大于 2 才算偏向一方。')}</p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
