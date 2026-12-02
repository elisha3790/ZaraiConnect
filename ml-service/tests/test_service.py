"""API + inference tests. The disease test builds a tiny throwaway Keras model so it runs without trained weights."""
import io
import json
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

import app as service
from zarai_ml.disease import CropNotSupported, DiseaseModel, InvalidImage, UncertainResult, ValidationUnavailable


def jpeg_bytes(color=(40, 160, 60), size=(320, 240), blank=False):
    buf = io.BytesIO()
    image = Image.new("RGB", size, color)
    if not blank:
        ImageDraw.Draw(image).line((0, 0, size[0], size[1]), fill=(200, 30, 150), width=18)
    image.save(buf, format="JPEG")
    return buf.getvalue()


@pytest.fixture(scope="module")
def client():
    return TestClient(service.app)


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert "price_model" in r.json()


@pytest.mark.skipif(not service.price_model.ready, reason="price model not trained")
def test_price_prediction_is_sane(client):
    # Multan is one of the 20 AMIS Punjab markets in the real training data.
    r = client.post("/predict/price", json={"crop": "wheat", "district": "multan", "grade": "B", "quantity": 100, "month": 4})
    assert r.status_code == 200
    p = r.json()
    assert p["low"] <= p["predicted"] <= p["high"]
    assert 500 < p["predicted"] < 10000  # PKR per maund
    assert p["data_source"] == "real"


@pytest.mark.skipif(not service.price_model.ready, reason="price model not trained")
def test_price_grade_is_fqp_only(client):
    # AMIS publishes one fair-quality price (FQP), not A/B/C quotes, so the grade
    # selector cannot change the estimate until graded price history is available.
    get = lambda g: client.post("/predict/price", json={"crop": "wheat", "district": "multan", "grade": g, "month": 4}).json()["predicted"]
    assert get("A") == get("B") == get("C")


@pytest.mark.skipif(not service.price_model.ready, reason="price model not trained")
def test_price_unknown_crop(client):
    r = client.post("/predict/price", json={"crop": "dragonfruit", "district": "multan"})
    assert r.status_code == 400


@pytest.mark.skipif(not service.price_model.ready, reason="price model not trained")
def test_price_uses_nearest_market_for_attock(client):
    request = {"crop": "wheat", "district": "attock", "month": 4}
    result = client.post("/predict/price", json=request)
    assert result.status_code == 200
    attock = result.json()
    assert attock["district_requested"] == "attock"
    assert attock["market_used"] == "rawalpindi"

    rawalpindi = client.post("/predict/price", json={**request, "district": "rawalpindi"}).json()
    assert rawalpindi["market_used"] == "rawalpindi"
    assert attock["predicted"] == rawalpindi["predicted"]
    assert client.post("/predict/price", json={**request, "district": "unknown-district"}).status_code == 400


@pytest.mark.skipif(not service.price_model.ready, reason="price model not trained")
def test_price_model_metadata(client):
    info = client.get("/health").json()["price_model"]
    assert info["data_source"] == "real"
    assert info["split"] == "random"


class FakeGate:
    """Stand-in leaf check: `crop_scores` are the per-crop probabilities it reports for every view."""

    classes = ("cotton", "maize", "nonleaf", "other_leaf", "rice", "wheat")
    min_focus = 0

    def __init__(self, verdict="maize", **crop_scores):
        self.verdict = verdict
        self.crop_scores = crop_scores

    def assess(self, _views):
        return self.verdict

    def scores(self, views):
        row = np.array([self.crop_scores.get(name, 0.0) for name in self.classes], dtype=float)
        return np.tile(row / row.sum(), (len(views), 1))


def test_disease_inference_pipeline(tmp_path):
    tf = pytest.importorskip("tensorflow")
    labels = ["maize__common_rust", "maize__healthy", "wheat__brown_rust", "wheat__healthy"]
    inputs = tf.keras.Input(shape=(224, 224, 3))
    x = tf.keras.layers.Rescaling(1 / 127.5, offset=-1)(inputs)
    x = tf.keras.layers.GlobalAveragePooling2D()(x)
    outputs = tf.keras.layers.Dense(len(labels), activation="softmax")(x)
    model = tf.keras.Model(inputs, outputs)
    # A steady distribution makes the effect of crop filtering independent of random weights.
    model.layers[-1].set_weights([np.zeros((3, 4)), np.log([0.75, 0.15, 0.075, 0.025])])
    model_path, labels_path = tmp_path / "m.keras", tmp_path / "l.json"
    model.save(model_path)
    labels_path.write_text(json.dumps({"labels": labels}))

    dm = DiseaseModel(model_path, labels_path)
    assert dm.ready
    with pytest.raises(ValidationUnavailable):
        dm.predict(jpeg_bytes())
    gate = FakeGate("maize", maize=0.9, wheat=0.1)
    dm._state = (*dm._state[:3], gate)

    # No crop chosen: the strict leaf check names the crop; scores are within that crop's classes.
    out = dm.predict(jpeg_bytes())
    assert out["label"] == "maize__common_rust"
    assert out["confidence"] == pytest.approx(0.75 / 0.9, abs=1e-4)
    assert out["raw_confidence"] == pytest.approx(0.75)
    assert out["validation"] == {"method": "leaf-gate-v1", "crop": "maize"}
    assert abs(sum(t["confidence"] for t in dm.predict(jpeg_bytes(), top_k=4)["top"]) - 1) < 1e-3
    assert all(t["label"].startswith("maize__") for t in out["top"])
    assert out["stability"] == {
        "views": 3, "matched": 3, "score": out["confidence"], "required_score": 0.6, "passed": True,
    }
    assert out["healthy_class_supported"] is True

    # Farmer chose maize and the leaf check agrees enough: same answer.
    assert dm.predict(jpeg_bytes(), crop="maize")["label"] == "maize__common_rust"
    # Farmer chose wheat but the leaf check sees no wheat: refused.
    with pytest.raises(UncertainResult, match="identify the crop"):
        dm.predict(jpeg_bytes(), crop="wheat")
    # Even if the leaf check is fooled, a leaf the model reads as maize cannot get a wheat diagnosis.
    dm._state = (*dm._state[:3], FakeGate("wheat", wheat=0.9, maize=0.1))
    with pytest.raises(UncertainResult, match="identify the crop"):
        dm.predict(jpeg_bytes(), crop="wheat")
    # Photos the leaf check reads as non-crop are stopped before any diagnosis.
    dm._state = (*dm._state[:3], FakeGate(maize=0.5, nonleaf=0.5))
    with pytest.raises(InvalidImage):
        dm.predict(jpeg_bytes(), crop="maize")
    dm._state = (*dm._state[:3], FakeGate(maize=0.5, other_leaf=0.5))
    with pytest.raises(CropNotSupported):
        dm.predict(jpeg_bytes(), crop="maize")

    # A crop the model has no classes for must not fall back to other crops' diseases.
    with pytest.raises(CropNotSupported):
        dm.predict(jpeg_bytes(), crop="cotton")


