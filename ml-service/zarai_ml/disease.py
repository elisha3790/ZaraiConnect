"""Loads the MobileNetV2 disease classifier and runs inference on a leaf photo."""
import io
import json
import logging
import re

import numpy as np
from PIL import Image, ImageOps

from .config import DISEASE_LABELS_PATH, DISEASE_LEAF_GATE_PATH, DISEASE_MODEL_PATH, IMAGE_SIZE
from .leaf_gate import LeafGate, focus_score

log = logging.getLogger(__name__)
VIEW_COUNT = 3
MATCH_SCORE = 0.60
HEALTHY_SCORE = 0.80  # calling a diseased leaf "healthy" is the costliest mistake, so it needs more certainty
# When the farmer has chosen the crop, the leaf check only has to rule out non-crop photos and
# clearly different crops. Tuned on held-out photos (docs/DISEASE-MODEL.md, "Decision rule").
SELECTED_CROP_SCORE = 0.30
NON_CROP_SCORE = 0.30
MIN_AGREEING_VIEWS = 2


class CropNotSupported(ValueError):
    """The loaded model has no classes for the crop the farmer selected."""

class InvalidImage(ValueError):
    """The input cannot be assessed reliably as a single image."""


class UncertainResult(ValueError):
    """Neither the crop nor the disease could be assessed with sufficient evidence."""


class ValidationUnavailable(RuntimeError):
    """No compatible validator is loaded."""


