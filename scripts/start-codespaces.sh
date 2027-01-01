#!/usr/bin/env bash
# Start all three BizAgent AI services inside GitHub Codespaces.
# Logs go to /tmp/bizagent-*.log. Press Ctrl+C to stop all three.
set -uo pipefail
cd "$(dirname "$0")/.."

cleanup() {
  echo ""
  echo "Stopping BizAgent AI services..."
  kill "${AI_PID:-}" "${BACKEND_PID:-}" "${FRONTEND_PID:-}" 2>/dev/null || true
}
trap cleanup INT TERM EXIT

echo "Starting AI service on port 8000..."
(cd ai-service && .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000) \
  > /tmp/bizagent-ai-service.log 2>&1 &
AI_PID=$!

echo "Starting backend on port 5000..."
(cd backend && npm run dev) > /tmp/bizagent-backend.log 2>&1 &
BACKEND_PID=$!

echo "Starting frontend on port 5173..."
(cd frontend && npm run dev -- --host 0.0.0.0 --port 5173) \
  > /tmp/bizagent-frontend.log 2>&1 &
FRONTEND_PID=$!

for url in "http://127.0.0.1:8000/health" "http://127.0.0.1:5000/api/docs" "http://127.0.0.1:5173"; do
  for _ in $(seq 1 30); do
    if curl -fsS "$url" > /dev/null 2>&1; then
      echo "Ready: $url"
      break
    fi
    sleep 2
  done
done

echo ""
echo "BizAgent AI is running. Open forwarded port 5173 in the Ports tab"
echo "(or the browser tab Codespaces opened for it), then use the"
echo "one-click demo sign-in. Logs: /tmp/bizagent-*.log"
echo "Press Ctrl+C to stop."
wait
