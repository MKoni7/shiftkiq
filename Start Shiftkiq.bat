@echo off
setlocal EnableExtensions
title Shiftkiq - local demo
echo.
echo  ==========================================
echo    Shiftkiq - new version (local demo)
echo  ==========================================
echo.

REM If this file sits next to shiftkiq.zip (e.g. in Downloads), unpack it first
set "HERE=%~dp0"
if exist "%HERE%backend\app\main.py" (
  set "ROOT=%HERE%"
  goto :haveroot
)
if not exist "%HERE%shiftkiq\backend\app\main.py" (
  if not exist "%HERE%shiftkiq.zip" (
    echo Could not find shiftkiq.zip next to this file.
    pause
    exit /b 1
  )
  echo Unpacking shiftkiq.zip ...
  powershell -NoProfile -Command "Expand-Archive -LiteralPath '%HERE%shiftkiq.zip' -DestinationPath '%HERE%' -Force"
  if errorlevel 1 (
    echo Unzip failed
    pause
    exit /b 1
  )
)
set "ROOT=%HERE%shiftkiq\"
:haveroot
cd /d "%ROOT%backend"

REM Use "uv" to get a clean, self-contained Python (avoids broken system/Anaconda installs)
set "UVDIR=%LOCALAPPDATA%\shiftkiq-tools\uv"
set "UV=%UVDIR%\uv.exe"
if exist "%UV%" goto :haveuv
where uv >nul 2>nul
if not errorlevel 1 (
  set "UV=uv"
  goto :haveuv
)
echo Downloading uv (Python tool from astral.sh) - first run only ...
if not exist "%UVDIR%" mkdir "%UVDIR%"
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-pc-windows-msvc.zip' -OutFile '%UVDIR%\uv.zip'; Expand-Archive -LiteralPath '%UVDIR%\uv.zip' -DestinationPath '%UVDIR%' -Force"
if not exist "%UV%" (
  echo Could not download uv. Check your internet connection and try again.
  pause
  exit /b 1
)
:haveuv

if not exist ".venv-local\Scripts\python.exe" (
  echo Setting up Python 3.12 - first run only, takes a minute ...
  "%UV%" venv --python 3.12 --python-preference only-managed .venv-local
)
if not exist ".venv-local\Scripts\python.exe" (
  echo Could not set up Python.
  pause
  exit /b 1
)
echo Installing / checking packages ...
"%UV%" pip install --python ".venv-local\Scripts\python.exe" -q -r requirements-local.txt
if errorlevel 1 (
  echo Package install failed.
  pause
  exit /b 1
)

set "DATABASE_URL=sqlite:///./shiftkiq_local_demo.db"
set "SERVE_FRONTEND_DIR=%ROOT%frontend\dist"
set "SECRET_KEY=local-demo-only-7f3c9a1e5b2d4c6f8a0e1b3d5f7a9c2e"
set "ENABLE_DAILY_JOBS=false"

REM Add columns from newer migrations to an older local database (safe to repeat)
".venv-local\Scripts\python.exe" -m scripts.apply_local_migrations
".venv-local\Scripts\python.exe" -m scripts.seed_demo

echo.
echo  Shiftkiq is running at  http://localhost:9050
echo  Admin login:   admin.demo@example.com   /  demo1234
echo  Owner login:   owner.demo@example.com   /  demo1234
echo  Worker login:  sarah.demo@example.com   /  demo1234
echo  Close this window to stop the app.
echo.
REM tools\start-local.ps1 sets SHIFTKIQ_NO_BROWSER and opens Chrome itself
if not defined SHIFTKIQ_NO_BROWSER start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 5; Start-Process 'http://localhost:9050/login'"
".venv-local\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 9050
pause
