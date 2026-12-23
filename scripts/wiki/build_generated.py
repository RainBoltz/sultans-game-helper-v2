#!/usr/bin/env python3
"""Turn the cached wiki dump into the machine-readable files under data/generated/.

    python3 -I scripts/wiki/build_generated.py [cache_dir] [out_dir]
        defaults: .cache/wiki  data/generated

Everything written here is derived mechanically from wiki templates/tables; hand-curated
route knowledge lives in data/routes and data/curated instead.  Story prose is dropped on
purpose: only names, ids and rule text are kept.
"""
import json
import os
import re
import sys
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wikitext import (find_matching, iter_templates, load_pages, parse_template, plain, redirect_target,  # noqa: E402
                      resolve, sections, split_top, strip_templates, to_rich)

WIKI_BASE = "https://wiki.biligame.com/sultansgame/"
RANKS = {"黄金": "金", "白银": "银", "青铜": "铜", "岩石": "石"}
SULTAN_TYPES = ["纵欲", "奢靡", "征服", "杀戮"]


class Ctx:
    def __init__(self, cache_dir):
        self.pages = load_pages(cache_dir)
        self.main = {t: r for t, r in self.pages.items() if r.get("ns") == 0}

    def exists(self, title):
        return title.split("#")[0] in self.pages

    def rich(self, text, page):
        """to_rich + drop links to pages that do not exist."""
        s = to_rich(text, page)

        def fix(m):
            target, label = m.group(1), m.group(2)
            base = target.split("#")[0].strip()
            if base and base in self.pages:
                return m.group(0)
            return label if label is not None else target
        return re.sub(r"\[\[([^\]|]*)(?:\|([^\]]*))?\]\]", fix, s)


def clip(s, n):
    s = s.strip()
    return s if len(s) <= n else s[:n].rstrip() + "…"


# ---------------------------------------------------------------- cards
def build_cards(ctx):
    data = ctx.pages["模块:卡牌数据库内容/data"]["text"]
    tagmod = ctx.pages["模块:Tag对照内容/data"]["text"]
    tagname = dict(re.findall(r'\["([^"]+)"\]\s*=\s*"([^"]*)"', tagmod))
    rx = re.compile(r'\[(\d+)\]=\{id=\d+,name="([^"]*)",type="([^"]*)",title="([^"]*)",text="((?:[^"\\]|\\.)*)",rare=(\d+)'
                    r'(?:,tag=\{([^}]*)\})?')
    cards = []
    for m in rx.finditer(data):
        cid, name, ctype, title, _text, rare, tags = m.groups()
        tagd = {}
        for kv in (tags or "").split(","):
            if "=" in kv:
                k, v = kv.split("=", 1)
                k = k.strip()
                try:
                    tagd[tagname.get(k, k)] = int(v)
                except ValueError:
                    pass
        cards.append({"id": int(cid), "name": name, "type": ctype, "title": title, "rare": int(rare), "tags": tagd})
    return cards


# ---------------------------------------------------------------- rites & events
# A slot parameter is a kind followed by the slot number(s) it describes.  One parameter often stands for several
# slots at once, written every way an editor could think of: 需要4～6, 可选2、5、8, 吸入1，2，3, 可选6,8, 可选1/3/5/7,
# 吸入1~4各, 可选3（若s5为空）.  Whatever follows the kind is kept as the slot label; its description is the
# 描述 parameter with the same suffix.
SLOT_RX = re.compile(r"^(吸入|需要|需求|可选|敌人)\s*(.*)$")


def slot_label(rest):
    """The number part of a slot parameter, written one way: 2、5、8 for lists and 4～6 for ranges."""
    s = re.sub(r"\s+", "", rest)
    s = re.sub(r"(?<=\d)[,，/](?=\d)", "、", s)
    return re.sub(r"(?<=\d)[~-](?=s?\d)", "～", s)


