"""
MobileNetV2 transfer learning for crop disease detection.

    python training/train_disease.py [--data data/disease] [--epochs 8] [--fine-tune-epochs 10] [--out models]

Stage 1 trains a new classification head on frozen ImageNet features; stage 2 unfreezes the top
--unfreeze layers of MobileNetV2 (BatchNorm statistics stay frozen) and fine-tunes with a small learning
rate. If data/disease/manifest.json exists (written by build_disease_dataset.py) its fixed, near-duplicate
aware train/val/test split is used; otherwise files are split 70/15/15 per class. Only the validation split
drives checkpointing and early stopping; the test split is scored once at the end.
Augmentation (--aug mild, default): flips, rotation, zoom, brightness and contrast; --aug strong adds
translation, saturation and larger ranges. Both aim at field photos rather than uniform lab backgrounds. Class weights balance the loss.

Outputs:
  models/disease_model.keras     (preprocessing is built into the model; feed raw 224x224 RGB)
  models/disease_labels.json     (class order + metadata)
  models/disease_model.tflite    (optional, --tflite, for on-device inference later)
  reports/disease_metrics.json   (test accuracy, per-class precision/recall/F1, confusion matrix)
Use --out to write a candidate elsewhere and compare it with training/evaluate_disease.py before promoting.
"""
import argparse
import json
import random
from datetime import datetime
from pathlib import Path

import numpy as np
import tensorflow as tf
from sklearn.metrics import classification_report, confusion_matrix

ROOT = Path(__file__).resolve().parent.parent
IMAGE_SIZE = (224, 224)
EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def manifest_splits(data_dir: Path):
    rows = json.loads((data_dir / "manifest.json").read_text(encoding="utf-8"))
    labels = sorted({r["label"] for r in rows})
    splits = {"train": [], "val": [], "test": []}
    for r in rows:
        splits[r["split"]].append((str(data_dir / r["file"]), labels.index(r["label"])))
    return labels, splits


def split_files(data_dir: Path, seed: int):
    if (data_dir / "manifest.json").exists():
        return manifest_splits(data_dir)
    labels = sorted(p.name for p in data_dir.iterdir() if p.is_dir() and any(p.iterdir()))
    rng = random.Random(seed)
    splits = {"train": [], "val": [], "test": []}
    for idx, label in enumerate(labels):
        files = sorted(str(f) for f in (data_dir / label).iterdir() if f.suffix.lower() in EXT)
        rng.shuffle(files)
        n = len(files)
        n_test, n_val = max(1, int(n * 0.15)), max(1, int(n * 0.15))
        splits["test"] += [(f, idx) for f in files[:n_test]]
        splits["val"] += [(f, idx) for f in files[n_test:n_test + n_val]]
        splits["train"] += [(f, idx) for f in files[n_test + n_val:]]
    return labels, splits


def make_dataset(items, batch, training):
    paths = [p for p, _ in items]
    ys = [y for _, y in items]
    ds = tf.data.Dataset.from_tensor_slices((paths, ys))
    if training:
        ds = ds.shuffle(len(items), reshuffle_each_iteration=True)

    def load(path, y):
        img = tf.io.decode_image(tf.io.read_file(path), channels=3, expand_animations=False)
        img = tf.image.resize(img, IMAGE_SIZE)
        return tf.cast(img, tf.float32), y

    return ds.map(load, num_parallel_calls=4).batch(batch).prefetch(2)


def augmentation(strength="mild"):
    L = tf.keras.layers
    if strength == "strong":
        layers = [L.RandomFlip("horizontal_and_vertical"), L.RandomRotation(0.15), L.RandomZoom((-0.25, 0.1)),
                  L.RandomTranslation(0.1, 0.1), L.RandomBrightness(0.25, value_range=(0, 255)),
                  L.RandomContrast(0.25), L.RandomSaturation((0.4, 0.6), value_range=(0, 255))]
    else:
        layers = [L.RandomFlip("horizontal_and_vertical"), L.RandomRotation(0.1), L.RandomZoom((-0.15, 0.1)),
                  L.RandomBrightness(0.15, value_range=(0, 255)), L.RandomContrast(0.15)]
    return tf.keras.Sequential(layers, name="augmentation")


