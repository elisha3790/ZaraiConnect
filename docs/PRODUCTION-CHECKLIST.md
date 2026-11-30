# From demo to a real, working system

The app, backend and ML service are built and tested. Four things stand between the demo and the proposal's promises (the real price model is now done). Each one below says what is already in the repo, what only the project owners can supply, and the exact steps. No accounts or keys were created on your behalf.

| # | Task | In the repo | Needs from you |
|---|---|---|---|
| 1 | Disease model | **Trained for rice, maize, cotton (91.8 %)**, see [DISEASE-MODEL.md](DISEASE-MODEL.md). Wheat still missing. | A labelled wheat leaf dataset, real phone photos for an honest test |
| 2 | Real price data | **Done**: real AMIS Punjab data, retrained RF vs XGBoost, metrics recorded | Nothing; optional expert check of the report wording |
| 3 | Review treatment advice | [TREATMENT-REVIEW.md](TREATMENT-REVIEW.md) sheet, warning in the app | A person who can check NARC / Punjab Agriculture guidance |
| 4 | Spoken Urdu (Google) | Full voice pipeline, intent setup script | A Google Cloud project and service-account key |
| 5 | Permanent hosting | [FREE-DEPLOYMENT.md](FREE-DEPLOYMENT.md), [prepare-ml-space.ps1](../scripts/prepare-ml-space.ps1), [deploy-free-frontend.ps1](../scripts/deploy-free-frontend.ps1), [render.free.yaml](../render.free.yaml) | Free Render account, Hugging Face account, MongoDB Atlas, Firebase login |
| 6 | Report the differences | [DIFFERENCES-FROM-PROPOSAL.md](DIFFERENCES-FROM-PROPOSAL.md) | Copy into the FYP report; update the numbers after 1 and 2 |

## 1. Disease model (done for rice, maize, cotton; wheat is the open part)

Status: trained 29 Nov 2026, 10 classes, 91.8 % test accuracy. Public datasets used and the limits are in [DISEASE-MODEL.md](DISEASE-MODEL.md). What is left: wheat (and rice `leaf_smut`/`healthy`, cotton `fusarium_wilt`), then a test on real field photos. The steps below are how to add them.

The proposal's four crops are wheat, rice, maize and cotton. PlantVillage covers **maize only**, so you need three more public datasets. Check each dataset's licence before using it in a report. Suggested searches on Kaggle or Hugging Face: "wheat leaf disease" (rust, septoria, powdery mildew, smut), "rice leaf disease" (bacterial blight, brown spot, blast), "cotton leaf disease" (curl virus, bacterial blight, fusarium wilt), and PlantVillage for maize.

On a Colab GPU runtime (about 20k images trains in minutes; on a laptop CPU it takes hours):

```bash
# upload or git clone the repo, then
cd ml-service
pip install -r requirements.txt
python training/prepare_disease_data.py --crop maize  --src /content/PlantVillage
python training/prepare_disease_data.py --crop wheat  --src /content/wheat
python training/prepare_disease_data.py --crop rice   --src /content/rice
python training/prepare_disease_data.py --crop cotton --src /content/cotton
python training/train_disease.py --epochs 8 --fine-tune-epochs 8 --tflite
```

`prepare_disease_data.py` prints any folder names it could not match; add synonyms to `training/dataset_mapping.json` and rerun. Download `models/disease_model.keras`, `models/disease_labels.json` and `reports/disease_metrics.json` into `ml-service/`, then `POST /reload` (local) or redeploy (hosted).

Done when: `reports/disease_metrics.json` shows the test accuracy, `curl -F file=@leaf.jpg -F crop=wheat http://localhost:8000/predict/disease` returns a label, and the app's Disease screen shows a diagnosis.

Report honestly: lab-image test accuracy is not field accuracy. Take 20–50 phone photos of real leaves, test the model on them separately, and report both numbers. If you cannot reach 90 % on a crop, say so and show the confusion matrix.

`.gitignore` excludes `*.tflite` only, so a trained `.keras` file would be committed. GitHub rejects files over 100 MB; MobileNetV2 is far smaller, but check the size first and use a GitHub release or object storage if it is large.

## 2. Real price data — done