def parse_slots(ctx, named, page, numbered_only=False):
    """Slots among the parameters of one template call (`named`, in the order they were written)."""
    slots = []
    for pos, (k, v) in enumerate(named.items()):
        m = SLOT_RX.match(k)
        if not m or not v.strip():
            continue
        kind, rest = m.group(1), m.group(2).strip()
        if numbered_only and not re.match(r"\d", rest):
            continue
        first = re.match(r"\d+", rest)
        desc = named.get("描述" + rest, "") or named.get("描述" + re.sub(r"\s+", "", rest), "")
        slots.append({"k": "需要" if kind == "需求" else kind, "n": slot_label(rest), "v": clip(ctx.rich(v, page), 400),
                      "d": clip(ctx.rich(desc, page), 400), "_o": (int(first.group(0)) if first else 0, pos)})
    slots.sort(key=lambda s: s["_o"])
    for s in slots:
        del s["_o"]
        if not s["d"]:
            del s["d"]
    return slots


def numbered(named, prefix):
    out = []
    for k, v in named.items():
        if k.startswith(prefix) and v.strip():
            rest = k[len(prefix):]
            m = re.match(r"(\d*)(.*)$", rest)
            out.append((int(m.group(1) or 0), m.group(2).strip(), v))
    out.sort(key=lambda x: x[0])
    return out


def qualifier(ctx, extra, page):
    """What follows the number in a parameter name, 检定2（放入奢靡卡） or 提示4（未押注）, as a prefix in brackets."""
    text = ctx.rich(extra.strip().strip("（）()、，,"), page)
    return f"（{text}）" if text else ""


def rite_from_template(ctx, src, page, heading):
    name, _, named = parse_template(src)
    rid = named.get("id") or named.get("仪式id") or named.get("ID") or ""
    m = re.search(r"\d{6,8}", rid)
    title = plain(named.get("标题", ""), page) or heading or page
    rec = {"kind": "rite", "id": int(m.group(0)) if m else None, "title": title, "page": page}
    if heading and heading != title:
        rec["sec"] = heading
    for key, out, n in [("前置", "pre", 1500), ("时限", "limit", 40), ("耗时", "cost", 40), ("超时", "timeout", 1500),
                        ("自动启动", "auto", 20), ("前判", "prejudge", 1500), ("备注", "note", 1500), ("敌人", "enemy", 600)]:
        v = ctx.rich(named.get(key, ""), page)
        if v:
            rec[out] = clip(v, n)
    # 附录 is where editors put what the game does not say: who may skip a check, what closes another line
    extra_note = ctx.rich(named.get("附录", ""), page)
    if extra_note:
        rec["note"] = clip("\n".join(x for x in (rec.get("note", ""), extra_note) if x), 2500)
    tips = [clip(qualifier(ctx, extra, page) + ctx.rich(v, page), 600) for _, extra, v in numbered(named, "提示")]
    cond_tips = [clip("开启条件：" + ctx.rich(v, page), 600) for _, _, v in numbered(named, "开启条件")]
    if tips or cond_tips:
        rec["tips"] = [t for t in tips + cond_tips if t]
    slot_src = named.get("槽位信息", "")
    slots = []
    for _, i, j in iter_templates(slot_src, ["复杂仪式槽位信息模板"]):
        slots += parse_slots(ctx, parse_template(slot_src[i:j])[2], page)
    if not slots:  # a few rites list their numbered slots straight in the rite template
        slots += parse_slots(ctx, named, page, numbered_only=True)
    for kind in ["吸入", "需求", "可选"]:  # old flat style
        if named.get(kind, "").strip():
            slots.append({"k": "需要" if kind == "需求" else kind, "n": "", "v": clip(ctx.rich(named[kind], page), 600)})
    if slots:
        rec["slots"] = slots
    checks = [clip(qualifier(ctx, extra, page) + ctx.rich(v, page), 600) for _, extra, v in numbered(named, "检定")]
    checks = [c for c in checks if c and c not in ("无", "无检定")]
    if checks:
        rec["checks"] = checks
    result = ctx.rich(named.get("结算", ""), page)
    if result:
        rec["result"] = clip(result, 6000)
    return rec