class DiseaseModel:
    def __init__(self, model_path=DISEASE_MODEL_PATH, labels_path=DISEASE_LABELS_PATH,
                 gate_path=DISEASE_LEAF_GATE_PATH):
        self.model_path = model_path
        self.labels_path = labels_path
        self.gate_path = gate_path
        self._state = None
        self.load_error = None
        self.load()

    def load(self):
        if not (self.model_path.exists() and self.labels_path.exists()):
            self.load_error = "model_files_missing"
            return
        try:
            import tensorflow as tf

            meta = json.loads(self.labels_path.read_text(encoding="utf-8"))
            labels = meta.pop("labels")
            if (not isinstance(labels, list) or len(labels) < 2
                    or any(not isinstance(label, str) or not re.fullmatch(r"[a-z][a-z0-9_]*__[a-z][a-z0-9_]*", label)
                           or label.count("__") != 1 for label in labels)
                    or len(set(labels)) != len(labels) or labels != sorted(labels)):
                raise ValueError("Invalid disease label file or class order")
            model = tf.keras.models.load_model(self.model_path, compile=False)
            if (model.input_shape[1:] != (*IMAGE_SIZE, 3) or model.output_shape[1:] != (len(labels),)
                    or getattr(getattr(model.layers[-1], "activation", None), "__name__", "") != "softmax"):
                raise ValueError("Disease model dimensions or output activation do not match the classifier metadata")
        except Exception:
            log.exception("Could not load the disease model")
            self.load_error = "model_load_failed"
            return
        # Publish matching weights and labels together. A failed reload keeps the last healthy model.
        gate = None
        if self.gate_path.is_file():
            try:
                gate = LeafGate.load(tf, model, self.model_path, self.gate_path,
                                     {label.split("__")[0] for label in labels})
            except Exception:
                log.exception("Could not load the crop leaf validator")
        self._state = (model, tuple(labels), meta, gate)
        self.load_error = None

    @property
    def ready(self) -> bool:
        return self._state is not None

    def info(self) -> dict:
        state = self._state
        labels, meta, gate = state[1:] if state else ((), {}, None)
        return {**meta, "loaded": state is not None, "classes": len(labels), "labels": list(labels),
                "load_error": self.load_error, "leaf_validation_loaded": gate is not None}

    @staticmethod
    def preprocess(image_bytes: bytes) -> np.ndarray:
        pixels, _ = DiseaseModel.prepare_image(image_bytes)
        return pixels[None, ...]

    @staticmethod
    def prepare_image(image_bytes: bytes) -> tuple[np.ndarray, np.ndarray]:
        import tensorflow as tf

        with Image.open(io.BytesIO(image_bytes)) as source:
            if source.format not in {"JPEG", "PNG", "WEBP"} or getattr(source, "is_animated", False):
                raise InvalidImage("Use a single JPEG, PNG or WebP photo")
            if min(source.size) < 64 or source.width * source.height > 32_000_000:
                raise InvalidImage("Use a photo at least 64 pixels wide and tall and no larger than 32 megapixels")
            img = ImageOps.exif_transpose(source).convert("RGB")
        thumbnail = np.asarray(img.resize((64, 64), Image.Resampling.BILINEAR), dtype=np.float32)
        if np.std(thumbnail, axis=(0, 1)).max() < 2:
            raise InvalidImage("The photo has too little detail. Retake a clear close-up of a leaf")
        gray = np.asarray(img.convert("L").resize((128, 128), Image.Resampling.BILINEAR), dtype=np.float32)
        low, high = np.percentile(gray, [5, 95])
        if high <= 24 or low >= 242:
            raise InvalidImage("The leaf photo is too dark or overexposed. Retake it in even daylight")
        # Match training's full-frame TensorFlow bilinear resize and let the saved layer rescale.
        return tf.image.resize(np.asarray(img), IMAGE_SIZE).numpy(), gray

    @staticmethod
    def image_views(canonical):
        import tensorflow as tf

        height, width = IMAGE_SIZE
        v, h = height // 12, width // 12
        center = tf.image.resize(canonical[v:height - v, h:width - h], IMAGE_SIZE).numpy()
        return np.stack((canonical, canonical[:, ::-1], center))

    @staticmethod
    def validate_leaf(gate, gray, views, crop):
        if focus_score(gray) < gate.min_focus:
            raise InvalidImage("The photo is too blurry. Retake a sharp close-up of one crop leaf")
        if crop:
            scores = gate.scores(views[[0, 2]])
            if scores is None:
                raise UncertainResult("We could not reliably identify the crop. Check your crop selection "
                                      "and upload a clear close-up of one leaf.")
            index = {name: i for i, name in enumerate(gate.classes)}
            nonleaf, other = scores[:, index["nonleaf"]].mean(), scores[:, index["other_leaf"]].mean()
            if nonleaf + other >= NON_CROP_SCORE:
                if nonleaf >= other:
                    raise InvalidImage("This image does not appear to contain a recognizable crop leaf. "
                                       "Please upload a clear photograph of a crop leaf")
                raise CropNotSupported()
            if scores[:, index[crop]].mean() < SELECTED_CROP_SCORE:
                raise UncertainResult("We could not reliably identify the crop. Check your crop selection "
                                      "and upload a clear close-up of one leaf.")
            return crop
        detected = gate.assess(views[[0, 2]])
        if detected == "nonleaf":
            raise InvalidImage("This image does not appear to contain a recognizable crop leaf. "
                               "Please upload a clear photograph of a crop leaf")
        if detected == "other_leaf":
            raise CropNotSupported()
        if not detected or (crop and detected != crop):
            raise UncertainResult("We could not reliably identify the crop. Check your crop selection "
                                  "and upload a clear close-up of one leaf.")
        return detected

    def predict(self, image_bytes: bytes, crop: str | None = None, top_k: int = 3) -> dict:
        model, labels, _, gate = self._state
        if crop and not any(label.startswith(f"{crop}__") for label in labels):
            raise CropNotSupported(crop)
        canonical, gray = self.prepare_image(image_bytes)
        if gate is None:
            raise ValidationUnavailable
        views = self.image_views(canonical)
        crop = self.validate_leaf(gate, gray, views, crop)
        candidates = [i for i, label in enumerate(labels) if label.startswith(f"{crop}__")]
        distributions = model(views, training=False).numpy().astype(float)
        if (distributions.shape != (VIEW_COUNT, len(labels)) or not np.isfinite(distributions).all()
                or not np.allclose(distributions.sum(axis=1), 1.0) or (distributions < 0).any()):
            raise RuntimeError("Disease model returned an invalid score distribution")
        # The photo's overall best guess must belong to the chosen crop, so picking the wrong crop
        # cannot turn a maize leaf into a wheat diagnosis.
        if not labels[int(distributions[0].argmax())].startswith(f"{crop}__"):
            raise UncertainResult("We could not reliably identify the crop. Check your crop selection "
                                  "and upload a clear close-up of one leaf.")
        # Scores among this crop's classes only, for the photo, its mirror image and a centre crop.
        within = distributions[:, candidates]
        within = within / np.clip(within.sum(axis=1, keepdims=True), 1e-9, None)
        mean = within.mean(axis=0)
        ranked = np.argsort(-mean)
        best = int(ranked[0])
        winner = candidates[best]
        matched = int(np.count_nonzero(within.argmax(axis=1) == best))
        score = float(mean[best])
        required = HEALTHY_SCORE if labels[winner].endswith("__healthy") else MATCH_SCORE
        # The untouched photo must agree, plus at least one of the two altered views, with a clear average score.
        if within[0].argmax() != best or matched < MIN_AGREEING_VIEWS or score < required:
            raise UncertainResult("We could not reliably identify the disease. Please upload a clearer "
                                  "photo of one leaf with the affected area in view.")
        top = [
            {
                "label": labels[candidates[i]],
                "confidence": round(float(mean[i]), 4),
                "raw_confidence": round(float(distributions[0, candidates[i]]), 4),
            }
            for i in ranked[:top_k]
        ]
        return {
            "label": labels[winner],
            "confidence": top[0]["confidence"],
            "raw_confidence": top[0]["raw_confidence"],
            "top": top,
            "model": "MobileNetV2",
            "stability": {
                "views": VIEW_COUNT,
                "matched": matched,
                "score": top[0]["confidence"],
                "required_score": required,
                "passed": True,
            },
            "validation": {"method": "leaf-gate-v1", "crop": crop},
            "healthy_class_supported": f"{crop}__healthy" in labels,
        }
