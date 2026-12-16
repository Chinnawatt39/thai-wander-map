#!/usr/bin/env python3
"""Re-fetch unique images for attractions that currently share a URL."""

from __future__ import annotations

import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROVINCES_PATH = ROOT / "src/data/provinces.json"
PROGRESS_PATH = ROOT / "src/data/image-progress.json"
TODO_MD = ROOT / "IMAGE_TODO.md"

UA = "ThaiWanderMap/1.1 (dedupe; educational)"
SLEEP = 0.4

# Extra English/search aliases to get distinct photos
ALIASES: dict[str, list[str]] = {
    "น้ำตกพลิ้ว": ["Namtok Phlio National Park", "Phlio waterfall Chanthaburi"],
    "ชุมชนชายหาดแหลมสิงห์": ["Laem Sing Chanthaburi", "Laem Sing beach"],
    "วัดหนองแวง": ["Wat Nong Wang Khon Kaen", "Phra Mahathat Kaen Nakhon"],
    "ยูเนสโกไดโนเสาร์": ["Phu Wiang Dinosaur Museum", "Phuwiangosaurus"],
    "ถนนคนเดิน": ["Khon Kaen walking street", "Night market Khon Kaen"],
    "บึงแก่นนครกาฬสินธุ์": ["Bueng Kaen Nakhon", "Kaen Nakhon lake"],
    "วนอุทยานแห่งชาติภูผาแดง": ["Phu Faek Forest Park", "Phu Pha Daeng"],
    "วัดพระแก้วกำแพงเพชร": ["Wat Phra Kaeo Kamphaeng Phet", "Kamphaeng Phet Historical Park temple"],
    "วัดโสธรวรารามวรวิหาร": ["Wat Sothonwararam", "Wat Sothon Chachoengsao"],
    "สวนนกชัยนาท": ["Chai Nat Bird Park"],
    "วัดปากคลองมะขามเฒ่า": ["Wat Pak Khlong Makham Thao"],
    "หาดทรายรี": ["Sairee Beach Chumphon"],
    "เกาะเต่าเส้นทางชุมพร": ["Ko Tao Thailand", "Koh Tao island"],
    "สะพานมอญชุมพร": ["Mon Bridge", "Saphan Mon"],
    "เกาะมุก": ["Ko Muk", "Koh Mook Emerald Cave"],
    "ถ้ำเลเขากอบ": ["Tham Le Khao Kob", "Khao Kop cave Trang"],
    "หาดปากเมง": ["Pak Meng Beach Trang"],
    "เกาะหลีเป๊ะ": ["Koh Lipe", "Ko Lipe Satun"],
    "อุทยานแห่งชาติตะรุเตา": ["Tarutao National Park"],
    "ทะเลบัวแดง": ["Red Lotus Lake Udon Thani", "Talay Bua Daeng"],
    "บ้านเชียง": ["Ban Chiang", "Ban Chiang archaeological site"],
    "วัดร่องขุ่น": ["Wat Rong Khun", "White Temple Chiang Rai"],
    "วัดร่องเสือเต้น": ["Wat Rong Suea Ten", "Blue Temple Chiang Rai"],
    "สามเหลี่ยมทองคำ": ["Golden Triangle Thailand", "Sop Ruak"],
    "ดอยแม่สลอง": ["Doi Mae Salong"],
    "เขาค้อ": ["Khao Kho", "Khao Kho Phetchabun"],
    "วัดพระธาตุผาซ่อนแก้ว": ["Wat Phra That Pha Son Kaew"],
    "ภูกระดึง": ["Phu Kradueng"],
    "ภูเรือ": ["Phu Ruea"],
    "เชียงคาน": ["Chiang Khan Loei"],
    "ปราสาทหินพนมรุ้ง": ["Phanom Rung Historical Park"],
    "ปราสาทเมืองต่ำ": ["Muang Tam", "Prasat Muang Tam"],
    "เกาะช้าง": ["Ko Chang Trat", "Koh Chang island"],
    "เกาะเสม็ด": ["Ko Samet", "Koh Samet Rayong"],
    "เกาะสมุย": ["Ko Samui", "Koh Samui"],
    "เกาะพะงัน": ["Ko Pha Ngan"],
    "พัทยา": ["Pattaya Beach", "Pattaya City"],
    "เกาะล้าน": ["Ko Lan", "Koh Larn"],
    "บางแสน": ["Bang Saen Beach"],
    "ศรีราชา": ["Si Racha", "Sriracha Thailand"],
    "อ่าวพังงา": ["Phang Nga Bay", "James Bond Island bay"],
    "เกาะเจมส์บอนด์": ["Khao Phing Kan", "James Bond Island"],
    "สุสานหอย": ["Shell Cemetery Krabi", "Susan Hoi"],
    "ทะเลน้อย": ["Thale Noi", "Thale Noi Phatthalung"],
    "พระธาตุพนม": ["Phra That Phanom"],
    "พระปฐมเจดีย์": ["Phra Pathommachedi"],
    "ตลาดน้ำดำเนินสะดวก": ["Damnoen Saduak Floating Market"],
    "ตลาดน้ำอัมพวา": ["Amphawa Floating Market"],
    "เมืองโบราณ": ["Ancient City Samut Prakan", "Muang Boran"],
    "พระสมุทรเจดีย์": ["Phra Samut Chedi"],
    "วัดพระพุทธบาท": ["Wat Phra Phutthabat Saraburi"],
    "น้ำตกเจ็ดสาวน้อย": ["Namtok Chet Sao Noi"],
    "ปราสาทศรีมโหสถ": ["Si Mahosot", "Dong Si Maha Phot"],
    "วัดแก้วพิจิตร": ["Wat Kaew Phichit"],
    "อุทยานแห่งชาติเขาใหญ่ฝั่งปราจีน": ["Khao Yai National Park"],
    "หาดวอนนภาหัวหิน": ["Hua Hin Beach", "Hua Hin"],
    "อุทยานแห่งชาติเขาสามร้อยยอด": ["Khao Sam Roi Yot National Park"],
    "อ่าวมะนาว": ["Ao Manao Prachuap"],
    "เขื่อนภูมิพล": ["Bhumibol Dam"],
    "ผาแต้ม": ["Pha Taem National Park"],
    "ปางอุ๋ง": ["Pang Ung", "Pang Tong Royal Project"],
    "วัดจองคำ": ["Wat Chong Kham Mae Hong Son"],
    "เมืองสามหมอก": ["Mae Hong Son town"],
}