def complex_rites(ctx, page, text):
    """Pages built from 复杂仪式开头模板 + free-form sections."""
    heads = [(i, j) for _, i, j in iter_templates(text, ["复杂仪式开头模板"])]
    out = []
    secs = [(m.start(), m.group(2).strip()) for m in re.finditer(r"^(={1,6})\s*(.*?)\s*\1\s*$", text, flags=re.M)]
    for idx, (i, j) in enumerate(heads):
        _, _, named = parse_template(text[i:j])
        end = heads[idx + 1][0] if idx + 1 < len(heads) else len(text)
        body = text[j:end]
        heading = ""
        for pos, h in secs:
            if pos < i and h not in ("槽位信息", "机制", "检定", "结算", "总结"):
                heading = h
        rid = named.get("ID") or named.get("id") or named.get("仪式id") or ""
        m = re.search(r"\d{6,8}", rid)
        title = plain(named.get("标题", ""), page) or (page if len(heads) == 1 else (plain(heading, page) or page))
        rec = {"kind": "rite", "id": int(m.group(0)) if m else None, "title": title, "page": page}
        for key, outk, n in [("前置", "pre", 1500), ("时限", "limit", 40), ("耗时", "cost", 40), ("超时", "timeout", 1500),
                             ("自动启动", "auto", 20), ("敌人", "enemy", 600)]:
            v = ctx.rich(named.get(key, ""), page)
            if v:
                rec[outk] = clip(v, n)
        tips = []
        conds = {n: v for n, _, v in numbered(named, "开启条件")}
        for n, _, v in numbered(named, "提示"):
            t = ctx.rich(v, page)
            if n in conds:
                t = f"（{plain(conds[n], page)}）{t}"
            if t:
                tips.append(clip(t, 600))
        if tips:
            rec["tips"] = tips
        slots = []
        for _, a, b in iter_templates(body, ["复杂仪式槽位信息模板"]):
            slots = parse_slots(ctx, parse_template(body[a:b])[2], page)
            break
        if slots:
            rec["slots"] = slots
        checks = []
        for _, a, b in iter_templates(body, ["复杂仪式检定模板"]):
            _, _, nm = parse_template(body[a:b])
            c = ctx.rich(nm.get("检定需求", ""), page)
            if c:
                checks.append(clip(c, 600))
        if checks:
            rec["checks"] = checks
        lines = []
        for _, a, b in iter_templates(body, ["复杂仪式剧情段落模板"]):
            _, _, nm = parse_template(body[a:b])
            pre = plain(nm.get("前置结算", ""), page)
            ttl = plain(nm.get("标题", ""), page)
            res = ctx.rich(nm.get("结果", ""), page)
            if not (pre or res):
                continue   # a paragraph of story only
            line = (f"【{pre}】" if pre else "") + (ttl + "：" if ttl and res else ttl) + res.replace("\n", "；")
            lines.append(line)
        if lines:
            rec["result"] = clip("\n".join(lines), 12000)
        out.append(rec)
    return out


def event_from_template(ctx, src, page, heading):
    _, _, named = parse_template(src)
    m = re.search(r"\d{6,8}", named.get("事件id", ""))
    title = plain(named.get("标题", ""), page) or heading or page
    rec = {"kind": "event", "id": int(m.group(0)) if m else None, "title": title, "page": page}
    for key, out, n in [("触发", "trigger", 1500), ("条件", "cond", 1500), ("可重复", "repeat", 20), ("结果", "result", 6000),
                        ("备注", "note", 1500), ("前置", "pre", 1500), ("后续", "after", 1500)]:
        v = ctx.rich(named.get(key, ""), page)
        if v and v not in ("无",):
            rec[out] = clip(v, n)
    opts = []
    for n, extra, v in numbered(named, "选项"):
        if extra:   # 选项N结果 / 选项N剧情 handled below
            continue
        label = plain(v, page)
        res = ctx.rich(named.get(f"选项{n}结果", ""), page)
        if label or res:
            opts.append({"t": clip(label, 200), "r": clip(res, 1500)})
    if opts:
        rec["options"] = opts
    return rec


