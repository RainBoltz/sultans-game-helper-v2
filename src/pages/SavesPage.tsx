import { useRef, useState } from 'react';
import { DATA } from '../app/data';
import { derive } from '../app/derive';
import { href, navigate } from '../app/router';
import { createSave, deleteSave, exportSave, importSave, notify, renameSave, resetAll, setSettings, switchSave, useApp, useStorageOk } from '../app/store';
import type { Lang } from '../app/i18n';
import { ConfirmButton, Icon, Panel, Segmented, WikiLink, useT } from '../ui/common';

const CAVEATS = [
  '「忠诚之刃」是否排除邪恶化身：结局页与果实结局表的写法不一致，本站依结局表处理。',
  '「收集者」的期限：结局页写 14 天内，结局路线页写 13 天，建议以 13 天为目标。',
  '以火龙头颅为正当性、阿卜德任宰相时的结局差异，维基没有记载。',
  '誓言之证改革线：侠名≥30 但没有晋升希尔希纳时的结果未见记载，本站按「星剑的遗言」处理。',
  '繁体字是由简体资料机械转换而来，用词可能与游戏官方繁中版不同。',
];

export function SavesPage() {
  const t = useT();
  const app = useApp();
  const storageOk = useStorageOk();
  const [exported, setExported] = useState<{ id: string; text: string } | null>(null);
  const [importText, setImportText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const got = Object.keys(app.collected).length;

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('已复制到剪贴簿');
    } catch {
      notify('无法自动复制，请手动全选文字后复制');
    }
  };
  const doImport = (text: string) => {
    const err = importSave(text);
    setError(err);
    if (!err) {
      setImportText('');
      notify('已汇入并切换到这份存档');
    }
  };

  return (
    <div className="page saves">
      <header className="page-head">
        <h1>{t('存档与设定')}</h1>
        <p className="lead">{t('资料只存在这台装置的浏览器里，不会上传。要换装置就用汇出与汇入。')}</p>
      </header>
      {!storageOk && (
        <div className="banner banner-warn">
          <Icon name="alert" />
          <div>
            <b>{t('这个浏览器不允许储存')}</b>
            <p>{t('关掉页面后资料会消失。离开前请先汇出存档。')}</p>
          </div>
        </div>
      )}

      <Panel
        title={t('存档')}
        aside={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              createSave(`第 ${app.order.length + 1} 局`);
              navigate(href('setup'));
            }}
          >
            <Icon name="plus" />
            {t('开新的一局')}
          </button>
        }
      >
        <ul className="save-list">
          {app.order.map((id) => {
            const s = app.saves[id];
            const d = derive(s);
            const active = id === app.active;
            return (
              <li key={id} className={active ? 'active' : ''}>
                <div className="save-main">
                  <input id={'save-name-' + id} aria-label={t('存档名称')} value={s.name} onChange={(e) => renameSave(id, e.target.value)} />
                  <span className="muted">
                    {s.day == null ? t('天数未填') : t(`第 ${s.day} 天`)} · {d.cards == null ? t('牌盒未设定') : t(`剩 ${d.cards} 张卡`)} · {t(`可达 ${d.counts.reachable} 个胜利结局`)}
                  </span>
                </div>
                <div className="save-actions">
                  {active ? <span className="chip chip-on">{t('使用中')}</span> : <button type="button" className="btn btn-mini" onClick={() => switchSave(id)}>{t('切换')}</button>}
                  <button type="button" className="btn btn-mini" onClick={() => createSave(s.name + t('（副本）'), s)}>{t('复制')}</button>
                  <button type="button" className="btn btn-mini" onClick={() => setExported({ id, text: exportSave(id) })}>{t('汇出')}</button>
                  <ConfirmButton label="删除" confirm="确定删除这份存档？" className="btn btn-mini" onConfirm={() => deleteSave(id)} />
                </div>
              </li>
            );
          })}
        </ul>
        {exported && app.saves[exported.id] && (
          <div className="export">
            <label htmlFor="export-text">{t(`「${app.saves[exported.id].name}」的汇出内容`)}</label>
            <textarea id="export-text" readOnly value={exported.text} rows={6} onFocus={(e) => e.target.select()} />
            <div className="row">
              <button type="button" className="btn" onClick={() => copy(exported.text)}>{t('复制')}</button>
              <a className="btn" download={`sultan-save-${exported.id}.json`} href={'data:application/json;charset=utf-8,' + encodeURIComponent(exported.text)}>{t('下载 JSON')}</a>
              <button type="button" className="btn btn-quiet" onClick={() => setExported(null)}>{t('关闭')}</button>
            </div>
          </div>
        )}
      </Panel>

      <Panel title={t('汇入')}>
        <label htmlFor="import-text" className="hint">{t('贴上汇出的内容，或选择 JSON 档。汇入会新增一份存档，不会覆盖现有的。')}</label>
        <textarea id="import-text" rows={4} value={importText} placeholder="{ ... }" onChange={(e) => setImportText(e.target.value)} />
        {error && <p className="error">{t(error)}</p>}
        <div className="row">
          <button type="button" className="btn" disabled={!importText.trim()} onClick={() => doImport(importText)}>{t('汇入')}</button>
          <input
            ref={fileRef}
            id="import-file"
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) doImport(await file.text());
              e.target.value = '';
            }}
          />
          <button type="button" className="btn btn-quiet" onClick={() => fileRef.current?.click()}>{t('选择档案')}</button>
        </div>
      </Panel>

      <Panel title={t('显示')}>
        <div className="form-grid">
          <div className="field">
            <span className="field-label">{t('文字')}</span>
            <Segmented<Lang> label="文字" value={app.settings.lang} options={[{ value: 'tw', label: '繁體' }, { value: 'cn', label: '简体' }]} onChange={(lang) => setSettings({ lang })} />
          </div>
          <div className="field">
            <span className="field-label">{t('外观')}</span>
            <Segmented
              label="外观"
              value={app.settings.theme}
              options={[
                { value: 'auto', label: '跟随系统' },
                { value: 'dark', label: '深色' },
                { value: 'light', label: '浅色' },
              ]}
              onChange={(theme) => setSettings({ theme })}
            />
          </div>
        </div>
      </Panel>

      <Panel title={t('结局收集')}>
        <p>{t(`已标记收集 ${got}／${DATA.endings.length} 个结局。收集纪录跨存档共用。`)}</p>
        <ConfirmButton label="清除全部资料" confirm="会删除所有存档与收集纪录，确定吗？" className="btn" onConfirm={resetAll} />
      </Panel>

      <Panel title={t('关于这个网站')}>
        <p>
          {t('非官方的玩家工具。资料整理自')}
          <WikiLink page="首页">{t('苏丹的游戏 BWIKI')}</WikiLink>
          {t(`（最后更新 ${DATA.meta.latestRevision.slice(0, 10)}，本站于 ${DATA.meta.builtAt} 建置），内容版权属于维基编者与游戏开发商。`)}
        </p>
        <p>{t('结局的可达性是依照维基记载的条件推算的；没有填的资料一律往「还来得及」估，所以它只会少报已无缘，不会多报。')}</p>
        <h3 className="sub">{t('已知的资料出入')}</h3>
        <ul className="tips">
          {CAVEATS.map((c, i) => (
            <li key={i}>{t(c)}</li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
