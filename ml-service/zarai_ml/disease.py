"""Loads the MobileNetV2 disease classifier and runs inference on a leaf photo."""
import io
import json

import numpy as np
from PIL import Image, ImageOps

from .config import DISEASE_LABELS_PATH, DISEASE_MODEL_PATH, IMAGE_SIZE


class CropNotSupported(ValueError):
    """The loaded model has no classes for the crop the farmer selected."""


class DiseaseModel:
    def __init__(self, model_path=DISEASE_MODEL_PATH, labels_path=DISEASE_LABELS_PATH):
        self.model_path = model_path
        self.labels_path = labels_path
        self.model = None
        self.labels: list[str] = []
        self.meta: dict = {}
        self.load()

    def load(self):
        if not (self.model_path.exists() and self.labels_path.exists()):
            self.model = None
            return
        import tensorflow as tf  # imported lazily: the API starts fast and works without TF for price-only use

        self.model = tf.keras.models.load_model(self.model_path)
        meta = json.loads(self.labels_path.read_text(encoding="utf-8"))
        self.labels = meta["labels"]
        self.meta = {k: v for k, v in meta.items() if k != "labels"}

    @property
    def ready(self) -> bool:
        return self.model is not None

    def info(self) -> dict:
        return {"loaded": self.ready, "classes": len(self.labels), **self.meta}

    @staticmethod
    def preprocess(image_bytes: bytes) -> np.ndarray:
        img = Image.open(io.BytesIO(image_bytes))
        img = ImageOps.exif_transpose(img).convert("RGB")  # respect phone camera orientation
        img = ImageOps.fit(img, IMAGE_SIZE, Image.Resampling.BILINEAR)
        # Raw 0..255 pixels: MobileNetV2 preprocessing (scale to -1..1) is a layer inside the saved model.
        return np.asarray(img, dtype=np.float32)[None, ...]

    def predict(self, image_bytes: bytes, crop: str | None = None, top_k: int = 3) -> dict:
        probs = self.model.predict(self.preprocess(image_bytes), verbose=0)[0].astype(float)
        labels = self.labels
        if crop:
            # The farmer told us which crop it is: only consider that crop's classes.
            keep = [i for i, label in enumerate(labels) if label.startswith(f"{crop}__")]
            if not keep:
                # Never guess a disease from another crop's classes.
                raise CropNotSupported(crop)
            sub = probs[keep]
            probs = np.zeros_like(probs)
            probs[keep] = sub / max(sub.sum(), 1e-9)
        order = np.argsort(probs)[::-1][:top_k]
        top = [{"label": labels[i], "confidence": round(float(probs[i]), 4)} for i in order]
        return {"label": top[0]["label"], "confidence": top[0]["confidence"], "top": top, "model": "MobileNetV2"}
