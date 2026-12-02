"""
Score one or more disease models on the same images.

    python training/evaluate_disease.py --model old=models/disease_model.keras --model new=<candidate dir>/disease_model.keras
        (labels are read from disease_labels.json next to each model, or name=model.keras::labels.json)
        [--manifest data/disease/manifest.json] [--external data/disease_external] [--json reports/disease_comparison.json]

Each model is scored on the manifest's test split (never used for training or model selection) and on an
optional external folder of <label>/ images. Images whose label a model was not trained on are excluded for
that model, and the "shared" block scores every model on exactly the same images (labels all models know),
with predictions restricted to those shared labels. "crop_restricted" mirrors the service, which first
identifies the crop and then only ranks that crop's classes.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import tensorflow as tf
from sklearn.metrics import classification_report

ROOT = Path(__file__).resolve().parent.parent
IMAGE_SIZE = (224, 224)
EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def load_images(paths, batch=16):
    def load(path):
        img = tf.io.decode_image(tf.io.read_file(path), channels=3, expand_animations=False)
        return tf.cast(tf.image.resize(img, IMAGE_SIZE), tf.float32)

    return tf.data.Dataset.from_tensor_slices(paths).map(load, num_parallel_calls=tf.data.AUTOTUNE).batch(batch)


def score(probs, model_labels, items, allowed):
    """items: [(path, true_label)]; allowed: label subset predictions may choose from."""
    idx = {label: i for i, label in enumerate(model_labels)}
    allowed = sorted(allowed)
    y_true, y_pred, y_crop = [], [], []
    for (path, label), p in zip(items, probs):
        cols = [idx[a] for a in allowed]
        y_true.append(label)
        y_pred.append(allowed[int(np.argmax(p[cols]))])
        crop = [a for a in allowed if a.split("__")[0] == label.split("__")[0]]
        y_crop.append(crop[int(np.argmax(p[[idx[a] for a in crop]]))])
    report = classification_report(y_true, y_pred, labels=allowed, output_dict=True, zero_division=0)
    return {
        "n": len(items),
        "accuracy": round(float(np.mean(np.array(y_true) == np.array(y_pred))), 4),
        "crop_restricted_accuracy": round(float(np.mean(np.array(y_true) == np.array(y_crop))), 4),
        "macro_f1": round(report["macro avg"]["f1-score"], 4),
        "per_class": {k: {m: round(v[m], 4) for m in ("precision", "recall", "f1-score", "support")}
                      for k, v in report.items() if k in allowed and v["support"] > 0},
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", action="append", required=True, help="name=path/to/disease_model.keras")
    ap.add_argument("--manifest", default=str(ROOT / "data" / "disease" / "manifest.json"))
    ap.add_argument("--external", default=str(ROOT / "data" / "disease_external"))
    ap.add_argument("--json", default=None)
    args = ap.parse_args()

    models = {}
    for spec in args.model:
        name, path = spec.split("=", 1)
        path, _, labels_path = path.partition("::")  # optional name=model.keras::labels.json
        path = Path(path)
        labels = json.loads(Path(labels_path or path.parent / "disease_labels.json").read_text())["labels"]
        models[name] = (tf.keras.models.load_model(path, compile=False), labels)

    sets = {}
    manifest = Path(args.manifest)
    rows = json.loads(manifest.read_text(encoding="utf-8"))
    sets["test"] = [(str(manifest.parent / r["file"]), r["label"]) for r in rows if r["split"] == "test"]
    ext = Path(args.external)
    if ext.is_dir():
        sets["external"] = [(str(f), d.name) for d in sorted(ext.iterdir()) if d.is_dir()
                            for f in sorted(d.iterdir()) if f.suffix.lower() in EXT]

    shared = set.intersection(*(set(labels) for _, labels in models.values()))
    result = {"shared_labels": sorted(shared)}
    for set_name, items in sets.items():
        if not items:
            continue
        result[set_name] = {}
        probs = {name: model.predict(load_images([p for p, _ in items]), verbose=0) for name, (model, _) in models.items()}
        for name, (_, labels) in models.items():
            own = [(i, it) for i, it in enumerate(items) if it[1] in labels]
            shared_items = [(i, it) for i, it in enumerate(items) if it[1] in shared]
            result[set_name][name] = {
                "own_labels": score(probs[name][[i for i, _ in own]], labels, [it for _, it in own], labels) if own else None,
                "shared": score(probs[name][[i for i, _ in shared_items]], labels, [it for _, it in shared_items], shared)
                if shared_items else None,
            }
    text = json.dumps(result, indent=2)
    print(text)
    if args.json:
        Path(args.json).write_text(text, encoding="utf-8")


if __name__ == "__main__":
    main()
