import { cardOf } from '../app/cards';
import { DATA, MS_BY_ROUTE } from '../app/data';
import { useDerived } from '../app/derive';
import { ensureDeck, setShopItem, update, useGame } from '../app/store';
import { DIFFICULTY_NAME } from '../engine/describe';
import { SULTAN_RANKS, SULTAN_TYPES } from '../engine/logic';
import { cardDeadline, defaultDeck, patch, setCardCount, setFact, setItem, setStat, STAT_NAMES, toggleCharTag } from '../engine/state';
import type { Difficulty, SultanRank, SultanType } from '../engine/types';
import { CharStatusControl, OpeningControl, tickMilestone } from './CondView';
import { CardName, CardPeek, Check, Fold, Names, Rich, Segmented, Stepper, useT } from './common';
import { STEP_LABEL } from './StepList';

export function BasicsEditor() {
  const t = useT();
  const s = useGame();
  return (
    <div className="form-grid">
      <div className="field">
        <span className="field-label">{t('难度')}</span>
        <Segmented<Difficulty>
          label="难度"
          value={s.difficulty}
          options={(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => ({ value: d, label: DIFFICULTY_NAME[d] }))}
          onChange={(d) => update((x) => patch(x, { difficulty: d }))}
        />
        <small>{t(`每张苏丹卡的期限：${cardDeadline(s.difficulty)} 天。`)}</small>
      </div>
      <div className="field">
        <span className="field-label">{t('开场的初始追随者')}</span>
        <OpeningControl small={false} />
        <small><Names text="保守得到铁头、快脚、小圆三名奴隶，激进得到贵族法拉杰；两组人不会出现在同一局。" /></small>
      </div>
      <div className="field">
        <label className="field-label" htmlFor="f-day">{t('现在是第几天')}</label>
        <Stepper id="f-day" value={s.day ?? 1} unset={s.day == null} min={1} max={400} onChange={(v) => update((x) => patch(x, { day: v }))} />
        <small>{s.day == null ? t('还没填：与天数有关的结局先当作来得及。') : t('画面左上角的回合数。')}</small>
      </div>
    </div>
  );
}

const STAT_HINT: Record<string, string> = {
  权势: '晋升、上朝、果实矩阵',
  善名: '革命线的几个结局',
  恶名: '≥10 刺杀、≥20 背叛与邪恶化身',
  侠名: '剑客线、屠龙线',
  灵视: '初梦、邪恶化身',
  金币: '不影响结局判定',
};

export function StatsEditor() {
  const t = useT();
  const s = useGame();
  return (
    <div className="stat-grid">
      {STAT_NAMES.map((n) => (
        <div className="field" key={n}>
          <label className="field-label" htmlFor={'f-stat-' + n}>{t(n)}</label>
          <Stepper id={'f-stat-' + n} value={s.stats[n]} onChange={(v) => update((x) => setStat(x, n, v))} />
          <small>{t(STAT_HINT[n])}</small>
        </div>
      ))}
    </div>
  );
}

export function ShopEditor() {
  const t = useT();
  const s = useGame();
  const items = DATA.shop.filter((i) => i.relevant);
  return (
    <div>
      <p className="hint">{t(`只列出会改变可达结局的 ${items.length} 项；其余增益类商品不用填。`)}</p>
      <ul className="shop-list">
        {items.map((i) => (
          <li key={i.name} className={s.shop[i.name] ? 'on' : ''}>
            <span className="item-line">
              <Check checked={!!s.shop[i.name]} onChange={(v) => setShopItem(i.name, v ? true : s.shopConfirmed ? false : null)}>
                <b><Names text={i.name} title /></b>
                {i.price != null && <span className="price">{i.price}</span>}
              </Check>
              {cardOf(i.name) && <CardPeek name={i.name} />}
            </span>
            <span className="shop-why"><Names text={i.why} /></span>
          </li>
        ))}
      </ul>
      <div className="confirm-line">
        <Check checked={s.shopConfirmed} onChange={(v) => update((x) => patch(x, { shopConfirmed: v }))}>
          {t('以上就是我这一局启用的全部（没勾的就是没买）')}
        </Check>
        <small>{t(s.shopConfirmed ? '没勾选的商品会被当作本局没有，相关结局会显示为已无缘。' : '还没确认：没勾选的商品暂时当作「可能有」。')}</small>
      </div>
    </div>
  );
}

