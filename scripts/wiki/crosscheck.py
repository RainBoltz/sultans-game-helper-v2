#!/usr/bin/env python3
"""Check data/generated/ against the cached wiki dump with a second, independent reader.

    python3 -I scripts/wiki/crosscheck.py [cache_dir] [generated_dir]
        defaults: .cache/wiki  data/generated

build_generated.py turns wikitext into data.  This script reads the same wikitext again in the plainest
way it can (brace counting and regular expressions; it shares no code with the parser) and compares
what the two of them got, field by field.  A parser bug that drops or mangles something shows up here
as a difference, so run it after every `npm run wiki:parse`.  Exit status 1 when anything differs.

It checks that what the wiki says arrived intact.  Whether the wiki itself is right is another matter.
"""
import collections
import glob
import json
import os
import re
import sys

CACHE = sys.argv[1] if len(sys.argv) > 1 else ".cache/wiki"
GEN = sys.argv[2] if len(sys.argv) > 2 else "data/generated"

pages, cats = {}, {}
for path in glob.glob(os.path.join(CACHE, "raw", "ns*.jsonl")):
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            rec = json.loads(line)
            pages[rec["title"]] = re.sub(r"<!--.*?-->", "", rec.get("text") or "", flags=re.S)
            cats[rec["title"]] = rec.get("cats") or []
if not pages:
    sys.exit(f"no wiki dump under {CACHE}: run `npm run wiki:fetch` first")


def gen(name):
    with open(os.path.join(GEN, name + ".json"), encoding="utf-8") as fh:
        return json.load(fh)


# ---------------------------------------------------------------- reading wikitext, the plain way
def block_end(text, start):
    """text[start:] opens with '{{': the index just past the '}}' that closes it."""
    depth, i = 0, start
    while i < len(text) - 1:
        two = text[i:i + 2]
        if two == "{{":
            depth, i = depth + 1, i + 2
        elif two == "}}":
            depth, i = depth - 1, i + 2
            if depth == 0:
                return i
        else:
            i += 1
    return len(text)


def split_params(block):
    """The parts of one template call between its top-level pipes, the template name left out."""
    inner, parts, cur, depth, i = block[2:-2], [], [], 0, 0
    while i < len(inner):
        two = inner[i:i + 2]
        if two in ("{{", "[["):
            depth, i = depth + 1, i + 2
            cur.append(two)
        elif two in ("}}", "]]"):
            depth, i = max(0, depth - 1), i + 2
            cur.append(two)
        elif inner[i] == "|" and depth == 0:
            parts.append("".join(cur))
            cur, i = [], i + 1
        else:
            cur.append(inner[i])
            i += 1
    parts.append("".join(cur))
    return parts[1:]


def named(block):
    out = {}
    for part in split_params(block):
        if "=" in part:
            key, value = part.split("=", 1)
            out[key.strip()] = value.strip()
    return out


def templates(text, name_rx):
    """Every call of a template whose name matches, as (start, end, block)."""
    for m in re.finditer(r"\{\{\s*(?:" + name_rx + r")\s*[\n|]", text):
        end = block_end(text, m.start())
        yield m.start(), end, text[m.start():end]


def bare(s):
    """What a reader sees of a piece of wikitext, with every space removed."""
    s = re.sub(r"\{\{\s*页内链\s*\|[^{}|]*\|([^{}|]*)\}\}", r"\1", s)
    for _ in range(3):  # 标注 can be nested in itself
        s = re.sub(r"\{\{\s*标注\s*\|([^{}|]*)(?:\|[^{}]*)?\}\}", r"\1", s)
    s = re.sub(r"\[\[(?:File|file|文件|Image):[^\]]*\]\]", "", s)
    s = re.sub(r"\[\[[^\]|]*\|([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\[\[([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"'{2,}", "", s)
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"\s+", "", s)


def sections(text):
    """(heading, body) pairs; the text before the first heading comes with an empty heading."""
    out, pos, head = [], 0, ""
    for m in re.finditer(r"^(=+)\s*(.*?)\s*\1\s*$", text, flags=re.M):
        out.append((head, text[pos:m.start()]))
        head, pos = m.group(2), m.end()
    out.append((head, text[pos:]))
    return out


