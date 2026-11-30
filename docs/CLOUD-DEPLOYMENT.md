# Cloud deployment guide

This deploys the three parts of ZaraiConnect separately:

| Part | Platform | URL / purpose |
|------|----------|---------------|
| Frontend (Expo web build) | **Vercel** | Public website |
| Backend API | **Render** (Docker) | REST + Socket.IO, talks to MongoDB Atlas |
| ML service | **Render** (Docker) | `/predict/disease`, `/predict/price`, `/health` |
| Database | **MongoDB Atlas** | Persistent data |
| Login | Email + username + password | No SMS service or CNIC check needed |

The GitHub repo is `https://github.com/elisha3790/ZaraiConnect`. The Render blueprint (`render.yaml`) is in the repo root; the Vercel project root is `mobile/`.

---

## 1. MongoDB Atlas

1. Create a free **M0** cluster at <https://www.mongodb.com/atlas>.
2. **Database Access** → add a database user with a strong password and `Read and write to any database`.
3. **Network Access** → allow `0.0.0.0/0` for a demo, or add Render's outbound IPs for production.
4. **Connect** → **Drivers** → copy the `mongodb+srv://...` URI. Save it as `MONGO_URI` in Render in step 3.

Do not put this URI in GitHub. It is already ignored by `.gitignore`.

## 2. Accounts (no external service)

Users register in the app with a Gmail/email address, a unique username and a password. Passwords are stored as bcrypt hashes; sessions are JWTs. A phone number is optional and only used for contact after a trade.

For a demo you can let the API seed five accounts on start: set `SEED=true` and choose `SEED_PASSWORD`, start once, then set `SEED=false` again. Otherwise leave `SEED=false` and register accounts through the app.

## 3. Backend + ML on Render

1. Create an account at <https://render.com> and connect your GitHub account.
2. **New → Blueprint** and select `elisha3790/ZaraiConnect`. Render reads `render.yaml` and creates two services: `zaraiconnect-ml` and `zaraiconnect-api`.
3. Fill the secret values when prompted:
   - `MONGO_URI` — the Atlas URI from step 1.
   - `JWT_SECRET` — Render can generate one.
   - `ML_SERVICE_URL` — the URL shown on the `zaraiconnect-ml` service, e.g. `https://zaraiconnect-ml.onrender.com`.
   - `PUBLIC_URL` — the URL shown on the `zaraiconnect-api` service, e.g. `https://zaraiconnect-api.onrender.com`.
   - `CORS_ORIGIN` — your Vercel frontend URL, e.g. `https://zaraiconnect-xxx.vercel.app`. You can leave it empty until step 4, then set it and redeploy.
   - `GOOGLE_PROJECT_ID` / `DIALOGFLOW_AGENT_ID` — optional, only for spoken Urdu.
4. Choose the **Starter** plan for both services. The free plan has too little memory for TensorFlow.
5. Wait for both services to show **Live**. Check:
   - `https://<ml-service>/health`
   - `https://<api-service>/api/health` (should include `"ml":{"status":"ok"}`)

`render.yaml` sets `NODE_ENV=production`. Login works without any extra key.

## 4. Frontend on Vercel

1. Go to <https://vercel.com/new> and import `elisha3790/ZaraiConnect`.
2. Set **Root Directory** to `mobile`. The included `mobile/vercel.json` supplies the build command and `dist` output.
3. Add an environment variable:
   ```text
   EXPO_PUBLIC_API_URL = https://<api-service>.onrender.com
   ```
   Expo inlines `EXPO_PUBLIC_*` variables at build time, so this must be set **before** building. Changing it requires a redeploy.
4. Deploy. Copy the Vercel URL and set it as `CORS_ORIGIN` on the Render API service (step 3), then redeploy the API.
5. Open the Vercel URL and sign in with an email/username and password.

`EXPO_PUBLIC_API_URL` must be a public HTTPS URL. A Vercel page cannot reach `http://localhost:5000`.

---

## Cost and limits

- MongoDB Atlas M0 and Vercel Hobby are free.
- Render Starter is paid (about USD 7/month per service); the ML image needs more memory than the free instance.
- Uploaded photos are stored on the Render disk mounted at `/app/uploads`. Render disks are not shared or backed up. For real use, move uploads to S3/Cloudflare R2 and store the returned URL in MongoDB.

## Demo accounts

`render.yaml` sets `SEED=false`, so production starts with no users. Register new users through the app, or temporarily enable seeding as described in step 2.

## Local development

`start-dev.bat` runs ML, API and web app locally with no keys. Sign in with any seeded email/username and the demo password (default `zaraiconnect`). Optional keys for weather and voice go in `backend/.env` (see `.env.example`).
