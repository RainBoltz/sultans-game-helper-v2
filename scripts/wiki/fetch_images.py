#!/usr/bin/env python3
"""Download the card pictures of the Sultan's Game BWIKI and shrink them for the site.

    python3 -I scripts/wiki/fetch_images.py [cache_dir] [generated_dir] [public_dir]
        defaults: .cache/wiki  data/generated  public/cards

Needs the text cache of fetch.py, data/generated/cards.json (build_generated.py) and Pillow.

The wiki draws a card as layers: a plate for the rarity, the picture on a transparent ground and, for
characters and equipment, a railing on top.  The same layers are kept here, so one picture serves every
rarity a card comes in:

    public/cards/<card id>.webp             the picture (named after the first card that uses it)
    public/cards/<card id>-<n>.webp         another look the same card takes on in the course of a game
    public/cards/plate-<rarity>-<kind>.webp rarity 1-4 (石 铜 银 金), kind person | thing | sultan
    public/cards/rail-<rarity>.webp         and rail-sultan.webp for 苏丹 himself
    data/generated/card_art.json            art: card id -> picture
                                            looks: card id -> [label, rarity, picture, name on the card]

Originals are cached under <cache_dir>/images by checksum, so a second run downloads only what is new.
The pictures belong to the game's developer; they are shown here at reduced size to tell cards apart.
"""
import concurrent.futures as cf
import hashlib
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wikitext import load_pages  # noqa: E402

API = "https://wiki.biligame.com/sultansgame/api.php"
IMAGE_HOST = "https://patchwiki.biligame.com/"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
WORKERS = 6
WIDTH = 288
RARITY = {1: "石", 2: "铜", 3: "银", 4: "金"}
KINDS = {"person": "花纹", "thing": "物品卡", "sultan": "苏丹卡"}


def get(url, data=None, retries=5):
    for i in range(retries):
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=90) as r:
                return r.read()
        except Exception as e:  # network hiccup: back off and retry
            print("  retry", i + 1, url[:120], e, file=sys.stderr)
            time.sleep(2 * (i + 1))
    raise RuntimeError("download failed after retries: " + url)


def query(**q):
    """All results of an API query, batch by batch."""
    cont = {}
    while True:
        d = json.loads(get(API, urllib.parse.urlencode(dict(q, action="query", format="json", formatversion="2", **cont)).encode("utf-8")))
        yield d.get("query", {})
        if "continue" not in d:
            return
        cont = d["continue"]
        time.sleep(0.4)


