"""
MobileNetV2 transfer learning for crop disease detection.

    python training/train_disease.py [--data data/disease] [--epochs 8] [--fine-tune-epochs 8]

Stage 1 trains a new classification head on frozen ImageNet features; stage 2 unfreezes the top of the
network and fine-tunes with a small learning rate. Data is split 70/15/15 (train/val/test) per class.
Augmentation: flips, rotation, zoom, brightness and contrast — to cope with field photos rather than
PlantVillage's uniform lab backgrounds.

Outputs:
  models/disease_model.keras     (preprocessing is built into the model; feed raw 224x224 RGB)
  models/disease_labels.json     (class order + metadata)
  models/disease_model.tflite    (optional, --tflite, for on-device inference later)
  reports/disease_metrics.json   (test accuracy, per-class precision/recall/F1, confusion matrix)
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


def split_files(data_dir: Path, seed: int):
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

    return ds.map(load, num_parallel_calls=tf.data.AUTOTUNE).batch(batch).prefetch(tf.data.AUTOTUNE)


def build_model(num_classes):
    augment = tf.keras.Sequential(
        [
            tf.keras.layers.RandomFlip("horizontal_and_vertical"),
            tf.keras.layers.RandomRotation(0.15),
            tf.keras.layers.RandomZoom(0.15),
            tf.keras.layers.RandomBrightness(0.2, value_range=(0, 255)),
            tf.keras.layers.RandomContrast(0.2),
        ],
        name="augmentation",
    )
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
    ap.add_argument("--fine-tune-epochs", type=int, default=8)
    ap.add_argument("--unfreeze", type=int, default=40, help="number of top MobileNetV2 layers to fine-tune")
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--tflite", action="store_true")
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

    model, base = build_model(len(labels))
    (ROOT / "models").mkdir(exist_ok=True)
    ckpt = str(ROOT / "models" / "disease_model.keras")
    callbacks = [
        tf.keras.callbacks.ModelCheckpoint(ckpt, monitor="val_accuracy", save_best_only=True),
        tf.keras.callbacks.EarlyStopping(monitor="val_accuracy", patience=3, restore_best_weights=True),
        tf.keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.3, patience=2),
    ]

    print("stage 1: training classification head")
    model.compile(optimizer=tf.keras.optimizers.Adam(1e-3), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    model.fit(train_ds, validation_data=val_ds, epochs=args.epochs, class_weight=weights, callbacks=callbacks)

    if args.fine_tune_epochs > 0:
        print(f"stage 2: fine-tuning top {args.unfreeze} layers")
        base.trainable = True
        for layer in base.layers[:-args.unfreeze]:
            layer.trainable = False
        for layer in base.layers:  # keep BatchNorm statistics frozen while fine-tuning
            if isinstance(layer, tf.keras.layers.BatchNormalization):
                layer.trainable = False
        model.compile(optimizer=tf.keras.optimizers.Adam(1e-5), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
        model.fit(train_ds, validation_data=val_ds, epochs=args.fine_tune_epochs, class_weight=weights, callbacks=callbacks)

    model = tf.keras.models.load_model(ckpt)
    y_true = np.array([y for _, y in splits["test"]])
    y_pred = np.argmax(model.predict(test_ds, verbose=0), axis=1)
    acc = float((y_true == y_pred).mean())
    report = classification_report(y_true, y_pred, labels=list(range(len(labels))), target_names=labels, output_dict=True, zero_division=0)
    print(f"\nTEST ACCURACY: {acc:.4f}")
    print(classification_report(y_true, y_pred, labels=list(range(len(labels))), target_names=labels, zero_division=0))

    meta = {"labels": labels, "test_accuracy": round(acc, 4), "trained_on": datetime.now().isoformat(timespec="seconds"),
            "train_images": len(splits["train"]), "architecture": "MobileNetV2 (ImageNet) transfer learning"}
    (ROOT / "models" / "disease_labels.json").write_text(json.dumps(meta, indent=2))
    (ROOT / "reports").mkdir(exist_ok=True)
    (ROOT / "reports" / "disease_metrics.json").write_text(json.dumps(
        {"test_accuracy": acc, "per_class": report, "confusion_matrix": confusion_matrix(y_true, y_pred).tolist(), "labels": labels}, indent=2))

    if args.tflite:
        converter = tf.lite.TFLiteConverter.from_keras_model(model)
        converter.optimizations = [tf.lite.Optimize.DEFAULT]
        (ROOT / "models" / "disease_model.tflite").write_bytes(converter.convert())
        print("wrote models/disease_model.tflite")


if __name__ == "__main__":
    main()
