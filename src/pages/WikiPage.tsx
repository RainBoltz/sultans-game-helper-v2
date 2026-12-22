import { useMemo, useState } from 'react';
import { DATA, useEncyclopedia, type Encyclopedia, type GameCard, type Rite } from '../app/data';
import { toCN } from '../app/i18n';
import { href } from '../app/router';
import { Icon, Link, Panel, Segmented, WikiLink, useT } from '../ui/common';
import { RiteBody, riteSlug } from '../ui/RiteCard';

type Kind = 'all' | 'rite' | 'event' | 'card';
const memory: { q: string; kind: Kind } = { q: '', kind: 'all' };
const SAMPLES = ['于黎明前', '心灵之战', '受孕', '龙眼', '逃离', '苏丹的猜忌'];

function score(title: string, page: string, needle: string): number {
  if (title === needle) return 0;
  if (title.startsWith(needle)) return 1;
  if (title.includes(needle)) return 2;
  if (page.includes(needle)) return 3;
  return 9;
}

function findRite(enc: Encyclopedia, slug: string): { rite: Rite; index: number } | null {
  if (!slug) return null;
  if (slug.startsWith('x')) {
    const index = Number(slug.slice(1));
    const rite = enc.rites[index];
    return rite ? { rite, index } : null;
  }
  const rite = enc.byKey.get(slug);
  return rite ? { rite, index: enc.rites.indexOf(rite) } : null;
}

function Neighbours({ enc, keys, label }: { enc: Encyclopedia; keys?: string[]; label: string }) {
  const t = useT();
  const list = (keys ?? []).map((k) => enc.byKey.get(k)).filter((r): r is Rite => !!r);
  if (!list.length) return null;
  return (
    <p className="neighbours">
      <em>{t(label)}</em>
      {list.map((r) => (
        <Link key={r.key} to={href('wiki', riteSlug(r, enc.rites.indexOf(r)))} className="chip chip-link">{t(r.title)}</Link>
      ))}
    </p>
  );
}

const RARE = ['', '岩石', '青铜', '白银', '黄金'];

function CardRow({ c }: { c: GameCard }) {
  const t = useT();
  const tags = Object.entries(c.tags ?? {});
  return (
    <li className="wiki-card">
      <span className="kind kind-card">{t(c.type === 'char' ? '角色' : c.type === 'sudan' ? '苏丹卡' : '物品')}</span>
      <WikiLink page={c.name}>{t(c.name)}</WikiLink>
      {c.rare ? <span className="muted">{t(RARE[c.rare] ?? '')}</span> : null}
      <span className="wiki-tags">
        {tags.slice(0, 10).map(([k, v]) => (
          <span key={k} className="chip">
            {t(k)}
            {v > 1 ? ' ' + v : ''}
          </span>
        ))}
      </span>
    </li>
  );
}

export function WikiPage({ slug }: { slug: string }) {
  const t = useT();
  const [enc, retry] = useEncyclopedia(true);
  const [q, setQ] = useState(memory.q);
  const [kind, setKind] = useState<Kind>(memory.kind);
  Object.assign(memory, { q, kind });
  const needle = toCN(q.trim());
  const found = useMemo(() => {
    if (enc.status !== 'ready' || !needle) return { rites: [] as { rite: Rite; index: number }[], cards: [] as GameCard[], more: 0 };
    const rites = enc.value.rites
      .map((rite, index) => ({ rite, index, s: score(rite.title, rite.page, needle) }))
      .filter((x) => x.s < 9 && (kind === 'all' || kind === x.rite.kind))
      .sort((a, b) => a.s - b.s || a.rite.title.length - b.rite.title.length);
    const cards = kind === 'all' || kind === 'card' ? enc.value.cards.filter((c) => c.name.includes(needle)).sort((a, b) => a.name.length - b.name.length) : [];
    return { rites: kind === 'card' ? [] : rites.slice(0, 60), cards: cards.slice(0, 30), more: Math.max(0, rites.length - 60) + Math.max(0, cards.length - 30) };
  }, [enc, needle, kind]);
  const selected = enc.status === 'ready' ? findRite(enc.value, slug) : null;

  return (
    <div className="page wiki">
      <header className="page-head">
        <h1>{t('百科')}</h1>
        <p className="lead">
          {t(`从维基解析出的 ${DATA.meta.counts.rites} 个仪式、${DATA.meta.counts.events} 个事件与 ${DATA.meta.counts.cards} 张卡牌。只保留机制资料，剧情文字请到维基阅读。`)}
        </p>
      </header>
      <div className="filters">
        <label className="search">
          <Icon name="search" />
          <input id="wiki-search" type="search" value={q} placeholder={t('搜寻仪式、事件或卡牌名称')} onChange={(e) => setQ(e.target.value)} />
        </label>
        <Segmented<Kind>
          label="种类"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'all', label: '全部' },
            { value: 'rite', label: '仪式' },
            { value: 'event', label: '事件' },
            { value: 'card', label: '卡牌' },
          ]}
        />
      </div>
      {enc.status === 'loading' && <p className="hint">{t('载入百科资料中…')}</p>}
      {enc.status === 'error' && (
        <div className="banner banner-bad">
          <Icon name="alert" />
          <div>
            <b>{t('百科资料载入失败')}</b>
            <p>{enc.message}</p>
          </div>
          <button type="button" className="btn btn-mini" onClick={retry}>{t('重试')}</button>
        </div>
      )}
      {selected && enc.status === 'ready' && (
        <Panel
          className="wiki-selected"
          title={
            <>
              <span className={'kind kind-' + selected.rite.kind}>{t(selected.rite.kind === 'rite' ? '仪式' : '事件')}</span>
              {t(selected.rite.title)}
            </>
          }
          aside={<WikiLink page={selected.rite.page + '#' + selected.rite.title}>{t('维基：') + t(selected.rite.page)}</WikiLink>}
        >
          <Neighbours enc={enc.value} keys={selected.rite.prev} label="从这里来" />
          <RiteBody rite={selected.rite} />
          <Neighbours enc={enc.value} keys={selected.rite.next} label="接下来" />
        </Panel>
      )}
      {enc.status === 'ready' && !needle && !selected && (
        <p className="samples">
          {t('试试：')}
          {SAMPLES.map((s) => (
            <button key={s} type="button" className="chip chip-link" onClick={() => setQ(t(s))}>{t(s)}</button>
          ))}
        </p>
      )}
      {needle && enc.status === 'ready' && (
        <>
          {found.rites.length + found.cards.length === 0 && <p className="empty">{t('找不到符合的条目。')}</p>}
          {found.rites.length > 0 && (
            <ul className="wiki-results">
              {found.rites.map(({ rite, index }) => (
                <li key={rite.key}>
                  <Link to={href('wiki', riteSlug(rite, index))} className="wiki-result">
                    <span className={'kind kind-' + rite.kind}>{t(rite.kind === 'rite' ? '仪式' : '事件')}</span>
                    <b>{t(rite.title)}</b>
                    <span className="muted">{t(rite.page)}</span>
                    {rite.ends && rite.ends.length > 0 && <span className="chip">{t(`结局 ${rite.ends.length}`)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {found.cards.length > 0 && (
            <ul className="wiki-cards">
              {found.cards.map((c) => (
                <CardRow key={c.id} c={c} />
              ))}
            </ul>
          )}
          {found.more > 0 && <p className="hint">{t(`还有 ${found.more} 笔没有列出，请把关键字打得更完整。`)}</p>}
        </>
      )}
    </div>
  );
}
