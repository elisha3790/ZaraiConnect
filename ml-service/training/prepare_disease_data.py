"""
Assemble the training image folder data/disease/<label>/ from downloaded datasets.

PlantVillage covers maize only (of our four crops); wheat, rice and cotton need extra public datasets
(e.g. Kaggle wheat-leaf, rice-leaf and cotton-leaf disease sets). Run once per source dataset:

    python training/prepare_disease_data.py --crop maize  --src downloads/PlantVillage
    python training/prepare_disease_data.py --crop wheat  --src downloads/wheat_leaf
    python training/prepare_disease_data.py --crop rice   --src downloads/rice_leaf
    python training/prepare_disease_data.py --crop cotton --src downloads/cotton_leaf

The source directory may contain class folders at any depth (train/val splits are merged).
Folders that don't match a known class are listed and skipped; folders for other crops are ignored.
"""
import argparse
import json
import re
import shutil
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAPPING = json.loads((Path(__file__).parent / "dataset_mapping.json").read_text(encoding="utf-8"))
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
CROP_WORDS = {"maize": ["corn", "maize"], "wheat": ["wheat"], "rice": ["rice", "paddy"], "cotton": ["cotton"]}
OTHER_CROPS = {"apple", "blueberry", "cherry", "grape", "orange", "peach", "pepper", "potato", "raspberry", "soybean", "squash", "strawberry", "tomato"}


def norm(name: str, crop: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")
    for w in CROP_WORDS[crop]:
        s = re.sub(rf"(^|_){w}(_|$)", "_", s)
    return re.sub(r"_+", "_", s).strip("_")


def resolve(folder: str, crop: str):
    raw = re.sub(r"[^a-z0-9]+", "_", folder.lower())
    if any(raw.startswith(o) for o in OTHER_CROPS):
        return "other"
    key = norm(folder, crop)
    # Longest synonyms first so "bacterial_leaf_blight" wins over "blight".
    candidates = sorted(((syn, label) for label, syns in MAPPING[crop].items() for syn in syns), key=lambda x: -len(x[0]))
    for syn, label in candidates:
        if key == syn:
            return label
    for syn, label in candidates:
        if re.search(rf"(^|_){syn}(_|$)", key):
            return label
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--crop", required=True, choices=list(MAPPING))
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", default=str(ROOT / "data" / "disease"))
    ap.add_argument("--move", action="store_true", help="move instead of copy")
    args = ap.parse_args()

    src, out = Path(args.src), Path(args.out)
    counts, unmatched = Counter(), set()
    for folder in sorted(p for p in src.rglob("*") if p.is_dir()):
        imgs = [f for f in folder.iterdir() if f.suffix.lower() in IMAGE_EXT]
        if not imgs:
            continue
        label = resolve(folder.name, args.crop)
        if label == "other":
            continue
        if label is None:
            unmatched.add(str(folder.relative_to(src)))
            continue
        dest = out / label
        dest.mkdir(parents=True, exist_ok=True)
        for f in imgs:
            target = dest / f"{folder.name}_{f.name}".replace(" ", "_")
            if not target.exists():
                (shutil.move if args.move else shutil.copy2)(f, target)
                counts[label] += 1

    for label, n in sorted(counts.items()):
        print(f"{label:35s} +{n}")
    if unmatched:
        print("\nskipped (no matching class — add a synonym to dataset_mapping.json if needed):")
        for u in sorted(unmatched):
            print("  ", u)


if __name__ == "__main__":
    main()
