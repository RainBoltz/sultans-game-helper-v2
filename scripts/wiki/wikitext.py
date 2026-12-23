"""Small wikitext helpers shared by the data scripts (no third-party dependencies).

The wiki pages are treated purely as data: nothing in them is executed or followed.
"""
import json
import os
import re

NAMESPACES = ["0", "10", "14", "828", "4", "12"]

# Templates that only carry story prose (or decoration); the mechanics live elsewhere.
STORY_TEMPLATES = {
    "折叠剧情", "引用块", "结局文本", "结局单页后日谈", "剧情卡", "对话彩蛋", "读物彩蛋对话",
    "螺圆对话模板", "折叠详情", "后日谈条目", "其他剧情库/剧情条目",
}
DROP_TEMPLATES = {
    "面包屑", "含有剧透", "全部折叠", "装饰框", "施工中", "TOC", "clear", "Clear", "折叠效果/CSS",
    "结局单页/css", "图鉴/css", "后日谈/css/2", "w", "W", "间隔", "页中提示", "折叠效果",
}


def load_pages(cache_dir, namespaces=NAMESPACES):
    """title -> record for every cached page."""
    pages = {}
    for ns in namespaces:
        path = os.path.join(cache_dir, "raw", f"ns{ns}.jsonl")
        if not os.path.exists(path):
            continue
        with open(path, encoding="utf-8") as f:
            for line in f:
                rec = json.loads(line)
                pages[rec["title"]] = rec
    return pages


def redirect_target(text):
    m = re.match(r"\s*#(?:重定向|redirect)\s*\[\[([^\]|]+)", text or "", flags=re.I)
    return m.group(1).strip() if m else None


def resolve(pages, title):
    """Follow redirects; returns (record or None, final title, anchor or None)."""
    anchor = None
    seen = set()
    while title in pages and title not in seen:
        seen.add(title)
        tgt = redirect_target(pages[title].get("text", ""))
        if not tgt:
            return pages[title], title, anchor
        if "#" in tgt:
            tgt, anchor = tgt.split("#", 1)
        title = tgt.strip()
    return pages.get(title), title, anchor


def find_matching(s, start):
    """s[start:start+2] == '{{'  ->  index just after the matching '}}'."""
    depth, i, n = 0, start, len(s)
    while i < n:
        if s.startswith("{{", i):
            depth += 1
            i += 2
        elif s.startswith("}}", i):
            depth -= 1
            i += 2
            if depth == 0:
                return i
        else:
            i += 1
    return n


def split_top(body, sep="|"):
    """Split on `sep` outside of {{..}}, [[..]] and <nowiki>."""
    parts, depth_t, depth_l, cur, i, n = [], 0, 0, [], 0, len(body)
    while i < n:
        two = body[i:i + 2]
        if two == "{{":
            depth_t += 1; cur.append(two); i += 2; continue
        if two == "}}" and depth_t:
            depth_t -= 1; cur.append(two); i += 2; continue
        if two == "[[":
            depth_l += 1; cur.append(two); i += 2; continue
        if two == "]]" and depth_l:
            depth_l -= 1; cur.append(two); i += 2; continue
        ch = body[i]
        if ch == sep and depth_t == 0 and depth_l == 0:
            parts.append("".join(cur)); cur = []
        else:
            cur.append(ch)
        i += 1
    parts.append("".join(cur))
    return parts


def parse_template(src):
    """'{{name|a|k=v}}' -> (name, [positional...], {named...}); values are raw wikitext."""
    inner = src[2:-2] if src.startswith("{{") and src.endswith("}}") else src
    parts = split_top(inner)
    name = parts[0].strip()
    pos, named = [], {}
    for p in parts[1:]:
        m = re.match(r"\s*([^=\[\]{}<>\n]{1,40}?)\s*=(.*)$", p, flags=re.S)
        if not m:
            # 检定1（放入[[奢靡|…]]）=… : the qualifier after a parameter name may itself hold links
            m = re.match(r"\s*([^\W\d_]{1,8}\d*\s*[（(][^=\n]{1,80}?[）)])\s*=(.*)$", p, flags=re.S)
        if m:
            named[m.group(1).strip()] = m.group(2).strip()
        else:
            pos.append(p.strip())
    return name, pos, named


def template_name_at(s, i):
    m = re.match(r"\{\{\s*([^|{}\n]+)", s[i:i + 120])
    return m.group(1).strip() if m else ""


def iter_templates(text, names):
    """Yield (name, start, end) for every (possibly nested) use of the given template names."""
    names = set(names)
    i = text.find("{{")
    while i >= 0:
        name = template_name_at(text, i)
        if name in names:
            j = find_matching(text, i)
            yield name, i, j
        i = text.find("{{", i + 2)


def strip_templates(s, names, replacement=""):
    out, i, n = [], 0, len(s)
    while i < n:
        if s.startswith("{{", i) and template_name_at(s, i) in names:
            i = find_matching(s, i)
            out.append(replacement)
            continue
        out.append(s[i])
        i += 1
    return "".join(out)


def strip_parser_functions(s):
    out, i, n = [], 0, len(s)
    while i < n:
        if s.startswith("{{#", i):
            i = find_matching(s, i)
            continue
        out.append(s[i])
        i += 1
    return "".join(out)