def build_model(num_classes, aug="mild"):
    augment = augmentation(aug)
    base = tf.keras.applications.MobileNetV2(input_shape=IMAGE_SIZE + (3,), include_top=False, weights="imagenet")
    base.trainable = False

    inputs = tf.keras.Input(shape=IMAGE_SIZE + (3,))
    x = augment(inputs)
    x = tf.keras.layers.Rescaling(1 / 127.5, offset=-1)(x)  # == mobilenet_v2.preprocess_input
    x = base(x, training=False)
    x = tf.keras.layers.GlobalAveragePooling2D()(x)
    x = tf.keras.layers.Dropout(0.3)(x)
    outputs = tf.keras.layers.Dense(num_classes, activation="softmax")(x)
    return tf.keras.Model(inputs, outputs), base


def class_weights(items, n):
    counts = np.bincount([y for _, y in items], minlength=n)
    total = counts.sum()
    return {i: float(total / (n * c)) if c else 1.0 for i, c in enumerate(counts)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=str(ROOT / "data" / "disease"))
    ap.add_argument("--epochs", type=int, default=8)
    ap.add_argument("--fine-tune-epochs", type=int, default=10)
    ap.add_argument("--fine-tune-lr", type=float, default=3e-5)
    ap.add_argument("--out", default=str(ROOT / "models"), help="directory for the model and labels")
    ap.add_argument("--reports", default=str(ROOT / "reports"))
    ap.add_argument("--unfreeze", type=int, default=40, help="number of top MobileNetV2 layers to fine-tune")
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--tflite", action="store_true")
    ap.add_argument("--aug", choices=["mild", "strong"], default="mild", help="augmentation strength")
    ap.add_argument("--patience", type=int, default=4)
    ap.add_argument("--head-from-features", action=argparse.BooleanOptionalAction, default=True,
                    help="train the stage-1 head on cached embeddings (default) instead of full image epochs")
    args = ap.parse_args()

    tf.keras.utils.set_random_seed(args.seed)
    labels, splits = split_files(Path(args.data), args.seed)
    if len(labels) < 2:
        raise SystemExit(f"Need at least 2 class folders in {args.data}. See training/prepare_disease_data.py")
    print(f"{len(labels)} classes; train {len(splits['train'])}, val {len(splits['val'])}, test {len(splits['test'])}")

    train_ds = make_dataset(splits["train"], args.batch, True)
    val_ds = make_dataset(splits["val"], args.batch, False)
    test_ds = make_dataset(splits["test"], args.batch, False)
    weights = class_weights(splits["train"], len(labels))

    model, base = build_model(len(labels), args.aug)
    out, reports = Path(args.out), Path(args.reports)
    out.mkdir(parents=True, exist_ok=True)
    ckpt = str(out / "disease_model.ckpt.keras")

    def callbacks():
        return [
            tf.keras.callbacks.ModelCheckpoint(ckpt, monitor="val_accuracy", save_best_only=True),
            tf.keras.callbacks.EarlyStopping(monitor="val_accuracy", patience=args.patience, restore_best_weights=True),
            tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.3, patience=args.patience - 1),
            tf.keras.callbacks.CSVLogger(str(out / "training_log.csv"), append=True),
        ]

    if Path(ckpt).exists():
        # Resume after an interrupted run: the checkpoint already holds the best weights so far.
        print("resuming from", ckpt)
        # Rebuild with the requested augmentation and copy the learned weights (augmentation has none).
        previous = tf.keras.models.load_model(ckpt, compile=False)
        base.set_weights(next(l for l in previous.layers if l.name.startswith("mobilenetv2")).get_weights())
        model.layers[-1].set_weights(previous.layers[-1].get_weights())
        del previous
    elif args.head_from_features:
        # Stage 1 on cached frozen-base embeddings: one forward pass instead of one per epoch (CPU friendly).
        # Augmentation is applied in stage 2, where the top of the network is fine-tuned.
        print("stage 1: training classification head on cached embeddings")
        pooling = next(l for l in model.layers if isinstance(l, tf.keras.layers.GlobalAveragePooling2D))
        encoder = tf.keras.Model(model.inputs, pooling.output)
        cache = out / "stage1_features.npz"
        if cache.exists():
            with np.load(cache) as f:
                feats = {k: f[k] for k in ("train", "val")}
        else:
            feats = {k: encoder.predict(make_dataset(splits[k], args.batch, False), verbose=0) for k in ("train", "val")}
            np.savez(cache, **feats)
        ys = {k: np.array([y for _, y in splits[k]]) for k in ("train", "val")}
        h_in = tf.keras.Input(shape=feats["train"].shape[1:])
        dense = tf.keras.layers.Dense(len(labels), activation="softmax")
        head = tf.keras.Model(h_in, dense(tf.keras.layers.Dropout(0.3)(h_in)))
        head.compile(optimizer=tf.keras.optimizers.Adam(1e-3), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
        head.fit(feats["train"], ys["train"], validation_data=(feats["val"], ys["val"]), epochs=max(args.epochs * 6, 30),
                 batch_size=64, class_weight=weights, verbose=2,
                 callbacks=[tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=6, restore_best_weights=True)])
        model.layers[-1].set_weights(dense.get_weights())
        del encoder, head, feats
        model.save(ckpt)
    else:
        print("stage 1: training classification head")
        model.compile(optimizer=tf.keras.optimizers.Adam(1e-3), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
        model.fit(train_ds, validation_data=val_ds, epochs=args.epochs, class_weight=weights, callbacks=callbacks())

    if args.fine_tune_epochs > 0:
        print(f"stage 2: fine-tuning top {args.unfreeze} layers")
        base.trainable = True
        for layer in base.layers[:-args.unfreeze]:
            layer.trainable = False
        for layer in base.layers:  # keep BatchNorm statistics frozen while fine-tuning
            if isinstance(layer, tf.keras.layers.BatchNormalization):
                layer.trainable = False
        model.compile(optimizer=tf.keras.optimizers.Adam(args.fine_tune_lr), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
        # A fresh checkpoint callback would restart from -inf, so seed it with the stage-1 best score.
        stage2 = callbacks()
        stage2[0].best = max(model.evaluate(val_ds, verbose=0, return_dict=True)["accuracy"], 0.0)
        model.fit(train_ds, validation_data=val_ds, epochs=args.fine_tune_epochs, class_weight=weights, callbacks=stage2)

    # Save inference-only weights (no optimizer state) to keep the artifact small.
    model = tf.keras.models.load_model(ckpt, compile=False)
    model.save(out / "disease_model.keras")
    y_true = np.array([y for _, y in splits["test"]])
    y_pred = np.argmax(model.predict(test_ds, verbose=0), axis=1)
    acc = float((y_true == y_pred).mean())
    report = classification_report(y_true, y_pred, labels=list(range(len(labels))), target_names=labels, output_dict=True, zero_division=0)
    print(f"\nTEST ACCURACY: {acc:.4f}")
    print(classification_report(y_true, y_pred, labels=list(range(len(labels))), target_names=labels, zero_division=0))

    meta = {"labels": labels, "test_accuracy": round(acc, 4), "trained_on": datetime.now().isoformat(timespec="seconds"),
            "train_images": len(splits["train"]), "val_images": len(splits["val"]), "test_images": len(splits["test"]),
            "architecture": "MobileNetV2 (ImageNet) transfer learning, top layers fine-tuned"}
    (out / "disease_labels.json").write_text(json.dumps(meta, indent=2))
    reports.mkdir(parents=True, exist_ok=True)
    (reports / "disease_metrics.json").write_text(json.dumps(
        {"test_accuracy": acc, "per_class": report, "confusion_matrix": confusion_matrix(y_true, y_pred).tolist(), "labels": labels}, indent=2))

    if args.tflite:
        converter = tf.lite.TFLiteConverter.from_keras_model(model)
        converter.optimizations = [tf.lite.Optimize.DEFAULT]
        (out / "disease_model.tflite").write_bytes(converter.convert())
        print("wrote models/disease_model.tflite")


if __name__ == "__main__":
    main()
