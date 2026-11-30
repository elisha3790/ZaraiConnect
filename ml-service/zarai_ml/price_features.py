"""Feature engineering shared by price-model training and inference (keeps both identical)."""
import numpy as np
import pandas as pd

GRADE_RANK = {"A": 3, "B": 2, "C": 1}
CATEGORICAL = ["crop", "district"]


def build_features(df: pd.DataFrame, categories: dict | None = None) -> tuple[pd.DataFrame, dict]:
    """
    Input columns: crop, district, grade, quantity, month, year.
    Returns the model matrix and the category vocabulary (fit on training data, reused at inference).
    """
    if categories is None:
        categories = {c: sorted(df[c].astype(str).unique().tolist()) for c in CATEGORICAL}

    X = pd.DataFrame(index=df.index)
    for col in CATEGORICAL:
        cat = pd.Categorical(df[col].astype(str), categories=categories[col])
        if (cat.codes < 0).any():
            unknown = sorted(set(df.loc[cat.codes < 0, col].astype(str)))
            raise ValueError(f"Unknown {col}: {', '.join(unknown)}")
        X = X.join(pd.get_dummies(cat, prefix=col, dtype=float).set_index(df.index))

    month = df["month"].astype(float)
    X["grade"] = df["grade"].map(GRADE_RANK).astype(float)
    X["log_quantity"] = np.log1p(df["quantity"].astype(float))
    X["month_sin"] = np.sin(2 * np.pi * month / 12)
    X["month_cos"] = np.cos(2 * np.pi * month / 12)
    X["year"] = df["year"].astype(float)
    return X, categories
