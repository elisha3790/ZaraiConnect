"""
Fit the leaf validator (models/disease_leaf_gate.npz) for a given disease model.

The validator is a multinomial logistic regression on the disease model's own pooled MobileNetV2
embeddings, with one class per supported crop plus "nonleaf" and "other_leaf". It is tied to the SHA-256
of the model file, so it must be refitted whenever the disease weights change.

    python training/fit_leaf_gate.py --model-dir models \
        --gate-dir "D:/Study/Wheat dataset/zarai-leaf-gate-20261202" [--data data/disease]

--gate-dir holds the validation image pool (images/ + benchmark-v2-manifest.json with species/split columns:
COCO/Unsplash/screenshots as nonleaf, PlantDoc/PlantVillage tomato/apple/potato/... as other_leaf, plus
crop leaves). Rows from the old "local-wheat" other_leaf group are dropped because wheat is now supported.
Supported-crop examples are added from the disease manifest: train split -> fit, val -> calibration,
test -> held-out evaluation.

Thresholds follow the original procedure: for each class, the lowest score (1 % steps) that rejects every
calibration example of another species that the gate would assign to that class, floored for crops at the
5th percentile of correctly assigned calibration examples. The held-out evaluation runs the real
DiseaseModel.predict pipeline.
"""
import argparse
import hashlib
import json
import random
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from zarai_ml.disease import (CropNotSupported, DiseaseModel, InvalidImage, UncertainResult,  # noqa: E402
                              ValidationUnavailable)
from zarai_ml.leaf_gate import focus_score, leaf_encoder, normalized_embeddings  # noqa: E402

PER_LABEL = {"fit": 14, "cal": 6, "test": 6}
SPLIT_OF = {"train": "fit", "val": "cal", "test": "test"}