def log(msg: str) -> None:
    print(msg, flush=True)


def fetch_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=25) as res:
        return json.loads(res.read().decode("utf-8"))


def normalize(url: str | None) -> str | None:
    if not url:
        return None
    url = re.sub(r"\?.*$", "", url)
    return re.sub(r"/\d+px-", "/500px-", url)


def wiki_thumb(title: str, lang: str) -> str | None:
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
        log(f"    wiki fail {lang} {title}: {type(exc).__name__}")
        time.sleep(2)
        return None
    for page in ((data.get("query") or {}).get("pages") or {}).values():
        if page.get("missing") is not None:
            return None
        thumb = (page.get("thumbnail") or {}).get("source")
        if thumb:
            return normalize(thumb)
    return None


def commons_thumbs(query: str, limit: int = 8) -> list[str]:
    qs = urllib.parse.urlencode(
        {
            "action": "query",
            "format": "json",
            "generator": "search",
            "gsrsearch": query,
            "gsrlimit": limit,
            "gsrnamespace": 6,
            "prop": "imageinfo",
            "iiprop": "url|mime",
            "iiurlwidth": 500,
        }
    )
    try:
        data = fetch_json(f"https://commons.wikimedia.org/w/api.php?{qs}")
    except Exception as exc:  # noqa: BLE001
        log(f"    commons fail {query}: {type(exc).__name__}")
        time.sleep(2)
        return []
    out: list[str] = []
    pages = sorted(((data.get("query") or {}).get("pages") or {}).values(), key=lambda p: p.get("index", 999))
    for page in pages:
        info = (page.get("imageinfo") or [{}])[0]
        mime = info.get("mime") or ""
        if not mime.startswith("image/") or "svg" in mime:
            continue
        url = normalize(info.get("thumburl") or info.get("url"))
        if url:
            out.append(url)
    return out


