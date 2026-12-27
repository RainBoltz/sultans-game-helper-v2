import { useRef, useState } from 'react';
import { DATA } from '../app/data';
import { derive } from '../app/derive';
import { href, navigate } from '../app/router';
import { createSave, deleteSave, exportSave, importSave, notify, renameSave, resetAll, setSettings, switchSave, useApp, useStorageOk } from '../app/store';
import type { Lang } from '../app/i18n';
import { ConfirmButton, Icon, Names, Panel, Segmented, WikiLink, useT } from '../ui/common';

// where the wiki disagrees with itself, and which side this site takes
const CAVEATS = [
  '「忠诚之刃」是否排除邪恶化身：结局页与多数后日谈页要求不是邪恶化身，果实的结局表则写赛里曼在世时邪恶化身也一样是忠诚之刃。本站依结局表；稳妥起见不要成为邪恶化身。',
  '「收集者」的期限：结局页写 14 天内，结局路线页写 13 天，建议以 13 天为目标。',
  '「星剑的遗言」：结局页只写侠名＜30，各后日谈页写的是「侠名＜30 或未晋升流浪剑客」。本站依后者。',
  '热娜在阶梯被处刑的加分：阶梯页写改革＋1，热娜页写改革、传统各＋1，处刑晋升总表则留空。后两者相抵都是 0，本站按 0 计算。',
  '「多行不义」的死因：结局页写抵抗失败而死，仪式页写的是放着「诸地暴乱」不处理直到超时。本站依仪式页。',
  '「最后拥抱」：结局页要求梅姬也是密教徒，并依选项把妻子的不满写成 2 张或 3 张以上；仪式页只要求梅姬在世，写的是多于 2 张。本站的条件依结局页，张数依仪式页。',
  '女术士难度的信誉：「信誉」页写失去所有信誉就结束，「维持家业」页写没有信誉可扣的那一次才结束。稳妥起见别让信誉归零。',
  '有些仪式在维基上不只一页有记载，各页的数字偶有不同（例如「恳求女王」的时限与耗时）。百科里这类条目会列出其他页面，有出入时请两边对照。',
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
          {t(`（最后更新 ${DATA.meta.latestRevision.slice(0, 10)}，本站于 ${DATA.meta.builtAt} 建置）。维基文字的版权属于各位编者；卡牌图片取自维基，版权属于游戏开发商双头龙工作室。依照维基的说明，这些内容只供展示和帮助玩家理解，不得商用。`)}
        </p>
        <p>{t('结局的可达性是依照维基记载的条件推算的；没有填的资料一律往「还来得及」估，所以它只会少报已无缘，不会多报。')}</p>
        <p>{t('本站的内容都与维基原文核对过，但没有在游戏里逐一实测：维基没写或写错的地方，这里也会跟着错。遇到出入时请以游戏的实际表现为准。')}</p>
        <h3 className="sub">{t('维基自己说法不一的地方')}</h3>
        <ul className="tips">
          {CAVEATS.map((c, i) => (
            <li key={i}><Names text={c} /></li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