A public, MIT-licensed mirror of AMIS Punjab's government price reports was downloaded, converted to PKR per maund and used to retrain both models. 86,815 rows, 20 markets, six crops, January 2023 – July 2026. Full provenance, licence, commands and caveats are in [PRICE-DATA.md](PRICE-DATA.md).

Random Forest won: MAE **PKR 268/maund**, MAPE **9.7 %**, R² **0.90** (XGBoost PKR 282 / 10.1 %). `reports/price_metrics.json` records `"data_source": "real"` and `"split": "random"`. Quote these as **fair-price estimation**, not a future-price forecast: a 12-month forward hold-out scores about 47 % MAPE and is documented in the same file.

The data has no cotton and no A/B/C grade quotes, so those requests now return an explicit unsupported-data error instead of a synthetic number. To rebuild:

```powershell
cd ml-service
.venv\Scripts\python training\prepare_amis_prices.py
.venv\Scripts\python training\train_price.py --data data\prices.csv --source real
```

Restart or `POST /reload` the ML service after retraining.

## 3. Review treatment advice

Work through [TREATMENT-REVIEW.md](TREATMENT-REVIEW.md) row by row. Do not set `reviewed` to true without a named source per entry. Spraying advice affects real crops and people.

## 4. Spoken Urdu with Google

1. Create a Google Cloud project, enable Speech-to-Text, Text-to-Speech and Dialogflow CX, and create a service account with access to them.
2. Put the JSON key **outside the repo** (it is a secret). Set `GOOGLE_APPLICATION_CREDENTIALS` to its path, plus `GOOGLE_PROJECT_ID`, `DIALOGFLOW_LOCATION` and `DIALOGFLOW_AGENT_ID` in `backend/.env`.
3. `cd backend && npm run setup:dialogflow` to create the intents, then restart.
4. Test by speaking Urdu into the KisaanAwaaz sheet on a real phone.

On Render, upload the key as a Secret File and point the variable at `/etc/secrets/<name>.json`.

## 5. Permanent hosting

Recommended free option: **Firebase Hosting + Render free + Hugging Face Spaces**. Follow [FREE-DEPLOYMENT.md](FREE-DEPLOYMENT.md). Short version:

```powershell
cd "D:\Study\FYP 2"
.\scripts\prepare-ml-space.ps1
# Upload .deploy\ml-space to a free Hugging Face Docker Space.
# Create the backend on Render free using render.free.yaml values.
.\scripts\deploy-free-frontend.ps1 -ApiUrl "https://zaraiconnect-api.onrender.com"
```

Alternative paid option: Google Cloud Run requires billing; see [CLOUD-RUN-DEPLOYMENT.md](CLOUD-RUN-DEPLOYMENT.md). Another paid option is Render for both services; see [CLOUD-DEPLOYMENT.md](CLOUD-DEPLOYMENT.md). Summary:

1. Create a free MongoDB Atlas cluster, allow the host's IP (or `0.0.0.0/0` for a demo), copy the connection string.
2. On Render, "New → Blueprint" from this repo. It reads `render.yaml` and creates the ML service and the API. Fill the secrets it asks for (`MONGO_URI`, `ML_SERVICE_URL`, `PUBLIC_URL`, and optional Google voice values).
3. **Login needs no external service.** Create accounts with email + username + password; for a demo, seed the database with `SEED=true` and a chosen `SEED_PASSWORD`. There is no SMS code to configure.
4. Set the web build's API address and redeploy it:
   ```powershell
   cd mobile
   $env:EXPO_PUBLIC_API_URL = "https://<your-api>.onrender.com"
   npx vercel build --prod
   npx vercel deploy --prebuilt --prod --yes
   ```
5. Photos are saved to `/app/uploads`. Cloud Run disks are ephemeral; Render's blueprint attaches a small disk. For real use move uploads to object storage.
6. The `ml-service` image loads TensorFlow, which needs more memory than a free instance has. The Cloud Run script uses 4 GB; the Render blueprint asks for a paid "starter" plan.

Neither deployment file has been run against a live cloud account yet. Expect to fix small things on the first deploy.

## 6. Report

Copy the structure of [DIFFERENCES-FROM-PROPOSAL.md](DIFFERENCES-FROM-PROPOSAL.md) into the FYP report, then edit the "Disease detection" section with the measured numbers after step 1. The "Price prediction" numbers are already the real-data figures in [PRICE-DATA.md](PRICE-DATA.md).
