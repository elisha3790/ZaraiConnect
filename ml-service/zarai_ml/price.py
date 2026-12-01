"""Loads the trained price model bundle and serves predictions with an uncertainty range."""
from datetime import date
import json
from math import cos, radians, sin

import joblib
import numpy as np
import pandas as pd

from .config import PRICE_MODEL_PATH, ROOT
from .price_features import build_features


def district_coordinates():
    reference = json.loads((ROOT / "reference.json").read_text(encoding="utf-8"))
    return {
        d["id"]: (radians(d["lat"]), radians(d["lng"]))
        for d in reference["districts"]
        if "lat" in d and "lng" in d
    }


class PriceModel:
    def __init__(self, path=PRICE_MODEL_PATH):
        self.path = path
        self.bundle = None
        self.coordinates = district_coordinates()
        self.load()

    def load(self):
        self.bundle = joblib.load(self.path) if self.path.exists() else None

    @property
    def ready(self) -> bool:
        return self.bundle is not None

    def info(self) -> dict:
        if not self.ready:
            return {"loaded": False}
        b = self.bundle
        return {"loaded": True, "model": b["model_name"], "trained_on": b["trained_on"], "metrics": b["metrics"],
                "data_source": b["data_source"], "split": b.get("split")}

    def market_for(self, district: str) -> str:
        markets = self.bundle["categories"]["district"]
        if district in markets or district not in self.coordinates:
            return district
        lat, lng = self.coordinates[district]

        def distance(market):
            market_lat, market_lng = self.coordinates[market]
            # The haversine term preserves the ordering of great-circle distances.
            return sin((market_lat - lat) / 2) ** 2 + cos(lat) * cos(market_lat) * sin((market_lng - lng) / 2) ** 2

        return min((m for m in markets if m in self.coordinates), key=distance, default=district)

    def predict(self, crop: str, grade: str, quantity: float, district: str, month: int, year: int | None = None) -> dict:
        b = self.bundle
        year = year or date.today().year
        # Trees cannot extrapolate past the last training year, so clamp and say so via `year_used`.
        year_used = min(year, b["max_year"])
        market = self.market_for(district)
        row = pd.DataFrame([{"crop": crop, "district": market, "grade": grade, "quantity": quantity, "month": month, "year": year_used}])
        try:
            X, _ = build_features(row, b["categories"])
        except ValueError as exc:
            crops = ", ".join(b["categories"]["crop"])
            districts = ", ".join(b["categories"]["district"])
            raise ValueError(
                f"{exc}. Real AMIS data covers: {crops}. Markets: {districts}."
            ) from exc
        X = X.reindex(columns=b["feature_columns"], fill_value=0.0)
        log_pred = float(b["model"].predict(X)[0])
        predicted = float(np.expm1(log_pred))
        lo_q, hi_q = b["residual_quantiles"]  # quantiles of log-residuals on the test set
        return {
            "predicted": round(predicted),
            "low": round(float(np.expm1(log_pred + lo_q))),
            "high": round(float(np.expm1(log_pred + hi_q))),
            "model": b["model_name"],
            "year_used": year_used,
            "data_source": b["data_source"],
            "district_requested": district,
            "market_used": market,
        }
