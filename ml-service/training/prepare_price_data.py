"""
Convert real market price records (e.g. AMIS Punjab daily prices, market committee registers) into the
training schema used by train_price.py:

    date, year, month, crop, district, grade, quantity, price   (price = PKR per 40 kg)

Input: one or more CSV files. Use the --col-* options to name the columns in your files, and
--price-unit-kg if prices are quoted per 100 kg (AMIS) instead of per 40 kg.
Crop and district names are matched against reference.json (English names, Urdu names or aliases).

Example (AMIS export with columns Date, Commodity, City, Max, Min, quoted per 100 kg):
    python training/prepare_price_data.py amis_*.csv --col-date Date --col-crop Commodity \
        --col-district City --col-price-min Min --col-price-max Max --price-unit-kg 100
"""
import argparse
import json
import re
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
REF = json.loads((ROOT / "reference.json").read_text(encoding="utf-8"))


def norm(s) -> str:
    return re.sub(r"[^a-z0-9؀-ۿ]+", " ", str(s).lower()).strip()


def lookup_table(items):
    table = {}
    for item in items:
        for name in [item["id"], item["en"], item["ur"], *item.get("aliases", [])]:
            table[norm(name)] = item["id"]
    return table


CROPS = lookup_table(REF["crops"])
DISTRICTS = lookup_table(REF["districts"])


def match(value, table):
    key = norm(value)
    if key in table:
        return table[key]
    for name, ident in table.items():  # "Wheat (New)" -> wheat
        if name and re.search(rf"\b{re.escape(name)}\b", key):
            return ident
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--out", default=str(ROOT / "data" / "prices.csv"))
    ap.add_argument("--col-date", default="date")
    ap.add_argument("--col-crop", default="crop")
    ap.add_argument("--col-district", default="district")
    ap.add_argument("--col-price", default=None, help="single price column")
    ap.add_argument("--col-price-min", default=None)
    ap.add_argument("--col-price-max", default=None)
    ap.add_argument("--col-grade", default=None, help="optional; defaults to B")
    ap.add_argument("--col-quantity", default=None, help="optional; defaults to 100 maund")
    ap.add_argument("--price-unit-kg", type=float, default=40, help="kg the source price refers to")
    args = ap.parse_args()

    df = pd.concat([pd.read_csv(f) for f in args.files], ignore_index=True)
    out = pd.DataFrame()
    out["date"] = pd.to_datetime(df[args.col_date], errors="coerce", dayfirst=True)
    out["crop"] = df[args.col_crop].map(lambda v: match(v, CROPS))
    out["district"] = df[args.col_district].map(lambda v: match(v, DISTRICTS))
    if args.col_price:
        price = pd.to_numeric(df[args.col_price], errors="coerce")
    else:
        price = (pd.to_numeric(df[args.col_price_min], errors="coerce") + pd.to_numeric(df[args.col_price_max], errors="coerce")) / 2
    out["price"] = (price * 40 / args.price_unit_kg).round()
    out["grade"] = df[args.col_grade].str.upper().str[0] if args.col_grade else "B"
    out["quantity"] = pd.to_numeric(df[args.col_quantity], errors="coerce") if args.col_quantity else 100.0

    before = len(out)
    unmatched_crops = sorted(set(df.loc[out["crop"].isna(), args.col_crop].astype(str)))
    unmatched_districts = sorted(set(df.loc[out["district"].isna(), args.col_district].astype(str)))
    out = out.dropna(subset=["date", "crop", "district", "price"])
    out = out[out["grade"].isin(["A", "B", "C"]) & (out["price"] > 0)]
    out["year"] = out["date"].dt.year
    out["month"] = out["date"].dt.month
    out["date"] = out["date"].dt.strftime("%Y-%m-%d")
    out = out[["date", "year", "month", "crop", "district", "grade", "quantity", "price"]]

    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(args.out, index=False)
    print(f"kept {len(out):,} of {before:,} rows -> {args.out}")
    if unmatched_crops:
        print("unmatched crops (add aliases in backend/src/data/crops.js, then run npm run export:reference):", ", ".join(unmatched_crops[:30]))
    if unmatched_districts:
        print("unmatched districts:", ", ".join(unmatched_districts[:30]))


if __name__ == "__main__":
    main()