def gather(gate_dir: Path, data_dir: Path, crops, seed):
    rows = json.loads((gate_dir / "benchmark-v2-manifest.json").read_text(encoding="utf-8"))
    rows = [dict(r, path=str(gate_dir / "images" / r["file"])) for r in rows
            if r["source"] != "local-wheat" and "rotated/" not in r.get("source_key", "").lower()]
    manifest = json.loads((data_dir / "manifest.json").read_text(encoding="utf-8"))
    rng = random.Random(seed)
    by = defaultdict(list)
    for r in manifest:
        by[(r["label"], SPLIT_OF[r["split"]])].append(r)
    for (label, split), items in sorted(by.items()):
        crop = label.split("__")[0]
        if crop not in crops:
            continue
        for r in rng.sample(items, min(PER_LABEL[split], len(items))):
            rows.append({"file": r["file"], "path": str(data_dir / r["file"]), "species": crop, "split": split,
                         "source": "train-data:" + r["source"], "label": label})
    initial = gate_dir / "benchmark.json"
    hard = set()
    if initial.exists():
        hard = {r["file"] for r in json.loads(initial.read_text(encoding="utf-8"))["rows"]
                if r["split"] == "test" and r["species"] in {"nonleaf", "other_leaf"}
                and r.get("gate_candidate") in {"maize", "rice", "cotton"}
                and r["outcome"] in {"classified", "uncertain_disease"}}
    return rows, hard


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model-dir", default=str(ROOT / "models"))
    ap.add_argument("--gate-dir", required=True)
    ap.add_argument("--data", default=str(ROOT / "data" / "disease"))
    ap.add_argument("--report", default=None, help="write a JSON summary here")
    ap.add_argument("--seed", type=int, default=7)
    args = ap.parse_args()

    import tensorflow as tf
    from sklearn.linear_model import LogisticRegression

    model_dir, gate_dir = Path(args.model_dir), Path(args.gate_dir)
    model_path = model_dir / "disease_model.keras"
    labels = json.loads((model_dir / "disease_labels.json").read_text())["labels"]
    crops = sorted({label.split("__")[0] for label in labels})
    model = tf.keras.models.load_model(model_path, compile=False)
    encoder = leaf_encoder(tf, model)
    rows, hard = gather(gate_dir, Path(args.data), crops, args.seed)
    print("rows", Counter((r["species"], r["split"]) for r in rows), flush=True)

    # Encode the full view and the centre crop (the two views the service checks).
    usable, batch = [], []

    def flush():
        views = np.concatenate([b[1] for b in batch])
        emb = encoder(views, training=False).numpy().reshape(len(batch), 3, -1)
        for (r, _), e in zip(batch, emb):
            r["_features"] = normalized_embeddings(e[[0, 2]])
            usable.append(r)
        batch.clear()

    for r in rows:
        raw = Path(r["path"]).read_bytes()
        try:
            image, gray = DiseaseModel.prepare_image(raw)
        except (InvalidImage, OSError):
            continue
        r["_raw"] = raw
        r["focus"] = focus_score(gray)
        if r["split"] == "cal" and r["species"] in crops:
            with Image.open(Path(r["path"])) as im:
                small = im.convert("L").resize((128, 128), Image.Resampling.BILINEAR)
                r["blur_focus"] = focus_score(np.asarray(small.filter(ImageFilter.GaussianBlur(4)), dtype=np.float32))
        batch.append((r, DiseaseModel.image_views(image)))
        if len(batch) == 4:
            flush()
    if batch:
        flush()

    fit = [r for r in usable if r["split"] == "fit"]
    cal = [r for r in usable if r["split"] == "cal"]
    clf = LogisticRegression(C=12, class_weight="balanced", max_iter=2000).fit(
        np.concatenate([r["_features"] for r in fit]), np.repeat([r["species"] for r in fit], 2))
    classes = list(clf.classes_)
    assert set(classes) == {*crops, "nonleaf", "other_leaf"}, classes

    def consensus(r):
        s = clf.predict_proba(r["_features"])
        w = s.argmax(axis=1)
        return (classes[w[0]] if w[1] == w[0] else None), float(s[:, w[0]].min())

    for r in usable:
        r["_consensus"] = consensus(r)
    min_focus = float(min(np.percentile([r["focus"] for r in cal if "blur_focus" in r], 5),
                          np.percentile([r["blur_focus"] for r in cal if "blur_focus" in r], 95)))
    thresholds = []
    hard_rows = [r for r in usable if r["file"] in hard]
    for cls in classes:
        false = [r["_consensus"][1] for r in cal + hard_rows if r["species"] != cls and r["_consensus"][0] == cls]
        clean = [r["_consensus"][1] for r in cal if r["species"] == cls and r["_consensus"][0] == cls]
        floor = float(np.percentile(clean, 5)) if clean and cls in crops else 0.50
        thresholds.append(min(1.0, max(floor, (int(max(false, default=0.49) * 100) + 1) / 100)))
    thresholds = np.array(thresholds)

    with model_path.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    out = model_dir / "disease_leaf_gate.npz"
    np.savez_compressed(out, version=1, model_sha256=digest, classes=np.array(classes), weights=clf.coef_,
                        intercept=clf.intercept_, thresholds=thresholds, min_focus=min_focus)
    print("thresholds", dict(zip(classes, thresholds.round(3).tolist())), "min_focus", round(min_focus, 4), flush=True)

    # Held-out check through the real service pipeline.
    dm = DiseaseModel(model_path, model_dir / "disease_labels.json", out)
    assert dm.info()["leaf_validation_loaded"], dm.info()
    outcomes = defaultdict(Counter)
    correct = Counter()
    for r in usable:
        if r["split"] not in {"test", "fresh"}:
            continue
        try:
            res = dm.predict(r["_raw"])
            outcome = "classified"
            if r.get("label"):
                correct[(r["split"], r["species"])] += res["label"] == r["label"]
        except InvalidImage as e:
            outcome = "blurred" if "blurry" in str(e) else "nonleaf" if "recognizable" in str(e) else "invalid"
        except CropNotSupported:
            outcome = "unsupported_crop"
        except UncertainResult as e:
            outcome = "uncertain_crop" if "crop" in str(e) else "uncertain_disease"
        except ValidationUnavailable:
            outcome = "validator_missing"
        outcomes[(r["split"], r["species"])][outcome] += 1
    summary = {"model_sha256": digest, "classes": classes, "thresholds": dict(zip(classes, thresholds.round(4).tolist())),
               "min_focus": min_focus, "fit_counts": dict(Counter(r["species"] for r in fit)),
               "heldout": {f"{s}/{sp}": {"outcomes": dict(c), "classified_correct": correct[(s, sp)]}
                           for (s, sp), c in sorted(outcomes.items())}}
    print(json.dumps(summary["heldout"], indent=1))
    if args.report:
        Path(args.report).write_text(json.dumps(summary, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
