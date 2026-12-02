"""Positive evidence for a supported crop before running the disease head."""
import hashlib
from dataclasses import dataclass

import numpy as np


def leaf_encoder(tf, model):
    pooling = next(layer for layer in model.layers
                   if isinstance(layer, tf.keras.layers.GlobalAveragePooling2D))
    return tf.keras.Model(model.inputs[0], pooling.output)


def normalized_embeddings(features):
    return features / np.maximum(np.linalg.norm(features, axis=-1, keepdims=True), 1e-8)


def focus_score(gray):
    # Normalized gradient energy distinguishes very soft images from sharp, low-contrast leaves.
    dx = np.diff(gray, axis=1)
    dy = np.diff(gray, axis=0)
    return float(np.sqrt((np.mean(dx ** 2) + np.mean(dy ** 2)) / 2) / max(np.std(gray), 1))


@dataclass(frozen=True)
class LeafGate:
    encoder: object
    classes: tuple
    weights: np.ndarray
    intercept: np.ndarray
    thresholds: np.ndarray
    min_focus: float

    @classmethod
    def load(cls, tf, model, model_path, artifact_path, crops):
        encoder = leaf_encoder(tf, model)
        with np.load(artifact_path, allow_pickle=False) as artifact:
            with model_path.open("rb") as weights_file:
                digest = hashlib.file_digest(weights_file, "sha256").hexdigest()
            if artifact["version"].item() != 1 or artifact["model_sha256"].item() != digest:
                raise ValueError("Leaf validator was fitted for different classifier weights")
            classes = tuple(artifact["classes"].tolist())
            weights, intercept = artifact["weights"], artifact["intercept"]
            thresholds = artifact["thresholds"]
            min_focus = float(artifact["min_focus"].item())
        if (len(classes) != len(crops) + 2 or set(classes) != {*crops, "nonleaf", "other_leaf"}
                or weights.shape != (len(classes), encoder.output_shape[-1])
                or intercept.shape != thresholds.shape or thresholds.shape != (len(classes),)
                or any(not np.isfinite(array).all() for array in (weights, intercept, thresholds))
                or not ((thresholds > 0) & (thresholds <= 1)).all()
                or not 0 <= min_focus <= 1):
            raise ValueError("Invalid leaf validator parameters")
        return cls(encoder, classes, weights, intercept, thresholds, min_focus)

    def scores(self, views):
        """Per-view probabilities over self.classes, or None if the numbers are unusable."""
        features = self.encoder(views, training=False).numpy()
        logits = normalized_embeddings(features) @ self.weights.T + self.intercept
        scores = np.exp(logits - logits.max(axis=1, keepdims=True))
        scores /= scores.sum(axis=1, keepdims=True)
        return scores if np.isfinite(scores).all() else None

    def assess(self, views):
        """Strict check used when the farmer did not say which crop it is."""
        scores = self.scores(views)
        if scores is None:
            return None
        winners = scores.argmax(axis=1)
        winner = winners[0]
        if self.classes[winner] == "nonleaf":
            return "nonleaf"
        if not (winners == winner).all() or scores[:, winner].min() < self.thresholds[winner]:
            return None
        return self.classes[winner]
