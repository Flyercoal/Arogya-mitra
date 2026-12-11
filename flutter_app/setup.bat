@echo off
rem ============================================================
rem  ArogyaMitra Flutter app - one-time setup + checks
rem    1. checks Flutter is installed
rem    2. creates the Android project files and allows local HTTP
rem    3. downloads packages, analyzes the code and runs the tests
rem  Then: start the server (..\start.bat nomobile), plug in the
rem  phone with USB debugging on, and run:  flutter run
rem ============================================================
setlocal
cd /d "%~dp0"

where flutter >nul 2>nul
if errorlevel 1 (
  echo [X] Flutter is not installed or not on PATH.
  echo     Install it from https://docs.flutter.dev/get-started/install/windows/mobile
  echo     then open a new terminal and run setup.bat again.
  pause
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -File tool\setup_android.ps1
if errorlevel 1 goto :fail

call flutter pub get
if errorlevel 1 goto :fail
call flutter analyze --no-fatal-infos
if errorlevel 1 goto :fail
call flutter test
if errorlevel 1 goto :fail

echo.
echo [OK] Flutter app is ready.
echo      Phone: turn on USB debugging, connect it, then run:  flutter run
echo      APK:   flutter build apk --release   (file: build\app\outputs\flutter-apk\app-release.apk)
pause
exit /b 0

:fail
echo.
echo [X] Setup stopped - see the messages above.
pause
exit /b 1
