#!/usr/bin/env python3
"""Download the raw wikitext of the Sultan's Game BWIKI into a local cache.

    python3 scripts/wiki/fetch.py [cache_dir]        (default: .cache/wiki)

Output: <cache_dir>/allpages.json and <cache_dir>/raw/ns<N>.jsonl (one JSON object per page:
title, ns, pageid, ts, revid, text, cats).  The download is resumable: pages already present
in the .jsonl files are skipped, so delete the cache directory to force a full refresh.

The cache is *not* committed (see .gitignore); `build_generated.py` turns it into the
committed files under data/generated/.
"""
import json, os, sys, time, urllib.parse, urllib.request

API = "https://wiki.biligame.com/sultansgame/api.php"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
NAMESPACES = [0, 4, 10, 12, 14, 828]   # main, project, template, help, category, module
BATCH = 40
DELAY = 0.4


def call(params, retries=5):
    params = dict(params, format="json", formatversion="2")
    data = urllib.parse.urlencode(params).encode("utf-8")
    for i in range(retries):
        try:
            req = urllib.request.Request(API, data=data, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # network hiccup: back off and retry
            print("  retry", i + 1, e, file=sys.stderr)
            time.sleep(3 * (i + 1))
    raise RuntimeError("wiki API request failed after retries")


def list_pages(ns):
    out, cont = [], {}
    while True:
        d = call(dict(action="query", list="allpages", apnamespace=ns, aplimit=500, **cont))
        out += d["query"]["allpages"]
        if "continue" not in d:
            return out
        cont = d["continue"]
        time.sleep(DELAY)


def dump_namespace(ns, titles, out_path):
    done = set()
    if os.path.exists(out_path):
        for line in open(out_path, encoding="utf-8"):
            try:
                done.add(json.loads(line)["title"])
            except Exception:
                pass
    todo = [t for t in titles if t not in done]
    print(f"ns {ns}: {len(titles)} pages, {len(todo)} to download", flush=True)
    with open(out_path, "a", encoding="utf-8") as f:
        for i in range(0, len(todo), BATCH):
            batch = todo[i:i + BATCH]
            q = dict(action="query", prop="revisions|categories", rvprop="content|timestamp|ids",
                     rvslots="main", cllimit="max", titles="|".join(batch))
            d = call(q)
            pages = d.get("query", {}).get("pages", [])
            cats = {p["title"]: [c["title"] for c in p.get("categories", [])] for p in pages}
            cont = d.get("continue")
            while cont:  # category lists can be paginated
                d2 = call(dict(action="query", prop="categories", cllimit="max", titles="|".join(batch), **cont))
                for p in d2.get("query", {}).get("pages", []):
                    cats.setdefault(p["title"], []).extend(c["title"] for c in p.get("categories", []))
                cont = d2.get("continue")
            for p in pages:
                rec = {"title": p["title"], "ns": p.get("ns"), "pageid": p.get("pageid"), "missing": p.get("missing", False)}
                revs = p.get("revisions") or []
                if revs:
                    rec["ts"] = revs[0].get("timestamp")
                    rec["revid"] = revs[0].get("revid")
                    rec["text"] = revs[0]["slots"]["main"].get("content", "")
                rec["cats"] = cats.get(p["title"], [])
                f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            f.flush()
            if (i // BATCH) % 10 == 0:
                print(f"   ns {ns}: {i}/{len(todo)}", flush=True)
            time.sleep(DELAY)


def main(cache_dir):
    raw = os.path.join(cache_dir, "raw")
    os.makedirs(raw, exist_ok=True)
    index_path = os.path.join(cache_dir, "allpages.json")
    if os.path.exists(index_path):
        index = json.load(open(index_path, encoding="utf-8"))
    else:
        index = {}
        for ns in NAMESPACES:
            index[str(ns)] = list_pages(ns)
            print(f"ns {ns}: {len(index[str(ns)])} titles")
        json.dump(index, open(index_path, "w", encoding="utf-8"), ensure_ascii=False)
    for ns in NAMESPACES:
        dump_namespace(ns, [p["title"] for p in index.get(str(ns), [])], os.path.join(raw, f"ns{ns}.jsonl"))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".cache/wiki")
