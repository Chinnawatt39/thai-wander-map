#!/usr/bin/env python3
"""Fetch real Wikimedia/Wikipedia images for provinces + highlights."""

from __future__ import annotations

import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROVINCES_PATH = ROOT / "src/data/provinces.json"
PROGRESS_PATH = ROOT / "src/data/image-progress.json"
TODO_MD = ROOT / "IMAGE_TODO.md"

UA = "ThaiWanderMap/1.0 (educational; contact local-dev)"
SLEEP = 0.45
RATE_LIMIT_HITS = 0


def log(msg: str) -> None:
    print(msg, flush=True)


def cooldown(reason: str) -> None:
    global RATE_LIMIT_HITS
    RATE_LIMIT_HITS += 1
    wait = min(12, 2 + RATE_LIMIT_HITS)
    log(f"    cooldown {wait}s ({reason})")
    time.sleep(wait)


def load_json(path: Path, default):
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def fetch_json(url: str, retries: int = 2):
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=20) as res:
                return json.loads(res.read().decode("utf-8"))
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(0.6 * (attempt + 1))
    raise last_err  # type: ignore[misc]


def enlarge(url: str | None) -> str | None:
    if not url:
        return None
    # Wikimedia allows only listed widths (e.g. 500); 800 returns HTTP 400.
    cleaned = re.sub(r"\?.*$", "", url)
    return re.sub(r"/\d+px-", "/500px-", cleaned)


def is_real(url: str | None) -> bool:
    if not url:
        return False
    return "wikimedia.org" in url or "wikipedia.org" in url


def wiki_thumb(title: str, lang: str = "th") -> str | None:
    qs = urllib.parse.urlencode(
        {
            "action": "query",
            "format": "json",
            "titles": title,
            "prop": "pageimages",
            "pithumbsize": 500,
            "redirects": 1,
        }
    )
    try:
        data = fetch_json(f"https://{lang}.wikipedia.org/w/api.php?{qs}")
    except Exception as exc:  # noqa: BLE001
        log(f"    wiki err ({lang}) {title}: {type(exc).__name__}")
        if "HTTPError" in type(exc).__name__ or "HTTP" in str(exc):
            cooldown("wiki")
        return None
    pages = (data.get("query") or {}).get("pages") or {}
    for page in pages.values():
        if page.get("missing") is not None:
            return None
        thumb = (page.get("thumbnail") or {}).get("source")
        if thumb:
            return enlarge(thumb)
    return None


def commons_thumb(query: str) -> str | None:
    qs = urllib.parse.urlencode(
        {
            "action": "query",
            "format": "json",
            "generator": "search",
            "gsrsearch": query,
            "gsrlimit": 4,
            "gsrnamespace": 6,
            "prop": "imageinfo",
            "iiprop": "url|mime",
            "iiurlwidth": 500,
        }
    )
    try:
        data = fetch_json(f"https://commons.wikimedia.org/w/api.php?{qs}")
    except Exception as exc:  # noqa: BLE001
        log(f"    commons err {query}: {type(exc).__name__}")
        if "HTTPError" in type(exc).__name__ or "HTTP" in str(exc):
            cooldown("commons")
        return None
    pages = (data.get("query") or {}).get("pages") or {}
    for page in sorted(pages.values(), key=lambda p: p.get("index", 999)):
        info = (page.get("imageinfo") or [{}])[0]
        mime = info.get("mime") or ""
        if not mime.startswith("image/") or "svg" in mime:
            continue
        return enlarge(info.get("thumburl") or info.get("url"))
    return None


def resolve_image(title: str, extras: list[str] | None = None) -> str | None:
    titles = [title]
    if extras:
        titles.extend(extras[:1])
    # Prefer Thai wiki, then English, then one Commons query
    for t in titles:
        img = wiki_thumb(t, "th")
        time.sleep(SLEEP)
        if img:
            return img
    for t in titles:
        img = wiki_thumb(t, "en")
        time.sleep(SLEEP)
        if img:
            return img
    img = commons_thumb(f"{title} Thailand")
    time.sleep(SLEEP)
    return img


def province_status(p: dict) -> str:
    cover_ok = is_real(p.get("coverImage"))
    hs = p.get("highlights") or []
    real_hs = sum(1 for h in hs if is_real(h.get("image")))
    if cover_ok and hs and real_hs == len(hs):
        return "done"
    if cover_ok or real_hs > 0:
        return "partial"
    return "pending"


