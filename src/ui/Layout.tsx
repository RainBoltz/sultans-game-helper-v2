import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DATA } from '../app/data';
import { isVictory, useDerived, type Derived } from '../app/derive';
import { href, type Route } from '../app/router';
import { dismissToast, setSettings, undo, useApp, useSettings, useStorageOk, useToast } from '../app/store';
import { CardPreview } from './CardPreview';
import { EndingLink, Icon, Link, WikiLink, useT } from './common';

const NAV = [
  { name: 'home', label: '现况', icon: 'home', match: ['home', 'setup'] },
  { name: 'endings', label: '结局', icon: 'flag', match: ['endings', 'ending'] },
  { name: 'routes', label: '路线', icon: 'map', match: ['routes', 'route'] },
  { name: 'state', label: '我的状态', icon: 'user', match: ['state'] },
  { name: 'deck', label: '苏丹卡', icon: 'deck', match: ['deck'] },
  { name: 'fruit', label: '阶梯与果实', icon: 'scale', match: ['fruit'] },
  { name: 'wiki', label: '百科', icon: 'book', match: ['wiki'] },
  { name: 'saves', label: '存档与设定', icon: 'save', match: ['saves'] },
];
const PRIMARY = 4; // items shown in the phone tab bar; the rest sit behind "更多"

function LangToggle() {
  const { lang } = useSettings();
  return (
    <button type="button" className="lang" onClick={() => setSettings({ lang: lang === 'tw' ? 'cn' : 'tw' })} title="繁體 / 简体" aria-label="繁體 / 简体">
      <span className={lang === 'tw' ? 'on' : ''}>繁</span>
      <span className={lang === 'cn' ? 'on' : ''}>简</span>
    </button>
  );
}

interface Impact {
  lost: string[];
  back: string[];
}

/** What the last change did to the reachable victory endings of the current run. */
function useImpact(d: Derived, saveId: string): [Impact | null, () => void] {
  const prev = useRef<{ save: string; blocked: Set<string> } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [impact, setImpact] = useState<Impact | null>(null);
  useEffect(() => {
    const blocked = new Set(d.results.filter((r) => isVictory(r.ending) && r.status === 'blocked').map((r) => r.ending.name));
    const p = prev.current;
    prev.current = { save: saveId, blocked };
    if (!p || p.save !== saveId) {
      setImpact(null);
      return;
    }
    const lost = [...blocked].filter((n) => !p.blocked.has(n));
    const back = [...p.blocked].filter((n) => !blocked.has(n));
    if (!lost.length && !back.length) return;
    setImpact({ lost, back });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setImpact(null), 10000);
  }, [d, saveId]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [impact, () => setImpact(null)];
}

function ImpactLine({ names, tone, text }: { names: string[]; tone: 'lost' | 'back'; text: string }) {
  const t = useT();
  if (!names.length) return null;
  return (
    <p className={'impact-' + tone}>
      <Icon name={tone === 'lost' ? 'x' : 'check'} />
      <span>
        {t(text)}
        {names.slice(0, 4).map((n, i) => (
          <span key={n}>
            {i > 0 && '、'}
            <EndingLink name={n} />
          </span>
        ))}
        {names.length > 4 && t(' 等')}
      </span>
    </p>
  );
}