def random_event_from_template(ctx, src, page):
    """随机事件: a popup with a title and a few choices, each with its own outcome."""
    _, _, named = parse_template(src)
    rec = {"kind": "event", "id": None, "title": plain(named.get("标题", ""), page), "page": page}
    opts = []
    for n, extra, v in numbered(named, "选项"):
        if extra:
            continue
        label = plain(v, page)
        res = ctx.rich(named.get(f"分支{n}结果", ""), page)
        if label or res:
            opts.append({"t": clip(label, 200), "r": clip(res, 1500)})
    if opts:
        rec["options"] = opts
    return rec


def policy_card_from_template(ctx, src, page):
    """政务卡: a proposal that is either approved or argued against; the nested 政务分支 blocks are story text."""
    _, _, named = parse_template(src)
    rec = {"kind": "event", "id": None, "title": plain(named.get("title", ""), page), "page": page, "sec": "政务"}
    opts = []
    for key in ("approve", "persuade"):
        label = plain(named.get(key, ""), page)
        res = ctx.rich(strip_templates(named.get(key + "_result", ""), ["折叠详情", "政务分支"]), page)
        if label or res:
            opts.append({"t": clip(label, 200), "r": clip(res, 1500)})
    if opts:
        rec["options"] = opts
    return rec


# Pages that are not the published text.  Their templates describe events as they once were, or as
# somebody drafted them, and must not be mixed with the current ones.
UNPUBLISHED_TITLE = re.compile(r"(?i)(/sandbox|/archive|沙盒|旧版)")


def unpublished(ctx, page, rec, transcluded):
    text = rec.get("text", "")
    if "分类:已归档" in (rec.get("cats") or []) or re.search(r"\{\{\s*已归档\s*[|}]", text):
        return "archived"
    if UNPUBLISHED_TITLE.search(page):
        return "sandbox or superseded version"
    # a sub-page nobody includes is a leftover fragment: the parent page holds the current text
    if "/" in page and page.split("/")[0] in ctx.main and page not in transcluded:
        return "sub-page that no page includes"
    return None


def transcluded_pages(ctx):
    """Main-namespace titles some other page pulls in with {{:Title}} (whole) or {{#lst:Title|…}} (a section)."""
    found = set()
    for page, r in ctx.main.items():
        for m in re.finditer(r"\{\{\s*(?::|#lsth?\s*:)\s*([^|{}\n]+?)\s*(?:\||\}\})", r.get("text", "")):
            name = m.group(1).strip().replace("_", " ")
            if name in ctx.main and name != page:
                found.add(name)
    return found


