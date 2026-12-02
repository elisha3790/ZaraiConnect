# Price model data: real AMIS Punjab mandi prices

## Current Fair Price lookup

The Fair Price screen, KisaanAwaaz price checks and the listing suggestion button use [AMIS Punjab wholesale reports](http://www.amis.pk/BrowsePrices.aspx?searchType=0) directly. The API looks for today and the previous three dates in Pakistan time. It prefers reports for the selected district, or for the explicitly chosen market district. The automatic fallback selects a recent reporting mandi within 150 km in the same province (Punjab around Islamabad) and names the actual mandi and date.

The app converts AMIS's per-100-kg prices to per-40-kg rates once. Observed fair-quality rates and published min–max bounds stay separate from the farmer's estimated total. A range-only report produces a total range. Per-piece and per-dozen records are ineligible for weight conversion. Fresh, cold-store and sugar-free potatoes have separate AMIS commodity IDs. If no recent verifiable quote exists, the lookup shows unavailable.

The historical model below is retained for existing marketplace benchmarks and ML evaluation. Its output does not supply current Fair Price quotes.

This is the evidence file for the price module. The shipped model is trained on **real** wholesale mandi prices, not the synthetic generator kept in the repo for smoke tests.

## Source and licence

- Underlying data: [Agriculture Marketing Information Service (AMIS) Punjab](http://www.amis.pk), Directorate of Agriculture (Economics & Marketing), Government of Punjab. `amis.pk` carries a government copyright notice; the prices are public research statistics and are attributed here.
- Convenient public mirror: [MuhammadAliEjaz1/mandi-price-forecasting](https://github.com/MuhammadAliEjaz1/mandi-price-forecasting), file `data/processed/mandi_prices_clean.csv`. The mirror's code and cleaned CSV are MIT-licensed (Copyright © 2026 Muhammad Ali Ejaz). No claim is made that the underlying government statistics are ours.
- Pinned SHA-256: `9820ca3b0c17388060664a0c4c4ca773580de08f3cc6013e4b8d7ef06fead0a0`. `training/prepare_amis_prices.py` verifies this before training.
- APCOM is now the Agricultural Policy Institute; AMIS Punjab is the live public price service used for this dataset.

## What was prepared

| Item | Value |
|---|---|
| Source rows | 97,896 |
| Dropped | 10,378 missing prices + 703 rows flagged as statistical outliers |
| Training rows written | **86,815** (`ml-service/data/prices.csv`, ignored by git) |
| Date range | 2023-01-01 to 2026-07-31 |
| Markets | 20 Punjab mandis (Lahore, Multan, Faisalabad, Gujranwala, Sahiwal, Sargodha, Bahawalpur, Rahim Yar Khan, Sialkot, Sheikhupura, Okara, Vehari, Muzaffargarh, D.G. Khan, Jhang, Toba Tek Singh, Kasur, Khanewal, Bahawalnagar, Rawalpindi) |
| Crops | wheat, rice_irri, maize, potato, onion, tomato |
| Price unit | AMIS quotes PKR/100 kg; converted to **PKR per 40 kg maund** (`price × 40 / 100`) |
| Grade / quantity | AMIS reports one fair-quality price (FQP), so grade is recorded as B and quantity as the 100-maund default. Neither varies in the source and therefore cannot be learned. |

`backend/src/data/crops.js` was extended with aliases for the AMIS market spellings (`DGKHAN`, `TTSingh`, `MuzafarGhar`, `RahimYarKhan`, `BahawalPur`) and eight missing district ids, then `npm run export:reference` refreshed `ml-service/reference.json` so the API, app and trainer share the same ids.

## Measured results

`ml-service/reports/price_metrics.json` records the final run.

### Primary: fair-price hold-out (random 15 %, seed 42)

The app asks for a representative fair price for a crop, market and month. It is not asking for tomorrow's price, so a random hold-out is the honest evaluation for that job.

| Model | MAE (PKR/maund) | MAPE | R² |
|---|---:|---:|---:|
| **Random Forest (selected)** | **268.03** | **9.67 %** | **0.900** |
| XGBoost | 281.86 | 10.07 % | 0.900 |

### Diagnostic: time-based hold-out (last 12 months)

Predicting unseen future months is much harder. Tree models cannot extrapolate the `year` feature, and 2025–26 prices moved sharply. These figures are included so the report does not claim forecasting accuracy:

| Model | MAE (PKR/maund) | MAPE | R² |
|---|---:|---:|---:|
| Random Forest (selected) | 960 | 46.9 % | 0.14 |
| XGBoost | 967 | 47.4 % | 0.12 |

**Report wording:** quote 9.7 % MAPE / PKR 268 MAE as fair-price estimation on real mandi history; state that a forward-looking 12-month test is far weaker (about 47 % MAPE) and that the app is a price-transparency aid, not a trading forecast.

## Limits

- **No cotton, sugarcane, pulses, fruit or basmati price history** in this dataset. `POST /predict/price` returns 400 with the supported crops/markets listed rather than inventing a number.
- For a known district outside the training data, the estimate uses the nearest trained mandi by geographic distance. For example, Attock uses Rawalpindi. The API returns both `district_requested` and `market_used`, and the price screen shows the source market.
- **Grade does not change the estimate.** AMIS FQP is one average-quality rate per market/day; A/B/C quotes are not published in the source. Remove or relabel the grade selector if graded data is never obtained.
- **Quantity does not change the estimate.** The published wholesale rate is per maund regardless of how much a farmer wants to sell; bulk discounts would need separate market data.
- **Data ends 2026-07-31.** Requests with a later month use the last available year (`year_used` in the API response).
- Prices are wholesale mandi rates, not retail prices or a guaranteed sale price. Bids in the marketplace remain the actual transaction signal.

## Rebuild

```powershell
cd ml-service
.venv\Scripts\python training\prepare_amis_prices.py
.venv\Scripts\python training\train_price.py --data data\prices.csv --source real
# optional harder diagnostic:
.venv\Scripts\python training\train_price.py --data data\prices.csv --source real --split time --test-months 12
```

Then `POST /reload` on the running ML service (or restart it) to load the new bundle. The API response includes `data_source: "real"` and the app shows the AMIS provenance note.
