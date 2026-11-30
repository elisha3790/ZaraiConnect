"""API + inference tests. The disease test builds a tiny throwaway Keras model so it runs without trained weights."""
import io
import json

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

import app as service
from zarai_ml.disease import CropNotSupported, DiseaseModel


def jpeg_bytes(color=(40, 160, 60), size=(320, 240)):
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="JPEG")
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
def test_price_model_metadata(client):
    info = client.get("/health").json()["price_model"]
    assert info["data_source"] == "real"
    assert info["split"] == "random"


def test_disease_inference_pipeline(tmp_path):
    tf = pytest.importorskip("tensorflow")
    labels = ["maize__common_rust", "maize__healthy", "wheat__brown_rust", "wheat__healthy"]
    inputs = tf.keras.Input(shape=(224, 224, 3))
    x = tf.keras.layers.Rescaling(1 / 127.5, offset=-1)(inputs)
    x = tf.keras.layers.GlobalAveragePooling2D()(x)
    outputs = tf.keras.layers.Dense(len(labels), activation="softmax")(x)
    model = tf.keras.Model(inputs, outputs)
    model_path, labels_path = tmp_path / "m.keras", tmp_path / "l.json"
    model.save(model_path)
    labels_path.write_text(json.dumps({"labels": labels}))

    dm = DiseaseModel(model_path, labels_path)
    assert dm.ready
    out = dm.predict(jpeg_bytes())
    assert out["label"] in labels
    assert abs(sum(t["confidence"] for t in dm.predict(jpeg_bytes(), top_k=4)["top"]) - 1) < 1e-3

    # Restricting to a crop only returns that crop's classes, renormalised.
    wheat = dm.predict(jpeg_bytes(), crop="wheat", top_k=2)
    assert all(t["label"].startswith("wheat__") for t in wheat["top"])
    assert abs(sum(t["confidence"] for t in wheat["top"]) - 1) < 1e-3

    # A crop the model has no classes for must not fall back to other crops' diseases.
    with pytest.raises(CropNotSupported):
        dm.predict(jpeg_bytes(), crop="cotton")


def test_preprocess_shape():
    arr = DiseaseModel.preprocess(jpeg_bytes(size=(1000, 500)))
    assert arr.shape == (1, 224, 224, 3)
    assert arr.dtype == np.float32 and arr.max() <= 255


def test_disease_endpoint_without_model(client, monkeypatch):
    monkeypatch.setattr(service.disease_model, "model", None)
    r = client.post("/predict/disease", files={"file": ("leaf.jpg", jpeg_bytes(), "image/jpeg")})
    assert r.status_code == 503
