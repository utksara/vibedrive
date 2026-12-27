#!/usr/bin/env python3
"""
Fetches real botanical photographs for every tree listed in src/items_list.yaml
from Wikimedia Commons, runs OpenCV/NumPy image processing to segment the tree
silhouette and color palette, simplifies each species into a compact 3D geometry
specification, and saves the result to src/tree_geometries.json for src/trees.js
and src/world.js.
"""

import json
import math
import os
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

import cv2
import numpy as np

ROOT_DIR = Path(__file__).resolve().parent.parent
YAML_PATH = ROOT_DIR / "src" / "items_list.yaml"
OUT_JSON = ROOT_DIR / "src" / "tree_geometries.json"
REF_DIR = ROOT_DIR / "assets" / "tree_refs"
USER_AGENT = "VibeDrivePune/1.2 (https://github.com/local/vibedrive; botanical-tree-processor)"

CLOSEUP_PENALTY_WORDS = (
    "leaf", "leaves", "fruit", "fruits", "flower", "flowers", "blossom",
    "bark", "seed", "seeds", "pod", "pods", "herbarium", "specimen",
    "illustration", "drawing", "sketch", "map", "range", "distribution",
    "stamp", "wood", "timber", "trunk_close", "closeup", "close-up", "macro",
    "inflorescence", "foliage", "twig", "branch_close", "bud", "buds"
)
WHOLE_TREE_BONUS_WORDS = (
    "tree", "habit", "canopy", "full", "grove", "park", "road", "avenue",
    "banyan", "ficus", "cassia", "terminalia", "mimusops", "aegle", "bauhinia",
    "phyllanthus", "garden", "hill", "forest", "big", "old", "large"
)


def parse_items_yaml(yaml_path: Path):
    """Parse src/items_list.yaml (supports both plain indented lines and YAML list dashes)."""
    entries = []
    in_trees = False
    for raw_line in yaml_path.read_text(encoding="utf-8").splitlines():
        stripped = raw_line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if stripped.lower().startswith("trees:"):
            in_trees = True
            continue
        if not raw_line.startswith((" ", "\t", "-")) and ":" in stripped:
            in_trees = False
            continue
        if not in_trees:
            continue

        line = re.sub(r"^-\s*", "", stripped)
        parts = re.split(r"\s+[—–-]\s+", line, maxsplit=1)
        head = parts[0].strip()
        desc = parts[1].strip() if len(parts) > 1 else ""

        sci_match = re.search(r"\(([^)]+)\)", head)
        scientific = sci_match.group(1).strip() if sci_match else head
        common = re.sub(r"\s*\([^)]*\)", "", head).strip()
        slug = re.sub(r"[^a-z0-9]+", "_", common.lower()).strip("_")

        entries.append({
            "slug": slug,
            "commonName": common,
            "scientificName": scientific,
            "description": desc,
            "habitats": infer_habitats(common, scientific, desc),
        })
    return entries


def infer_habitats(common: str, scientific: str, desc: str):
    text = f"{common} {scientific} {desc}".lower()
    tags = []
    if any(k in text for k in ("riparian", "stream", "ravine", "moist", "waterfall")):
        tags.append("riparian")
    if any(k in text for k in ("ghat", "valley", "foothill", "forest")):
        tags.append("ghat")
    if any(k in text for k in ("drier", "dry", "scrub", "drought", "ridge", "slope", "hillside")):
        tags.append("dry_hill")
    if any(k in text for k in ("grove", "courtyard", "village", "fragrant", "evergreen")):
        tags.append("courtyard")
    if any(k in text for k in ("lower elevation", "yellow", "flowering", "avenue")):
        tags.append("avenue")
    if not tags:
        tags.append("general")
    return tags


def http_get_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_image(url: str, dest: Path):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=20) as resp:
        dest.write_bytes(resp.read())


