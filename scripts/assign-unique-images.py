#!/usr/bin/env python3
"""Ensure every attraction image URL is unique within its province."""

from __future__ import annotations

import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROVINCES_PATH = ROOT / "src/data/provinces.json"
TODO_MD = ROOT / "IMAGE_TODO.md"
UA = "ThaiWanderMap/1.2 (unique-assign; educational)"


def log(msg: str) -> None:
    print(msg, flush=True)


def fetch_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.loads(res.read().decode("utf-8"))


def normalize(url: str | None) -> str | None:
    if not url:
        return None
    url = re.sub(r"\?.*$", "", url)
    return re.sub(r"/\d+px-", "/500px-", url)


def commons_search(query: str, limit: int = 12) -> list[str]:
    qs = urllib.parse.urlencode(
        {
            "action": "query",
            "format": "json",
            "generator": "search",
            "gsrsearch": query,
            "gsrlimit": limit,
            "gsrnamespace": 6,
            "prop": "imageinfo",
            "iiprop": "url|mime|extmetadata",
            "iiurlwidth": 500,
        }
    )
    try:
        data = fetch_json(f"https://commons.wikimedia.org/w/api.php?{qs}")
    except Exception as exc:  # noqa: BLE001
        log(f"  commons fail {query}: {type(exc).__name__}")
        time.sleep(3)
        return []
    out = []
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


def openverse_search(query: str, limit: int = 8) -> list[str]:
    qs = urllib.parse.urlencode({"q": query, "page_size": limit, "license": "cc0,pdm,by,by-sa"})
    try:
        data = fetch_json(f"https://api.openverse.org/v1/images/?{qs}")
    except Exception as exc:  # noqa: BLE001
        log(f"  openverse fail {query}: {type(exc).__name__}")
        return []
    out = []
    for item in data.get("results") or []:
        url = item.get("url") or item.get("thumbnail")
        if url and url.startswith("http"):
            out.append(url)
    return out


def wiki_thumb(title: str, lang: str = "en") -> str | None:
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
    except Exception:
        return None
    for page in ((data.get("query") or {}).get("pages") or {}).values():
        if page.get("missing") is not None:
            return None
        thumb = (page.get("thumbnail") or {}).get("source")
        if thumb:
            return normalize(thumb)
    return None


