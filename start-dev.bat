@echo off
rem Starts the ML service, the backend API and the Expo dev server in three windows.
cd /d "%~dp0"

start "ZaraiConnect ML service (port 8000)" cmd /k "cd ml-service && .venv\Scripts\python -m uvicorn app:app --host 0.0.0.0 --port 8000"
start "ZaraiConnect API (port 5000)" cmd /k "cd backend && npm run dev"
start "ZaraiConnect mobile (Expo)" cmd /k "cd mobile && npx expo start"

echo Three windows are starting. Scan the QR code in the Expo window with the Expo Go app.
