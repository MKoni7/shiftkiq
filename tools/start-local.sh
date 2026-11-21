#!/usr/bin/env bash
# macOS/Linux equivalent of "Start Shiftkiq.bat" + tools/start-local.ps1.
# Builds the web app if its sources changed, stops whatever listens on port 9050, sets up
# backend/.venv-local with uv (Python 3.12), applies local migrations, seeds demo accounts,
# and serves the app at http://localhost:9050.
#
#   tools/start-local.sh [--rebuild]        (set SHIFTKIQ_NO_BROWSER=1 to skip opening the browser)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT=9050

if ! command -v uv >/dev/null 2>&1; then
  echo "uv is not installed. Install it with: brew install uv"; exit 1
fi

# 1. Rebuild the web app when anything it is built from is newer than the last build.
cd "$ROOT/frontend"
need_build=0
if [ "${1:-}" = "--rebuild" ] || [ ! -f dist/index.html ]; then
  need_build=1
elif [ -n "$(find src index.html tailwind.config.js package.json ../design-system/tailwind.preset.js -newer dist/index.html 2>/dev/null | head -1)" ]; then
  need_build=1
fi
if [ "$need_build" = 1 ]; then
  echo "Building the web app..."
  [ -d node_modules ] || npm install --no-audit --no-fund
  npm run build
else
  echo "Web app build is up to date."
fi

# 2. Stop whatever already listens on the port.
pids="$(lsof -ti "tcp:$PORT" -sTCP:LISTEN 2>/dev/null || true)"
if [ -n "$pids" ]; then echo "Stopping old server on port $PORT"; kill $pids; sleep 1; fi

# 3. Backend venv and packages.
cd "$ROOT/backend"
if [ ! -x .venv-local/bin/python ]; then
  echo "Setting up Python 3.12 (first run only)..."
  uv venv --python 3.12 --python-preference only-managed .venv-local
fi
uv pip install --python .venv-local/bin/python -q -r requirements-local.txt

export DATABASE_URL="sqlite:///./shiftkiq_local_demo.db"
export SERVE_FRONTEND_DIR="$ROOT/frontend/dist"
export SECRET_KEY="local-demo-only-7f3c9a1e5b2d4c6f8a0e1b3d5f7a9c2e"
export ENABLE_DAILY_JOBS=false

.venv-local/bin/python -m scripts.apply_local_migrations
.venv-local/bin/python -m scripts.seed_demo

echo
echo " Shiftkiq is running at http://localhost:$PORT  (demo logins: backend/scripts/seed_demo.py)"
echo " Press Ctrl+C to stop."
if [ -z "${SHIFTKIQ_NO_BROWSER:-}" ]; then
  opener="$(command -v open || command -v xdg-open || true)"
  if [ -n "$opener" ]; then (sleep 5; "$opener" "http://localhost:$PORT/login") >/dev/null 2>&1 & fi
fi
exec .venv-local/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port "$PORT"