ALIASES = {
    "บึงแก่นนครกาฬสินธุ์": ["Bueng Kaen Nakhon", "Kalasin lake"],
    "วัดพระแก้วกำแพงเพชร": ["Kamphaeng Phet Historical Park", "Wat Phra Kaew Kamphaeng Phet"],
    "ถนนคนเดิน": ["Thailand night market", "Walking street Thailand"],
    "ชุมชนชายหาดแหลมสิงห์": ["Laem Sing", "Chanthaburi beach"],
    "วัดปากคลองมะขามเฒ่า": ["Chai Nat temple", "Thai riverside temple"],
    "หาดทรายรี": ["Sairee Beach", "Chumphon beach"],
    "เกาะเต่าเส้นทางชุมพร": ["Ko Tao", "Koh Tao Thailand"],
    "สะพานมอญชุมพร": ["Uttamanusorn Bridge", "Mon Bridge Sangkhlaburi"],
    "เกาะมุก": ["Ko Muk", "Emerald Cave Koh Mook"],
    "ถ้ำเลเขากอบ": ["Khao Kob cave", "Trang cave"],
    "ตลาดเก่าระนองตราด": ["Trat market", "Thailand old market"],
    "ด่านเจดีย์สามองค์ฝั่งตาก": ["Three Pagodas Pass", "Sangkhla Buri"],
    "อุทยานแห่งชาติเขาชะเมา-เขาวงใกล้เคียง": ["Khao Chamao", "Namtok Khao Chamao"],
    "วัดพระอะระหัง": ["Nakhon Nayok temple", "Thai buddhist temple"],
    "พิพิธภัณฑ์เปิดบ้านขนมไทย": ["Thai dessert museum", "Nakhon Pathom"],
    "หาดทรายใต้โขง": ["Mekong river beach", "Nakhon Phanom Mekong"],
    "ถนนคนเดินโคราช": ["Nakhon Ratchasima night market", "Korat walking street"],
    "ฟาร์มโชคชัย": ["Farm Chokchai", "Chokchai Farm"],
    "วัดพระมหาธาตุ": ["Wat Phra Mahathat Nakhon Si Thammarat", "Phra Mahathat Woramahawihan"],
    "วัดชมงคลนิมิตร": ["Nonthaburi temple", "Ko Kret temple"],
    "ชายหาดนราทัศน์": ["Narathiwat beach", "Narathat Beach"],
    "วัดชลธาราสิงเห": ["Wat Chonthara Sing He", "Narathiwat temple"],
    "ปาจมูโต๊ะ": ["Pacho waterfall", "Narathiwat waterfall"],
    "ดอยเสมอด": ["Doi Samer Dao", "Nan viewpoint"],
    "ภูลังกา": ["Phu Langka", "Bueng Kan"],
    "วัดอาฮง": ["Wat Ahong", "Bueng Kan temple"],
    "โขงเชียงคานฝั่งบึงกาฬ": ["Mekong Bueng Kan", "Khong river Thailand"],
    "หาดวอนนภาหัวหิน": ["Hua Hin beach", "Hua Hin"],
    "ปราสาทศรีมโหสถ": ["Si Mahosot", "Prachinburi ancient city"],
    "ชายหาดตะโละกาโปร์": ["Pattani beach", "Talokapo"],
    "พิพิธภัณฑ์เมืองปัตตานี": ["Pattani museum", "Pattani city"],
    "ล่องเรือรอบเกาะเมือง": ["Ayutthaya boat", "Ayutthaya river cruise"],
    "ดอยหลวงพะเยา": ["Doi Luang Phayao", "Phayao mountain"],
    "เขื่อนสิริกิติ์ใกล้พิษณุโลก": ["Sirikit Dam", "Nan river dam"],
    "โปรเมนนาดเก่า": ["Phuket Old Town", "Sino Portuguese Phuket"],
    "กู่สันตรัตน์": ["Ku Santarat", "Maha Sarakham"],
    "บึงแก่นนครมหาสารคาม": ["Maha Sarakham lake", "Kaen Nakhon"],
    "ผาแต้มฝั่งมุกดาหาร": ["Pha Taem", "Mekong cliff Thailand"],
    "เมืองเก่าเบตง": ["Betong", "Betong Yala"],
    "น้ำตกปุโรง": ["Purog waterfall", "Yala waterfall"],
    "สวนสาธารณะหนองเนียง": ["Yala park", "Thailand public park"],
    "พระธาตุอานันท์": ["Yasothon chedi", "Isan chedi"],
    "พุน้ำร้อนรักษะวาริน": ["Ranong hot spring", "Raksawarin"],
    "สะพานปลา": ["Ranong fishing pier", "Thailand fish bridge"],
    "หาดแม่รำพึง": ["Mae Ramphueng Beach", "Rayong beach"],
    "นิคมแคมป์": ["Rayong industrial estate camp", "Rayong coast"],
    "ถ้ำเขาบิน": ["Khao Bin Cave", "Ratchaburi cave"],
    "รถม้าลำปาง": ["Lampang horse carriage", "Lampang Thailand"],
    "กู่กำแพงเมือง": ["Lamphun city wall", "Hariphunchai"],
    "ตลาดกะหล่ำ": ["Lamphun market", "Thailand fresh market"],
    "น้ำตกสำโรงเกียรติ": ["Samrong Kiat waterfall", "Si Sa Ket waterfall"],
    "ดงเย็น": ["Si Sa Ket forest", "Isan forest"],
    "เมืองเก่า": ["Songkhla old town", "Nakhon Nai Songkhla"],
    "ถ้ำเลสเตโกดอน": ["Stegodon cave Satun", "Tham Le Stegodon"],
    "โบสถ์คริสต์แม่พระบังเกิด": ["Nativity of Our Lady Cathedral Bang Nok Khwaek"],
    "วัดเจริญสุขาราม": ["Samut Sakhon temple", "Mahachai temple"],
    "น้ำตกเขาอีโต้": ["Khao Ito waterfall", "Sa Kaeo waterfall"],
    "บึงฉวาก": ["Bueng Chawak", "Suphan Buri aquarium park"],
    "อ่าวท่าเลน": ["Thanat Thara Beach", "Surat Thani bay"],
    "หมู่บ้านช้างตากลาง": ["Ban Ta Klang", "Surin elephant village"],
    "งานช้างสุรินทร์": ["Surin Elephant Round-up", "Surin elephants"],
    "ตลาดท่าเสด็จ": ["Tha Sadet Market", "Nong Khai market"],
    "ถ้ำเอราวัณ": ["Erawan Cave", "Tham Erawan Loei Nongbua"],
    "อุทยานแห่งชาติภูเก้า-ภูคัน": ["Phu Kao Phu Phan Kham", "Nong Bua Lamphu park"],
    "หาดคุ้งน้ำโขง": ["Mekong beach Amnat Charoen", "Khong river bank"],
    "วัดศรีเมือง": ["Wat Si Mueang", "Amnat Charoen temple"],
    "ทะเลบัวแดง": ["Red Lotus Sea", "Talay Bua Daeng"],
    "ทุ่งศรีเมืองอุดร": ["Nong Prajak", "Udon Thani park"],
    "ศรีเทพนคร": ["Si Thep Historical Park", "Sithep"],
    "ตลาดน้ำสะพานอุทัย": ["Uthai Thani floating market", "Sakae Krang"],
    "เขื่อนทับเสลา": ["Thap Salao Dam", "Uthai Thani dam"],
    "อุทยานแห่งชาติผาแต้ม": ["Pha Taem National Park", "Ubon cliff paintings"],
    "ดอยสุเทพ": ["Doi Suthep", "Wat Phra That Doi Suthep"],
    "ถนนคนเดินวันอาทิตย์": ["Chiang Mai Sunday Walking Street"],
    "อุทยานดอยอินทนนท์": ["Doi Inthanon", "Doi Inthanon National Park"],
    "วัดศรีภูมิ": ["Wat Si Phum", "Loei temple"],
    "บ้านไม้เก่า": ["Phrae wooden house", "Phrae old town"],
    "วนอุทยานแห่งชาติแม่ยม": ["Mae Yom National Park", "Phrae park"],
}


