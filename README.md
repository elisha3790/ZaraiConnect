# ZaraiConnect — AI-Powered Smart Agriculture Platform

Final Year Project, COMSATS University Islamabad (Attock Campus).
Hamid Ali (CIIT/FA23-BCS-032/ATK) · Elisha Tanveer (CIIT/FA23-BCS-042/ATK) · Supervisor: Mr. Armaghan Ali

ZaraiConnect connects Pakistani farmers directly with buyers. It adds AI disease detection, fair-price prediction, farm weather advice, real-time bidding, map discovery, escrow payments and **KisaanAwaaz**, an Urdu voice assistant.

```
mobile/      React Native (Expo SDK 58, Expo Router) app for farmers, buyers and admins
backend/     Node.js + Express REST API, MongoDB, Socket.IO real-time, escrow engine, voice pipeline
ml-service/  Python FastAPI: MobileNetV2 disease CNN + XGBoost / Random Forest price model, training scripts
```

```
 Mobile app ──HTTP/WebSocket──▶ Node API ──HTTP──▶ ML service (TensorFlow, XGBoost)
     │                           │  ├─ MongoDB (users, listings, bids, orders, ledger; 2dsphere geo index)
     │                           │  ├─ Open-Meteo / OpenWeatherMap (weather)
     └─ mic / camera / GPS       │  └─ Google Speech-to-Text, Dialogflow CX, Text-to-Speech (KisaanAwaaz)
```

## Where each proposal module lives

| # | Module | Backend | Mobile | Notes |
|---|--------|---------|--------|-------|
| 1 | Marketplace + email-verified registration | `routes/auth.js`, `services/emailCodes.js`, `services/mailer.js`, `routes/listings.js` | `login.js`, `(tabs)/market.js`, `listing/new.js` | Sign-up and password reset confirm a 6-digit code sent to the user's Gmail; login with email or username + password |
| 2 | CNN disease detection + fertilizer advice | `routes/ai.js`, `data/treatments.js` | `disease.js` | MobileNetV2 transfer learning in `ml-service/training/train_disease.py` |
| 3 | ML price prediction | `routes/ai.js` → ml-service | `price.js`, AI price on every listing | RF vs XGBoost compared, best saved |
| 4 | Weather + farm advisories | `services/weather.js` | `weather.js`, home card | 7-day forecast; spray/frost/heat/rain/fungal rules |
| 5 | Bidding & trading (real-time) | `routes/bids.js`, `socket.js` | `listing/[id].js`, `(tabs)/orders.js` | Live bids over Socket.IO, contacts shared on accept |
| 6 | Map-based crop discovery | `GET /listings/nearby` ($geoNear) | `(tabs)/map.js` | Radius filter, tap pin → listing |
| 7 | KisaanAwaaz Urdu voice assistant | `services/voice/*`, `routes/voice.js` | `components/VoiceAssistant.js` | Mic button in the header of every signed-in screen |
| 8 | Escrow payments + automatic disputes | `services/escrow.js`, `routes/orders.js` | `order/[id].js` | Rules R1–R7, 24 h windows, auto-release |
| – | In-app admin dashboard | `routes/admin.js` | `(tabs)/index.js` (admin), `admin/*` | Stats, users, disputes, override |

## Quick start (Windows, three terminals)

Prerequisites: Node 20+, Python 3.11, and **Expo Go** on an Android or iPhone that is on the same Wi-Fi as your laptop.

**1. ML service** (port 8000)
```powershell
cd ml-service
py -3.11 -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python training\prepare_amis_prices.py   # real AMIS prices (see "Price data" below)
.venv\Scripts\python training\train_price.py --data data\prices.csv --source real
.venv\Scripts\python -m uvicorn app:app --host 0.0.0.0 --port 8000
```

**2. Backend** (port 5000)
```powershell
cd backend
npm install
copy .env.example .env      # optional; everything works without keys
npm run dev
```
If `MONGO_URI` is empty, the backend starts a built-in MongoDB and loads demo data. The data is lost on restart. For a persistent database, put a free MongoDB Atlas connection string in `.env`.

