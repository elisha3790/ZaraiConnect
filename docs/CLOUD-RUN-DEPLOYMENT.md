# Deploy ZaraiConnect to Firebase/GCP Cloud Run

> **Cloud Run requires billing even though it has a free monthly allowance.** If you have no card, use [FREE-DEPLOYMENT.md](FREE-DEPLOYMENT.md) instead: Firebase Hosting + Render free + Hugging Face Spaces.

Firebase Functions are not suitable for this project because the backend uses Express + Socket.IO and the ML service uses TensorFlow. Use **Google Cloud Run** inside the same Firebase/GCP project.

| Part | Where | Notes |
|---|---|---|
| Backend API | Cloud Run `zaraiconnect-api` | Port 5000, Socket.IO enabled, secrets from Secret Manager |
| ML service | Cloud Run `zaraiconnect-ml` | Port 8000, 4 GB RAM, 1 min instance |
| Database | MongoDB Atlas | Already configured in `backend/.env` |
| OTP SMS | Twilio Verify | Must be configured in `backend/.env` before deploy |
| Frontend | Vercel | Expo static web export with `EXPO_PUBLIC_API_URL` |

The deployment script is:

```text
scripts/deploy-cloud-run.ps1
```

It is safe to rerun: it creates or updates secrets, then deploys/updates both Cloud Run services.

---

## What is already done locally

- Google Cloud SDK (`gcloud`) has been installed on this machine.
- `backend/.env` contains the MongoDB Atlas URI you supplied.
- `.gcloudignore` and `.dockerignore` files were added so `.env`, passwords, `node_modules`, and build artifacts are **not uploaded** to Cloud Build.
- A deployment script was added that reads secrets from `backend/.env` and stores them in Google Secret Manager.
- Local checks pass: backend tests, Expo lint, TypeScript check, and web export.

---

## What still needs you

These cannot be done from this harness because they require your interactive browser login and your cloud account:

1. `gcloud auth login` — Google sign-in.
2. Your **Firebase/GCP project ID**.
3. Billing enabled on that project (Cloud Run requires it).
4. Twilio credentials in `backend/.env`.
5. `npx vercel login` — Vercel sign-in.

---

## Step 1 — Find your Firebase/GCP project ID

1. Open <https://console.firebase.google.com/>
2. Open your Firebase project, or create one.
3. Go to **Project settings → General**.
4. Copy **Project ID**.

It looks like:

```text
zaraiconnect-12345
```

If the project has no billing, upgrade it to **Blaze**. Cloud Run requires billing, but there is a free monthly allowance.

---

## Step 2 — Fill Twilio credentials

Edit:

```text
D:\Study\FYP 2\backend\.env
```

Set these values (do not paste them into GitHub or chat):

