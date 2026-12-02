# Free deployment guide (no credit card)

> **Newer guide:** [DEPLOYMENT.md](DEPLOYMENT.md) uses Vercel for the web app and covers the email verification codes. The Hugging Face and Render steps below still apply.

Google Cloud Run and Firebase Functions need billing, so we do **not** use them here.

| Part | Free platform | URL pattern |
|---|---|---|
| Frontend | **Firebase Hosting** (your Firebase project) | `https://zaraiconnect-13e2f.web.app` |
| Backend API | **Render free Web Service** | `https://zaraiconnect-api.onrender.com` |
| ML service | **Hugging Face Space, free CPU Docker** | `https://USERNAME-zaraiconnect-ml.hf.space` |
| Database | MongoDB Atlas M0 | already configured |
| Login | Email + username + password | no external service |

Limitations of free tiers:

- Render free services sleep after inactivity; the first request can take ~30–60 seconds.
- Hugging Face free CPU is slower than a paid GPU, but the model is only 22 MB and uses `tensorflow-cpu`.
- Uploaded photos are stored on temporary container disks; they disappear on restart. Good enough for a demo.
- Login is fully local (email + username + bcrypt password); no SMS provider is involved.

---

## 0. What is already ready

- Your MongoDB Atlas URI is in `backend/.env` and is not committed.
- `gcloud` is installed and already logged in as `tanveerelisha@gmail.com`.
- Firebase project is set:
  ```text
  zaraiconnect-13e2f
  ```
- `firebase.json` and `.firebaserc` are in the repo.
- `render.free.yaml` lists the exact Render backend settings.
- `scripts/prepare-ml-space.ps1` creates the Hugging Face Space upload folder.
- `scripts/deploy-free-frontend.ps1` builds the web app and deploys it to Firebase Hosting.

---

## 1. Account setup (no credentials needed)

Users register in the deployed app with a Gmail/email address, a unique username and a password. No SMS or CNIC service is required.

If you want five seeded demo accounts, set `SEED=true` and `SEED_PASSWORD=<your-password>` on the Render service for its first start, then set `SEED=false` and redeploy. Otherwise leave `SEED=false` and register accounts through the app.

---

## 2. Deploy the ML service free on Hugging Face

1. Create a free account at <https://huggingface.co/>.
2. Go to <https://huggingface.co/new-space>.
3. Choose:
   - Owner: your username
   - Space name: `zaraiconnect-ml`
   - SDK: **Docker**
   - Visibility: **Public**
4. Create the Space.

Prepare the upload bundle:

```powershell
cd "D:\Study\FYP 2"
.\scripts\prepare-ml-space.ps1
```

This creates:

```text
.deploy\ml-space
```

Upload **all files inside that folder** to the Space using the web UI:

```text
Hugging Face Space → Files → Add file → Upload files
```

Wait for the build to finish, then test:

```text
https://USERNAME-zaraiconnect-ml.hf.space/health
```

You should get:

```json
{"status":"ok", ...}
```

Copy this URL. It becomes `ML_SERVICE_URL` on Render.

Alternative with git (needs a Hugging Face token):

```powershell
cd "D:\Study\FYP 2\.deploy\ml-space"
git init
git remote add space https://huggingface.co/spaces/USERNAME/zaraiconnect-ml
git add -A
git commit -m "ZaraiConnect ML service"
git push -u -f space HEAD:main
```

---

## 3. Deploy the backend free on Render

1. Go to <https://render.com> and sign in with GitHub.
2. Click **New → Web Service**.
3. Connect this repository:
   ```text
   elisha3790/ZaraiConnect
   ```
4. Set:
   - Name: `zaraiconnect-api`
   - Region: choose closest to Pakistan, e.g. Singapore
   - Branch: `main`
   - Root Directory: `backend`
   - Runtime: `Docker`
   - Dockerfile Path: `Dockerfile`
   - Plan: **Free**
   - Health Check Path: `/api/health`

Add these environment variables in Render:

```env
NODE_ENV=production
PORT=5000
SEED=false
ML_SERVICE_URL=https://USERNAME-zaraiconnect-ml.hf.space
PUBLIC_URL=https://zaraiconnect-api.onrender.com
CORS_ORIGIN=https://zaraiconnect-13e2f.web.app
MONGO_URI=<your MongoDB Atlas URI>
JWT_SECRET=<long random string>
```

Generate `JWT_SECRET`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Create the service and wait until it is **Live**.

Test:

```text
https://zaraiconnect-api.onrender.com/api/health
```

Expected:

```json
{
  "status": "ok",
  "ml": { "status": "ok" }
}
```

If `ml.status` is not `ok`, the `ML_SERVICE_URL` or Hugging Face Space is wrong.

---

## 4. Deploy the frontend free to Firebase Hosting

Log in to Firebase CLI once:

```powershell
npx --yes firebase-tools@latest login
```

Complete the browser login.

Deploy with the Render API URL:

```powershell
cd "D:\Study\FYP 2"
.\scripts\deploy-free-frontend.ps1 -ApiUrl "https://zaraiconnect-api.onrender.com"
```

The script:

1. Sets `EXPO_PUBLIC_API_URL` to your Render API URL.
2. Runs `npx expo export --platform web`.
3. Deploys `mobile/dist` to Firebase Hosting.

Final frontend URL:

```text
https://zaraiconnect-13e2f.web.app
```

---

## 5. Fix CORS if needed

`CORS_ORIGIN` was already set to:

```text
https://zaraiconnect-13e2f.web.app
```

If you use a custom domain or preview URL, update `CORS_ORIGIN` in Render and redeploy the API.

---

## 6. Test the deployed login

Open:

```text
https://zaraiconnect-13e2f.web.app
```

Create an account with an email address, username and password (or use a seeded demo account), then sign out and sign in again with either the email or the username. No SMS code or `devCode` is involved.

---

## Deployment order summary

```text
MongoDB Atlas (done)
   ↓
Hugging Face Space (ML)
   ↓
Render free backend API
   ↓
Firebase Hosting frontend
   ↓
CORS + login test
```

---

## Later code changes

```powershell
cd "D:\Study\FYP 2"
git add -A
git commit -m "Describe change"
git push origin main
```

Then:

- Render redeploys the backend automatically.
- For Hugging Face, rerun:
  ```powershell
  .\scripts\prepare-ml-space.ps1
  ```
  and upload the new `.deploy\ml-space` contents again.
- For frontend changes, rerun:
  ```powershell
  .\scripts\deploy-free-frontend.ps1 -ApiUrl "https://zaraiconnect-api.onrender.com"
  ```
