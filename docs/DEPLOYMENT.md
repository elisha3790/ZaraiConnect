# Deploy Zarai Connect (free): Vercel + Render + Hugging Face + MongoDB Atlas

| Part | Where | Why there |
|---|---|---|
| Web app (the Expo app built for the browser) | **Vercel** | Free static hosting, automatic HTTPS, redeploys on every `git push` |
| Backend API (Express + Socket.IO live bids) | **Render** free web service | Keeps a long-running server, which live bidding needs (Vercel functions cannot hold WebSockets) |
| ML service (disease CNN + price model) | **Hugging Face Space** (free CPU, Docker) | TensorFlow needs more memory than Render free gives |
| Database | **MongoDB Atlas M0** | Free 512 MB; also stores a backup of every uploaded photo |
| Verification emails | **Brevo** (or Gmail when running locally) | Render free blocks SMTP ports, Brevo sends over HTTPS |

Do the steps in this order. Every URL you copy in one step is needed by the next.

---

## 1. MongoDB Atlas (database)

1. <https://cloud.mongodb.com> → create a free **M0** cluster.
2. **Database Access** → add a user with a password (letters and numbers only is easiest).
3. **Network Access** → *Add IP address* → `0.0.0.0/0` (Render has no fixed IP).
4. **Connect → Drivers** → copy the URI and put the database name before the `?`:
   `mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/zaraiconnect?retryWrites=true&w=majority`

This is your `MONGO_URI`.

## 2. Email for the 6-digit codes

### Option A – Brevo (needed for Render free)
1. Sign up at <https://www.brevo.com> (free plan, 300 emails/day).
2. **Senders, domains & dedicated IPs → Senders → Add a sender**: your Gmail address. Open the confirmation email Brevo sends to that Gmail and confirm.
3. **SMTP & API → API keys → Generate a new API key**. Copy it: this is `BREVO_API_KEY`.
4. `EMAIL_FROM` = `Zarai Connect <the-gmail-you-verified@gmail.com>`

### Option B – Gmail directly (local laptop, or a paid host)
1. Turn on 2-Step Verification on the Gmail account: <https://myaccount.google.com/security>.
2. Create an App Password: <https://myaccount.google.com/apppasswords> (name it "Zarai Connect"). Google shows 16 letters.
3. In `backend/.env`:
   ```env
   SMTP_USER=yourname@gmail.com
   SMTP_PASS=abcd efgh ijkl mnop
   EMAIL_FROM=Zarai Connect <yourname@gmail.com>
   OTP_EXPOSE=false
   ```
4. Restart the backend. The log should say `[mail] Email provider: smtp`. If it says `login failed`, the app password is wrong.

The codes arrive in the Gmail app on the phone with the code in the subject line, so it shows in the notification.

## 2b. Continue with Google (optional)

1. <https://console.cloud.google.com> → create a project (e.g. `zaraiconnect`).
2. **APIs & Services → OAuth consent screen** (Google Auth Platform → Branding/Audience): app name *Zarai Connect*, your Gmail as support email, audience **External**. While the app is in *Testing*, add the Gmail accounts that may sign in under **Test users** (or click **Publish app**; basic email/profile sign-in needs no Google review).
3. **APIs & Services → Credentials → Create credentials → OAuth client ID** → type **Web application**.
4. **Authorized redirect URIs** — add both:
   - `http://localhost:5000/api/auth/google/callback` (your laptop)
   - `https://zaraiconnect-api.onrender.com/api/auth/google/callback` (your Render URL from step 4)