def lean(text):
    return (sum(int(x) for x in re.findall(r"改革\s*\+\s*(\d+)", text)), sum(int(x) for x in re.findall(r"传统\s*\+\s*(\d+)", text)))


SKIP_PAGE = re.compile(r"(?i)archive|sandbox|沙盒|旧版")
report = []  # (what, compared, [differences], note)


def section(what, compared, diffs, note=""):
    report.append((what, compared, diffs, note))


# ---------------------------------------------------------------- cards
def check_cards():
    cards = {c["id"]: c for c in gen("cards")}
    mod = pages.get("模块:卡牌数据库内容/data", "")
    rows = re.findall(r'\[(\d+)\]=\{id=\d+,name="([^"]*)",type="([^"]*)",title="[^"]*",text="(?:[^"\\]|\\.)*",rare=(\d+)', mod)
    diffs = []
    for cid, name, typ, rare in rows:
        c = cards.get(int(cid))
        if not c:
            diffs.append(f"card {cid} {name}: not generated")
        elif (c["name"], c["type"], c["rare"]) != (name, typ, int(rare)):
            diffs.append(f"card {cid}: wiki {name}/{typ}/{rare}, generated {c['name']}/{c['type']}/{c['rare']}")
    if len(rows) != len(cards):
        diffs.append(f"the wiki module has {len(rows)} cards, {len(cards)} were generated")
    section("cards: name, type, rarity", len(rows), diffs)


# ---------------------------------------------------------------- rites
SLOT_KEY = re.compile(r"^(吸入|需要|需求|可选|敌人)")


def filled_slots(params):
    return sum(1 for k, v in params.items() if SLOT_KEY.match(k) and v.strip())


def check_rites():
    records = [r for r in gen("rites") if r["kind"] == "rite"]
    inline, standalone = collections.defaultdict(list), collections.defaultdict(list)
    for title, text in pages.items():
        if SKIP_PAGE.search(title):
            continue
        for _, _, block in templates(text, "仪式新|仪式"):
            p = named(block)
            rid = re.search(r"\d{6,8}", p.get("id") or p.get("仪式id") or p.get("ID") or "")
            if rid:
                inline[(int(rid.group(0)), title)].append(p)
        heads = list(templates(text, "复杂仪式开头模板"))
        for n, (_, end, block) in enumerate(heads):
            p = named(block)
            rid = re.search(r"\d{6,8}", p.get("ID") or p.get("id") or "")
            if rid:
                # the slot table that follows belongs to this rite; later ones describe follow-up rites
                rest = text[end:heads[n + 1][0] if n + 1 < len(heads) else len(text)]
                table = next(templates(rest, "复杂仪式槽位信息模板"), None)
                standalone[(int(rid.group(0)), title)].append((p, filled_slots(named(table[2])) if table else 0))
    diffs, compared, elsewhere, no_id = [], 0, 0, 0
    for r in records:
        if not isinstance(r.get("id"), int):
            no_id += 1
            continue
        key, where = (r["id"], r["page"]), f"rite {r['id']} {r['title']} ({r['page']})"
        if key in inline:
            # one id can stand for several variants of a rite on the same page: go by the title then
            p = next((x for x in inline[key] if bare(x.get("标题", "")) == bare(r["title"])), inline[key][0])
            title = bare(p.get("标题", ""))
            if title and title != bare(r["title"]):
                diffs.append(f"{where}: the wiki calls it {p.get('标题')}")
            if bool(bare(p.get("超时", ""))) != bool(bare(r.get("timeout", ""))):
                diffs.append(f"{where}: 超时 is {'set' if p.get('超时') else 'empty'} on the wiki")
            slots = sum(filled_slots(named(b)) for _, _, b in templates(p.get("槽位信息", ""), "复杂仪式槽位信息模板"))
            if not slots:  # some rites write their slots straight into the rite template
                slots = sum(1 for k, v in p.items() if re.match(r"^(吸入|需要|需求|可选)\s*\d", k) and v.strip())
            slots += sum(1 for k in ("吸入", "需求", "可选") if p.get(k, "").strip())
        elif key in standalone:
            p, slots = standalone[key][0]
        else:
            elsewhere += 1  # merged from a page that describes the same rite under another id layout
            continue
        compared += 1
        for src, dst in (("时限", "limit"), ("耗时", "cost"), ("自动启动", "auto")):
            if bare(p.get(src, "")) != bare(str(r.get(dst, ""))):
                diffs.append(f"{where}: {src} is {p.get(src, '')!r} on the wiki, {r.get(dst)!r} generated")
        if slots != len(r.get("slots", [])):
            diffs.append(f"{where}: {slots} slots on the wiki, {len(r.get('slots', []))} generated")
    wiki_ids = {k[0] for k in inline} | {k[0] for k in standalone}
    have = {r["id"] for r in records if isinstance(r.get("id"), int)}
    # a page kept only for its history describes the old form of rites that have since been removed
    old = {rid for (rid, title) in list(inline) + list(standalone) if SKIP_PAGE.search(title)}
    for rid in sorted(wiki_ids - have - old):
        diffs.append(f"rite {rid}: on the wiki, not generated")
    section("rites: title, time limit, duration, auto-start, timeout, slots", compared, diffs,
            f"{elsewhere} more follow a description on another page, {no_id} have no id")


