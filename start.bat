@echo off
rem ============================================================
rem  ArogyaMitra - start everything with one double-click
rem    1. installs packages / builds the website if needed
rem    2. starts the API + website server  (http://localhost:4000)
rem    3. opens the website in your browser
rem    4. starts the Expo server for the Android app (QR code)
rem
rem  Options:  start.bat nomobile   - skip the Expo / Android part
rem ============================================================
setlocal
cd /d "%~dp0"
title ArogyaMitra launcher

where node >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js is not installed. Get it from https://nodejs.org - version 22.13 or newer.
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do echo [OK] Node.js %%v

rem ---- 1. first-time setup -------------------------------------------------
set NEED_SETUP=
if not exist "server\node_modules" set NEED_SETUP=1
if not exist "web\node_modules" set NEED_SETUP=1
if defined NEED_SETUP (
  echo [..] Installing packages - first run only, this takes a few minutes...
  call npm run setup
  if errorlevel 1 goto :fail
)
if exist "mobile\package.json" if not exist "mobile\node_modules" (
  echo [..] Installing Expo app packages...
  call npm run setup:mobile
  if errorlevel 1 goto :fail
)

if not exist "web\dist\index.html" (
  echo [..] Building the website...
  call npm run build:web
  if errorlevel 1 goto :fail
)

rem ---- 2. API + website server ---------------------------------------------
call :health 1
if not errorlevel 1 (
  echo [OK] Server is already running on port 4000.
) else (
  echo [..] Starting API + website server in a new window...
  start "ArogyaMitra - API server (port 4000)" cmd /k "npm run server"
  call :health 40
  if errorlevel 1 (
    echo [X] Server did not start. Look at the "ArogyaMitra - API server" window for the error.
    goto :fail
  )
  echo [OK] Server is running.
)

rem ---- 3. website -----------------------------------------------------------
echo [OK] Opening http://localhost:4000
start "" "http://localhost:4000"

rem ---- 4. Android app (Expo) ------------------------------------------------
if /i "%~1"=="nomobile" goto :done
if not exist "mobile\package.json" goto :done
echo [..] Starting Expo for the Android app in a new window...
start "ArogyaMitra - Android app (Expo)" cmd /k "npm run mobile"

:done
echo.
echo ============================================================
echo  Website : http://localhost:4000
echo  Phone   : install ArogyaMitra.apk. If the app cannot connect,
echo            enter the "Network" address shown in the server
echo            window under Profile - Server address.
echo  Demo    : patient 9000000002 / patient123
echo            admin   9000000001 / admin123
echo  Stop    : close the server and Expo windows.
echo ============================================================
echo.
pause
exit /b 0

:fail
echo.
echo [X] Something went wrong - see the messages above.
pause
exit /b 1

rem ---- helper: wait for /api/health; %1 = number of tries (~1 s each) ------
:health
powershell -NoProfile -Command "for($i=0;$i -lt %1;$i++){ try { Invoke-WebRequest -UseBasicParsing http://localhost:4000/api/health -TimeoutSec 2 | Out-Null; exit 0 } catch { Start-Sleep -Milliseconds 800 } }; exit 1"
exit /b %errorlevel%
