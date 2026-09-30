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

REM Anaconda's Python needs its DLL folders on PATH for SSL (what "conda activate" does)
set "CONDA=%USERPROFILE%\anaconda3"
if exist "%CONDA%\python.exe" set "PATH=%CONDA%;%CONDA%\Library\mingw-w64\bin;%CONDA%\Library\usr\bin;%CONDA%\Library\bin;%CONDA%\Scripts;%PATH%"

REM Find Python: Anaconda first, then the py launcher, then python on PATH
set "PYEXE="
set "PYARG="
if exist "%CONDA%\python.exe" set "PYEXE=%CONDA%\python.exe"
if defined PYEXE goto :havepy
where py >nul 2>nul
if not errorlevel 1 (
  set "PYEXE=py"
  set "PYARG=-3"
  goto :havepy
)
where python >nul 2>nul
if not errorlevel 1 (
  set "PYEXE=python"
  goto :havepy
)
echo Python was not found. Install it from https://www.python.org/downloads/ and run this again.
pause
exit /b 1
:havepy

if not exist ".venv\Scripts\python.exe" (
  echo Creating a Python environment - first run only, takes a minute ...
  "%PYEXE%" %PYARG% -m venv .venv
)
if not exist ".venv\Scripts\python.exe" (
  echo Could not create the Python environment.
  pause
  exit /b 1
)
echo Installing / checking packages ...
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r requirements-local.txt
if errorlevel 1 (
  echo Package install failed.
  pause
  exit /b 1
)

set "DATABASE_URL=sqlite:///./shiftkiq_local_demo.db"
set "SERVE_FRONTEND_DIR=%ROOT%frontend\dist"
set "SECRET_KEY=local-demo-only-7f3c9a1e5b2d4c6f8a0e1b3d5f7a9c2e"
set "ENABLE_DAILY_JOBS=false"

".venv\Scripts\python.exe" -m scripts.seed_demo

echo.
echo  Shiftkiq is running at  http://localhost:9050
echo  Owner login:   owner.demo@example.com   /  demo1234
echo  Worker login:  sarah.demo@example.com   /  demo1234
echo  Close this window to stop the app.
echo.
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 5; Start-Process 'http://localhost:9050/login'"
".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 9050
pause