# one template argument; a [[page|label]] link inside it does not end the argument
_ARG = r"((?:\[\[[^\]]*\]\]|[^|{}])*)"
_INLINE = [
    (re.compile(r"\{\{(?:页内链)\|([^|{}]*)\|([^|{}]*)\}\}"),
     lambda m, page: f"[[{page}#{m.group(1).strip() or m.group(2).strip()}|{m.group(2).strip()}]]"),
    (re.compile(r"\{\{(?:颜色链)\|([^|{}]*)\|([^|{}]*)(?:\|[^{}]*)?\}\}"),
     lambda m, page: f"[[{m.group(1).strip()}|{m.group(2).strip()}]]" if m.group(1).strip() else f"[[{m.group(2).strip()}]]"),
    (re.compile(r"\{\{(?:标注|黑幕)\|" + _ARG + r"(?:\|[^{}]*)?\}\}"), lambda m, page: m.group(1)),
    (re.compile(r"\{\{(?:颜色|font)\|[^|{}]*\|([^{}]*)\}\}"), lambda m, page: m.group(1)),
    (re.compile(r"\{\{苏丹卡\|([^|{}]*)\|([^|{}]*)\}\}"), lambda m, page: f"〔{m.group(2).strip()}·{m.group(1).strip()}〕"),
    (re.compile(r"\{\{苏丹卡\|([^|{}]*)\}\}"), lambda m, page: f"〔{m.group(1).strip()}〕"),
    (re.compile(r"\{\{正当性\|([^|{}]*)\}\}"), lambda m, page: m.group(1)),
    (re.compile(r"\{\{另见\|([^{}]*)\}\}"), lambda m, page: "另见：" + "、".join(f"[[{x.strip()}]]" for x in m.group(1).split("|") if x.strip())),
    (re.compile(r"\{\{(?:ID|id)\|([^|{}]*)\}\}"), lambda m, page: m.group(1)),
    (re.compile(r"\{\{属性\|" + _ARG + r"(?:\|[^{}]*)?\}\}"), lambda m, page: m.group(1)),
    (re.compile(r"\{\{卡牌\|([^|{}]*)(?:\|[^{}]*)?\}\}"), lambda m, page: f"[[{m.group(1).strip()}]]"),
    (re.compile(r"\{\{(?:角色卡|物品卡)\|([^|{}]*)(?:\|[^{}]*)?\}\}"), lambda m, page: f"[[{m.group(1).strip()}]]"),
]


def to_rich(text, page=""):
    """Wikitext -> plain text that keeps [[page|label]] link tokens and newlines.

    Story prose templates, files, styling and unknown templates are removed."""
    s = text or ""
    s = re.sub(r"<!--.*?-->", "", s, flags=re.S)
    s = re.sub(r"<ref[^>]*/>", "", s)
    s = re.sub(r"<ref[^>]*>.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"<(bstyle|style|gallery|nowiki)[^>]*>.*?</\1>", "", s, flags=re.S)
    s = strip_parser_functions(s)
    s = strip_templates(s, STORY_TEMPLATES)
    s = strip_templates(s, DROP_TEMPLATES)
    for _ in range(3):  # inline templates may be nested one inside another
        for rx, fn in _INLINE:
            s = rx.sub(lambda m, fn=fn: fn(m, page), s)
    # any template still left is layout we do not understand: drop it
    out, i, n = [], 0, len(s)
    while i < n:
        if s.startswith("{{", i):
            i = find_matching(s, i)
            continue
        out.append(s[i])
        i += 1
    s = "".join(out)
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"</?[a-zA-Z][^>]*>", "", s)
    s = re.sub(r"\[\[(?:File|文件|file|Image|图像|分类|Category):[^\]]*\]\]", "", s)
    s = re.sub(r"\[\[#([^\]|]+)\|([^\]]*)\]\]", lambda m: f"[[{page}#{m.group(1).strip()}|{m.group(2).strip()}]]", s)
    s = re.sub(r"\[\[#([^\]|]+)\]\]", lambda m: f"[[{page}#{m.group(1).strip()}|{m.group(1).strip()}]]", s)
    s = re.sub(r"\[\[([^\]|]*)\|\s*\]\]", r"[[\1]]", s)
    s = re.sub(r"\[https?://\S+\s+([^\]]*)\]", r"\1", s)
    s = s.replace("'''", "").replace("''", "")
    s = s.replace("&nbsp;", " ").replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")
    s = re.sub(r"(?m)^[ \t]*[:;*#]+[ \t]*", "", s)   # list and indent markers: every item is on its own line anyway
    s = re.sub(r"[ \t\u3000]+\n", "\n", s)
    s = re.sub(r"\n[ \t]+", "\n", s)
    s = re.sub(r"\n{2,}", "\n", s)
    s = re.sub(r"[ \t]{2,}", " ", s)
    return s.strip()


def plain(text, page=""):
    """to_rich() without the link tokens."""
    s = to_rich(text, page)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    return s


def sections(text):
    """Split wikitext into [(level, heading, body)] in document order; the lead has level 0."""
    out = []
    pos, level, head = 0, 0, ""
    for m in re.finditer(r"^(={1,6})\s*(.*?)\s*\1\s*$", text, flags=re.M):
        out.append((level, head, text[pos:m.start()]))
        level, head, pos = len(m.group(1)), m.group(2), m.end()
    out.append((level, head, text[pos:]))
    return out