def list_files(index_path):
    """Name -> {url, sha1, width, height, size} of every file on the wiki (cached with the originals).

    A name may also be a redirect to a file: 男奴-无背景.png is the figure that several nameless people share.
    """
    if not os.path.exists(index_path):
        keep = ("url", "sha1", "width", "height", "size")
        out = {x["name"].replace("_", " "): {k: x[k] for k in keep}
               for q in query(list="allimages", ailimit=500, aiprop="url|size|sha1") for x in q["allimages"]}
        for q in query(generator="allpages", gapnamespace=6, gapfilterredir="redirects", gaplimit=50, prop="imageinfo", iiprop="url|size|sha1"):
            for page in q.get("pages", []):
                for x in page.get("imageinfo", []):
                    out.setdefault(page["title"].split(":", 1)[1], {k: x[k] for k in keep})
        with open(index_path, "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False)
    with open(index_path, encoding="utf-8") as f:
        return {name: dict(x, name=name) for name, x in json.load(f).items()}


# ---------------------------------------------------------------- which picture belongs to which card
def picture_names(pages, cards):
    """card id -> file names to try, best first: the wiki's own rule (模块:数据库, 卡面图片), then names it falls back on."""
    text = pages["模块:卡牌资源内容/data"]["text"]
    resources = {int(i): re.findall(r'"([^"]+)"', body) for i, body in re.findall(r"\[(\d+)\]\s*=\s*\{([^}]*)\}", text)}
    by_name = dict(re.findall(r'\["([^"]+)"\]\s*=\s*"([^"]*)"', pages["模块:卡面数据库内容"]["text"]))
    # a game resource belongs to the card whose id it carries, otherwise to the first card that uses it
    owner = {}
    for cid in sorted(resources):
        first = resources[cid][0]
        if first == f"cards/{cid}":
            owner[first] = cid
        else:
            owner.setdefault(first, cid)
    name = {c["id"]: c["name"] for c in cards}
    out = {}
    for c in cards:
        first = resources.get(c["id"], [None])[0]
        tries = []
        if owner.get(first) in name:
            tries.append(f"{name[owner[first]]}-无背景.png")
        numbered = re.fullmatch(r"cards/(\d+)", first or "")
        if numbered and int(numbered.group(1)) in name:
            tries.append(f"{name[int(numbered.group(1))]}-无背景.png")
        tries.append(f"{c['name']}-无背景.png")
        if c["name"] in by_name:
            tries.append(by_name[c["name"]] + ".png")
        if first:
            # a few pictures were uploaded under the bare resource number
            tries.append(first.split("/")[-1] + ".png")
        tries.append(f"{c['name']}.png")
        out[c["id"]] = tries
    return out


CARD_BOX = re.compile(r"(?:\n\s*\|\s*([^=|\n{}]+?)\s*=\s*)?\{\{#invoke:卡牌图鉴\|renderCard(.*?)\n\s*\}\}", re.S)


def other_looks(pages, cards):
    """The tabs of a wiki page that show the card with a picture of its own: 奈费勒 as 宰相, 盖斯 as a prisoner, ...

    -> [(card id, tab label, name on the card, rarity, file name)]
    """
    by_id = {c["id"]: c for c in cards}
    out = []
    for title, page in pages.items():
        if page.get("ns") != 0 or "/" in title:  # subpages are drafts and archives
            continue
        for tab, body in CARD_BOX.findall(page["text"] or ""):
            field = dict(re.findall(r"\n\s*\|\s*([^=|\n]+?)\s*=[ \t]*([^\n]*)", body))
            picture = field.get("图片名称", "").strip()
            if not picture or not field.get("ID", "").strip().isdigit():
                continue
            cid = int(field["ID"])
            rarity = {zh: r for r, zh in RARITY.items()}.get(field.get("品级", "").strip(), by_id.get(cid, {}).get("rare", 4))
            out.append((cid, tab.strip(), field.get("名字", "").strip(), rarity, picture + ".png"))
    return out


# ---------------------------------------------------------------- download and shrink
def fetch(rec, folder):
    path = os.path.join(folder, rec["sha1"])
    if os.path.exists(path):
        return False
    if not rec["url"].startswith(IMAGE_HOST):
        raise RuntimeError("unexpected image host: " + rec["url"])
    data = get(rec["url"])
    if hashlib.sha1(data).hexdigest() != rec["sha1"]:
        raise RuntimeError("checksum mismatch: " + rec["name"])
    with open(path + ".part", "wb") as f:
        f.write(data)
    os.replace(path + ".part", path)
    return True


def shrink(job):
    src, dst, width, quality = job
    with Image.open(src) as im:
        im = im.convert("RGBA")
        if width and im.width > width:
            im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
        im.save(dst, "WEBP", quality=quality, alpha_quality=85, method=6)
    return os.path.getsize(dst)


def main(cache_dir, gen_dir, out_dir):
    folder = os.path.join(cache_dir, "images")
    os.makedirs(folder, exist_ok=True)
    os.makedirs(out_dir, exist_ok=True)
    pages = load_pages(cache_dir, ["0", "828"])
    with open(os.path.join(gen_dir, "cards.json"), encoding="utf-8") as f:
        cards = json.load(f)
    files = list_files(os.path.join(folder, "index.json"))

    first_user, art, missing = {}, {}, []
    tries, tabs = picture_names(pages, cards), other_looks(pages, cards)
    own = {c["id"]: RARITY.get(c.get("rare")) for c in cards}
    for cid, tab, _, _, file in tabs:
        # a tab that only says the rarity the card has anyway shows its usual look: the page knows best
        if cid in tries and re.fullmatch(f"{own[cid]}品[级质][A-Z]?", tab):
            tries[cid].insert(0, file)
    for c in sorted(cards, key=lambda c: c["id"]):
        hit = next((files[n.replace("_", " ")] for n in tries[c["id"]] if n.replace("_", " ") in files), None)
        if not hit:
            missing.append(c["name"])
            continue
        art[c["id"]] = first_user.setdefault(hit["sha1"], (str(c["id"]), hit))[0]
    looks = {}
    for cid, tab, name, rarity, file in tabs:
        hit = files.get(file.replace("_", " "))
        if not hit:
            print(f"  ! {tab or name} of card {cid}: the wiki has no file {file}")
            continue
        known = looks.setdefault(cid, [])
        key = str(cid) if cid not in art and not known else f"{cid}-{len(known) + 1}"
        picture = first_user.setdefault(hit["sha1"], (key, hit))[0]
        if picture != art.get(cid) and picture not in [x[2] for x in known]:
            known.append([tab, rarity, picture, name])
    jobs = {f"{key}.webp": (rec, WIDTH, 76) for key, rec in first_user.values()}
    for r, zh in RARITY.items():
        for kind, zh_kind in KINDS.items():
            jobs[f"plate-{r}-{kind}.webp"] = (files[f"{zh}底-{zh_kind}.png"], None, 80)
        jobs[f"rail-{r}.webp"] = (files[f"{zh}底-栅栏.png"], None, 80)
    jobs["rail-sultan.webp"] = (files["苏丹-栅栏.png"], WIDTH, 80)

    originals = {rec["sha1"]: rec for rec, _, _ in jobs.values()}
    print(f"{len(cards)} cards: {len(art)} with a picture, {len(missing)} without, {sum(map(len, looks.values()))} other looks; "
          f"{len(first_user)} different pictures, "
          f"{sum(r['size'] for r in originals.values()) / 1e6:.0f} MB of originals", flush=True)
    done = new = 0
    with cf.ThreadPoolExecutor(WORKERS) as pool:
        for fut in cf.as_completed([pool.submit(fetch, rec, folder) for rec in originals.values()]):
            new += fut.result()
            done += 1
            if done % 100 == 0:
                print(f"  {done}/{len(originals)} originals", flush=True)
    print(f"downloaded {new}, {len(originals) - new} were cached", flush=True)

    with cf.ProcessPoolExecutor() as pool:
        sizes = list(pool.map(shrink, [(os.path.join(folder, rec["sha1"]), os.path.join(out_dir, name), w, q)
                                       for name, (rec, w, q) in jobs.items()], chunksize=8))
    for stale in set(os.listdir(out_dir)) - set(jobs):
        if re.fullmatch(r"(\d+(-\d+)?|plate-\d-\w+|rail-\w+)\.webp", stale):
            os.remove(os.path.join(out_dir, stale))
    with open(os.path.join(gen_dir, "card_art.json"), "w", encoding="utf-8") as f:
        json.dump({"art": {str(k): v for k, v in sorted(art.items())}, "looks": {str(k): v for k, v in sorted(looks.items()) if v}},
                  f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(f"wrote {len(sizes)} pictures, {sum(sizes) / 1e6:.1f} MB")
    print("no picture on the wiki for:", "、".join(dict.fromkeys(missing)))


if __name__ == "__main__":
    a = sys.argv[1:]
    main(a[0] if a else ".cache/wiki", a[1] if len(a) > 1 else "data/generated", a[2] if len(a) > 2 else "public/cards")