def find_unique(title: str, province_th: str, used: set[str]) -> str | None:
    queries = [title, *ALIASES.get(title, []), f"{title} {province_th}", f"{title} Thailand"]
    # wiki first
    for q in queries:
        for lang in ("th", "en"):
            img = wiki_thumb(q, lang)
            time.sleep(SLEEP)
            if img and img not in used:
                return img
    # commons candidates
    for q in queries:
        for img in commons_thumbs(q):
            time.sleep(SLEEP)
            if img not in used:
                return img
    return None


def is_real(url: str | None) -> bool:
    return bool(url) and ("wikimedia.org" in url or "wikipedia.org" in url)


def write_todo(provinces: list[dict]) -> None:
    lines = [
        "# IMAGE TODO — รูปจริงต่อจังหวัด",
        "",
        "รูปจริง = URL จาก Wikipedia / Wikimedia Commons (ไม่ซ้ำในจังหวัดเดียวกัน)",
        "",
    ]
    dup_count = 0
    done = 0
    for i, p in enumerate(provinces, 1):
        seen = set()
        dups = 0
        for url in [p.get("coverImage"), *[h.get("image") for h in p["highlights"]]]:
            if not url:
                dups += 1
                continue
            if url in seen:
                dups += 1
            else:
                seen.add(url)
        if dups == 0 and all(is_real(p.get("coverImage")) and is_real(h.get("image")) for h in p["highlights"]):
            status = "✅ unique"
            done += 1
        else:
            status = f"🟡 dup×{dups}"
            dup_count += 1
        if i == 1:
            lines += [
                f"- unique provinces: will recount below",
                "",
                "| # | จังหวัด | สถานะ | ปก | ที่เที่ยว |",
                "|---|---------|--------|----|-----------|",
            ]
        real_hs = sum(1 for h in p["highlights"] if is_real(h.get("image")))
        lines.append(
            f"| {i} | {p['nameTh']} (`{p['id']}`) | {status} | {'yes' if is_real(p.get('coverImage')) else 'no'} | {real_hs}/{len(p['highlights'])} |"
        )
    # rewrite header counts
    unique_n = sum(
        1
        for p in provinces
        if len({p.get("coverImage"), *[h.get("image") for h in p["highlights"]]})
        == 1 + len(p["highlights"])
    )
    lines[3] = f"- provinces with all-unique image set: **{unique_n}/77**"
    lines[4] = f"- provinces still with duplicate URLs: **{dup_count}**"
    TODO_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> int:
    provinces = json.loads(PROVINCES_PATH.read_text(encoding="utf-8"))
    fixed = 0
    remaining = 0

    for p in provinces:
        used = set()
        cover = p.get("coverImage")
        if cover:
            used.add(cover)
        log(f"→ {p['nameTh']}")
        for h in p["highlights"]:
            img = h.get("image") or ""
            if img and img not in used:
                used.add(img)
                log(f"  keep {h['title']}")
                continue
            # duplicate or empty — refetch unique
            new_img = find_unique(h["title"], p["nameTh"], used)
            if new_img:
                h["image"] = new_img
                used.add(new_img)
                fixed += 1
                log(f"  fixed {h['title']}")
            else:
                remaining += 1
                log(f"  STILL DUP/MISSING {h['title']}")
            time.sleep(SLEEP)
        PROVINCES_PATH.write_text(json.dumps(provinces, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        write_todo(provinces)

    # progress file
    progress = {"provinces": {}}
    for p in provinces:
        urls = [p.get("coverImage"), *[h.get("image") for h in p["highlights"]]]
        unique = len(set(urls)) == len(urls) and all(is_real(u) for u in urls)
        progress["provinces"][p["id"]] = {
            "nameTh": p["nameTh"],
            "status": "done" if unique else "partial",
            "unique": unique,
        }
    PROGRESS_PATH.write_text(json.dumps(progress, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    write_todo(provinces)
    log(f"\nFixed {fixed} images; still problematic: {remaining}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
