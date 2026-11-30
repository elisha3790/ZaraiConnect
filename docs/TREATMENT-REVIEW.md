# Treatment advice review sheet

Every disease the model can name has an advice entry in `backend/src/data/treatments.js`. All are currently `reviewed: false`: they were drafted from general extension guidance and **nobody has checked them against an authority yet**. The app shows an "advice not yet reviewed" warning on each result until that changes.

## How to review

1. Check each row below against NARC, the Punjab Agriculture Department (Extension) and the pesticide label registered in Pakistan (DPP / Plant Protection). Record the source in the table or in a separate note.
2. Correct the spray, dose, method and fertilizer text in `treatments.js` where it differs, in English and Urdu.
3. Have a person who reads Urdu agriculture terms check the Urdu strings.
4. Only then change the loop at the bottom of `treatments.js` so that `reviewed` is true for the entries you verified (use a per-entry flag, not a blanket `true`).

Dosages are per acre.

| Label | Crop | Severity | Spray | Dose | Source checked | Reviewer / date | OK? |
|---|---|---|---|---|---|---|---|
| `wheat__brown_rust` | wheat | high | Propiconazole 25% EC (e.g. Tilt) or Tebuconazole 25% EC (e.g. Folicur) | 200 ml per acre in 100 litres of water |  |  |  |
| `wheat__yellow_rust` | wheat | high | Propiconazole 25% EC or Azoxystrobin + Difenoconazole (e.g. Amistar Top) | 200 ml per acre in 100 litres of water |  |  |  |
| `wheat__stem_rust` | wheat | high | Tebuconazole 25% EC or Propiconazole 25% EC | 200–250 ml per acre in 100 litres of water |  |  |  |
| `wheat__septoria` | wheat | medium | Tebuconazole 25% EC or Azoxystrobin + Difenoconazole | 200 ml per acre in 100 litres of water |  |  |  |
| `wheat__powdery_mildew` | wheat | medium | Propiconazole 25% EC | 200 ml per acre in 100 litres of water |  |  |  |
| `wheat__loose_smut` | wheat | medium | No spray works on the standing crop. Next season treat seed with Carboxin + Thiram (e.g. Vitavax) or Tebuconazole seed dressing. | 2–2.5 g per kg of seed |  |  |  |
| `wheat__healthy` | wheat | none | None needed. | - |  |  |  |
| `rice__bacterial_leaf_blight` | rice | high | Copper oxychloride 50% WP or Kasugamycin | Copper oxychloride 500 g per acre in 100 litres of water |  |  |  |
| `rice__brown_spot` | rice | medium | Mancozeb 80% WP or Propiconazole 25% EC | Mancozeb 600 g or Propiconazole 200 ml per acre |  |  |  |
| `rice__leaf_blast` | rice | high | Tricyclazole 75% WP (e.g. Beam) | 120 g per acre in 100 litres of water |  |  |  |
| `rice__leaf_smut` | rice | low | Propiconazole 25% EC (only if widespread) | 200 ml per acre |  |  |  |
| `rice__healthy` | rice | none | None needed. | - |  |  |  |
| `maize__cercospora_leaf_spot` | maize | medium | Azoxystrobin + Difenoconazole (e.g. Amistar Top) | 200 ml per acre in 100 litres of water |  |  |  |
| `maize__common_rust` | maize | medium | Propiconazole 25% EC or Tebuconazole 25% EC | 200 ml per acre in 100 litres of water |  |  |  |
| `maize__northern_leaf_blight` | maize | high | Mancozeb 80% WP, or Azoxystrobin + Propiconazole | Mancozeb 600–800 g per acre in 100 litres of water |  |  |  |
| `maize__healthy` | maize | none | None needed. | - |  |  |  |
| `cotton__bacterial_blight` | cotton | medium | Copper oxychloride 50% WP | 500 g per acre in 100 litres of water |  |  |  |
| `cotton__leaf_curl_virus` | cotton | high | No spray cures the virus. Control the whitefly that spreads it: Pyriproxyfen, Flonicamid or Spirotetramat. | Flonicamid 50% WG: 60 g per acre (follow label for others) |  |  |  |
| `cotton__fusarium_wilt` | cotton | high | Soil-borne; foliar sprays do not work. Next season treat seed with Thiophanate-methyl or Carbendazim. | Seed treatment 2–3 g per kg of seed |  |  |  |
| `cotton__healthy` | cotton | none | None needed. | - |  |  |  |
