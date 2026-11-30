"""
Convert public AMIS Punjab mandi prices into the training schema used by train_price.py.

Source: https://github.com/MuhammadAliEjaz1/mandi-price-forecasting
(cleaned CSV compiled from the official AMIS Punjab price reports, MIT licence for the
compiled file; the underlying statistics remain © Government of Punjab). If no local
file is supplied, this script downloads the pinned CSV and verifies its SHA-256.

    python training/prepare_amis_prices.py
    python training/prepare_amis_prices.py path/to/amis.csv --price-unit-kg 100

Writes data/prices.csv with: date, year, month, crop, district, grade, quantity, price
(price = PKR per 40 kg maund). AMIS quotes a fair-quality price (FQP) per 100 kg, so
grade is recorded as B and quantity as the default 100 maund; neither is learned from
this source because the published FQP has no grade/quantity breakdown.
"""
import argparse
import hashlib
import sys
from pathlib import Path
from urllib.request import urlopen

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
from prepare_price_data import CROPS, DISTRICTS, match  # noqa: E402

SOURCE_URL = "https://raw.githubusercontent.com/MuhammadAliEjaz1/mandi-price-forecasting/main/data/processed/mandi_prices_clean.csv"
SOURCE_SHA256 = "9820ca3b0c17388060664a0c4c4ca773580de08f3cc6013e4b8d7ef06fead0a0"
DEFAULT_INPUT = ROOT / "data" / "amis_mandi_prices.csv"


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fetch(dest: Path) -> None:
    if dest.exists() and sha256(dest).lower() == SOURCE_SHA256:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"downloading AMIS price history -> {dest}")
    dest.write_bytes(urlopen(SOURCE_URL, timeout=60).read())
    if sha256(dest).lower() != SOURCE_SHA256:
        raise RuntimeError("Downloaded AMIS CSV failed the SHA-256 check; do not train on it.")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("file", nargs="?", default=str(DEFAULT_INPUT), help="AMIS CSV; downloaded if missing")
    ap.add_argument("--out", default=str(ROOT / "data" / "prices.csv"))
    ap.add_argument("--price-unit-kg", type=float, default=100, help="kg the source price refers to (AMIS = 100)")
    ap.add_argument("--keep-outliers", action="store_true", help="keep rows flagged as statistical outliers")
    args = ap.parse_args()

    src = Path(args.file)
    if src == DEFAULT_INPUT:
        fetch(src)
    df = pd.read_csv(src)
    missing = {"date", "city", "crop", "price"} - set(df.columns)
    if missing:
        raise ValueError(f"AMIS CSV is missing columns: {', '.join(sorted(missing))}")

    before = len(df)
    if "is_outlier" in df.columns and not args.keep_outliers:
        df = df[~df["is_outlier"].astype(str).str.lower().isin(["true", "1", "yes"])]

    out = pd.DataFrame()
    # The clean AMIS CSV uses ISO YYYY-MM-DD. Do not use dayfirst=True here: it swaps
    # ambiguous days such as 2026-01-08 into 2026-08-01.
    out["date"] = pd.to_datetime(df["date"], errors="coerce", format="%Y-%m-%d")
    out["crop"] = df["crop"].map(lambda value: match(value, CROPS))
    out["district"] = df["city"].map(lambda value: match(value, DISTRICTS))
    price = pd.to_numeric(df["price"], errors="coerce")
    out["price"] = (price * 40 / args.price_unit_kg).round()
    out["grade"] = "B"  # AMIS FQP is one fair-quality price, not an A/B/C quote
    out["quantity"] = 100.0  # the published price does not depend on our order size

    unmatched_crops = sorted(set(df.loc[out["crop"].isna(), "crop"].astype(str)))
    unmatched_districts = sorted(set(df.loc[out["district"].isna(), "city"].astype(str)))
    out = out.dropna(subset=["date", "crop", "district", "price"])
    out = out[out["price"] > 0]
    if out.empty:
        raise ValueError("No usable rows after mapping crops, districts and prices.")
    out["year"] = out["date"].dt.year.astype(int)
    out["month"] = out["date"].dt.month.astype(int)
    out["date"] = out["date"].dt.strftime("%Y-%m-%d")
    out = out.sort_values(["date", "crop", "district"])[
        ["date", "year", "month", "crop", "district", "grade", "quantity", "price"]
    ]

    dest = Path(args.out)
    dest.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(dest, index=False)
    print(f"kept {len(out):,} of {before:,} AMIS rows -> {dest}")
    print(f"range {out['date'].min()} to {out['date'].max()} · {out['crop'].nunique()} crops · {out['district'].nunique()} districts")
    print(f"price per maund: median PKR {out['price'].median():.0f}, min {out['price'].min():.0f}, max {out['price'].max():.0f}")
    if unmatched_crops:
        print("unmatched crops:", ", ".join(unmatched_crops))
    if unmatched_districts:
        print("unmatched districts:", ", ".join(unmatched_districts))


if __name__ == "__main__":
    main()
