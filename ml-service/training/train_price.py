"""
Train Random Forest and XGBoost price regressors, compare them on a time-based hold-out
(the most recent 12 months), and save the better one (lower MAE) for the API.

    python training/train_price.py [--data data/prices.csv] [--source synthetic|real]

Writes models/price_model.joblib and reports/price_metrics.json.
"""
import argparse
import json
import sys
from datetime import datetime
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_absolute_percentage_error, r2_score
from xgboost import XGBRegressor

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from zarai_ml.price_features import build_features  # noqa: E402


def evaluate(name, model, X_test, y_test_log, price_test):
    pred_log = model.predict(X_test)
    pred = np.expm1(pred_log)
    return {
        "model": name,
        "mae_pkr": float(mean_absolute_error(price_test, pred)),
        "mape_percent": float(mean_absolute_percentage_error(price_test, pred) * 100),
        "r2": float(r2_score(price_test, pred)),
    }, pred_log


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=str(ROOT / "data" / "prices.csv"))
    ap.add_argument("--source", default="synthetic", choices=["synthetic", "real"], help="recorded in the model metadata")
    ap.add_argument("--test-months", type=int, default=12)
    args = ap.parse_args()

    df = pd.read_csv(args.data)
    df["period"] = df["year"] * 12 + df["month"]
    cutoff = df["period"].max() - args.test_months
    train, test = df[df["period"] <= cutoff], df[df["period"] > cutoff]
    print(f"train {len(train):,} rows, test {len(test):,} rows (last {args.test_months} months)")

    X_train, categories = build_features(train)
    X_test, _ = build_features(test, categories)
    X_test = X_test.reindex(columns=X_train.columns, fill_value=0.0)
    y_train = np.log1p(train["price"].values)  # log target: errors become relative, prices span 400..12,000
    y_test = np.log1p(test["price"].values)

    candidates = {
        "RandomForest": RandomForestRegressor(n_estimators=300, min_samples_leaf=3, n_jobs=-1, random_state=42),
        "XGBoost": XGBRegressor(n_estimators=800, learning_rate=0.05, max_depth=7, subsample=0.8, colsample_bytree=0.8, random_state=42, n_jobs=-1),
    }
    results, fitted = [], {}
    for name, model in candidates.items():
        print(f"training {name}...")
        model.fit(X_train, y_train)
        metrics, pred_log = evaluate(name, model, X_test, y_test, test["price"].values)
        results.append(metrics)
        fitted[name] = (model, pred_log)
        print(f"  MAE PKR {metrics['mae_pkr']:.0f}  MAPE {metrics['mape_percent']:.2f}%  R² {metrics['r2']:.3f}")

    best = min(results, key=lambda r: r["mae_pkr"])
    model, pred_log = fitted[best["model"]]
    residuals = y_test - pred_log
    bundle = {
        "model": model,
        "model_name": best["model"],
        "feature_columns": list(X_train.columns),
        "categories": categories,
        "residual_quantiles": [float(np.quantile(residuals, 0.1)), float(np.quantile(residuals, 0.9))],
        "max_year": int(df["year"].max()),
        "metrics": {r["model"]: r for r in results},
        "trained_on": datetime.now().isoformat(timespec="seconds"),
        "data_source": args.source,
    }
    (ROOT / "models").mkdir(exist_ok=True)
    joblib.dump(bundle, ROOT / "models" / "price_model.joblib", compress=3)
    (ROOT / "reports").mkdir(exist_ok=True)
    report = {"selected": best["model"], "results": results, "test_months": args.test_months, "data_source": args.source,
              "train_rows": len(train), "test_rows": len(test)}
    (ROOT / "reports" / "price_metrics.json").write_text(json.dumps(report, indent=2))
    print(f"selected {best['model']} -> models/price_model.joblib")


if __name__ == "__main__":
    main()