# ---------------------------------------------------------------- events
def check_events():
    records = [r for r in gen("rites") if r["kind"] == "event" and isinstance(r.get("id"), int)]
    raw = collections.defaultdict(list)
    for title, text in pages.items():
        if SKIP_PAGE.search(title) or ":" in title:
            continue
        for _, _, block in templates(text, "带剧情的事件|事件"):
            p = named(block)
            eid = re.search(r"\d{6,8}", p.get("事件id", ""))
            if eid:
                raw[(int(eid.group(0)), title)].append(p)
    diffs, compared = [], 0
    for r in records:
        where = f"event {r['id']} {r['title']} ({r['page']})"
        found = raw.get((r["id"], r["page"]))
        if not found:
            diffs.append(f"{where}: no such event on that page")
            continue
        p = next((x for x in found if bare(x.get("标题", "")) == bare(r["title"])), found[0])
        compared += 1
        for src, dst in (("触发", "trigger"), ("条件", "cond"), ("结果", "result")):
            want = bare(p.get(src, ""))
            if bool(want and want != "无") != bool(bare(r.get(dst, ""))):
                diffs.append(f"{where}: {src} is {'set' if want else 'empty'} on the wiki")
        options = {re.match(r"选项(\d+)", k).group(1) for k, v in p.items() if re.match(r"选项\d+(结果)?$", k) and v.strip()}
        if len(options) != len(r.get("options", [])):
            diffs.append(f"{where}: {len(options)} options on the wiki, {len(r.get('options', []))} generated")
    have = {r["id"] for r in records}
    for eid in sorted({k[0] for k in raw} - have):
        diffs.append(f"event {eid}: on the wiki, not generated")
    section("events: trigger, condition, result, options", compared, diffs)


# ---------------------------------------------------------------- endings
TIERS = ("大胜", "小胜", "失败")


