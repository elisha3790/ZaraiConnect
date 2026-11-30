"""
Train Random Forest and XGBoost price regressors, compare them and save the better one
(lower MAE) for the API. Two evaluations are supported:

  * ``random`` (default): the app asks for a representative fair price for a crop,
    district and month, not a tomorrow forecast, so a random hold-out measures that job.
  * ``time``: a harder diagnostic that predicts the most recent N months.

    python training/train_price.py [--data data/prices.csv] [--source real] [--split random|time]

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
from sklearn.model_selection import train_test_split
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
    ap.add_argument("--split", default="random", choices=["random", "time"], help="random fair-price hold-out or a time-based forecast diagnostic")
    ap.add_argument("--test-size", type=float, default=0.15, help="fraction used by the random hold-out")
    ap.add_argument("--test-months", type=int, default=12, help="months held out by the time split")
    args = ap.parse_args()

    df = pd.read_csv(args.data)
    if args.split == "time":
        df["period"] = df["year"] * 12 + df["month"]
        cutoff = df["period"].max() - args.test_months
        train, test = df[df["period"] <= cutoff], df[df["period"] > cutoff]
        print(f"time split: train {len(train):,} rows, test {len(test):,} rows (last {args.test_months} months)")
    else:
        train, test = train_test_split(df, test_size=args.test_size, random_state=42)
        print(f"random split: train {len(train):,} rows, test {len(test):,} rows ({args.test_size:.0%} hold-out)")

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
        "split": args.split,
    }
    (ROOT / "models").mkdir(exist_ok=True)
    joblib.dump(bundle, ROOT / "models" / "price_model.joblib", compress=3)
    (ROOT / "reports").mkdir(exist_ok=True)
    report = {"selected": best["model"], "results": results, "split": args.split, "data_source": args.source,
              "test_months": args.test_months if args.split == "time" else None,
              "test_size": args.test_size if args.split == "random" else None,
              "train_rows": len(train), "test_rows": len(test)}
    (ROOT / "reports" / "price_metrics.json").write_text(json.dumps(report, indent=2))
    print(f"selected {best['model']} -> models/price_model.joblib")


if __name__ == "__main__":
    main()
