#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
BACKEND_PORT="${BACKEND_PORT:-9050}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"

cleanup() {
  echo ""
  echo "Stopping servers..."
  kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null
  wait "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null
  echo "Done."
}
trap cleanup EXIT INT TERM

# Backend
if [ ! -d "$BACKEND/.venv" ]; then
  echo "[backend] Creating virtual environment..."
  python3 -m venv "$BACKEND/.venv"
  "$BACKEND/.venv/bin/pip" install -r "$BACKEND/requirements.txt" -q
fi

echo "[backend] Starting on http://localhost:$BACKEND_PORT ..."
cd "$BACKEND"
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port "$BACKEND_PORT" --reload &
BACKEND_PID=$!

# Frontend
echo "[frontend] Installing dependencies (if needed)..."
cd "$FRONTEND"
[ ! -d node_modules ] && npm install -q

echo "[frontend] Starting on http://localhost:$FRONTEND_PORT ..."
VITE_API_PORT="$BACKEND_PORT" npm run dev -- --port "$FRONTEND_PORT" &
FRONTEND_PID=$!

echo ""
echo "Shiftkiq is running:"
echo "  Frontend → http://localhost:$FRONTEND_PORT"
echo "  Backend  → http://localhost:$BACKEND_PORT"
echo "  API docs → http://localhost:$BACKEND_PORT/docs"
echo ""
echo "Press Ctrl+C to stop."

wait
