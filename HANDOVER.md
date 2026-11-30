# ZaraiConnect — Developer Handover

**Read first:** [README.md](README.md) (setup, architecture, module map). The original FYP proposal is in [docs/ZaraiConnect_FYP_Proposal.docx](docs/ZaraiConnect_FYP_Proposal.docx).

## What this is

An FYP agriculture platform for Pakistan with three apps in one folder:

| Folder | Stack | Run |
|---|---|---|
| `backend/` | Node 20+, Express 5, Mongoose 9, Socket.IO, zod | `npm install && npm run dev` (port 5000) |
| `ml-service/` | Python 3.11, FastAPI, TensorFlow/Keras, XGBoost, scikit-learn | see README (port 8000) |
| `mobile/` | Expo SDK 58, Expo Router, React Native 0.88, also builds for web | `npm install && npx expo start` |

With no `MONGO_URI`, the backend starts an in-memory MongoDB and seeds demo users and listings. No API keys are needed to run it locally.

## Status

| Area | State |
|---|---|
| Auth (phone OTP, CNIC format check, roles) | Done, tested |
| Marketplace, listings, filters, photo upload | Done, tested |
| Real-time bidding (Socket.IO), accept → order | Done, tested |
| Escrow (pay, deliver, confirm, 24 h auto-release, dispute rules R1–R7) | Done, tested; payments use a **sandbox** gateway |
| Map discovery (MongoDB `$geoNear`) | Done; web build shows a list instead of a map |
| Weather + farm advisories | Done (Open-Meteo by default) |
| Price prediction (RF vs XGBoost) | Done, but trained on **synthetic** data |
| Disease detection (MobileNetV2) | Trained on rice, maize and cotton (10 classes, 91.8 % test accuracy, optimistic: see [docs/DISEASE-MODEL.md](docs/DISEASE-MODEL.md)). **Wheat has no model yet.** |
| KisaanAwaaz voice assistant | Typed questions work; spoken Urdu needs Google Cloud credentials |
| Admin dashboard | Done |
| Web version | Runs locally at http://localhost:8081 via `start-dev.bat`; API and ML service also local, no tunnel |

Tests: `backend` → `npm test` (38 pass) · `ml-service` → `pytest` (7 pass) · `mobile` → `npx expo lint` (clean).

## Open work, in priority order

Detailed steps for every item below: [docs/PRODUCTION-CHECKLIST.md](docs/PRODUCTION-CHECKLIST.md). Differences from the proposal: [docs/DIFFERENCES-FROM-PROPOSAL.md](docs/DIFFERENCES-FROM-PROPOSAL.md). Advice review sheet: [docs/TREATMENT-REVIEW.md](docs/TREATMENT-REVIEW.md). UI redesign notes: [HANDOVER-UI.md](HANDOVER-UI.md). `render.yaml` is a Blueprint for permanent hosting, not yet deployed.

1. **Add wheat (and the missing classes) to the disease model.** Rice, maize and cotton are trained (see [docs/DISEASE-MODEL.md](docs/DISEASE-MODEL.md)). Wheat needs a labelled leaf dataset (Kaggle needs a login). Then test on real phone photos. Labels are in `ml-service/labels.json`.
2. **Real price data.** Replace the synthetic data with AMIS Punjab prices via `training/prepare_price_data.py`, then retrain with `--source real`.
3. **Review treatment advice.** Every entry in `backend/src/data/treatments.js` has `reviewed: false`; it needs checking against NARC / Punjab Agriculture Department guidance.
4. **Permanent hosting.** Free option: Firebase Hosting for the web app, Render free for the API, Hugging Face Spaces for ML, MongoDB Atlas M0, and Twilio trial — see [docs/FREE-DEPLOYMENT.md](docs/FREE-DEPLOYMENT.md). Paid option: Render via `render.yaml` and [docs/CLOUD-DEPLOYMENT.md](docs/CLOUD-DEPLOYMENT.md). Cloud Run scripts remain in [docs/CLOUD-RUN-DEPLOYMENT.md](docs/CLOUD-RUN-DEPLOYMENT.md) but require billing. Uploads are on local disk (`backend/uploads/`); move them to object storage for production.
5. **Optional integrations.** Twilio Verify is wired for OTP SMS (`OTP_PROVIDER=verify`); add credentials in Render. Google Speech-to-Text / Text-to-Speech / Dialogflow CX (`npm run setup:dialogflow` creates the intents), OpenWeatherMap, and a Google Maps Android key for release builds remain optional. All keys go in `backend/.env` locally (see `.env.example`) or in the host's secret store.
6. **Real payments.** `backend/src/services/payments.js` is an adapter interface with a sandbox implementation; a JazzCash/EasyPaisa adapter needs merchant credentials.

## Things that will trip you up

- **npm peer conflicts** in `mobile/`: `.npmrc` sets `legacy-peer-deps=true` because of an upstream react/react-dom mismatch. Use `npx expo install` for Expo packages.
- **Tests use Node's built-in runner, not Jest.** Jest's sandbox breaks the MongoDB 7 driver handshake.
- **ESLint needs TypeScript 6**, not 7, because typescript-eslint doesn't support TS 7 yet.
- **Expo Router:** in SDK 58, `Tabs` is imported from `expo-router/js-tabs`. Auth gating uses `Stack.Protected` in `src/app/_layout.js`.
- **Web differences:** `NearbyMap.web.js`, `storage.js` (localStorage vs SecureStore) and `dialogs.js` (window.alert/confirm) exist because react-native-web lacks those APIs. The app reads its backend URL from `EXPO_PUBLIC_API_URL` or the local dev host (see `src/config.js`).
- **Shared reference data:** crop and district IDs live in `backend/src/data/crops.js`; regenerate `ml-service/reference.json` with `npm run export:reference`.

## Accounts the owner holds

- No hosting account is required for the current setup; `start-dev.bat` runs everything locally. Vercel is only needed if the frontend is deployed later.
- No other paid services are in use yet.