def check_endings():
    endings = gen("endings")
    diffs, compared = [], 0
    on_wiki = {t for t, c in cats.items() if "分类:结局" in c and ":" not in t and t not in ("结局", "结局路线")}
    for name in sorted(on_wiki ^ {e["name"] for e in endings}):
        diffs.append(f"ending {name}: {'not generated' if name in on_wiki else 'not an ending page on the wiki'}")
    ids = collections.defaultdict(list)
    for num, name in re.findall(r'\["(\d+)"\]\s*=\s*"([^"]*)"', pages.get("模块:结局数据库", "")):
        ids[name].append(int(num))
    for e in endings:
        name = e["name"]
        if name not in pages:
            continue
        compared += 1
        tiers = [t for t in TIERS if f"分类:{t}结局" in cats[name]]
        if e["tier"] != (tiers[0] if tiers else "其他"):
            diffs.append(f"ending {name}: filed under {'/'.join(tiers) or 'no rating'} on the wiki, generated as {e['tier']}")
        if sorted(e["ids"]) != sorted(ids.get(name) or ids.get(re.sub(r"\(结局\)$", "", name)) or []):
            diffs.append(f"ending {name}: ids {e['ids']} differ from the wiki's ending database")
        # one 达成条件 per variant; a page in two rating categories says under each 差分 which one it is
        conds, rating = [], None
        for head, body in sections(pages[name]):
            if re.match(r"(结局)?差分", bare(head)):
                m = re.search(r"^\*?\s*(大胜|小胜|失败)结局\s*$", body, flags=re.M)
                rating = m.group(1) if m else None
            if "达成条件" in head:
                conds.append((body, rating))
        if len(conds) != len(e["variants"]):
            diffs.append(f"ending {name}: {len(conds)} 达成条件 on the wiki, {len(e['variants'])} generated")
            continue
        for (body, rating), v in zip(conds, e["variants"]):
            if bare(body) != bare(v["cond"]):
                diffs.append(f"ending {name} {v['label'] or ''}: the condition text differs")
            if (rating or e["tier"]) != v.get("tier", e["tier"]):
                diffs.append(f"ending {name} {v['label'] or ''}: rated {rating} on the wiki, {v.get('tier', e['tier'])} generated")
    section("endings: rating, ids, condition text", compared, diffs)


# ---------------------------------------------------------------- sultan cards
def check_sultan():
    rank_of = {"黄金": "金", "白银": "银", "青铜": "铜", "岩石": "石"}
    diffs, compared = [], 0
    for typ, data in gen("sultan_solutions").items():
        count, cur = collections.Counter(), None
        for line in pages.get(typ, "").split("\n"):
            m = re.match(r"^(=+)\s*(.*?)\s*\1\s*$", line)
            if m:
                r = re.search("|".join(rank_of), m.group(2)) if len(m.group(1)) >= 3 else None
                cur = rank_of[r.group(0)] if r else None
            elif cur and re.match(r"^[#*]", line.strip()) and bare(line.strip().lstrip("#*: ")):
                count[cur] += 1
        for rank, items in data["ranks"].items():
            compared += 1
            if count[rank] != len(items):
                diffs.append(f"{typ} {rank}: {count[rank]} uses listed on the wiki, {len(items)} generated")
    section("sultan cards: uses listed per rank", compared, diffs)


# ---------------------------------------------------------------- shop
def check_shop():
    shop, diffs = gen("shop"), []
    raw = []
    for _, _, block in templates(pages.get("命运商店", ""), "命运商店条目"):
        parts = split_params(block)
        raw.append(([p.strip() for p in parts if "=" not in p.split("[[")[0]], named(block)))
    if len(raw) != len(shop):
        diffs.append(f"{len(raw)} entries on the wiki, {len(shop)} generated")
    for (pos, p), g in zip(raw, shop):
        want = {"name": bare(p.get("条目名称", "")), "kind": pos[0] if pos else "", "target": pos[2] if len(pos) > 2 else "", "price": p.get("价格", "")}
        for key, value in want.items():
            if str(g.get(key, "")).strip() != str(value).strip():
                diffs.append(f"shop {g.get('name')}: {key} is {value!r} on the wiki, {g.get(key)!r} generated")
        # an entry without a remark is explained by its description
        note = re.sub(r"^\*", "", p.get("备注") or p.get("描述文本", ""), flags=re.M)
        if bare(note) != bare(g.get("note", "")):
            diffs.append(f"shop {g.get('name')}: the note differs")
    section("destiny shop: name, kind, target, price, note", len(raw), diffs)


# ---------------------------------------------------------------- 神与人
def check_godhood():
    data, diffs, rows, row = gen("godhood"), [], {}, []
    for line in pages.get("神与人神性人性表", "").splitlines() + ["|-"]:
        s = line.strip()
        if s.startswith("|-") or s.startswith("|}"):
            if len(row) >= 4:
                rows[bare(row[0])] = ["人" if "人性" in c else "神" if "神性" in c else "?" for c in row[1:4]]
            row = []
        elif s.startswith("|") and not s.startswith("{|"):
            row.extend(c.strip() for c in s[1:].split("||"))
    got = {bare(c["name"]): c["v"] for c in data["chars"]}
    for name in sorted(set(rows) | set(got)):
        if rows.get(name) != got.get(name):
            diffs.append(f"神与人 {name}: wiki {rows.get(name)}, generated {got.get(name)}")
    section("神与人: divine or human per legitimacy", len(rows), diffs)


