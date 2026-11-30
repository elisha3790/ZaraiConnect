@echo off
rem Starts the ML service, the backend API and the Expo web app locally. No tunnel, no Vercel.
cd /d "%~dp0"

start "ZaraiConnect ML service (port 8000)" cmd /k "cd ml-service && .venv\Scripts\python -m uvicorn app:app --host 0.0.0.0 --port 8000"
start "ZaraiConnect API (port 5000)" cmd /k "cd backend && npm run dev"
start "ZaraiConnect web app (port 8081)" cmd /k "cd mobile && npx expo start --web --localhost --port 8081"

echo Starting services...
echo Web app: http://localhost:8081
echo API:     http://localhost:5000/api/health
echo Keep all three windows open while using the app.
timeout /t 15 /nobreak >nul
start "" http://localhost:8081
