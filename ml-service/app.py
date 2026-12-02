"""
ZaraiConnect ML service.
  POST /predict/disease  - MobileNetV2 crop disease classifier
  POST /predict/price    - Random Forest / XGBoost fair-price regression
Run:  uvicorn app:app --host 0.0.0.0 --port 8000
"""
from datetime import date

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from PIL import Image
from starlette.concurrency import run_in_threadpool

from zarai_ml.disease import CropNotSupported, DiseaseModel, InvalidImage, UncertainResult, ValidationUnavailable
from zarai_ml.price import PriceModel

app = FastAPI(title="ZaraiConnect ML service", version="1.0")

disease_model = DiseaseModel()
price_model = PriceModel()

MAX_IMAGE_BYTES = 8 * 1024 * 1024


class PriceRequest(BaseModel):
    crop: str
    district: str
    grade: str = Field("B", pattern="^[ABC]$")
    quantity: float = Field(100, gt=0)
    month: int = Field(default_factory=lambda: date.today().month, ge=1, le=12)
    year: int | None = None


@app.get("/health")
def health():
    return {"status": "ok", "disease_model": disease_model.info(), "price_model": price_model.info()}


@app.post("/reload")
def reload_models():
    """Pick up newly trained model files without restarting."""
    disease_model.load()
    price_model.load()
    return health()


@app.post("/predict/disease")
async def predict_disease(file: UploadFile = File(...), crop: str | None = Form(None)):
    if not disease_model.ready:
        raise HTTPException(503, "Disease model is currently unavailable")
    data = await file.read(MAX_IMAGE_BYTES + 1)
    if not data:
        raise HTTPException(400, "Empty image")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Image too large")
    try:
        return await run_in_threadpool(disease_model.predict, data, crop=crop)
    except CropNotSupported:
        raise HTTPException(422, "Unsupported Crop: This crop is not currently supported by our disease detection model.")
    except InvalidImage as e:
        raise HTTPException(422, f"Invalid Image: {e}")
    except UncertainResult as e:
        raise HTTPException(422, f"Uncertain Result: {e}")
    except ValidationUnavailable:
        raise HTTPException(503, "The crop photo validator is temporarily unavailable. Try again shortly.")
    except (OSError, Image.DecompressionBombError, SyntaxError):
        raise HTTPException(400, "Could not read the image. Upload a valid JPEG, PNG or WebP photo.")


@app.post("/predict/price")
def predict_price(req: PriceRequest):
    if not price_model.ready:
        raise HTTPException(503, "Price model not trained yet. Run training/train_price.py first.")
    try:
        return price_model.predict(req.crop, req.grade, req.quantity, req.district, req.month, req.year)
    except ValueError as e:
        raise HTTPException(400, str(e))
