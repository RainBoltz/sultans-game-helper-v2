import { useMemo, useState } from 'react';
import { cardOfEntry } from '../app/cards';
import { DATA, useEncyclopedia, wikiUrl, type Encyclopedia, type GameCard, type Rite } from '../app/data';
import { href } from '../app/router';
import { queryTerms, riteSnippet, searchCards, searchRites, type RiteHit, type Term } from '../app/search';
import { Icon, Link, Panel, Segmented, WikiLink, useT } from '../ui/common';
import { RiteBody, riteSlug } from '../ui/RiteCard';

type Kind = 'all' | 'rite' | 'event' | 'card';
const memory: { q: string; kind: Kind } = { q: '', kind: 'all' };
const SAMPLES = ['于黎明前', '心灵之战', '受孕', '龙眼', '逃离', '苏丹的猜忌'];

const MAX_RITES = 60;
const MAX_CARDS = 30;

/** A result whose words were found in the text rather than the title shows where. */
function Found({ hit, terms }: { hit: RiteHit; terms: Term[] }) {
  const t = useT();
  const snip = hit.rank === 4 ? riteSnippet(hit.rite, terms) : null;
  if (!snip) return null;
  // convert the passage as a whole so the marked words read exactly as they do in the entry
  const full = t(snip.before + snip.hit + snip.after);
  const a = snip.before.length;
  const b = a + snip.hit.length;
  return (
    <span className="wiki-snippet">
      <em>{t(snip.label)}</em>
      {full.slice(0, a)}
      <mark>{full.slice(a, b)}</mark>
      {full.slice(b)}
    </span>
  );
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
  const card = cardOfEntry(c);
  return (
    <li className="wiki-card">
      <span className="kind kind-card">{t(c.type === 'char' ? '角色' : c.type === 'sudan' ? '苏丹卡' : '物品')}</span>
      <span className="wiki-card-name">
        {card ? <span className="card-ref" data-card={card}>{t(c.name)}</span> : t(c.name)}
        <a href={wikiUrl(c.name)} target="_blank" rel="noreferrer noopener" className="wikilink" aria-label={t('维基：') + t(c.name)}>
          <Icon name="external" />
        </a>
      </span>
      {c.title && c.title !== c.name ? <span className="card-title">{t(c.title)}</span> : null}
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
  const terms = useMemo(() => queryTerms(q), [q]);
  const needle = terms.length > 0;
  const found = useMemo(() => {
    if (enc.status !== 'ready' || !terms.length) return { rites: [] as RiteHit[], cards: [] as GameCard[], riteTotal: 0, cardTotal: 0, inTitle: 0 };
    const rites = kind === 'card' ? [] : searchRites(enc.value.rites, q, kind);
    const cards = kind === 'all' || kind === 'card' ? searchCards(enc.value.cards, q) : [];
    return {
      rites: rites.slice(0, MAX_RITES),
      cards: cards.slice(0, MAX_CARDS),
      riteTotal: rites.length,
      cardTotal: cards.length,
      inTitle: rites.filter((h) => h.rank < 4).length,
    };
  }, [enc, q, terms, kind]);
  const more = Math.max(0, found.riteTotal - MAX_RITES) + Math.max(0, found.cardTotal - MAX_CARDS);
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
          <input id="wiki-search" type="search" value={q} placeholder={t('搜寻仪式、事件、卡牌：名称或内文，可用空格分开多个词')} onChange={(e) => setQ(e.target.value)} />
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
          {found.riteTotal + found.cardTotal === 0 ? (
            <p className="empty" role="status">
              {t(kind === 'all' ? '找不到符合的条目。试试更短的关键字，或用空格分开多个词。' : '这个种类里找不到符合的条目。换成「全部」再试试。')}
            </p>
          ) : (
            <p className="hint" role="status">
              {t(
                [
                  found.riteTotal > 0 ? `仪式与事件 ${found.riteTotal} 笔` + (found.inTitle < found.riteTotal ? `（标题符合 ${found.inTitle}，其余是内文提到）` : '') : '',
                  found.cardTotal > 0 ? `卡牌 ${found.cardTotal} 张` : '',
                ]
                  .filter(Boolean)
                  .join('，'),
              )}
            </p>
          )}
          {found.cards.length > 0 && (
            <ul className="wiki-cards" data-names="list">
              {found.cards.map((c) => (
                <CardRow key={c.id} c={c} />
              ))}
            </ul>
          )}
          {found.rites.length > 0 && (
            <ul className="wiki-results">
              {found.rites.map((hit) => (
                <li key={hit.rite.key}>
                  <Link to={href('wiki', riteSlug(hit.rite, hit.index))} className="wiki-result">
                    <span className={'kind kind-' + hit.rite.kind}>{t(hit.rite.kind === 'rite' ? '仪式' : '事件')}</span>
                    <b>{t(hit.rite.title)}</b>
                    <span className="muted">{t(hit.rite.page)}</span>
                    {hit.rite.ends && hit.rite.ends.length > 0 && <span className="chip">{t(`结局 ${hit.rite.ends.length}`)}</span>}
                    <Found hit={hit} terms={terms} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {more > 0 && <p className="hint">{t(`还有 ${more} 笔没有列出，请把关键字打得更完整。`)}</p>}
        </>
      )}
    </div>
  );
}