# ---------------------------------------------------------------- ladder
def check_ladder():
    data, diffs = gen("ladder"), []
    text = pages.get("阶梯", "")
    start = text.find("处刑与晋升")
    raw, cur = collections.OrderedDict(), None
    for m in re.finditer(r"^=====\s*(.*?)\s*=====\s*$|\{\{\s*复杂仪式剧情段落模板", text[start:], flags=re.M):
        if m.group(1) is not None:
            cur = re.sub(r"（无法触发）$", "", bare(m.group(1)))
            raw[cur] = []
        elif cur is not None:
            a = start + m.start()
            p = named(text[a:block_end(text, a)])
            when = p.get("前置结算", "")
            raw[cur].append(("promote" if "晋升" in when else "execute" if "处刑" in when else when, *lean(p.get("结果", "")), bare(p.get("标题", ""))))
    got = {bare(c["name"]): [(o["action"], o["reform"], o["tradition"], bare(o["title"])) for o in c["options"]] for c in data["chars"]}
    for name in sorted(set(raw) | set(got)):
        want, have = raw.get(name, []), got.get(name, [])
        # a character who cannot be placed has no 晋升/处刑 written on the wiki: the numbers and titles still have to agree
        same = len(want) == len(have) and all(w[1:] == h[1:] and w[0] in ("", h[0]) for w, h in zip(want, have))
        if not same:
            diffs.append(f"ladder {name}: wiki {want}, generated {have}")
    # what the protagonist's own reputation adds
    stats = []
    for _, _, block in templates(text[text.find("传统与改革"):start], "复杂仪式剧情段落模板"):
        p = named(block)
        stats.append((bare(p.get("前置结算", "")), *lean(p.get("结果", ""))))
    if stats != [(bare(s["cond"]), s["reform"], s["tradition"]) for s in data["stats"]]:
        diffs.append(f"ladder: the reputation rows differ: wiki {stats}")
    # the small tables: leaders, things everyone fears, faiths
    tables = {}
    for block in re.findall(r"\{\|.*?\n\|\}", text, flags=re.S):
        head = re.search(r"^!\s*colspan=\"2\"\s*\|\s*(.*)$", block, flags=re.M)
        if head:
            cells = [c.split("|", 1)[-1].strip() if c.startswith("style") else c.strip() for c in re.findall(r"^\|(?![-}])(.*)$", block, flags=re.M)]
            tables[bare(head.group(1))] = [(bare(cells[i]), *lean(cells[i + 1])) for i in range(0, len(cells) - 1, 2)]
    for title, rows in data.get("tables", {}).items():
        if tables.get(bare(title)) != [(bare(r["name"]), r["reform"], r["tradition"]) for r in rows]:
            diffs.append(f"ladder table {title}: wiki {tables.get(bare(title))}")
    section("ladder: every promotion and execution, reputation, leaders, fears, faiths",
            sum(len(v) for v in raw.values()) + len(stats) + sum(len(v) for v in tables.values()), diffs)


for check in (check_cards, check_rites, check_events, check_endings, check_sultan, check_shop, check_godhood, check_ladder):
    check()

total = 0
for what, compared, diffs, note in report:
    total += len(diffs)
    print(f"{'ok  ' if not diffs else 'DIFF'} {what}: {compared} compared, {len(diffs)} differ" + (f" ({note})" if note else ""))
    for d in diffs[:40]:
        print("       " + d)
    if len(diffs) > 40:
        print(f"       … and {len(diffs) - 40} more")
print(("nothing differs" if not total else f"{total} differences") + f" — read {len(pages)} wiki pages (every namespace)")
sys.exit(1 if total else 0)
