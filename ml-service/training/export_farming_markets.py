"""Build the app's historical market guide from the cleaned AMIS data.

Run from any directory with Python: python ml-service/training/export_farming_markets.py
"""
import csv
import json
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
from statistics import median


ROOT = Path(__file__).resolve().parents[2]
INPUT = ROOT / "ml-service/data/prices.csv"
OUTPUT = ROOT / "mobile/src/data/farmingMarkets.json"


def build_history(rows):
    markets = defaultdict(list)
    for row in rows:
        day, price = date.fromisoformat(row["date"]), float(row["price"])
        if price > 0:
            markets[row["crop"], row["district"]].append((day, price))

    crops = defaultdict(dict)
    for (crop, district), values in sorted(markets.items()):
        yearly_months = defaultdict(list)
        latest = max(day for day, _ in values)
        recent, previous = [], []
        for day, price in values:
            yearly_months[day.month, day.year].append(price)
            if day > latest - timedelta(days=30):
                recent.append(price)
            elif day > latest - timedelta(days=60):
                previous.append(price)

        months = {}
        for month in range(1, 13):
            medians = [median(prices) for (m, _), prices in yearly_months.items() if m == month and len(prices) >= 5]
            if medians:
                months[str(month)] = [round(median(medians)), len(medians)]
        trend = [round(median(recent)), round(median(previous))] if min(len(recent), len(previous)) >= 5 else None
        crops[crop][district] = {
            "from": min(day for day, _ in values).isoformat(),
            "through": latest.isoformat(),
            "months": months,
            "trend": trend,
        }

    dates = [day for values in markets.values() for day, _ in values]
    return {"from": min(dates).isoformat(), "through": max(dates).isoformat(), "crops": crops}


if __name__ == "__main__":
    with INPUT.open(encoding="utf-8-sig", newline="") as source:
        history = build_history(csv.DictReader(source))
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(history, indent=2) + "\n", encoding="utf-8")
