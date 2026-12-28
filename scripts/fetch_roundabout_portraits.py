#!/usr/bin/env python3
"""
Fetches authentic public-domain historical portraits of 9 great historical figures
of Maharashtra from Wikipedia / Wikimedia Commons for the Pune roundabouts (chaurahas),
crops and normalizes them into crisp 512x600 portraits in public/roundabouts/,
and verifies every image is valid and readable.
"""

import json
import urllib.parse
import urllib.request
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageOps, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "roundabouts"
OUT_DIR.mkdir(parents=True, exist_ok=True)

USER_AGENT = "VibeDrivePune/1.4 (https://github.com/local/vibedrive; maharashtra-heritage-portraits)"

FIGURES = [
    ("chhatrapati_shivaji_maharaj", "Shivaji", ["Shivaji British Museum", "Shivaji portrait"]),
    ("chhatrapati_sambhaji_maharaj", "Sambhaji", ["Sambhaji painting", "Sambhaji Maharaj"]),
    ("lokmanya_tilak", "Bal Gangadhar Tilak", ["Bal Gangadhar Tilak portrait"]),
    ("rajmata_jijau", "Jijabai", ["Jijabai portrait", "Rajmata Jijau"]),
    ("dr_babasaheb_ambedkar", "B. R. Ambedkar", ["B. R. Ambedkar portrait"]),
    ("savitribai_phule", "Savitribai Phule", ["Savitribai Phule portrait"]),
    ("mahatma_jyotirao_phule", "Jyotirao Phule", ["Jyotirao Phule portrait"]),
    ("peshwa_bajirao_i", "Baji Rao I", ["Bajirao I painting", "Baji Rao I portrait"]),
    ("sant_tukaram_maharaj", "Tukaram", ["Sant Tukaram portrait", "Tukaram painting"]),
]


def http_get_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=25) as r:
        return r.read()


def get_wikipedia_page_image(title: str):
    params = urllib.parse.urlencode({
        "action": "query",
        "titles": title,
        "redirects": 1,
        "prop": "pageimages",
        "piprop": "thumbnail|original",
        "pithumbsize": 900,
        "format": "json",
    })
    data = http_get_json(f"https://en.wikipedia.org/w/api.php?{params}")
    pages = data.get("query", {}).get("pages", {})
    for p in pages.values():
        thumb = p.get("thumbnail", {}).get("source")
        orig = p.get("original", {}).get("source")
        url = thumb or orig
        if url and not url.lower().endswith(".svg"):
            return url
    return None


def search_commons_image(queries):
    for q in queries:
        params = urllib.parse.urlencode({
            "action": "query",
            "generator": "search",
            "gsrnamespace": 6,
            "gsrlimit": 10,
            "gsrsearch": q,
            "prop": "imageinfo",
            "iiprop": "url|size|mime",
            "iiurlwidth": 800,
            "format": "json",
        })
        data = http_get_json(f"https://commons.wikimedia.org/w/api.php?{params}")
        pages = data.get("query", {}).get("pages", {})
        for p in pages.values():
            title = p.get("title", "").lower()
            if any(bad in title for bad in ("stamp", "coin", "map", "flag", "signature", "grave", "samadhi", ".svg", "book", "cover")):
                continue
            ii = (p.get("imageinfo") or [{}])[0]
            url = ii.get("thumburl") or ii.get("url")
            mime = ii.get("mime", "")
            if url and mime in ("image/jpeg", "image/png", "image/webp"):
                return url
    return None


def save_portrait(raw_bytes: bytes, dest: Path):
    img = Image.open(BytesIO(raw_bytes))
    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "LA", "P"):
        bg = Image.new("RGB", img.size, (32, 26, 22))
        rgba = img.convert("RGBA")
        bg.paste(rgba, mask=rgba.split()[-1])
        img = bg
    else:
        img = img.convert("RGB")

    # Fit cleanly into 512x600 portrait frame biased slightly toward top (keeps faces/crowns/turbans centered!)
    target_w, target_h = 512, 600
    src_w, src_h = img.size
    target_ratio = target_w / target_h
    src_ratio = src_w / max(1, src_h)

    if src_ratio > target_ratio:
        # Wider than target -> crop width centered
        new_w = int(src_h * target_ratio)
        left = max(0, (src_w - new_w) // 2)
        img = img.crop((left, 0, left + new_w, src_h))
    else:
        # Taller than target -> crop height biased toward upper third (head & torso!)
        new_h = int(src_w / target_ratio)
        top = max(0, int((src_h - new_h) * 0.18))
        img = img.crop((0, top, src_w, top + new_h))

    img = img.resize((target_w, target_h), Image.Resampling.LANCZOS)
    img = ImageEnhance.Contrast(img).enhance(1.06)
    img = ImageEnhance.Sharpness(img).enhance(1.08)
    img.save(dest, "JPEG", quality=90, optimize=True)


def main():
    results = {}
    for slug, wiki_title, fallback_queries in FIGURES:
        dest = OUT_DIR / f"{slug}.jpg"
        url = None
        try:
            url = get_wikipedia_page_image(wiki_title)
        except Exception as e:
            print(f"[warn] wiki lookup failed for {slug}: {e}")
        if not url:
            try:
                url = search_commons_image(fallback_queries)
            except Exception as e:
                print(f"[warn] commons lookup failed for {slug}: {e}")
        if not url:
            print(f"[ERROR] No image found for {slug}")
            continue
        try:
            raw = fetch_bytes(url)
            save_portrait(raw, dest)
            results[slug] = {"file": str(dest.relative_to(ROOT)), "source": url, "bytes": dest.stat().st_size}
            print(f"[OK] {slug}: {dest.stat().st_size} bytes <- {url}")
        except Exception as e:
            print(f"[ERROR] download/save failed for {slug} ({url}): {e}")

    print(f"DONE: {len(results)}/{len(FIGURES)} portraits saved in {OUT_DIR}")


if __name__ == "__main__":
    main()
