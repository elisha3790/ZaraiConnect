"""
Build the disease training set data/disease/<label>/ plus a fixed train/val/test manifest.

Sources (all public; raw downloads are kept under data/disease_raw/, which is git-ignored):

  rice_india    Hugging Face Project-AgML/rice_leaf_disease_classification_india (CC BY 4.0)
  paddy         Hugging Face Project-AgML/paddy_disease_classification (Paddy Doctor, field photos)
  cotton        Hugging Face Project-AgML/cotton_leaf_disease_classification_bangladesh_2, raw config (CC BY 4.0)
  plantvillage  Hugging Face BrandonFors/Plant-Diseases-PlantVillage-Dataset, train split, corn classes (CC0)
  plantdoc      GitHub pratikkayal/PlantDoc-Dataset, train/ corn folders (field photos; test/ is kept external)
  wheat         a local zip with Dataset/<class>/ folders (--wheat-zip), e.g. the Kaggle wheat leaf
                disease compilation (Brown rust, Yellow rust, Septoria, Healthy)

    python training/build_disease_dataset.py --download --wheat-zip "D:/Study/Wheat dataset/archive.zip"

The script only reads image bytes from parquet/zip/JPEG files; it never executes code from a dataset.
Near-duplicates (identical perceptual hash under any flip or 90-degree rotation) are kept together in
one split so the test set cannot contain a mirrored copy of a training image. The test split is written
once into manifest.json and is never used for model selection.
"""
import argparse
import hashlib
import io
import json
import random
import urllib.parse
import urllib.request
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "disease_raw"
HF = "https://huggingface.co/datasets/{repo}/resolve/main/{path}"
PLANTDOC = "pratikkayal/PlantDoc-Dataset"
PLANTDOC_SHA = "5467f6012d78d1c446145d5f582da6096f852ae8"  # pinned commit

PARQUETS = {
    "rice_india": ("Project-AgML/rice_leaf_disease_classification_india", ["data/train-00000-of-00001.parquet"]),
    "paddy": ("Project-AgML/paddy_disease_classification",
              ["data/train-00000-of-00002.parquet", "data/train-00001-of-00002.parquet"]),
    "cotton": ("Project-AgML/cotton_leaf_disease_classification_bangladesh_2", ["raw/train-00000-of-00001.parquet"]),
    "plantvillage": ("BrandonFors/Plant-Diseases-PlantVillage-Dataset", ["data/train-00000-of-00002.parquet"]),
}
# Source class name -> our label. Classes not listed are skipped.
LABELS = {
    "rice_india": {"Bacterialblight": "rice__bacterial_leaf_blight", "Blast": "rice__leaf_blast", "Brownspot": "rice__brown_spot"},
    "paddy": {"bacterial_leaf_blight": "rice__bacterial_leaf_blight", "blast": "rice__leaf_blast",
              "brown_spot": "rice__brown_spot", "normal": "rice__healthy"},
    "cotton": {"Bacterial Blight": "cotton__bacterial_blight", "Curl Virus": "cotton__leaf_curl_virus", "Healthy Leaf": "cotton__healthy"},
    "plantvillage": {"Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot": "maize__cercospora_leaf_spot",
                     "Corn_(maize)___Common_rust_": "maize__common_rust",
                     "Corn_(maize)___Northern_Leaf_Blight": "maize__northern_leaf_blight",
                     "Corn_(maize)___healthy": "maize__healthy"},
    "plantdoc": {"Corn Gray leaf spot": "maize__cercospora_leaf_spot", "Corn rust leaf": "maize__common_rust",
                 "Corn leaf blight": "maize__northern_leaf_blight"},
    "wheat": {"Brown rust": "wheat__brown_rust", "Yellow rust": "wheat__yellow_rust",
              "Septoria": "wheat__septoria", "Healthy": "wheat__healthy"},
}
# PlantDoc is the only maize field-photo source and is small: always keep it, train/val only.
ALWAYS_TRAIN = {"plantdoc"}
MAX_SIDE = 448
MIN_SIDE = 64