**3. Mobile app**
```powershell
cd mobile
npm install
npx expo start
```
Scan the QR code with Expo Go. The app finds the backend at `http://<laptop-ip>:5000` automatically. If the phone can't connect, allow **Node.js** through Windows Firewall on private networks, or set `EXPO_PUBLIC_API_URL=http://<laptop-ip>:5000` in `mobile/.env`.

### Email verification codes
New accounts and password resets are confirmed with a 6-digit code sent by email. Locally, put a Gmail address and a Gmail App Password in `backend/.env` (`SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`; see `backend/.env.example`). Without them, the code is printed in the backend terminal, and with `OTP_EXPOSE=true` it is also shown on the app screen (development only).

### Demo accounts
All accounts use the password **`zaraiconnect`** (change it with `SEED_PASSWORD` before seeding). Sign in with the email **or** the username. Demo accounts are already verified, so no email code is needed. The phone numbers below are optional contact details only.

| Role | Email | Username | Name |
|------|-------|----------|------|
| Admin | admin@zaraiconnect.pk | admin | Admin |
| Farmer | aslam@zaraiconnect.pk | aslam | Muhammad Aslam (Attock) |
| Farmer | ghulam@zaraiconnect.pk | ghulam | Ghulam Rasool (Multan) |
| Buyer | ali@zaraiconnect.pk | alitraders | Ali Traders |
| Buyer | mills@zaraiconnect.pk | flourmills | Lahore Flour Mills |

Demo flow: log in as a buyer and bid on a listing. Log in as that farmer on a second phone and watch the bid arrive live, then accept it. The buyer pays into escrow, the farmer marks the order delivered (with a photo), and the buyer confirms or raises a dispute.

## Run the web app locally (no tunnel)

The web app, API and ML service all run on this machine. Nothing is exposed to the internet.

1. Double-click **`start-dev.bat`**. It opens three windows — ML service (8000), API (5000) and Expo web (8081) — then opens **http://localhost:8081** in your browser.
2. Keep all three windows open while using the app. Check the API at **http://localhost:5000/api/health**.
3. For Expo Go on a phone on the same Wi-Fi, use `cd mobile && npx expo start` instead. The app finds the API at the LAN address of the machine running Expo.

On the website, the map shows a list of nearby crops and the camera opens a photo upload. Everything else is the same as the phone app.

If you later deploy the frontend to Vercel, the backend also needs a public HTTPS URL. Set `EXPO_PUBLIC_API_URL` to that URL when building the web app; a Vercel page cannot reach `localhost`.

## Deploy to the cloud

**Recommended free option (no credit card):** Vercel for the web app, Render free for the backend, Hugging Face Spaces for ML, MongoDB Atlas M0 for data and Brevo for verification emails. Follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Paid option: [docs/CLOUD-DEPLOYMENT.md](docs/CLOUD-DEPLOYMENT.md) deploys the backend and ML to Render using `render.yaml`. Cloud Run scripts also exist in [docs/CLOUD-RUN-DEPLOYMENT.md](docs/CLOUD-RUN-DEPLOYMENT.md), but Cloud Run requires billing.

## Training the disease model

The proposal's crops are wheat, rice, maize and cotton. **PlantVillage only contains maize** (of those four), so you need public datasets for the other three. Search Kaggle for "wheat leaf disease", "rice leaf diseases" and "cotton leaf disease". PlantVillage itself is on Kaggle and in TensorFlow Datasets (`plant_village`).

```powershell
cd ml-service
# 1. Put each downloaded dataset into data/disease/<label>/ (the labels are in labels.json)
.venv\Scripts\python training\prepare_disease_data.py --crop maize  --src C:\datasets\PlantVillage
.venv\Scripts\python training\prepare_disease_data.py --crop wheat  --src C:\datasets\wheat
.venv\Scripts\python training\prepare_disease_data.py --crop rice   --src C:\datasets\rice
.venv\Scripts\python training\prepare_disease_data.py --crop cotton --src C:\datasets\cotton
# 2. Train (MobileNetV2, ImageNet weights, augmentation, 2-stage fine-tuning, 70/15/15 split)
.venv\Scripts\python training\train_disease.py --epochs 8 --fine-tune-epochs 8 --tflite
# 3. Load the new model without restarting
curl -X POST http://localhost:8000/reload
```
Folder names are matched with synonyms in `training/dataset_mapping.json`; unmatched folders are listed so you can add a synonym. Test accuracy, per-class precision/recall/F1 and the confusion matrix are written to `reports/disease_metrics.json` for your report. CPU training on ~20k images takes a few hours; Google Colab's free GPU is much faster (copy the `ml-service` folder there).