def score_candidate(title: str, width: int, height: int):
    t = title.lower()
    if not any(t.endswith(ext) for ext in (".jpg", ".jpeg", ".png", ".webp")):
        return -1e9
    score = 0.0
    for w in CLOSEUP_PENALTY_WORDS:
        if w in t:
            score -= 22.0
    for w in WHOLE_TREE_BONUS_WORDS:
        if w in t:
            score += 9.0
    if "tree" in t:
        score += 15.0
    # Prefer reasonable aspect ratios typical of tree photographs
    if width and height:
        ratio = width / max(1, height)
        if 0.55 <= ratio <= 1.75:
            score += 6.0
        if min(width, height) >= 350:
            score += 4.0
    return score


def fetch_best_tree_image(entry: dict):
    """Search Wikimedia Commons for a real whole-tree photograph of this species."""
    sci = entry["scientificName"]
    common = entry["commonName"].split("/")[0].strip()
    queries = [
        f'"{sci}" tree',
        f"{common} tree India",
        f"{sci} habit",
        f"{sci}",
    ]
    if "benghalensis" in sci.lower():
        queries = [
            "Ficus benghalensis banyan tree India",
            "Great Banyan Tree Kolkata",
            "Banyan tree aerial roots",
        ]

    best = None
    best_score = -1e9

    for q in queries:
        params = urllib.parse.urlencode({
            "action": "query",
            "generator": "search",
            "gsrnamespace": "6",
            "gsrlimit": "15",
            "gsrsearch": q,
            "prop": "imageinfo",
            "iiprop": "url|size|mime",
            "iiurlwidth": "640",
            "format": "json",
        })
        url = f"https://commons.wikimedia.org/w/api.php?{params}"
        try:
            data = http_get_json(url)
        except Exception:
            time.sleep(0.4)
            continue

        pages = data.get("query", {}).get("pages", {})
        for p in pages.values():
            title = p.get("title", "")
            infos = p.get("imageinfo", [])
            if not infos:
                continue
            info = infos[0]
            mime = info.get("mime", "")
            if not mime.startswith("image/") or "svg" in mime or "tiff" in mime:
                continue
            thumb_url = info.get("thumburl") or info.get("url")
            if not thumb_url:
                continue
            sc = score_candidate(title, info.get("width", 0), info.get("height", 0))
            if sc > best_score:
                best_score = sc
                best = {
                    "title": title,
                    "url": thumb_url,
                    "pageUrl": info.get("descriptionurl", ""),
                    "score": sc,
                }
        if best and best_score >= 22:
            break
        time.sleep(0.35)

    return best


def rgb_to_hex(rgb):
    r, g, b = [int(max(0, min(255, round(c)))) for c in rgb]
    return f"#{r:02x}{g:02x}{b:02x}"