def build_rites(ctx):
    out = []
    transcluded = transcluded_pages(ctx)
    skipped = {}
    for page, r in ctx.main.items():
        text = r.get("text", "")
        if redirect_target(text):
            continue
        why = unpublished(ctx, page, r, transcluded)
        if why:
            if re.search(r"\{\{\s*(仪式新|仪式|带剧情的事件|事件|随机事件|政务卡|复杂仪式开头模板)\s*[|\n]", text):
                skipped[page] = why
            continue
        # comments are invisible on the wiki, and a "}}" inside one would end a template early
        text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
        heads = [(m.start(), plain(m.group(2), page)) for m in re.finditer(r"^(={1,6})\s*(.*?)\s*\1\s*$", text, flags=re.M)]

        def heading_at(pos):
            h = ""
            for p, name in heads:
                if p < pos:
                    h = name
                else:
                    break
            return h
        for name, i, j in iter_templates(text, ["仪式新", "仪式", "带剧情的事件", "事件", "随机事件", "政务卡"]):
            src = text[i:j]
            if name in ("仪式新", "仪式"):
                rec = rite_from_template(ctx, src, page, heading_at(i))
            elif name == "随机事件":
                rec = random_event_from_template(ctx, src, page)
            elif name == "政务卡":
                rec = policy_card_from_template(ctx, src, page)
            else:
                rec = event_from_template(ctx, src, page, heading_at(i))
            if rec["title"] or rec["id"]:
                out.append(rec)
        if "{{复杂仪式开头模板" in text:
            out += complex_rites(ctx, page, text)
    for page, why in sorted(skipped.items()):
        print(f"  rites: skipped {page} ({why})")
    # de-duplicate: the same rite is often written out on several pages (a short entry on an overview page
    # and the full one on its own page, or once on each character's page).  Keep the fullest description
    # (the page name is not part of the description, or a longer page title would win a tie) and remember
    # the other pages whose description is not the same, so the reader can compare them.
    def core(rec):
        return json.dumps({k: v for k, v in rec.items() if k not in ("page", "sec")}, ensure_ascii=False, sort_keys=True)

    def norm(s):
        return unicodedata.normalize("NFKC", s or "").strip()

    # An overview page sometimes gives a rite its neighbour's number (a copy-paste slip).  When the rite has a page
    # of its own that states another id, and the number on the overview page is the one a *different* rite states
    # on its own page, the overview entry is that same rite under a wrong number: file it under the right one.
    own_id = {}
    for rec in out:
        if rec["kind"] == "rite" and rec["id"] and norm(rec["page"]) == norm(rec["title"]):
            own_id.setdefault(norm(rec["title"]), rec["id"])
    own_title = {v: k for k, v in own_id.items()}
    for rec in out:
        t = norm(rec["title"])
        if rec["kind"] == "rite" and rec["id"] and t in own_id and own_id[t] != rec["id"] and own_title.get(rec["id"], t) != t:
            print(f"  rites: {rec['title']} on {rec['page']} carries id {rec['id']} (that is {own_title[rec['id']]}); filed under {own_id[t]}")
            rec["id"] = own_id[t]

    # The other way round: the rite's own page forgot the number, and the only place that states it is the short
    # entry on an overview page.  When every numbered entry of that title agrees on one id, the full page is that rite.
    ids_of = {}
    for rec in out:
        if rec["kind"] == "rite" and rec["id"]:
            ids_of.setdefault(norm(rec["title"]), set()).add(rec["id"])
    for rec in out:
        t = norm(rec["title"])
        if rec["kind"] == "rite" and not rec["id"] and norm(rec["page"]) == t and len(ids_of.get(t, ())) == 1:
            rec["id"] = next(iter(ids_of[t]))
            print(f"  rites: {rec['title']} has no id on its own page; took {rec['id']} from the overview entry")

    # the same rite under one id may be titled with different brackets, or by its disambiguated page name
    # ("直面苏丹(改朝换代)" on its own page, "直面苏丹" elsewhere): those are one entry
    titles_of = {}
    for rec in out:
        if rec["id"]:
            titles_of.setdefault((rec["kind"], rec["id"]), set()).add(norm(rec["title"]))

    def title_key(rec):
        t = norm(rec["title"])
        m = re.fullmatch(r"(.+?)\s*\([^()]*\)", t)
        if m and norm(rec["page"]) == t and m.group(1) in titles_of.get((rec["kind"], rec["id"]), ()):
            return m.group(1)
        return t
    groups, order = {}, []
    for rec in out:
        key = (rec["kind"], rec["id"], title_key(rec)) if rec["id"] else (rec["kind"], rec["page"], rec["title"], rec.get("pre", ""), rec.get("cond", ""))
        if key not in groups:
            groups[key] = []
            order.append(key)
        groups[key].append(rec)
    uniq = []
    for key in order:
        recs = groups[key]
        best = max(recs, key=lambda r: len(core(r)))   # max() keeps the first of equals
        others = sorted({r["page"] for r in recs if r["page"] != best["page"] and core(r) != core(best)})
        if others:
            best["alt"] = others
        uniq.append(best)
    return uniq