def fetch(url, dest: Path):
    if dest.exists() and dest.stat().st_size > 0:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "zarai-training"})
    with urllib.request.urlopen(req, timeout=120) as r, tmp.open("wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    tmp.replace(dest)
    return dest


def download():
    for name, (repo, paths) in PARQUETS.items():
        for i, path in enumerate(paths):
            print("download", repo, path, flush=True)
            fetch(HF.format(repo=repo, path=path), RAW / f"{name}_{i}.parquet")
    tree = json.loads(urllib.request.urlopen(
        f"https://api.github.com/repos/{PLANTDOC}/git/trees/{PLANTDOC_SHA}?recursive=1", timeout=60).read())
    for item in tree["tree"]:
        parts = item["path"].split("/")
        if (item["type"] == "blob" and len(parts) == 3 and parts[1].startswith("Corn")
                and parts[2].lower().endswith((".jpg", ".jpeg", ".png"))):
            url = f"https://raw.githubusercontent.com/{PLANTDOC}/{PLANTDOC_SHA}/{urllib.parse.quote(item['path'])}"
            try:
                fetch(url, RAW / "plantdoc" / item["path"])
            except Exception as exc:  # a few PlantDoc links are broken; skip them
                print("skip", item["path"], type(exc).__name__)


def parquet_files(name):
    return sorted(RAW.glob(f"{name}_*.parquet"))


def parquet_classes(pf):
    meta = json.loads(pf.schema_arrow.metadata[b"huggingface"])
    return meta["info"]["features"]["label"]["names"]


def parquet_index(name):
    """Yield (label, ref) without loading image bytes; ref = (file, row number)."""
    import pyarrow.parquet as pq

    for file in parquet_files(name):
        pf = pq.ParquetFile(file)
        classes = parquet_classes(pf)
        labels = pf.read(columns=["label"]).column("label").to_pylist()
        for row, label in enumerate(labels):
            cls = classes[label]
            if cls in LABELS[name]:
                yield LABELS[name][cls], (str(file), row)


def parquet_load(name, refs):
    """Yield (ref, bytes) for the selected rows, streaming batch by batch."""
    import pyarrow.parquet as pq

    wanted = defaultdict(set)
    for file, row in refs:
        wanted[file].add(row)
    for file, rows in wanted.items():
        offset = 0
        for batch in pq.ParquetFile(file).iter_batches(batch_size=128, columns=["image"]):
            images = batch.column("image").to_pylist()
            for i, img in enumerate(images):
                if offset + i in rows:
                    yield (file, offset + i), img["bytes"]
            offset += len(images)


def plantdoc_index(split):
    for file in sorted((RAW / "plantdoc" / split).rglob("*")):
        label = LABELS["plantdoc"].get(file.parent.name)
        if label and file.is_file():
            yield label, str(file)


def wheat_index(zip_path):
    with zipfile.ZipFile(zip_path) as z:
        for name in sorted(z.namelist()):
            parts = name.split("/")
            if len(parts) >= 3 and parts[-2] in LABELS["wheat"] and not name.endswith("/"):
                yield LABELS["wheat"][parts[-2]], name


def canonical_hash(img: Image.Image) -> str:
    """Difference hash, minimised over the 8 flips/90-degree rotations."""
    small = np.asarray(img.convert("L").resize((9, 9), Image.Resampling.BILINEAR), dtype=np.float32)
    hashes = []
    for k in range(4):
        r = np.rot90(small, k)
        for a in (r, r[:, ::-1]):
            bits = (a[:, 1:] > a[:, :-1]).flatten()[:64]
            hashes.append(int("".join("1" if b else "0" for b in bits), 2))
    return f"{min(hashes):016x}"


def decode(data):
    try:
        with Image.open(io.BytesIO(data)) as src:
            img = ImageOps.exif_transpose(src).convert("RGB")
    except Exception:
        return None
    if min(img.size) < MIN_SIDE:
        return None
    img.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
    return img


def split_for(group: str, seed: int, always_train: bool):
    h = int(hashlib.sha256(f"{seed}:{group}".encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
    if always_train:
        return "val" if h < 0.15 else "train"
    return "test" if h < 0.15 else "val" if h < 0.30 else "train"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--download", action="store_true")
    ap.add_argument("--wheat-zip", default=None)
    ap.add_argument("--cap", type=int, default=900, help="max images per class (sources balanced round-robin)")
    ap.add_argument("--out", default=str(ROOT / "data" / "disease"))
    ap.add_argument("--external-out", default=str(ROOT / "data" / "disease_external"))
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    if args.download:
        download()

    rng = random.Random(args.seed)
    out, ext = Path(args.out), Path(args.external_out)
    # Index candidates per label and source (references only; images are read after sampling).
    pool = defaultdict(lambda: defaultdict(list))
    for name in PARQUETS:
        for label, ref in parquet_index(name):
            pool[label][name].append(ref)
    for label, ref in plantdoc_index("train"):
        pool[label]["plantdoc"].append(ref)
    if args.wheat_zip:
        for label, ref in wheat_index(args.wheat_zip):
            pool[label]["wheat"].append(ref)

    selected = {}  # (source, ref) -> label
    for label in sorted(pool):
        sources = {s: rng.sample(items, len(items)) for s, items in sorted(pool[label].items())}
        taken = [(s, ref) for s in list(sources) if s in ALWAYS_TRAIN for ref in sources.pop(s)]
        iters = {s: iter(v) for s, v in sources.items()}
        # Round-robin over the remaining sources so no single dataset dominates a class.
        while len(taken) < args.cap and iters:
            for s in list(iters):
                ref = next(iters[s], None)
                if ref is None:
                    del iters[s]
                    continue
                taken.append((s, ref))
                if len(taken) >= args.cap:
                    break
        for s, ref in taken:
            selected[(s, ref)] = label

    def load_selected():
        by_source = defaultdict(list)
        for s, ref in selected:
            by_source[s].append(ref)
        for s, refs in sorted(by_source.items()):
            if s in PARQUETS:
                for ref, data in parquet_load(s, refs):
                    yield s, ref, data
            elif s == "wheat":
                with zipfile.ZipFile(args.wheat_zip) as z:
                    for ref in sorted(refs):
                        yield s, ref, z.read(ref)
            else:
                for ref in sorted(refs):
                    yield s, ref, Path(ref).read_bytes()

    manifest, seen, counts = [], {}, Counter()
    for source, ref, data in load_selected():
        label = selected[(source, ref)]
        img = decode(data)
        if img is None:
            counts[(label, "unreadable_or_small")] += 1
            continue
        group = canonical_hash(img)
        if group in seen:
            counts[(label, "duplicate" if seen[group] == label else "conflict")] += 1
            continue
        seen[group] = label
        key = hashlib.sha1(data).hexdigest()[:16]
        (out / label).mkdir(parents=True, exist_ok=True)
        file = out / label / f"{source}-{key}.jpg"
        img.save(file, "JPEG", quality=92)
        split = split_for(group, args.seed, source in ALWAYS_TRAIN)
        manifest.append({"file": f"{label}/{file.name}", "label": label, "source": source, "split": split, "group": group})
        counts[(label, source, split)] += 1

    (out / "manifest.json").write_text(json.dumps(manifest, indent=1), encoding="utf-8")
    for k, v in sorted(counts.items()):
        print(k, v)
    per = Counter((r["label"], r["split"]) for r in manifest)
    for label in sorted({r["label"] for r in manifest}):
        print(f"{label:32s} train {per[(label, 'train')]:4d} val {per[(label, 'val')]:4d} test {per[(label, 'test')]:4d}")

    # External field-photo check: PlantDoc test/ corn images, never used for training or selection.
    n = 0
    for label, ref in plantdoc_index("test"):
        img = decode(Path(ref).read_bytes())
        if img is not None:
            (ext / label).mkdir(parents=True, exist_ok=True)
            img.save(ext / label / f"plantdoc-{Path(ref).stem[:40]}.jpg", "JPEG", quality=92)
            n += 1
    print("external plantdoc test images:", n)


if __name__ == "__main__":
    main()
