import { useState } from 'react';
import { DATA } from '../app/data';
import { handDeadlines, useDerived } from '../app/derive';
import { update } from '../app/store';
import { SULTAN_RANKS, SULTAN_TYPES } from '../engine/logic';
import { cardDeadline, defaultDeck } from '../engine/state';
import type { SultanRank, SultanType } from '../engine/types';
import { Icon, Names, Panel, Rich, Segmented, Stepper, WikiLink, useT } from '../ui/common';
import { DeckEditor, RANK_CLASS, RANK_NAME } from '../ui/editors';

function Hand() {
  const t = useT();
  const { state } = useDerived();
  const [type, setType] = useState<SultanType>('纵欲');
  const [rank, setRank] = useState<SultanRank>('石');
  const [day, setDay] = useState<number>(state.day ?? 1);
  const hand = handDeadlines(state);
  const limit = cardDeadline(state.difficulty);
  const add = () =>
    update((s) => {
      const deck = s.deck ?? defaultDeck(s.shop);
      return { ...s, deck: { ...deck, hand: [...deck.hand, { type, rank, drawnDay: day }] }, updatedAt: Date.now() };
    }, `已记下手上的${rank}${type}卡`);
  const remove = (index: number, broke: boolean) =>
    update(
      (s) => {
        if (!s.deck) return s;
        const card = s.deck.hand[index];
        const left = broke && card ? { ...s.deck.left, [card.type]: { ...s.deck.left[card.type], [card.rank]: Math.max(0, s.deck.left[card.type][card.rank] - 1) } } : s.deck.left;
        return { ...s, deck: { left, hand: s.deck.hand.filter((_, i) => i !== index) }, updatedAt: Date.now() };
      },
      broke ? '已折断一张苏丹卡，牌盒数量减一' : '已移除手上的卡',
    );
  return (
    <Panel title={t('手上的苏丹卡')}>
      <p className="hint">{t(`记下抽到的日子，首页就会提醒还剩几天。这个难度下每张卡的期限是 ${limit} 天。`)}</p>
      {hand.length > 0 && (
        <ul className="hand hand-edit">
          {hand.map((h) => (
            <li key={h.index} className={h.left != null && h.left <= 2 ? 'urgent' : ''}>
              <span className={'pip ' + RANK_CLASS[h.rank as SultanRank]}>
                <i>{t(h.rank)}</i>
              </span>
              <span><Names text={`${RANK_NAME[h.rank as SultanRank]}${h.type}卡`} /></span>
              <b>{h.left == null ? '' : h.left < 0 ? t('期限已过') : t(`还有 ${h.left} 天`)}</b>
              <button type="button" className="btn btn-mini btn-primary" onClick={() => remove(h.index, true)}>{t('折断了')}</button>
              <button type="button" className="btn btn-mini" onClick={() => remove(h.index, false)}>{t('移除')}</button>
            </li>
          ))}
        </ul>
      )}
      <div className="hand-add">
        <Segmented<SultanType> small label="类型" value={type} options={SULTAN_TYPES.map((x) => ({ value: x, label: x }))} onChange={setType} />
        <Segmented<SultanRank> small label="品级" value={rank} options={SULTAN_RANKS.map((x) => ({ value: x, label: x }))} onChange={setRank} />
        <label className="inline-field">
          <span>{t('第几天抽到')}</span>
          <Stepper id="hand-day" value={day} min={1} max={400} onChange={setDay} />
        </label>
        <button type="button" className="btn" onClick={add}>
          <Icon name="plus" />
          {t('加入手牌')}
        </button>
      </div>
    </Panel>
  );
}

function Solutions() {
  const t = useT();
  const { state } = useDerived();
  const [type, setType] = useState<SultanType>(state.deck?.hand[0]?.type ?? '纵欲');
  const sol = DATA.sultan.solutions[type];
  const deck = state.deck ?? defaultDeck(state.shop);
  return (
    <Panel title={t('怎么折：各品级的解法')} aside={<WikiLink page={type}>{t('维基：') + t(type)}</WikiLink>}>
      <Segmented<SultanType> label="类型" value={type} options={SULTAN_TYPES.map((x) => ({ value: x, label: x + '卡' }))} onChange={setType} />
      {sol?.intro && <p className="sol-intro"><Rich text={sol.intro} /></p>}
      {SULTAN_RANKS.map((rank) => {
        const list = sol?.ranks[rank] ?? [];
        const have = deck.left[type][rank];
        return (
          <div key={rank} className={'sol-rank' + (have === 0 ? ' none' : '')}>
            <h3>
              <span className={'pip ' + RANK_CLASS[rank]}>
                <i>{t(rank)}</i>
              </span>
              <span><Names text={`${RANK_NAME[rank]}${type}卡`} /></span>
              <span className="count">{t(have === 0 ? '牌盒里已经没有' : `还有 ${have} 张`)}</span>
            </h3>
            {list.length === 0 ? (
              <p className="hint">{t('维基没有列出这个品级的专用解法，可参考更高品级目标的做法。')}</p>
            ) : (
              <ul className="sol-list">
                {list.map((x, i) => (
                  <li key={i}><Rich text={x} /></li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </Panel>
  );
}

export function DeckPage() {
  const t = useT();
  const { cards, state } = useDerived();
  const limit = cardDeadline(state.difficulty);
  return (
    <div className="page deckpage">
      <header className="page-head">
        <h1>{t('苏丹卡')}</h1>
        <p className="lead">
          {cards == null
            ? t('先建立牌盒，再把已经折断的卡减掉。')
            : t(`牌盒里还有 ${cards} 张。全部折完会进入结局「无数次」；最多还能撑约 ${cards * limit} 天。`)}
        </p>
      </header>
      <Panel title={t('牌盒')}>
        <DeckEditor />
      </Panel>
      <Hand />
      <Solutions />
    </div>
  );
}