# ---------------------------------------------------------------- 神与人: humanity / divinity per character
def build_godhood(ctx):
    rec = ctx.pages.get("神与人神性人性表")
    if not rec:
        return {"legitimacies": [], "chars": []}
    text = rec.get("text") or ""
    rows, cur = [], []
    for line in text.splitlines():
        line = line.strip()
        if line.startswith("|-") or line.startswith("|}"):
            if cur:
                rows.append(cur)
            cur = []
        elif line.startswith("!"):
            cur.append("!" + line[1:].strip())
        elif line.startswith("|") and not line.startswith("{|"):
            cur.append(line[1:].strip())
    head = [c[1:] for c in rows[0]] if rows and rows[0][0].startswith("!") else []
    out = []
    for r in rows[1:]:
        if len(r) < 4:
            continue
        vals = ["人" if "人性" in v else "神" if "神性" in v else "" for v in r[1:4]]
        if all(vals):
            out.append({"name": r[0], "v": vals})
    return {"legitimacies": head[1:4], "chars": out}


# ---------------------------------------------------------------- rite graph (who opens whom, what ends the run)
LINK_RX = re.compile(r"\[\[([^\]|#]*)(?:#([^\]|]*))?(?:\|([^\]]*))?\]\]")
ENDING_ALIAS = {"神的仆人": "神的仆人(结局)"}


def link_graph(ctx, rites, ending_names):
    """Adds to every rite/event: key (unique), ends (endings it can trigger), next/prev (keys of linked rites)."""
    # several entries can share an id (branches of one rite written up on different pages): the plain id is the
    # key of the entry that stands on its own page, so that a reference by number opens the rite itself
    used = {}
    own = [r for r in rites if r["id"] and unicodedata.normalize("NFKC", r["page"]) == unicodedata.normalize("NFKC", r["title"])]
    for r in own + [r for r in rites if r not in own]:
        base = str(r["id"]) if r["id"] else "p:" + r["page"] + ":" + r["title"]
        n = used.get(base, 0)
        used[base] = n + 1
        r["key"] = base if n == 0 else f"{base}~{n}"
    by_page_title, by_title = {}, {}
    for r in rites:
        by_page_title.setdefault((r["page"], r["title"]), []).append(r["key"])
        by_title.setdefault(r["title"], []).append(r["key"])

    def canonical(page):
        rec, final, _ = resolve(ctx.pages, page)
        return final if rec is not None else page

    def targets(text, own_page):
        out = []
        for m in LINK_RX.finditer(text or ""):
            page, sec, label = (m.group(1) or "").strip(), (m.group(2) or "").strip(), (m.group(3) or "").strip()
            page = canonical(page) if page else own_page
            cands = []
            for name in (sec, label, page):
                if not name:
                    continue
                cands = by_page_title.get((page, name)) or []
                if not cands and len(by_title.get(name, [])) == 1:
                    cands = by_title[name]
                if cands:
                    break
            out += cands[:3]
        return out

    def endings_in(text):
        out = []
        for m in LINK_RX.finditer(text or ""):
            tgt = ENDING_ALIAS.get(m.group(1).strip(), m.group(1).strip())
            if tgt in ending_names and "结局" in text[max(0, m.start() - 14):m.start() + 2]:
                out.append(tgt)
        return out

    for r in rites:
        after = "\n".join([r.get("timeout", ""), r.get("result", ""), r.get("after", "")] + [o.get("r", "") for o in r.get("options", [])])
        before = "\n".join([r.get("pre", ""), r.get("trigger", ""), r.get("cond", "")])
        ends = sorted(set(endings_in(after)))
        nxt = [k for k in dict.fromkeys(targets(after, r["page"])) if k != r["key"]]
        prv = [k for k in dict.fromkeys(targets(before, r["page"])) if k != r["key"]]
        if ends:
            r["ends"] = ends
        if nxt:
            r["next"] = nxt[:12]
        if prv:
            r["prev"] = prv[:8]
    return rites



