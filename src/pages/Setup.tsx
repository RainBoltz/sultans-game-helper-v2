import { setupProgress, useDerived } from '../app/derive';
import { href, navigate } from '../app/router';
import { ensureDeck, setSettings } from '../app/store';
import { Icon, Link, Names, useT } from '../ui/common';
import { BasicsEditor, DeckEditor, PeopleEditor, ProgressEditor, ShopEditor, StatsEditor } from '../ui/editors';

const STEPS = [
  { id: 'basics', title: '难度与天数', lead: '先定下这一局的基本盘。' },
  { id: 'shop', title: '命运商店', lead: '开局前启用了哪些商品？它们决定了哪些路线根本不存在。' },
  { id: 'deck', title: '苏丹卡牌盒', lead: '还剩哪些苏丹卡没折断？黄金征服卡、最后一张卡这类条件都看这里。' },
  { id: 'people', title: '角色与数值', lead: '谁已经不在了、谁在队里，以及五项声望。可以先填大概，之后在结局页随时补。' },
  { id: 'progress', title: '主线进度', lead: '已经发生过哪些关键事件？只要勾你走到的最后一步。' },
];

export function Setup({ step }: { step: string }) {
  const t = useT();
  const d = useDerived();
  const index = Math.max(0, STEPS.findIndex((s) => s.id === step));
  const cur = STEPS[index];
  const progress = setupProgress(d.state);
  const go = (i: number) => {
    if (i >= STEPS.length) {
      setSettings({ welcomed: true });
      navigate(href('home'));
    } else navigate(href('setup', STEPS[i].id));
  };
  return (
    <div className="page setup">
      <header className="page-head">
        <p className="eyebrow">{t('快速设定')} · {index + 1} / {STEPS.length}</p>
        <h1>{t(cur.title)}</h1>
        <p className="lead"><Names text={cur.lead} /></p>
      </header>
      <nav className="wizard-nav" aria-label={t('设定步骤')}>
        {STEPS.map((s, i) => (
          <Link key={s.id} to={href('setup', s.id)} className={'wizard-step' + (i === index ? ' current' : '') + (progress[i].done ? ' done' : '')}>
            <span className="wizard-num">{progress[i].done ? <Icon name="check" /> : i + 1}</span>
            <span>{t(s.title)}</span>
          </Link>
        ))}
      </nav>
      <section className="panel wizard-body">
        {cur.id === 'basics' && <BasicsEditor />}
        {cur.id === 'shop' && <ShopEditor />}
        {cur.id === 'deck' && <DeckEditor />}
        {cur.id === 'people' && (
          <>
            <h3 className="sub">{t('声望与金币')}</h3>
            <StatsEditor />
            <h3 className="sub">{t('角色')}</h3>
            <PeopleEditor />
          </>
        )}
        {cur.id === 'progress' && <ProgressEditor />}
      </section>
      <footer className="wizard-foot">
        {index > 0 ? (
          <button type="button" className="btn btn-quiet" onClick={() => go(index - 1)}>{t('上一步')}</button>
        ) : (
          <span />
        )}
        <span className="wizard-count">{t(`目前还走得到 ${d.counts.reachable} 个胜利结局`)}</span>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            if (cur.id === 'deck') ensureDeck();
            go(index + 1);
          }}
        >
          {t(index === STEPS.length - 1 ? '完成，看结果' : '下一步')}
        </button>
      </footer>
    </div>
  );
}
