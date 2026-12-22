import { useDerived } from '../app/derive';
import { href } from '../app/router';
import { Link, Panel, useT } from '../ui/common';
import { BasicsEditor, DeckStrip, ItemsEditor, PeopleEditor, ProgressEditor, ShopEditor, StatsEditor } from '../ui/editors';

const SECTIONS = [
  ['st-basics', '基本'],
  ['st-stats', '数值'],
  ['st-shop', '命运商店'],
  ['st-deck', '牌盒'],
  ['st-people', '角色'],
  ['st-items', '物品与情况'],
  ['st-progress', '主线进度'],
] as const;

export function StatePage() {
  const t = useT();
  const d = useDerived();
  return (
    <div className="page state">
      <header className="page-head">
        <h1>{t('我的状态')}</h1>
        <p className="lead">
          {t(`这一局的所有资料都在这里，随时可以改。目前还走得到 ${d.counts.reachable} 个胜利结局。`)}
        </p>
      </header>
      <nav className="group-jump" aria-label={t('段落')}>
        {SECTIONS.map(([id, label]) => (
          <a
            key={id}
            href={'#' + id}
            onClick={(e) => {
              e.preventDefault();
              document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          >
            {t(label)}
          </a>
        ))}
      </nav>
      <Panel id="st-basics" title={t('基本')}>
        <BasicsEditor />
      </Panel>
      <Panel id="st-stats" title={t('声望与金币')}>
        <StatsEditor />
      </Panel>
      <Panel id="st-shop" title={t('命运商店')}>
        <ShopEditor />
      </Panel>
      <Panel id="st-deck" title={t('苏丹卡牌盒')} aside={<Link to={href('deck')} className="inlink">{t('调整牌盒与查解法')}</Link>}>
        <DeckStrip />
        <p className="hint">{d.cards == null ? t('还没设定，先当作完整牌盒。') : t(`还有 ${d.cards} 张没折断。`)}</p>
      </Panel>
      <Panel id="st-people" title={t('角色')}>
        <PeopleEditor />
      </Panel>
      <Panel id="st-items" title={t('物品与情况')}>
        <ItemsEditor />
      </Panel>
      <Panel id="st-progress" title={t('主线进度')}>
        <ProgressEditor />
      </Panel>
    </div>
  );
}