A model for rice, maize and cotton (10 classes, 91.8 % test accuracy) is included in `ml-service/models/`; see [docs/DISEASE-MODEL.md](docs/DISEASE-MODEL.md) for data sources and limits. **Wheat is not covered yet**: choosing Wheat returns "not available yet". If no model file is present, the endpoint says "model not trained yet".

## Price data

The shipped model is trained on **real AMIS Punjab mandi prices**, not synthetic data. A public, MIT-licensed mirror of the government price reports provides 86,815 usable observations across 20 Punjab markets and six crops (wheat, rice IRRI, maize, potato, onion, tomato) from January 2023 to July 2026. Prices were converted from PKR/100 kg to PKR/40 kg maund and flagged outliers were removed. Random Forest won the comparison: **MAE PKR 268/maund, MAPE 9.7 %, R² 0.90** (XGBoost: PKR 282, 10.1 %). This is a fair-price estimate for a known crop, market and month — not a forecast of next month's price; [docs/PRICE-DATA.md](docs/PRICE-DATA.md) records the harder time-split result and all caveats.

Cotton and A/B/C grades have no matching AMIS fair-quality price history, so the API returns a clear "no real data" error instead of guessing. The grade selector remains for listings but does not change the AMIS-based estimate.

To rebuild the data and model:
```powershell
.venv\Scripts\python training\prepare_amis_prices.py
.venv\Scripts\python training\train_price.py --data data\prices.csv --source real
```
`prepare_amis_prices.py` downloads a pinned public mirror of the AMIS reports and verifies its SHA-256. `generate_synthetic_prices.py` remains only as a pipeline smoke test.

## Optional integrations (all degrade gracefully)

| Feature | Without keys | To enable (`backend/.env`) |
|---------|--------------|----------------------------|
| Login | Email + username + password, fully local | `SEED_PASSWORD` sets the seeded demo password |
| Weather | Open-Meteo (7-day) | `OPENWEATHER_API_KEY` for standard current weather and forecasts. Enable `OPENWEATHER_ONE_CALL=true` with a One Call 3.0 subscription. |
| Voice input | Type questions in the KisaanAwaaz panel | `GEMINI_API_KEY`, or a Google service account with Cloud Speech-to-Text enabled |
| Voice output | Phone's own TTS (`expo-speech`, ur-PK) | Same credentials + Text-to-Speech API |
| Intent understanding | Built-in Urdu/Roman-Urdu classifier | `GOOGLE_PROJECT_ID`, `DIALOGFLOW_AGENT_ID`, then `npm run setup:dialogflow` to create the intents |
| Maps in release builds | Works in Expo Go | Google Maps Android key via the `react-native-maps` config plugin |

### Try KisaanAwaaz

Sign in as a farmer, open the header microphone, and say or type **مجھے گندم بیچنی ہے**. Reply **پچاس من** for the quantity and **تین ہزار پانچ سو روپے** for the price per maund. Check the readback, then say **شائع کرو** to publish or **منسوخ کرو** to discard the draft. The voice flow uses the farmer's saved district when none was mentioned, defaults to grade B, and posts without photos. The listing form supports photos and other grades.