# ---------------------------------------------------------------- endings
def build_endings(ctx):
    mod = ctx.pages.get("模块:结局数据库", {}).get("text", "")
    over = {}
    for num, name in re.findall(r'\["(\d+)"\]\s*=\s*"([^"]*)"', mod):
        over.setdefault(name, []).append(int(num))
    out = []
    for page, r in sorted(ctx.main.items()):
        cats = r.get("cats", [])
        if "分类:结局" not in cats or page in ("结局", "结局路线"):
            continue
        tier = "大胜" if "分类:大胜结局" in cats else "小胜" if "分类:小胜结局" in cats else "失败" if "分类:失败结局" in cats else "其他"
        if "分类:大胜结局" in cats and "分类:小胜结局" in cats:
            tier = "大胜"
        variants, cur, cur_tier = [], None, None
        for level, head, body in sections(r.get("text", "")):
            h = plain(head, page)
            if h.startswith("结局差分") or h.startswith("差分"):
                cur = h
                # a page in two tier categories says under each variant which one it is ("* 小胜结局")
                m = re.search(r"^\*?\s*(大胜|小胜|失败)结局\s*$", body, flags=re.M)
                cur_tier = m.group(1) if m else None
            if "达成条件" in h:
                cond = ctx.rich(body, page)
                cond = "\n".join(x.strip() for x in cond.split("\n") if x.strip())
                variants.append({"label": cur, "cond": cond, **({"tier": cur_tier} if cur_tier and cur_tier != tier else {})})
        alt = over.get(page) or over.get(re.sub(r"\(结局\)$", "", page)) or []
        out.append({"name": page, "tier": tier, "ids": alt, "variants": variants})
    return out


# ---------------------------------------------------------------- sultan card solutions
def build_sultan_solutions(ctx):
    out = {}
    for typ in SULTAN_TYPES:
        text = ctx.main[typ]["text"]
        intro, per_rank, cur = "", {}, None
        for level, head, body in sections(text):
            h = plain(head, typ)
            if "介绍" in h:
                intro = ctx.rich(body, typ)
                # the page opens with flavour quotes from the game; keep the rules only
                intro = "\n".join(x for x in intro.split("\n") if x.strip() and x.strip()[0] not in "“\"「")
            m = re.match(r"(黄金|白银|青铜|岩石)", h)
            if m and level >= 3:
                cur = RANKS[m.group(1)]
                items = []
                for line in body.split("\n"):
                    line = line.strip()
                    if line.startswith("#") or line.startswith("*"):
                        t = ctx.rich(line.lstrip("#*: "), typ)
                        if t:
                            items.append(t)
                per_rank[cur] = items
        out[typ] = {"intro": clip(intro, 700), "ranks": per_rank}
    return out


# ---------------------------------------------------------------- ladder (阶梯) table
def lean(text):
    """'阿迪莱上升一级；改革+1' -> (reform, tradition)."""
    ref = sum(int(x) for x in re.findall(r"改革\s*\+\s*(\d+)", text))
    tra = sum(int(x) for x in re.findall(r"传统\s*\+\s*(\d+)", text))
    return ref, tra


def build_ladder(ctx):
    text = ctx.main["阶梯"]["text"]
    chars, unusable = [], False
    stats = []
    for level, head, body in sections(text):
        h = plain(head, "阶梯")
        if "无法触发" in h:
            unusable = True
        if level < 5 and h in ("总结", "注释", "人物自身属性", "其他会出现在果实的东西"):
            unusable = False
        rows = []
        for _, i, j in iter_templates(body, ["复杂仪式剧情段落模板"]):
            _, _, nm = parse_template(body[i:j])
            pre = plain(nm.get("前置结算", ""), "阶梯")
            res = plain(nm.get("结果", ""), "阶梯")
            ttl = plain(nm.get("标题", ""), "阶梯")
            rows.append((pre, ttl, res))
        if h == "传统与改革":
            for pre, ttl, res in rows:
                ref, tra = lean(res)
                stats.append({"cond": pre, "title": ttl, "reform": ref, "tradition": tra})
            continue
        if level == 5 and rows:
            name = h.replace("（无法触发）", "").strip()
            options = []
            for pre, ttl, res in rows:
                action = "promote" if "晋升" in pre or (not pre and "上升" in res) else "execute" if "处刑" in pre or not pre else None
                if action is None:
                    continue
                ref, tra = lean(res)
                special = None
                m = re.search(r"进入(?:死亡)?结局\s*([^\s；，。]+)", res)
                if m:
                    special = m.group(1)
                note = re.sub(r"^(晋升|处刑)[，,]?", "", pre).strip("（）() ")
                options.append({"action": action, "when": note, "title": ttl, "reform": ref, "tradition": tra,
                                "effect": res, **({"ending": special} if special else {})})
            chars.append({"name": name, "options": options, **({"unusable": True} if unusable else {})})
    # intrinsic leanings / other objects (wikitables at the end of the page)
    tables = {}
    for m in re.finditer(r"!\s*colspan=\"2\"\s*\|\s*([^\n]+)\n(.*?)\n\|\}", text, flags=re.S):
        title = plain(m.group(1), "阶梯")
        rows = []
        cells = [c.strip() for c in re.split(r"\n\|-\s*\n", m.group(2))]
        for c in cells:
            parts = [re.sub(r'^style="[^"]*"\s*\|', "", p.strip()).strip() for p in re.split(r"\n\|", "\n" + c) if p.strip()]
            parts = [plain(p.lstrip("|"), "阶梯") for p in parts]
            parts = [p for p in parts if p and p != "-"]
            if len(parts) >= 2:
                ref, tra = lean(parts[1])
                rows.append({"name": parts[0], "reform": ref, "tradition": tra})
        tables[title] = rows
    return {"stats": stats, "chars": chars, "tables": tables}