5. Copy the **Client ID** and **Client secret** into `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (in `backend/.env` locally, and in Render's environment).
6. On Render also set `PUBLIC_URL` to the API's https address, and make sure `CORS_ORIGIN` contains your Vercel URL: Google sign-in only returns to addresses listed there (plus the phone app).

The button appears automatically once both values are set. On a phone, Google sign-in needs the deployed https API (Google does not accept a `192.168.x.x` callback); on the laptop's browser it works with `localhost`. Users who sign up with Google can later set a password with **Forgot password?**, and an existing account with the same Gmail is linked automatically.

## 3. ML service on Hugging Face

1. <https://huggingface.co/new-space> → name `zaraiconnect-ml`, SDK **Docker**, visibility Public.
2. On the laptop:
   ```powershell
   cd "D:\Study\FYP 2"
   .\scripts\prepare-ml-space.ps1 -OutputDirectory "D:\zarai-ml-space"
   ```
3. Upload everything inside `D:\zarai-ml-space` to the Space (**Files → Add file → Upload files**).
4. When the build finishes, open `https://USERNAME-zaraiconnect-ml.hf.space/health`. It must show `"status":"ok"`.

This is your `ML_SERVICE_URL`.

## 4. Backend API on Render

1. Push the code to GitHub (`git push origin main`).
2. <https://dashboard.render.com> → **New → Web Service** → pick the `ZaraiConnect` repository.
3. Settings: Root Directory `backend`, Runtime **Docker**, Instance type **Free**, Region **Singapore**, Health Check Path `/api/health`.
4. Environment variables:

   | Key | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `MONGO_URI` | from step 1 |
   | `JWT_SECRET` | run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and paste |
   | `ML_SERVICE_URL` | from step 3 |
   | `BREVO_API_KEY` | from step 2 |
   | `EMAIL_FROM` | `Zarai Connect <you@gmail.com>` |
   | `CORS_ORIGIN` | leave empty for now, fill in after step 5 |
   | `PUBLIC_URL` | your Render URL, e.g. `https://zaraiconnect-api.onrender.com` |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | from step 2b (optional) |
   | `SEED` | `true` for the first deploy only (creates the 5 demo accounts), then `false` |

5. **Create Web Service**. When it is Live, open `https://zaraiconnect-api.onrender.com/api/health`. You should see `"status":"ok"`, `"ml":{"status":"ok"…}` and `"email":{"provider":"brevo"…}`.

This is your API URL (yours may have a different name).

> Render free sleeps after 15 minutes without traffic; the first request then takes about a minute. Open the API URL a minute before a demo. Uploaded photos are also saved in MongoDB, so they survive the restarts.

## 5. Web app on Vercel

1. <https://vercel.com/new> → **Import** the `ZaraiConnect` GitHub repository.
2. **Root Directory**: `mobile` (click *Edit*). Framework preset: **Other**. Build and output settings come from `mobile/vercel.json`, so leave them alone.
3. **Environment Variables**: `EXPO_PUBLIC_API_URL` = your Render URL from step 4, e.g. `https://zaraiconnect-api.onrender.com` (no `/api` at the end).
4. **Deploy**. The build stops with a clear message if `EXPO_PUBLIC_API_URL` is missing or not `https`, so a broken site can't go live by accident.
5. Copy the site URL, e.g. `https://zaraiconnect.vercel.app`.
6. Back in Render → your API → **Environment** → set `CORS_ORIGIN` to that URL (several URLs: separate with commas) → **Save, rebuild and deploy**.

## 6. Check everything

1. Open the Vercel URL on your phone.
2. **Create account** with your real Gmail → a 6-digit code arrives in Gmail → enter it → you are signed in.
3. Sign out → **Forgot password?** → code arrives → set a new password.
4. Post a listing with a photo as a farmer; bid on it as a buyer from another browser; the bid appears live.
5. Run a disease scan with a leaf photo.

## Phone app (optional)

The same app runs in **Expo Go** with the live API:
```powershell
cd "D:\Study\FYP 2\mobile"
$env:EXPO_PUBLIC_API_URL = "https://zaraiconnect-api.onrender.com"
npx expo start --tunnel
```
For an installable Android APK: `npx eas-cli@latest build -p android --profile preview` (needs a free Expo account; set the same `EXPO_PUBLIC_API_URL` in `eas.json` or the EAS environment).

## Updating later

`git push origin main` redeploys Vercel automatically. Render redeploys automatically too, if auto-deploy is on. For a new disease model, rerun step 3 and upload the files again.