export function Layout({ route, children }: { route: Route; children: ReactNode }) {
  const t = useT();
  const d = useDerived();
  const settings = useSettings();
  const toast = useToast();
  const storageOk = useStorageOk();
  const [more, setMore] = useState(false);
  const [impact, dismissImpact] = useImpact(d, useApp().active);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
    root.lang = settings.lang === 'tw' ? 'zh-Hant' : 'zh-Hans';
    document.title = t('苏丹的游戏 结局导航');
  }, [settings.theme, settings.lang, t]);
  useEffect(() => setMore(false), [route.name, route.arg]);

  const active = (item: (typeof NAV)[number]) => item.match.includes(route.name);
  const s = d.state;
  return (
    <div className="shell">
      <aside className="rail">
        <Link to={href('home')} className="brand">
          <span className="brand-mark" aria-hidden="true">
            <i className="gold" />
            <i className="silver" />
            <i className="bronze" />
            <i className="stone" />
          </span>
          <span className="brand-text">
            <b>{t('结局导航')}</b>
            <small>{t('苏丹的游戏')}</small>
          </span>
        </Link>
        <nav className="rail-nav" aria-label={t('主选单')}>
          {NAV.map((n) => (
            <Link key={n.name} to={href(n.name)} className={'rail-link' + (active(n) ? ' on' : '')}>
              <Icon name={n.icon} />
              <span>{t(n.label)}</span>
              {n.name === 'endings' && <b className="rail-count">{d.counts.reachable}</b>}
            </Link>
          ))}
        </nav>
        <div className="rail-foot">
          <Link to={href('saves')} className="save-chip" title={t('切换或管理存档')}>
            <b>{t(s.name)}</b>
            <span>{s.day == null ? t('天数未填') : t(`第 ${s.day} 天`)}{d.cards != null && ` · ${d.cards} ${t('张卡')}`}</span>
          </Link>
          <LangToggle />
        </div>
      </aside>

      <header className="topbar">
        <Link to={href('home')} className="brand">
          <span className="brand-mark" aria-hidden="true">
            <i className="gold" />
            <i className="silver" />
            <i className="bronze" />
            <i className="stone" />
          </span>
          <span className="brand-text">
            <b>{t('结局导航')}</b>
          </span>
        </Link>
        <Link to={href('saves')} className="save-chip">
          <b>{t(s.name)}</b>
          <span>{s.day == null ? t('天数未填') : t(`第 ${s.day} 天`)}</span>
        </Link>
        <LangToggle />
      </header>

      <main className="main" id="main">
        {!storageOk && route.name !== 'saves' && (
          <p className="storage-warn">
            <Icon name="alert" />
            {t('这个浏览器不允许储存，关掉页面后资料会消失。')}
            <Link to={href('saves')} className="inlink">{t('去汇出存档')}</Link>
          </p>
        )}
        {children}
        <footer className="site-foot">
          <p>
            {t('非官方玩家工具，资料整理自')}
            <WikiLink page="首页">{t('苏丹的游戏 BWIKI')}</WikiLink>
            {t(`（${DATA.meta.latestRevision.slice(0, 10)} 版）。可达性为依维基条件的推算，请以游戏实际表现为准。`)}
          </p>
        </footer>
      </main>

      <nav className="tabbar" aria-label={t('主选单')}>
        {NAV.slice(0, PRIMARY).map((n) => (
          <Link key={n.name} to={href(n.name)} className={'tab' + (active(n) ? ' on' : '')}>
            <Icon name={n.icon} />
            <span>{t(n.label === '我的状态' ? '状态' : n.label)}</span>
          </Link>
        ))}
        <button type="button" className={'tab' + (NAV.slice(PRIMARY).some(active) || more ? ' on' : '')} aria-expanded={more} onClick={() => setMore(!more)}>
          <Icon name="list" />
          <span>{t('更多')}</span>
        </button>
      </nav>
      {more && (
        <div className="sheet" role="dialog" aria-label={t('更多')}>
          <button type="button" className="sheet-shade" aria-label={t('关闭')} onClick={() => setMore(false)} />
          <div className="sheet-body">
            {NAV.slice(PRIMARY).map((n) => (
              <Link key={n.name} to={href(n.name)} className={'rail-link' + (active(n) ? ' on' : '')}>
                <Icon name={n.icon} />
                <span>{t(n.label)}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="toasts">
        {impact && (
          <div className="impact" role="status">
            <div>
              <ImpactLine names={impact.lost} tone="lost" text={impact.lost.length > 1 ? `这个改动让 ${impact.lost.length} 个胜利结局无缘：` : '这个改动让一个胜利结局无缘：'} />
              <ImpactLine names={impact.back} tone="back" text="重新走得到：" />
            </div>
            <button type="button" className="icon-btn" aria-label={t('关闭')} onClick={dismissImpact}>
              <Icon name="x" />
            </button>
          </div>
        )}
        {toast && (
          <div className="toast" role="status" key={toast.id}>
            <span>{t(toast.text)}</span>
            {toast.undo && (
              <button type="button" className="btn btn-mini" onClick={undo}>
                <Icon name="undo" />
                {t('复原')}
              </button>
            )}
            <button type="button" className="icon-btn" aria-label={t('关闭')} onClick={dismissToast}>
              <Icon name="x" />
            </button>
          </div>
        )}
      </div>
      <CardPreview page={`${route.name}-${route.arg}`} />
    </div>
  );
}
