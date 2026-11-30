# Cloud deployment guide

This deploys the three parts of ZaraiConnect separately:

| Part | Platform | URL / purpose |
|------|----------|---------------|
| Frontend (Expo web build) | **Vercel** | Public website |
| Backend API | **Render** (Docker) | REST + Socket.IO, talks to MongoDB Atlas |
| ML service | **Render** (Docker) | `/predict/disease`, `/predict/price`, `/health` |
| Database | **MongoDB Atlas** | Persistent data |
| OTP SMS | **Twilio Verify** | Codes are delivered by SMS, never shown in the app |

The GitHub repo is `https://github.com/elisha3790/ZaraiConnect`. The Render blueprint (`render.yaml`) is in the repo root; the Vercel project root is `mobile/`.

---

## 1. MongoDB Atlas

1. Create a free **M0** cluster at <https://www.mongodb.com/atlas>.
2. **Database Access** → add a database user with a strong password and `Read and write to any database`.
3. **Network Access** → allow `0.0.0.0/0` for a demo, or add Render's outbound IPs for production.
4. **Connect** → **Drivers** → copy the `mongodb+srv://...` URI. Save it as `MONGO_URI` in Render in step 3.

Do not put this URI in GitHub. It is already ignored by `.gitignore`.

## 2. Twilio Verify (real SMS OTP)

1. Sign up at <https://www.twilio.com/> and open the console.
2. Enable SMS delivery to Pakistan in **Phone Numbers → Manage → Geo Permissions**. A trial account can only text numbers verified in the console; upgrade the account before giving the link to testers.
3. Go to **Verify → Services** → create a service (for example `ZaraiConnect`) and copy its **Service SID**.
4. Copy **Account SID** and **Auth Token** from the Twilio dashboard home.

These become `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_VERIFY_SERVICE_SID` in Render. With `OTP_PROVIDER=verify`, Twilio generates, stores, expires and checks the code. The backend never returns a code to the browser.

If you do not want to use Verify, set `OTP_PROVIDER=sms` and `TWILIO_FROM` to a Twilio phone number instead. The backend then generates the code itself and sends a normal SMS.

## 3. Backend + ML on Render

1. Create an account at <https://render.com> and connect your GitHub account.
2. **New → Blueprint** and select `elisha3790/ZaraiConnect`. Render reads `render.yaml` and creates two services: `zaraiconnect-ml` and `zaraiconnect-api`.
3. Fill the secret values when prompted:
   - `MONGO_URI` — the Atlas URI from step 1.
   - `JWT_SECRET` — Render can generate one.
   - `ML_SERVICE_URL` — the URL shown on the `zaraiconnect-ml` service, e.g. `https://zaraiconnect-ml.onrender.com`.
   - `PUBLIC_URL` — the URL shown on the `zaraiconnect-api` service, e.g. `https://zaraiconnect-api.onrender.com`.
   - `CORS_ORIGIN` — your Vercel frontend URL, e.g. `https://zaraiconnect-xxx.vercel.app`. You can leave it empty until step 4, then set it and redeploy.
   - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` — from step 2.
4. Choose the **Starter** plan for both services. The free plan has too little memory for TensorFlow.
5. Wait for both services to show **Live**. Check:
   - `https://<ml-service>/health`
   - `https://<api-service>/api/health` (should include `"ml":{"status":"ok"}`)

`render.yaml` sets `NODE_ENV=production`, `OTP_PROVIDER=verify` and `OTP_EXPOSE=false`, so the OTP is never returned in an API response.

## 4. Frontend on Vercel

1. Go to <https://vercel.com/new> and import `elisha3790/ZaraiConnect`.
2. Set **Root Directory** to `mobile`. The included `mobile/vercel.json` supplies the build command and `dist` output.
3. Add an environment variable:
   ```text
   EXPO_PUBLIC_API_URL = https://<api-service>.onrender.com
   ```
   Expo inlines `EXPO_PUBLIC_*` variables at build time, so this must be set **before** building. Changing it requires a redeploy.
4. Deploy. Copy the Vercel URL and set it as `CORS_ORIGIN` on the Render API service (step 3), then redeploy the API.
5. Open the Vercel URL, request a code, and confirm the SMS arrives on the entered Pakistani number.

`EXPO_PUBLIC_API_URL` must be a public HTTPS URL. A Vercel page cannot reach `http://localhost:5000`.

---

## Cost and limits

- MongoDB Atlas M0 and Vercel Hobby are free.
- Render Starter is paid (about USD 7/month per service); the ML image needs more memory than the free instance.
- Twilio Verify is paid per successful verification; trial accounts only text console-verified numbers.
- Uploaded photos are stored on the Render disk mounted at `/app/uploads`. Render disks are not shared or backed up. For real use, move uploads to S3/Cloudflare R2 and store the returned URL in MongoDB.

## Demo accounts

`render.yaml` sets `SEED=false`, so production starts with no users. Register new users through the app. For a seeded demo, temporarily set `SEED=true` on the API service, redeploy, let it start once, then set it back to `false` and redeploy again.

## Local development

`start-dev.bat` still runs everything locally with `OTP_PROVIDER=console`: the code is printed in the backend terminal, not in the webpage. Put real Twilio values in `backend/.env` and set `OTP_PROVIDER=verify` to test real SMS locally.
