"""
Generate a SYNTHETIC historical mandi price dataset (2016-2025) so the price pipeline can be built and
tested end to end before real data is collected.

!! The resulting model must not be presented as a real-market model. Replace this data with real AMIS /
!! market-committee records via prepare_price_data.py before the final evaluation.

The generator encodes known structure of Pakistani crop prices: annual inflation (CPI-like index),
harvest-season dips, larger swings for perishables, regional differentials, grade premiums,
bulk discounts and random supply shocks.

Output: data/prices.csv with columns date, year, month, crop, district, grade, quantity, price (PKR per 40 kg)
"""
import argparse
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent

# Approximate 2025 price level per maund (40 kg), harvest-trough month, seasonal amplitude, noise.
CROPS = {
    "wheat":        dict(base=3600,  trough=5,  amp=0.08, noise=0.04),
    "rice_basmati": dict(base=6500,  trough=11, amp=0.08, noise=0.05),
    "rice_irri":    dict(base=3800,  trough=11, amp=0.08, noise=0.05),
    "maize":        dict(base=2600,  trough=6,  amp=0.10, noise=0.05),
    "cotton":       dict(base=8200,  trough=10, amp=0.09, noise=0.05),
    "sugarcane":    dict(base=420,   trough=1,  amp=0.04, noise=0.03),
    "potato":       dict(base=2000,  trough=2,  amp=0.25, noise=0.10),
    "onion":        dict(base=3000,  trough=4,  amp=0.28, noise=0.12),
    "tomato":       dict(base=3500,  trough=3,  amp=0.35, noise=0.15),
    "mango":        dict(base=5000,  trough=7,  amp=0.15, noise=0.08, season=[5, 6, 7, 8]),
    "kinnow":       dict(base=3000,  trough=1,  amp=0.15, noise=0.08, season=[12, 1, 2, 3]),
    "banana":       dict(base=4000,  trough=9,  amp=0.10, noise=0.07),
    "chickpea":     dict(base=10000, trough=4,  amp=0.07, noise=0.05),
    "lentil":       dict(base=12000, trough=4,  amp=0.06, noise=0.05),
    "mung":         dict(base=11000, trough=10, amp=0.07, noise=0.05),
}

# Consumer-market premium / producing-area discount.
DISTRICTS = {
    "attock": 0.00, "rawalpindi": 0.03, "islamabad": 0.05, "lahore": 0.04, "faisalabad": 0.01,
    "multan": -0.01, "bahawalpur": -0.02, "sahiwal": -0.01, "gujranwala": 0.01, "sargodha": -0.01,
    "okara": -0.02, "rahim_yar_khan": -0.03, "sheikhupura": 0.00, "kasur": -0.01, "hyderabad": -0.01,
    "sukkur": -0.02, "larkana": -0.03, "peshawar": 0.03, "mardan": 0.01, "quetta": 0.04,
}
PRODUCER_DISCOUNT = {  # extra discount where a crop is grown in bulk
    ("cotton", "multan"): 0.04, ("cotton", "bahawalpur"): 0.04, ("cotton", "rahim_yar_khan"): 0.04,
    ("mango", "multan"): 0.06, ("mango", "rahim_yar_khan"): 0.05, ("kinnow", "sargodha"): 0.08,
    ("potato", "okara"): 0.06, ("potato", "sahiwal"): 0.04, ("rice_basmati", "gujranwala"): 0.04,
    ("rice_basmati", "sheikhupura"): 0.04, ("rice_irri", "larkana"): 0.05, ("onion", "hyderabad"): 0.06,
    ("banana", "hyderabad"): 0.06, ("sugarcane", "rahim_yar_khan"): 0.03, ("chickpea", "attock"): 0.04,
}
# Year-over-year price level change (roughly tracks Pakistan's food inflation).
INFLATION = {2016: 0.04, 2017: 0.04, 2018: 0.05, 2019: 0.11, 2020: 0.10, 2021: 0.10, 2022: 0.22, 2023: 0.30, 2024: 0.08, 2025: 0.04}
GRADE = {"A": 1.08, "B": 1.00, "C": 0.88}


def price_index(years):
    """Index normalised so 2025 = 1.0."""
    idx, level = {}, 1.0
    for y in sorted(years, reverse=True):
        idx[y] = level
        level /= 1 + INFLATION.get(y, 0.08)
    return idx


def generate(seed=42, per_cell=4):
    rng = np.random.default_rng(seed)
    years = list(range(2016, 2026))
    idx = price_index(years)
    rows = []
    for crop, c in CROPS.items():
        shock = 0.0
        for y in years:
            shock = 0.6 * shock + rng.normal(0, 0.06)  # persistent supply shocks per crop-year
            for m in range(1, 13):
                if "season" in c and m not in c["season"]:
                    continue
                seasonal = -c["amp"] * np.cos(2 * np.pi * (m - c["trough"]) / 12)
                level = c["base"] * idx[y] * (1 + seasonal) * np.exp(shock)
                for district, regional in DISTRICTS.items():
                    local = level * (1 + regional - PRODUCER_DISCOUNT.get((crop, district), 0))
                    for _ in range(per_cell):
                        grade = rng.choice(["A", "B", "C"], p=[0.3, 0.5, 0.2])
                        qty = float(np.round(np.exp(rng.uniform(np.log(5), np.log(1000)))))
                        bulk = 1 - 0.015 * np.log10(qty / 10)
                        price = local * GRADE[grade] * bulk * np.exp(rng.normal(0, c["noise"]))
                        rows.append((f"{y}-{m:02d}-15", y, m, crop, district, grade, qty, round(price)))
    return pd.DataFrame(rows, columns=["date", "year", "month", "crop", "district", "grade", "quantity", "price"])


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "data" / "prices.csv"))
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    df = generate(args.seed)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(args.out, index=False)
    print(f"wrote {len(df):,} synthetic rows to {args.out}")
