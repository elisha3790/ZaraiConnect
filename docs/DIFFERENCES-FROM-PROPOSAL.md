# Differences from the proposal

For the FYP report. This lists, honestly, where the built system matches the proposal (`docs/ZaraiConnect_FYP_Proposal.docx`) and where it differs, with the reason. Status is as of the last commit; the disease model and price model sections say exactly what is and is not trained.

## At a glance

| Proposal item | Proposal said | What was built | Status |
|---|---|---|---|
| Real-time layer | Firebase Firestore | Socket.IO on the Node server, MongoDB as the only database | Changed (works, tested) |
| Database | Firebase / MongoDB | MongoDB (in-memory for demos, Atlas for persistence) | As proposed |
| CNN inference | TensorFlow Serving | FastAPI service loading the Keras model directly | Changed |
| Disease accuracy | At least 90 % on the test set | 91.8 % on a held-out split for the 10 classes of rice, maize and cotton; optimistic (see below); **no wheat model** | Partly met |
| Disease dataset | PlantVillage, 54,306 images | PlantVillage (maize) plus public rice and cotton sets from Hugging Face; no public wheat classification set was found | Partly done |
| Price prediction | Random Forest vs XGBoost on APCOM/mandi history, compared by MAE | Both implemented and compared on **real AMIS Punjab** data; Random Forest selected (MAE PKR 268, MAPE 9.7 %) | Done, with crop/grade coverage limits |
| Weather | OpenWeatherMap | Open-Meteo by default (free, no key); OpenWeatherMap used when a key is set | Changed |
| Maps | Google Maps API | `react-native-maps` (Google provider) on phones; web build shows a distance-sorted list | Partly changed |
| Voice assistant | Google Dialogflow + Speech APIs, spoken Urdu | Pipeline built for Google Speech-to-Text, Text-to-Speech and Dialogflow CX; without credentials it accepts typed questions and the phone speaks answers | Partial (needs Google credentials) |
| Payments | EasyPaisa, JazzCash, bank transfer into escrow | Escrow engine and dispute rules built; payment gateway is a sandbox adapter, **no real money moves** | Partial |
| Registration / identity | Phone + SMS OTP + CNIC verification | Email + username + bcrypt-hashed password; phone is optional contact only; no NADRA check | Changed at your request |
| Admin dashboard | In-app | Built (stats, users, disputes, override) | As proposed |
| Cross-platform app | React Native | React Native (Expo) for Android and iOS, plus a web build | As proposed (extra web build) |
| Deployment | Docker on Heroku or AWS | Everything runs locally via `start-dev.bat` (web app, API, ML service). Dockerfiles, `docker-compose.yml` and `render.yaml` are provided for permanent hosting but have **not been deployed** | Changed, not yet permanent |

## Details and reasons

### Real-time layer: Socket.IO instead of Firebase
Bids, order status and notifications are pushed over Socket.IO. This keeps a single database (MongoDB) instead of two, and removes a dependency on a Google account for the core marketplace. Bids still arrive instantly on a second device. The proposal's goal (real-time synchronisation) is met by a different technology.

### Registration: email + username instead of SMS OTP + CNIC
At your request the phone-number/OTP flow and the CNIC field were removed. Users now register with a Gmail/email address, a unique username and a password (bcrypt, 10 rounds), then sign in with either the email or the username. A mobile number can still be saved in the profile so the other party can call after a bid is accepted; it is never used for authentication. This removes the Twilio and NADRA dependencies and makes the system fully testable offline.

### CNN inference: FastAPI instead of TensorFlow Serving
The ML service (`ml-service/app.py`) loads the Keras MobileNetV2 model and serves `/predict/disease` and `/predict/price`. TensorFlow Serving would add a separate server and a model-export step without changing results at this scale. The service can load a new model without a restart (`POST /reload`).