# ---------------------------------------------------------------- fate shop
def build_shop(ctx):
    text = ctx.main["命运商店"]["text"]
    out = []
    for _, i, j in iter_templates(text, ["命运商店条目"]):
        _, pos, named = parse_template(text[i:j])
        name = plain(named.get("条目名称", ""), "命运商店")
        if not name:
            continue
        # 备注 is the editors' summary of the effect; a few entries only have the in-game text (描述文本)
        note = ctx.rich(named.get("备注", "") or named.get("描述文本", ""), "命运商店")
        note = "\n".join(x.lstrip("* ").strip() for x in note.split("\n") if x.strip())
        price = re.search(r"\d+", named.get("价格", "") or "")
        out.append({"name": name, "kind": pos[0] if pos else "", "target": pos[2] if len(pos) > 2 else "",
                    "price": int(price.group(0)) if price else None, "note": note})
    return out


# ---------------------------------------------------------------- redirects / title index
def build_titles(ctx):
    """Every main-namespace title -> canonical page (after redirects); used to validate [[links]]."""
    out = {}
    for t in ctx.main:
        rec, final, anchor = resolve(ctx.pages, t)
        if rec is None:
            continue
        if final != t or anchor:
            out[t] = final + ("#" + anchor if anchor else "")
    return out


def main(cache_dir, out_dir):
    ctx = Ctx(cache_dir)
    os.makedirs(out_dir, exist_ok=True)
    latest = max((r.get("ts") or "") for r in ctx.main.values())

    def write(name, obj):
        path = os.path.join(out_dir, name)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
            f.write("\n")
        print(f"{name}: {os.path.getsize(path) / 1024:.0f} KB")

    cards = build_cards(ctx)
    write("cards.json", cards)
    endings = build_endings(ctx)
    write("endings.json", endings)
    write("godhood.json", build_godhood(ctx))
    rites = link_graph(ctx, build_rites(ctx), {e["name"] for e in endings})
    write("rites.json", rites)
    write("sultan_solutions.json", build_sultan_solutions(ctx))
    write("ladder.json", build_ladder(ctx))
    write("shop.json", build_shop(ctx))
    write("redirects.json", build_titles(ctx))
    write("titles.json", sorted(ctx.main.keys()))
    meta = {"source": WIKI_BASE, "pages": len(ctx.main), "latestRevision": latest,
            "counts": {"cards": len(cards), "rites": sum(1 for r in rites if r["kind"] == "rite"),
                       "events": sum(1 for r in rites if r["kind"] == "event"), "endings": len(endings)}}
    write("meta.json", meta)
    print(json.dumps(meta, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".cache/wiki", sys.argv[2] if len(sys.argv) > 2 else "data/generated")