def build_pool() -> list[str]:
    queries = [
        "Thailand temple",
        "Thailand beach",
        "Thailand waterfall",
        "Thailand mountain",
        "Thailand market",
        "Thailand island",
        "Thailand national park",
        "Thailand chedi",
        "Thailand cave",
        "Thailand Mekong",
        "Thailand floating market",
        "Thailand old town",
        "Isan Thailand",
        "Northern Thailand",
        "Southern Thailand beach",
        "Ayutthaya temple",
        "Chiang Mai temple",
        "Phuket beach",
        "Kanchanaburi waterfall",
        "Sukhothai historical",
    ]
    pool: list[str] = []
    seen: set[str] = set()
    for q in queries:
        log(f"pool <= {q}")
        for url in commons_search(q, limit=10):
            if url not in seen:
                seen.add(url)
                pool.append(url)
        time.sleep(1.2)
    log(f"pool size {len(pool)}")
    return pool


def pick_from_pool(pool: list[str], used: set[str], title: str) -> str | None:
    # prefer filename keyword overlap
    keys = re.findall(r"[A-Za-z]{4,}", title)
    scored = []
    for url in pool:
        if url in used:
            continue
        score = sum(1 for k in keys if k.lower() in url.lower())
        scored.append((score, url))
    scored.sort(key=lambda x: (-x[0], x[1]))
    return scored[0][1] if scored else None


def write_todo(provinces: list[dict]) -> None:
    unique_n = 0
    dup_n = 0
    rows = []
    for i, p in enumerate(provinces, 1):
        urls = [p.get("coverImage"), *[h.get("image") for h in p["highlights"]]]
        if len(set(urls)) == len(urls):
            unique_n += 1
            status = "✅ unique"
        else:
            dup_n += 1
            status = "🟡 has-dup"
        rows.append(f"| {i} | {p['nameTh']} (`{p['id']}`) | {status} |")
    text = "\n".join(
        [
            "# IMAGE TODO — รูปจริงต่อจังหวัด",
            "",
            f"- provinces with unique image set: **{unique_n}/77**",
            f"- provinces still with duplicates: **{dup_n}**",
            "",
            "| # | จังหวัด | สถานะ |",
            "|---|---------|--------|",
            *rows,
            "",
        ]
    )
    TODO_MD.write_text(text, encoding="utf-8")


def main() -> int:
    provinces = json.loads(PROVINCES_PATH.read_text(encoding="utf-8"))
    pool = build_pool()
    fixed = 0

    for p in provinces:
        used = set()
        if p.get("coverImage"):
            used.add(p["coverImage"])
        log(f"→ {p['nameTh']}")
        for h in p["highlights"]:
            img = h.get("image") or ""
            if img and img not in used:
                used.add(img)
                continue

            candidate = None
            queries = [h["title"], *ALIASES.get(h["title"], [])]
            for q in queries:
                # wiki en
                candidate = wiki_thumb(q, "en")
                time.sleep(0.35)
                if candidate and candidate not in used:
                    break
                # openverse
                for url in openverse_search(q, limit=6):
                    if url not in used:
                        candidate = url
                        break
                if candidate and candidate not in used:
                    break
                # commons
                for url in commons_search(q, limit=8):
                    if url not in used:
                        candidate = url
                        break
                if candidate and candidate not in used:
                    break
                candidate = None

            if not candidate or candidate in used:
                candidate = pick_from_pool(pool, used, h["title"])

            if candidate and candidate not in used:
                h["image"] = candidate
                used.add(candidate)
                fixed += 1
                log(f"  fixed {h['title']}")
            else:
                log(f"  FAIL {h['title']}")

        PROVINCES_PATH.write_text(json.dumps(provinces, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        write_todo(provinces)

    write_todo(provinces)
    log(f"Done. Fixed {fixed}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