### Disease detection: trained for rice, maize and cotton, not wheat
Full details and limits: [DISEASE-MODEL.md](DISEASE-MODEL.md).
- Architecture: MobileNetV2 transfer learning with a two-stage fine-tune, augmentation for field photos, 70/15/15 split per class (`ml-service/training/train_disease.py`).
- Writes `reports/disease_metrics.json` with test accuracy, per-class precision/recall/F1 and the confusion matrix, which is the evidence the 90 % target needs.
- A model was trained on 29 Nov 2026 for 10 classes (3 cotton, 4 maize, 3 rice), test accuracy 91.8 %. The wheat classes and a few others have no training data, so selecting Wheat returns "not available yet" rather than a guess.
- Treatment advice for the 20 classes (`backend/src/data/treatments.js`) is a draft: every entry is `reviewed: false` and the app says so on each result. See [TREATMENT-REVIEW.md](TREATMENT-REVIEW.md).
- PlantVillage is lab imagery; accuracy on real field photos will be lower than on its test split. State both numbers in the report once measured.

### Price prediction: real AMIS Punjab data, fair-price estimation
Random Forest and XGBoost were both trained on **86,815 real AMIS Punjab mandi records** (20 Punjab markets, six crops, January 2023 – July 2026), after converting AMIS's PKR/100 kg quotes to PKR/40 kg maund and removing flagged outliers. Random Forest was selected: **MAE PKR 268/maund, MAPE 9.7 %, R² 0.90**, against XGBoost's PKR 282 / 10.1 %. `ml-service/reports/price_metrics.json` records `"data_source": "real"`. Full provenance, licence and rebuild commands are in [PRICE-DATA.md](PRICE-DATA.md).

This is a representative fair-price estimate for a crop, market and month, matching the app's "What is a fair price?" use case. It is **not** a forward price forecast: a harder 12-month future hold-out scores about 47 % MAPE, because tree models cannot extrapolate the sharp 2025–26 price move. The report should say both numbers rather than claim forecasting accuracy.

The published AMIS fair-quality price has no grade or quantity breakdown and no cotton series, so grade A/B/C and cotton are not modelled; the API returns an explicit unsupported-data error for them instead of inventing a price. This is a data-coverage difference from the proposal's broader crop list, not a missing pipeline.

### Weather
Open-Meteo gives a 7-day forecast without an API key. The advisory rules (spray, frost, heat, rain, fungal risk) run on that forecast. Setting `OPENWEATHER_API_KEY` switches to OpenWeatherMap One Call 3.0 as in the proposal.

### Maps
Phones use `react-native-maps` with the Google provider (works in Expo Go; release builds need a Google Maps Android key). The web build cannot use that library, so it shows nearby listings as a list sorted by distance. Discovery itself is a MongoDB `$geoNear` query with a radius filter on both.

### KisaanAwaaz voice assistant
Built end to end: audio to Speech-to-Text, intent classification (a built-in Urdu / Roman-Urdu classifier, or Dialogflow CX when configured), action routing to the app screens, and spoken answers. Without Google credentials only typed questions and the phone's own Urdu text-to-speech are available, so **spoken Urdu input has not been demonstrated**. Credentials and `npm run setup:dialogflow` are the missing steps. The microphone button now sits in the app header on every signed-in screen.

### Escrow and payments
The escrow state machine, 24-hour inspection and dispute windows, automatic release and dispute rules R1–R7 are implemented and covered by tests. EasyPaisa and JazzCash require a registered merchant account and a licensed partner; `backend/src/services/payments.js` defines the adapter interface and ships a sandbox implementation. This is a prototype of the payment flow, not a live payment system.

### Hosting
The proposal planned Docker on Heroku or AWS. Dockerfiles for both services and a compose file exist. The current setup is fully local: `start-dev.bat` runs the web app, API and ML service on one machine, with no tunnel. `render.yaml` and [PRODUCTION-CHECKLIST.md](PRODUCTION-CHECKLIST.md) describe the move to a permanent host and MongoDB Atlas. Uploaded photos are on local disk and need object storage in production.

## What to say in the report

- Eight modules were built and demonstrated end to end; four of them rely on a substitute, a gap or a sandbox (disease model without wheat, synthetic price data, voice without Google credentials, sandbox payments).
- Quote the disease accuracy with its caveats (per-image split, lab-quality images, no wheat) and test on real phone photos before the demo. Quote price error only after real price data is used.
- Technology swaps (Socket.IO, FastAPI, Open-Meteo) are engineering decisions with reasons above, not missing features.