def segment_tree_mask(img_bgr: np.ndarray):
    """
    Segment the tree foreground (foliage + blossoms + woody trunk) from sky/background
    using HSV color priors + border sky flood + OpenCV GrabCut refinement.
    """
    h, w = img_bgr.shape[:2]
    hsv = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2HSV)
    H, S, V = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]

    # 1. Sky / bright overcast / white studio background heuristic
    is_blue_sky = (H >= 88) & (H <= 135) & (S >= 28) & (V >= 115)
    is_bright_overcast = (S <= 34) & (V >= 185)
    is_probable_sky = is_blue_sky | is_bright_overcast

    # 2. Botanical foreground heuristic: green foliage, golden-yellow flowers (Bahava!), or dark bark
    is_green = (H >= 26) & (H <= 92) & (S >= 26) & (V >= 22) & (V <= 235)
    is_yellow_flower = (H >= 14) & (H <= 34) & (S >= 85) & (V >= 130)
    is_bark = (H >= 5) & (H <= 28) & (S >= 22) & (S <= 170) & (V >= 25) & (V <= 155)
    is_foliage_like = is_green | is_yellow_flower | is_bark

    # Build GrabCut seed mask
    gc_mask = np.full((h, w), cv2.GC_PR_BGD, dtype=np.uint8)
    gc_mask[is_foliage_like] = cv2.GC_PR_FGD
    gc_mask[is_probable_sky] = cv2.GC_BGD

    # Top corners are almost always sky; central upper-mid body is probable tree crown
    gc_mask[: max(4, h // 16), : max(4, w // 8)] = cv2.GC_BGD
    gc_mask[: max(4, h // 16), w - max(4, w // 8) :] = cv2.GC_BGD
    center_box = np.zeros((h, w), dtype=bool)
    center_box[int(h * 0.18) : int(h * 0.72), int(w * 0.25) : int(w * 0.75)] = True
    sure_fg = center_box & is_foliage_like & (~is_probable_sky)
    if np.count_nonzero(sure_fg) > 100 and np.count_nonzero(gc_mask == cv2.GC_BGD) > 100:
        gc_mask[sure_fg] = cv2.GC_FGD
        bgd_model = np.zeros((1, 65), np.float64)
        fgd_model = np.zeros((1, 65), np.float64)
        try:
            cv2.grabCut(img_bgr, gc_mask, None, bgd_model, fgd_model, 3, cv2.GC_INIT_WITH_MASK)
            mask = np.where((gc_mask == cv2.GC_FGD) | (gc_mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
        except Exception:
            mask = np.where(is_foliage_like & (~is_probable_sky), 255, 0).astype(np.uint8)
    else:
        mask = np.where(is_foliage_like & (~is_probable_sky), 255, 0).astype(np.uint8)

    # Morphological cleanup + keep largest connected silhouette component
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))

    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    if num_labels > 1:
        # Keep the largest component (and any large connected crown pieces >= 15% of largest)
        areas = stats[1:, cv2.CC_STAT_AREA]
        max_area = int(np.max(areas))
        cleaned = np.zeros_like(mask)
        for lbl_idx, area in enumerate(areas, start=1):
            if area >= max_area * 0.18:
                cleaned[labels == lbl_idx] = 255
        mask = cleaned

    # Fallback if mask ended up too tiny or covered whole image (>92%)
    fg_ratio = np.count_nonzero(mask) / float(h * w)
    if fg_ratio < 0.04 or fg_ratio > 0.94:
        fallback = np.where(is_foliage_like & (~is_probable_sky), 255, 0).astype(np.uint8)
        if 0.04 <= np.count_nonzero(fallback) / float(h * w) <= 0.94:
            mask = fallback

    return mask


def extract_palette(img_bgr: np.ndarray, mask: np.ndarray, entry: dict):
    """Extract real foliage, secondary sunlit foliage, blossom, and bark colors from the segmented tree."""
    img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
    hsv = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2HSV)
    fg = mask > 0

    H, S, V = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    green_sel = fg & (H >= 24) & (H <= 96) & (S >= 22) & (V >= 22) & (V <= 220)
    yellow_sel = fg & (H >= 14) & (H <= 34) & (S >= 95) & (V >= 135)
    bark_sel = fg & (H >= 5) & (H <= 28) & (S >= 18) & (S <= 145) & (V >= 25) & (V <= 145)

    # Dominant foliage color + slightly brighter upper-canopy secondary shade
    if np.count_nonzero(green_sel) >= 80:
        gpix = img_rgb[green_sel].astype(np.float32)
        # Keep mid-tone foliage (drop deepest shadows & specular glare)
        lum = 0.299 * gpix[:, 0] + 0.587 * gpix[:, 1] + 0.114 * gpix[:, 2]
        lo, hi = np.percentile(lum, [25, 78])
        mid = gpix[(lum >= lo) & (lum <= hi)]
        if len(mid) < 20:
            mid = gpix
        primary_rgb = np.median(mid, axis=0)
        bright_cut = np.percentile(lum, 72)
        sunlit = gpix[lum >= bright_cut]
        secondary_rgb = np.median(sunlit, axis=0) if len(sunlit) >= 20 else primary_rgb * 1.16
        # Gently clamp saturation/brightness into cohesive painterly daylight range
        primary_rgb = np.clip(primary_rgb, [28, 48, 22], [118, 152, 92])
        secondary_rgb = np.clip(secondary_rgb, [40, 66, 30], [148, 178, 108])
    else:
        primary_rgb = np.array([56.0, 96.0, 52.0])
        secondary_rgb = np.array([82.0, 124.0, 66.0])

    # Bark color
    if np.count_nonzero(bark_sel) >= 50:
        bpix = img_rgb[bark_sel].astype(np.float32)
        bark_rgb = np.clip(np.median(bpix, axis=0), [48, 36, 28], [138, 118, 98])
    else:
        bark_rgb = np.array([84.0, 68.0, 54.0])

    # Blossom detection in upper canopy only (high-saturation flowering clusters like Bahava!)
    h_img = mask.shape[0]
    upper_mask = np.zeros_like(fg)
    upper_mask[: int(h_img * 0.72), :] = True
    vivid_yellow = fg & upper_mask & (H >= 17) & (H <= 33) & (S >= 145) & (V >= 165)

    fg_count = max(1, int(np.count_nonzero(fg & upper_mask)))
    yellow_ratio = np.count_nonzero(vivid_yellow) / float(fg_count)
    desc_flowering = "yellow" in entry["description"].lower() or "flower" in entry["description"].lower()
    is_golden_shower = "cassia fistula" in entry["scientificName"].lower() or "bahava" in entry["commonName"].lower()

    blossom_color = None
    blossom_density = 0.0
    if is_golden_shower or (desc_flowering and yellow_ratio > 0.06) or yellow_ratio > 0.14:
        if np.count_nonzero(vivid_yellow) >= 40:
            ypix = img_rgb[vivid_yellow].astype(np.float32)
            blossom_rgb = np.clip(np.percentile(ypix, 72, axis=0), [210, 175, 22], [254, 232, 72])
        else:
            blossom_rgb = np.array([244.0, 206.0, 46.0])
        blossom_color = rgb_to_hex(blossom_rgb)
        blossom_density = round(float(max(0.55 if is_golden_shower else 0.3, min(0.85, yellow_ratio * 2.2))), 2)

    return {
        "foliageColor": rgb_to_hex(primary_rgb),
        "secondaryFoliageColor": rgb_to_hex(secondary_rgb),
        "barkColor": rgb_to_hex(bark_rgb),
        "blossomColor": blossom_color,
        "blossomDensity": blossom_density,
    }


def simplify_mask_to_3d_geometry(mask: np.ndarray, entry: dict):
    """
    Analyze segmented 2D tree silhouette slices and simplify into a compact 3D
    multi-lobe botanical geometry specification (trunk + branches + crown lobes).
    """
    ys, xs = np.where(mask > 0)
    if len(xs) < 60:
        return default_geometry_spec(entry)

    y_min, y_max = int(ys.min()), int(ys.max())
    x_min, x_max = int(xs.min()), int(xs.max())
    tree_h = max(1, y_max - y_min + 1)
    tree_w = max(1, x_max - x_min + 1)
    raw_aspect = tree_w / float(tree_h)

    # Slice the silhouette into 12 vertical bands from bottom (0) to top (1)
    n_slices = 12
    widths = []
    centers = []
    for i in range(n_slices):
        # i=0 is bottom of tree, i=n_slices-1 is crown apex
        frac0 = i / float(n_slices)
        frac1 = (i + 1) / float(n_slices)
        r1 = y_max - int(frac0 * tree_h)
        r0 = max(y_min, y_max - int(frac1 * tree_h))
        band = mask[r0 : r1 + 1, x_min : x_max + 1]
        col_has = np.any(band > 0, axis=0)
        if np.any(col_has):
            idx = np.where(col_has)[0]
            bw = (idx[-1] - idx[0] + 1) / float(tree_w)
            bc = ((idx[0] + idx[-1]) * 0.5 / float(tree_w)) - 0.5
        else:
            bw, bc = 0.0, 0.0
        widths.append(float(bw))
        centers.append(float(bc))

    # Estimate where trunk ends and broad crown begins (width crosses 42% of max crown width)
    max_w = max(widths) if widths else 1.0
    trunk_slices = 0
    for i in range(0, 6):
        if widths[i] < max_w * 0.44:
            trunk_slices = i + 1
        else:
            break
    trunk_ratio = float(np.clip((trunk_slices / float(n_slices)) + 0.14, 0.24, 0.48))

    # Apply subtle botanical reality bounds per species traits (e.g. Banyan wider, Apta compact)
    sci = entry["scientificName"].lower()
    aspect = float(np.clip(raw_aspect, 0.65, 1.85))
    base_height_m = 10.5
    aerial_roots = False
    branch_count = 3
    crown_shape = "spreading"

    if "ficus benghalensis" in sci:  # Banyan — iconic broad spreading canopy + aerial prop roots!
        aspect = max(aspect, 1.55)
        trunk_ratio = min(trunk_ratio, 0.30)
        base_height_m = 13.5
        aerial_roots = True
        branch_count = 5
        crown_shape = "banyan_dome"
    elif "terminalia arjuna" in sci:  # Arjun — tall riparian/hillside crown with pale smooth bark
        base_height_m = 13.8
        trunk_ratio = max(trunk_ratio, 0.36)
        branch_count = 4
        crown_shape = "tall_spreading"
    elif "terminalia bellirica" in sci:  # Behada — grand tall deciduous canopy
        base_height_m = 14.5
        trunk_ratio = max(trunk_ratio, 0.38)
        branch_count = 4
        crown_shape = "grand_umbrella"
    elif "cassia fistula" in sci:  # Bahava / Golden Shower — airy medium crown w/ drooping yellow sprays
        base_height_m = 9.2
        crown_shape = "cascading_blossom"
        branch_count = 4
    elif "mimusops elengi" in sci:  # Bakul — dense neat compact evergreen dome
        aspect = float(np.clip(aspect, 0.85, 1.15))
        base_height_m = 10.2
        trunk_ratio = 0.28
        crown_shape = "dense_dome"
    elif "bauhinia racemosa" in sci:  # Apta — small gnarled dry-habitat tree
        base_height_m = 6.4
        branch_count = 3
        crown_shape = "scrub_irregular"
    elif "phyllanthus emblica" in sci:  # Amla — light feathery rounded medium tree
        base_height_m = 8.0
        crown_shape = "feathery_round"
    elif "aegle marmelos" in sci:  # Bael — medium oval-crowned ridge tree
        base_height_m = 9.0
        crown_shape = "oval_tier"
    elif "ficus racemosa" in sci:  # Umbar / Cluster Fig — wide moist-ravine fig canopy
        aspect = max(aspect, 1.3)
        base_height_m = 12.2
        branch_count = 4
        crown_shape = "ravine_fig"

    # Build simplified 3D crown lobes directly from the upper 6 image-processed silhouette slices!
    upper_slices = widths[4:]  # 8 crown slices from lower crown to apex
    profile_6 = [
        round(float(np.mean(upper_slices[i : i + 2])), 3)
        for i in range(0, min(8, len(upper_slices)), 1)
    ][:6]
    while len(profile_6) < 6:
        profile_6.append(0.5)

    # Normalize radial scale from image aspect ratio
    canopy_h = 1.0 - trunk_ratio
    crown_radius_norm = float(np.clip(aspect * 0.44, 0.28, 0.72))

    # Construct 5 to 7 simplified 3D ellipsoidal lobes enveloping the real silhouette contour:
    # 1 central apex dome + 1 core body + 3-5 radial shoulder lobes matching extracted slice widths!
    lobes = []
    w_low = max(0.45, profile_6[0])
    w_mid = max(0.55, profile_6[2])
    w_top = max(0.32, profile_6[4])

    # Central crown core
    lobes.append({
        "dx": 0.0,
        "dy": round(trunk_ratio + canopy_h * 0.48, 3),
        "dz": 0.0,
        "rx": round(crown_radius_norm * w_mid * 0.78, 3),
        "ry": round(canopy_h * 0.44, 3),
        "rz": round(crown_radius_norm * w_mid * 0.78, 3),
        "tone": "primary",
    })
    # Upper sunlit apex dome
    lobes.append({
        "dx": round(centers[9] * 0.14, 3),
        "dy": round(trunk_ratio + canopy_h * 0.78, 3),
        "dz": round(-centers[9] * 0.1, 3),
        "rx": round(crown_radius_norm * w_top * 0.72, 3),
        "ry": round(canopy_h * 0.30, 3),
        "rz": round(crown_radius_norm * w_top * 0.72, 3),
        "tone": "secondary",
    })

    # Ring of radial canopy lobes giving true 3D fullness & species silhouette
    ring_count = 5 if aerial_roots or crown_shape in ("grand_umbrella", "ravine_fig") else 4
    for k in range(ring_count):
        ang = (k / float(ring_count)) * math.tau + (0.35 if k % 2 else 0.0)
        radial_offset = crown_radius_norm * (0.48 if aerial_roots else 0.38) * w_low
        y_frac = 0.32 + (k % 2) * 0.18
        r_lobe = crown_radius_norm * (0.44 if aerial_roots else 0.40) * (0.85 + 0.25 * (k % 2))
        lobes.append({
            "dx": round(math.cos(ang) * radial_offset, 3),
            "dy": round(trunk_ratio + canopy_h * y_frac, 3),
            "dz": round(math.sin(ang) * radial_offset, 3),
            "rx": round(r_lobe, 3),
            "ry": round(canopy_h * (0.28 + 0.06 * (k % 2)), 3),
            "rz": round(r_lobe, 3),
            "tone": "secondary" if k % 2 == 0 else "primary",
        })

    return {
        "baseHeightMeters": round(base_height_m, 2),
        "canopyAspect": round(aspect, 3),
        "trunkRatio": round(trunk_ratio, 3),
        "trunkRadiusBottom": round(0.055 if aerial_roots else 0.036, 4),
        "trunkRadiusTop": round(0.036 if aerial_roots else 0.020, 4),
        "branchCount": branch_count,
        "aerialRoots": aerial_roots,
        "crownShape": crown_shape,
        "silhouetteProfile": [round(x, 3) for x in profile_6],
        "crownLobes": lobes,
    }


def default_geometry_spec(entry: dict):
    return {
        "baseHeightMeters": 10.0,
        "canopyAspect": 1.0,
        "trunkRatio": 0.34,
        "trunkRadiusBottom": 0.036,
        "trunkRadiusTop": 0.020,
        "branchCount": 3,
        "aerialRoots": False,
        "crownShape": "spreading",
        "silhouetteProfile": [0.7, 0.9, 1.0, 0.9, 0.7, 0.45],
        "crownLobes": [
            {"dx": 0.0, "dy": 0.65, "dz": 0.0, "rx": 0.35, "ry": 0.28, "rz": 0.35, "tone": "primary"}
        ],
    }


def save_debug_strip(previews, out_path: Path):
    """Save a visual contact sheet of fetched photos + segmented masks for verification."""
    if not previews:
        return
    tile_w, tile_h = 220, 170
    cols = 3
    rows = math.ceil(len(previews) / cols)
    canvas = np.full((rows * tile_h, cols * tile_w * 2, 3), 18, dtype=np.uint8)

    for idx, (label, img_bgr, mask, pal) in enumerate(previews):
        r = idx // cols
        c = idx % cols
        x0 = c * tile_w * 2
        y0 = r * tile_h

        thumb = cv2.resize(img_bgr, (tile_w, tile_h - 24))
        mask_vis = np.zeros_like(thumb)
        m_small = cv2.resize(mask, (tile_w, tile_h - 24)) > 0
        mask_vis[m_small] = thumb[m_small]

        canvas[y0 + 24 : y0 + tile_h, x0 : x0 + tile_w] = thumb
        canvas[y0 + 24 : y0 + tile_h, x0 + tile_w : x0 + tile_w * 2] = mask_vis

        cv2.putText(
            canvas,
            f"{label} ({pal['foliageColor']})",
            (x0 + 6, y0 + 17),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.46,
            (235, 240, 248),
            1,
            cv2.LINE_AA,
        )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out_path), canvas)


def main():
    REF_DIR.mkdir(parents=True, exist_ok=True)
    entries = parse_items_yaml(YAML_PATH)
    print(f"Parsed {len(entries)} trees from {YAML_PATH}")

    catalog = []
    previews = []

    for entry in entries:
        slug = entry["slug"]
        sci = entry["scientificName"]
        print(f"Processing {entry['commonName']} ({sci})...")
        img_path = REF_DIR / f"{slug}.jpg"
        meta_path = REF_DIR / f"{slug}.meta.json"

        img_bgr = None
        source_info = None

        # Reuse cached downloaded reference photo if already fetched (fast & rate-limit safe)
        if img_path.exists():
            img_bgr = cv2.imread(str(img_path))
            if meta_path.exists():
                try:
                    source_info = json.loads(meta_path.read_text(encoding="utf-8"))
                except Exception:
                    source_info = {"cachedFile": str(img_path.name)}

        if img_bgr is None:
            cand = fetch_best_tree_image(entry)
            if cand:
                try:
                    download_image(cand["url"], img_path)
                    img_bgr = cv2.imread(str(img_path))
                    source_info = {
                        "wikimediaTitle": cand["title"],
                        "imageUrl": cand["url"],
                        "pageUrl": cand["pageUrl"],
                    }
                    meta_path.write_text(json.dumps(source_info, indent=2), encoding="utf-8")
                except Exception as exc:
                    print(f"  Download failed for {slug}: {exc}")

        if img_bgr is not None:
            mask = segment_tree_mask(img_bgr)
            palette = extract_palette(img_bgr, mask, entry)
            geometry = simplify_mask_to_3d_geometry(mask, entry)
            previews.append((entry["commonName"].split("/")[0].strip(), img_bgr, mask, palette))
            src_label = (source_info or {}).get("wikimediaTitle") or img_path.name
            print(
                f"  OK: {src_label} -> aspect={geometry['canopyAspect']} "
                f"trunk={geometry['trunkRatio']} foliage={palette['foliageColor']} "
                f"blossom={palette['blossomColor']}"
            )
        else:
            palette = {
                "foliageColor": "#3a643c",
                "secondaryFoliageColor": "#578452",
                "barkColor": "#5c4838",
                "blossomColor": "#f2cc38" if "cassia fistula" in sci.lower() else None,
                "blossomDensity": 0.6 if "cassia fistula" in sci.lower() else 0.0,
            }
            geometry = default_geometry_spec(entry)
            print(f"  Fallback geometry used for {slug}")

        catalog.append({
            **entry,
            "source": source_info,
            "palette": palette,
            "geometry": geometry,
        })

    output = {
        "generatedFrom": "src/items_list.yaml",
        "speciesCount": len(catalog),
        "species": catalog,
    }
    OUT_JSON.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
    print(f"Saved simplified 3D tree geometry catalog -> {OUT_JSON}")

    debug_path = Path(
        "/home/utk/.gemini/antigravity-cli/brain/1214403c-1fa1-4fb6-99b0-f5905629f6bf/scratch/tree_segmentation_sheet.png"
    )
    save_debug_strip(previews, debug_path)
    print(f"Saved debug contact sheet -> {debug_path}")


if __name__ == "__main__":
    main()