For spoken input with Gemini, set `GEMINI_API_KEY` in `backend/.env` and restart the API. KisaanAwaaz sends microphone clips to Gemini for transcription. Gemini also helps classify spoken or typed requests when the built-in matcher is unsure. Existing app workflows execute the supported actions and enforce listing confirmation. Replies are read by the device unless Google Cloud Text-to-Speech is configured. See [Gemini audio support](https://ai.google.dev/gemini-api/docs/audio) and [API key setup](https://ai.google.dev/gemini-api/docs/api-key).

For text chat, type a question in KisaanAwaaz and tap **Send**. Gemini generates conversational replies and receives up to four recent turns for follow-up questions. Requests for live app data or actions still go through the corresponding app feature. Chat history is held in the current app session.

For Google Cloud Speech-to-Text as a fallback and server-generated replies, enable Cloud Speech-to-Text and Cloud Text-to-Speech. Set `GOOGLE_APPLICATION_CREDENTIALS` in `backend/.env` to the absolute path of the credential file outside the repository, and restart the API. Google Cloud speech recognition uses Urdu (Pakistan), and Cloud playback uses Urdu (India). See [Google Cloud authentication](https://cloud.google.com/docs/authentication/provide-credentials-adc), [speech recognition languages](https://cloud.google.com/speech-to-text/docs/v1/speech-to-text-supported-languages) and [synthesis voices](https://cloud.google.com/text-to-speech/docs/voices).

To use Dialogflow CX, enable the Dialogflow API and create a flow-based agent that supports Urdu (`ur`). Set `GOOGLE_PROJECT_ID`, `DIALOGFLOW_LOCATION`, and `DIALOGFLOW_AGENT_ID` in `backend/.env`, then run `npm run setup:dialogflow` from `backend/` and restart the API. The built-in intent classifier also works with speech transcripts when Dialogflow is unconfigured. See [Dialogflow CX setup](https://cloud.google.com/dialogflow/cx/docs/quick/setup) and [language support](https://cloud.google.com/dialogflow/cx/docs/reference/language).

## Tests

```powershell
cd backend;    npm test                      # 38 tests: email/username auth, listings, bidding, escrow, dispute rules, weather rules, Urdu NLU
cd ml-service; .venv\Scripts\python -m pytest # 7 tests: API, price model sanity, disease inference pipeline
cd mobile;     npx expo lint
```

## Project status and what is left

The UI was redesigned in November 2026 ([docs/UI-DIRECTION.md](docs/UI-DIRECTION.md), screenshots in [docs/ui-review/](docs/ui-review/), notes in [HANDOVER-UI.md](HANDOVER-UI.md)). Remaining work to match the proposal: add wheat to the disease model, review the treatment advice, add Google voice credentials, host permanently. Steps are in [docs/PRODUCTION-CHECKLIST.md](docs/PRODUCTION-CHECKLIST.md); the full list of differences is in [docs/DIFFERENCES-FROM-PROPOSAL.md](docs/DIFFERENCES-FROM-PROPOSAL.md); the advice review sheet is [docs/TREATMENT-REVIEW.md](docs/TREATMENT-REVIEW.md).

## Differences from the proposal (worth mentioning in your report)

Short version; the full table is in [docs/DIFFERENCES-FROM-PROPOSAL.md](docs/DIFFERENCES-FROM-PROPOSAL.md).

- **Real-time layer:** Socket.IO on the Node server instead of Firebase Firestore. This keeps a single database (MongoDB), and bids still arrive instantly.
- **Payments:** EasyPaisa/JazzCash need a registered merchant account and a licensed escrow partner, so `services/payments.js` is a sandbox adapter with the same interface a real gateway would implement. No real money moves.
- **Identity:** Phone OTP and CNIC checks were removed at your request. Accounts use email + username + a bcrypt-hashed password; the phone number is optional and only used for contact after a trade. NADRA Verisys is not integrated.
- **Disease advice:** `backend/src/data/treatments.js` is a draft compiled from common extension guidance (`reviewed: false`). Have each entry checked against NARC / Punjab Agriculture Department guidance before your demo.
- **Disease crops:** wheat, rice and cotton need datasets beyond PlantVillage (see above).

## Deployment

`docker compose up --build` runs MongoDB, the API and the ML service. Copy `backend/.env.example` to `backend/.env` first. Build the mobile app with EAS (`npx eas-cli@latest build -p android --profile preview`) and point it at the deployed API with `EXPO_PUBLIC_API_URL`.