```env
OTP_PROVIDER=verify
OTP_EXPOSE=false
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_VERIFY_SERVICE_SID=VAxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

In Twilio:

1. Enable SMS to Pakistan under **Phone Numbers → Manage → Geo Permissions**.
2. Create a Verify service under **Verify → Services**.
3. Copy its Service SID (`VA...`).

For a trial account, only phone numbers verified in the Twilio console can receive SMS. Upgrade Twilio before giving the app to real testers.

---

## Step 3 — Log in to Google Cloud

Open PowerShell on your computer and run:

```powershell
gcloud auth login
```

Complete the browser sign-in.

If `gcloud` is not recognized in your terminal, use the installed path:

```powershell
& "$env:LOCALAPPDATA\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd" auth login
```

Check the active account:

```powershell
gcloud auth list
```

---

## Step 4 — Deploy backend + ML

From the repo root:

```powershell
cd "D:\Study\FYP 2"
.\scripts\deploy-cloud-run.ps1 -ProjectId "YOUR_FIREBASE_PROJECT_ID" -Region "asia-south1"
```

Replace `YOUR_FIREBASE_PROJECT_ID` with the ID from step 1.

The script will:

1. Enable Required APIs.
2. Store `MONGO_URI`, `JWT_SECRET`, and Twilio values in Secret Manager.
3. Grant the Cloud Run service account access to those secrets.
4. Deploy `zaraiconnect-ml` with 4 GB RAM and one warm instance.
5. Deploy `zaraiconnect-api` with Socket.IO session affinity.
6. Set `PUBLIC_URL`, `ML_SERVICE_URL`, `OTP_PROVIDER=verify`, and `OTP_EXPOSE=false`.
7. Print the ML and API URLs.
8. Check `/health` and `/api/health`.

Example output:

```text
ML_URL=https://zaraiconnect-ml-xxxxxxxx.a.run.app
API_URL=https://zaraiconnect-api-xxxxxxxx.a.run.app
ML health: ok
API health: ok; ML from API: ok
```

Copy the `API_URL`. You need it for Vercel.

---

## Step 5 — Deploy frontend to Vercel

```powershell
cd "D:\Study\FYP 2\mobile"
npx vercel login
npx vercel link
```

When `vercel link` asks:

- Set up a new project? choose **Yes**.
- Project name: press Enter or type `zaraiconnect`.
- Root directory: choose **mobile**.

Add the API URL as a build-time environment variable:

```powershell
npx vercel env add EXPO_PUBLIC_API_URL production
```

Paste the API URL printed by the Cloud Run script:

```text
https://zaraiconnect-api-xxxxxxxx.a.run.app
```

Deploy:

```powershell
npx vercel --prod
```

Copy the Vercel URL, for example:

```text
https://zaraiconnect-abc123.vercel.app
```

`EXPO_PUBLIC_API_URL` is baked into the build. If you change it, run `npx vercel --prod` again.

---

## Step 6 — Lock down CORS

Go back to the repo root and rerun the Cloud Run script with the Vercel URL:

```powershell
cd "D:\Study\FYP 2"
.\scripts\deploy-cloud-run.ps1 -ProjectId "YOUR_FIREBASE_PROJECT_ID" -Region "asia-south1" -FrontendUrl "https://zaraiconnect-abc123.vercel.app"
```

This sets:

```env
CORS_ORIGIN=https://zaraiconnect-abc123.vercel.app
```

If you have more than one frontend URL, separate them with commas:

```powershell
.\scripts\deploy-cloud-run.ps1 -ProjectId "YOUR_FIREBASE_PROJECT_ID" -FrontendUrl "https://zaraiconnect.vercel.app,https://zaraiconnect-abc123.vercel.app"
```

---

## Step 7 — Test the deployed app

Open your Vercel URL and request an OTP.

Expected API response:

```json
{
  "sent": true,
  "phone": "0301XXXXXXX",
  "isRegistered": false
}
```

There must be **no `devCode`** field.

Direct test from PowerShell:

```powershell
$API_URL = "https://zaraiconnect-api-xxxxxxxx.a.run.app"

Invoke-RestMethod `
  -Uri "$API_URL/api/auth/otp/request" `
  -Method Post `
  -ContentType "application/json" `
  -Body '{"phone":"0301XXXXXXX"}'
```

Then check the SMS on the phone and verify in the app.

---

## Final backend environment

The script sets these plain environment variables on Cloud Run:

```env
NODE_ENV=production
PORT=5000
SEED=false
OTP_PROVIDER=verify
OTP_EXPOSE=false
ML_SERVICE_URL=https://zaraiconnect-ml-xxxxxxxx.a.run.app
PUBLIC_URL=https://zaraiconnect-api-xxxxxxxx.a.run.app
CORS_ORIGIN=https://your-app.vercel.app
```

These are stored in Google Secret Manager, not in the repo:

```env
MONGO_URI
JWT_SECRET
TWILIO_ACCOUNT_SID
TWILIO_AUTH_TOKEN
TWILIO_VERIFY_SERVICE_SID
```

The ML service needs no environment variables.

---

## Cost and limits

- Cloud Run requires billing but has a free monthly allowance.
- Keep `min-instances 1` for the ML service to avoid slow TensorFlow cold starts.
- Reduce `--max-instances` in the script if you need to control cost.
- Uploaded photos are stored on the container filesystem, which is ephemeral. For real production, move uploads to Google Cloud Storage or Cloudflare R2.

---

## Useful commands

```powershell
# Show service URLs
gcloud run services describe zaraiconnect-api --region asia-south1 --format='value(status.url)'
gcloud run services describe zaraiconnect-ml  --region asia-south1 --format='value(status.url)'

# Tail logs
gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=zaraiconnect-api" --limit 50 --format='value(textPayload)'
gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=zaraiconnect-ml"  --limit 50 --format='value(textPayload)'

# Redeploy after changing code
cd "D:\Study\FYP 2"
git add -A
git commit -m "Describe change"
git push origin main
# Cloud Build deployment is started by the script, not automatically by this repo.
```

The Render blueprint still remains available in `render.yaml` as an alternative.