export const RANK_CLASS: Record<SultanRank, string> = { 金: 'gold', 银: 'silver', 铜: 'bronze', 石: 'stone' };
export const RANK_NAME: Record<SultanRank, string> = { 金: '黄金', 银: '白银', 铜: '青铜', 石: '岩石' };

/** The card box as the game shows it: four suits by four ranks. */
export function DeckStrip({ compact }: { compact?: boolean }) {
  const t = useT();
  const s = useGame();
  const deck = s.deck ?? defaultDeck(s.shop);
  return (
    <div className={'deck' + (compact ? ' deck-compact' : '') + (s.deck ? '' : ' deck-assumed')} role="img" aria-label={t('苏丹卡牌盒')}>
      {SULTAN_TYPES.map((type) => (
        <div className="deck-row" key={type}>
          <span className={'deck-type type-' + type} data-card={type} title="">{t(type)}</span>
          {SULTAN_RANKS.map((rank) => {
            const n = deck.left[type][rank];
            return (
              <span key={rank} className={'pip ' + RANK_CLASS[rank] + (n === 0 ? ' gone' : '')} title={t(`${RANK_NAME[rank]}${type}卡`) + ' × ' + n}>
                <i>{t(rank)}</i>
                <b>{n}</b>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function DeckEditor() {
  const t = useT();
  const s = useGame();
  const { cards } = useDerived();
  if (!s.deck) {
    return (
      <div className="deck-start">
        <p>{t('还没有牌盒资料。新的一局是每种类型 1 金 2 银 2 铜 2 石，共 28 张；命运商店的「苏丹卡+」会各加一张。')}</p>
        <button type="button" className="btn btn-primary" onClick={ensureDeck}>{t('从完整牌盒开始，再减掉已折断的')}</button>
      </div>
    );
  }
  const deck = s.deck;
  const set = (type: SultanType, rank: SultanRank, n: number) => update((x) => setCardCount(x, type, rank, n));
  return (
    <div>
      <table className="deck-table">
        <thead>
          <tr>
            <th />
            {SULTAN_RANKS.map((r) => (
              <th key={r} className={'rank-head ' + RANK_CLASS[r]}>{t(RANK_NAME[r])}</th>
            ))}
            <th>{t('小计')}</th>
          </tr>
        </thead>
        <tbody>
          {SULTAN_TYPES.map((type) => (
            <tr key={type}>
              <th className={'deck-type type-' + type}><CardName name={type} /></th>
              {SULTAN_RANKS.map((rank) => (
                <td key={rank}>
                  <Stepper value={deck.left[type][rank]} max={9} label={t(`${RANK_NAME[rank]}${type}卡`)} onChange={(v) => set(type, rank, v)} />
                </td>
              ))}
              <td className="num">{SULTAN_RANKS.reduce((a, r) => a + deck.left[type][r], 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">
        {t(`还没折断的苏丹卡共 ${cards ?? 0} 张（含手上的）。每折断一张，就把对应的数字减一。`)}
      </p>
    </div>
  );
}

const PEOPLE = [...DATA.chars].sort((a, b) => Number(b.name === '主角') - Number(a.name === '主角'));

export function PeopleEditor() {
  const t = useT();
  const s = useGame();
  return (
    <div>
      <p className="hint">{t('只列出会影响结局判定的角色。没有特别标记的角色一律当作还活着、之后还能入队。')}</p>
      <ul className="people" data-names="list">
        {PEOPLE.map((c) => {
          const cur = s.chars[c.name];
          const dead = cur?.status === 'dead';
          return (
            <li key={c.name} className={dead ? 'dead' : cur?.status === 'follower' ? 'in' : ''}>
              <span className="person-name"><CardName name={c.name} /></span>
              <CharStatusControl name={c.name} />
              <span className="person-tags">
                {c.tags.map((tag) => (
                  <Check key={tag} checked={!!cur?.tags.includes(tag)} disabled={dead} onChange={(v) => update((x) => toggleCharTag(x, c.name, tag, v))}>
                    {t(tag)}
                  </Check>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const ITEM_HINT: Record<string, string> = {
  '正神的面容（3 级以上）': '纯净之神或毁灭之神',
  '密神的面容（3 级以上）': '创造之神或腐化之神',
  金血之证: '哀叹之剑、白霜之剑或灰烬之剑',
  苏丹的尸体: '打倒苏丹后选择处死',
  百科全书目录: '百科全书全收集',
};

export function ItemsEditor() {
  const t = useT();
  const s = useGame();
  const { ev } = useDerived();
  return (
    <div>
      <ul className="item-list" data-names="list">
        {DATA.items.map((i) => (
          <li key={i.name}>
            <span className="item-line">
              <Check checked={!!s.items[i.name]} onChange={(v) => update((x) => setItem(x, i.name, v))}>
                <span><CardName name={i.name} /></span>
              </Check>
              <CardPeek name={i.name} />
            </span>
            {ITEM_HINT[i.name] && <small><Names text={ITEM_HINT[i.name]} /></small>}
          </li>
        ))}
      </ul>
      <h3 className="sub">{t('其他情况')}</h3>
      <ul className="item-list">
        {Object.values(DATA.facts).map((f) => (
          <li key={f.id}>
            <Check checked={ev.fact(f.id) === 'yes'} onChange={(v) => update((x) => setFact(x, f.id, v))}>
              <span><Names text={f.label} /></span>
            </Check>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Every route's steps as a checklist: ticking a later step also ticks what must have come before it. */
export function ProgressEditor({ only }: { only?: string }) {
  const t = useT();
  const { ev, state } = useDerived();
  const routes = DATA.routes.filter((r) => (only ? r.id === only : (MS_BY_ROUTE.get(r.id) ?? []).length > 0));
  return (
    <div className="progress-editor">
      {!only && <p className="hint">{t('勾选已经完成的步骤。勾后面的步骤时，必然已经发生的前置会一并勾上。')}</p>}
      {routes.map((r) => {
        const list = MS_BY_ROUTE.get(r.id) ?? [];
        const done = list.filter((m) => state.ms[m.id]).length;
        const body = (
          <ul className="ms-list">
            {list.map((m) => {
              const isDone = !!state.ms[m.id];
              const st = isDone ? 'done' : ev.milestone(m.id) === 'never' ? 'lost' : ev.available(m.id) ? 'available' : 'waiting';
              return (
                <li key={m.id} className={'ms ms-' + st}>
                  <Check checked={isDone} disabled={st === 'lost'} onChange={(v) => tickMilestone(m.id, v)}>
                    <span className="ms-title"><Names text={m.title} title /></span>
                    {m.optional && <span className="chip">{t('可选')}</span>}
                  </Check>
                  <span className={'step-state state-' + st}>{t(STEP_LABEL[st])}</span>
                </li>
              );
            })}
          </ul>
        );
        if (only) return <div key={r.id}>{body}</div>;
        return (
          <Fold key={r.id} open={done > 0} summary={<><b>{t(r.title)}</b><span className="count">{done} / {list.length}</span></>}>
            {body}
          </Fold>
        );
      })}
    </div>
  );
}

export function HazardText({ text }: { text: string }) {
  return <Rich text={text} />;
}
