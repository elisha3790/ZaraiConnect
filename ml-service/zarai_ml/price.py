"""Loads the trained price model bundle and serves predictions with an uncertainty range."""
from datetime import date

import joblib
import numpy as np
import pandas as pd

from .config import PRICE_MODEL_PATH
from .price_features import build_features


class PriceModel:
    def __init__(self, path=PRICE_MODEL_PATH):
        self.path = path
        self.bundle = None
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

    def predict(self, crop: str, grade: str, quantity: float, district: str, month: int, year: int | None = None) -> dict:
        b = self.bundle
        year = year or date.today().year
        # Trees cannot extrapolate past the last training year, so clamp and say so via `year_used`.
        year_used = min(year, b["max_year"])
        row = pd.DataFrame([{"crop": crop, "district": district, "grade": grade, "quantity": quantity, "month": month, "year": year_used}])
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
        }
