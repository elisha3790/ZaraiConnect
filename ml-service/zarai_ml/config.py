import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = Path(os.environ.get("MODELS_DIR", ROOT / "models"))
DATA_DIR = Path(os.environ.get("DATA_DIR", ROOT / "data"))

DISEASE_MODEL_PATH = MODELS_DIR / "disease_model.keras"
DISEASE_LABELS_PATH = MODELS_DIR / "disease_labels.json"
DISEASE_LEAF_GATE_PATH = Path(os.environ.get("DISEASE_LEAF_GATE_PATH", MODELS_DIR / "disease_leaf_gate.npz"))
PRICE_MODEL_PATH = MODELS_DIR / "price_model.joblib"

IMAGE_SIZE = (224, 224)