def write_todo_md(provinces: list[dict], progress: dict) -> None:
    counts = {"done": 0, "partial": 0, "pending": 0}
    for p in provinces:
        st = progress.get(p["id"], {}).get("status", province_status(p))
        counts[st] = counts.get(st, 0) + 1
    lines = [
        "# IMAGE TODO — รูปจริงต่อจังหวัด",
        "",
        "รูปจริง = URL จาก Wikipedia / Wikimedia Commons",
        "",
        f"- ✅ done: **{counts['done']}**",
        f"- 🟡 partial: **{counts['partial']}**",
        f"- ⬜ pending: **{counts['pending']}**",
        "",
        "| # | จังหวัด | สถานะ | ปกจริง | ที่เที่ยวจริง |",
        "|---|---------|--------|--------|----------------|",
    ]
    for i, p in enumerate(provinces, 1):
        st = progress.get(p["id"], {}).get("status", province_status(p))
        cover = "yes" if is_real(p.get("coverImage")) else "no"
        hs = p.get("highlights") or []
        real_hs = sum(1 for h in hs if is_real(h.get("image")))
        mark = {"done": "✅", "partial": "🟡", "pending": "⬜"}.get(st, "⬜")
        lines.append(
            f"| {i} | {p['nameTh']} (`{p['id']}`) | {mark} {st} | {cover} | {real_hs}/{len(hs)} |"
        )
    TODO_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")


def persist(provinces: list[dict], progress: dict) -> None:
    save_json(PROVINCES_PATH, provinces)
    save_json(PROGRESS_PATH, progress)
    write_todo_md(provinces, progress["provinces"])


def process_one(p: dict) -> None:
    name_th = p["nameTh"]
    name_en = p["nameEn"]
    log(f"→ {name_th}")

    cover = resolve_image(
        f"จังหวัด{name_th}",
        extras=[f"{name_en} province", name_en, name_th],
    )
    if cover:
        p["coverImage"] = cover
        log("  cover OK")
    else:
        log("  cover FAIL")

    new_hs = []
    for h in p["highlights"]:
        title = h["title"] if isinstance(h, dict) else h
        old = h.get("image") if isinstance(h, dict) else ""
        img = resolve_image(title, extras=[f"{title} ({name_th})"])
        if not img and is_real(old):
            img = old
        if not img:
            img = p.get("coverImage") or old
        ok = is_real(img)
        new_hs.append({"title": title, "image": img or ""})
        log(f"  - {title}: {'OK' if ok else 'fallback'}")
    p["highlights"] = new_hs


def main(argv: list[str]) -> int:
    provinces = load_json(PROVINCES_PATH, [])
    progress = load_json(PROGRESS_PATH, {"provinces": {}})
    if "provinces" not in progress:
        progress = {"provinces": {}}

    ids = [a for a in argv[1:] if not a.startswith("--")]
    only = set(ids) if ids else None

    for p in provinces:
        progress["provinces"].setdefault(p["id"], {})
        progress["provinces"][p["id"]]["nameTh"] = p["nameTh"]
        progress["provinces"][p["id"]]["status"] = province_status(p)

    targets = []
    for p in provinces:
        if only and p["id"] not in only:
            continue
        if not only and progress["provinces"][p["id"]].get("status") == "done":
            continue
        targets.append(p)

    # keep input order if ids provided
    if only:
        order = {pid: i for i, pid in enumerate(ids)}
        targets.sort(key=lambda p: order.get(p["id"], 999))

    log(f"Will process {len(targets)} provinces")
    by_id = {p["id"]: p for p in provinces}

    for idx, p in enumerate(targets, 1):
        log(f"\n[{idx}/{len(targets)}]")
        try:
            process_one(p)
        except Exception as exc:  # noqa: BLE001
            log(f"  ERROR {exc}")
        by_id[p["id"]] = p
        provinces = [by_id[x["id"]] for x in provinces]
        st = province_status(p)
        progress["provinces"][p["id"]] = {
            "nameTh": p["nameTh"],
            "status": st,
            "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }
        persist(provinces, progress)
        log(f"  status => {st}")

    log("\nFinished batch. See IMAGE_TODO.md")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