@pytest.mark.parametrize(("verdict", "exception"), [
    ("nonleaf", InvalidImage), ("other_leaf", CropNotSupported), (None, UncertainResult),
])
def test_unclear_or_unsupported_leaf_never_reaches_disease_head(monkeypatch, verdict, exception):
    def must_not_run(*args, **kwargs):
        raise AssertionError("Disease head called before image passed validation")

    dm = DiseaseModel()
    gate = FakeGate(verdict)
    monkeypatch.setattr(dm, "_state", (must_not_run, ("maize__common_rust",), {}, gate))
    with pytest.raises(exception):
        dm.predict(jpeg_bytes())


def test_preprocess_shape():
    arr = DiseaseModel.preprocess(jpeg_bytes(size=(1000, 500)))
    assert arr.shape == (1, 224, 224, 3)
    assert arr.dtype == np.float32 and arr.max() <= 255
    # The full-frame resize retains a marker on the long edge.
    img = Image.new("RGB", (448, 224), (10, 10, 10))
    ImageDraw.Draw(img).rectangle((0, 0, 40, 223), fill=(220, 10, 10))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    arr = DiseaseModel.preprocess(buf.getvalue())
    assert arr[0, 112, 4, 0] == pytest.approx(220)
    assert arr[0, 112, 100, 0] == pytest.approx(10)


def test_disease_endpoint_without_model(client, monkeypatch):
    monkeypatch.setattr(service.disease_model, "_state", None)
    r = client.post("/predict/disease", files={"file": ("leaf.jpg", jpeg_bytes(), "image/jpeg")})
    assert r.status_code == 503


@pytest.mark.skipif(not service.disease_model.ready, reason="disease model not trained")
def test_real_artifact_rejects_unusable_uploads_and_unsupported_crops(client):
    model = client.get("/health").json()["disease_model"]
    assert model["loaded"]
    assert "maize__healthy" in model["labels"]
    for contents, expected in [
        (b"", 400), (b"invalid image", 400), (jpeg_bytes(blank=True), 422),
        (jpeg_bytes(size=(32, 32)), 422), (b"x" * (8 * 1024 * 1024 + 1), 413),
    ]:
        response = client.post("/predict/disease", files={"file": ("leaf.jpg", contents, "image/jpeg")})
        assert response.status_code == expected
    unsupported = client.post("/predict/disease", data={"crop": "potato"},
                              files={"file": ("leaf.jpg", jpeg_bytes(), "image/jpeg")})
    assert unsupported.status_code == 422


@pytest.mark.skipif(not service.disease_model.ready, reason="disease model not trained")
def test_real_artifact_labels_have_treatments_and_cover_all_crops():
    # labels.json is the canonical class list the backend checks against its treatment guides.
    canonical = json.loads((Path(service.__file__).parent / "labels.json").read_text(encoding="utf-8"))
    known = {label for key, values in canonical.items() if not key.startswith("_") for label in values}
    labels = service.disease_model.info()["labels"]
    assert set(labels) <= known
    assert {label.split("__")[0] for label in labels} == {"wheat", "rice", "maize", "cotton"}
    assert all(f"{crop}__healthy" in labels for crop in ("wheat", "rice", "maize", "cotton"))


@pytest.mark.parametrize("shade,line", [(4, 13), (251, 243)])
def test_severely_under_or_overexposed_photo(shade, line):
    from zarai_ml.disease import InvalidImage

    img = Image.new("RGB", (224, 224), (shade,)*3)
    ImageDraw.Draw(img).rectangle((40, 0, 110, 223), fill=(line,)*3)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    with pytest.raises(InvalidImage, match="too dark or overexposed"):
        DiseaseModel.preprocess(buf.getvalue())
