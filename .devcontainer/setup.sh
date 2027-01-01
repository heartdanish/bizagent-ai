#!/usr/bin/env bash
# One-time Codespaces setup for BizAgent AI.
# Creates local .env files (never committed), generates a JWT secret inside
# this Codespace only, and installs frontend/backend/AI-service dependencies.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -n "${CODESPACE_NAME:-}" ]; then
  DOMAIN="${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
  FRONTEND_ORIGIN="https://${CODESPACE_NAME}-5173.${DOMAIN}"
else
  FRONTEND_ORIGIN="http://localhost:5173"
fi

# Relative API path: the Vite dev server proxies /api to the backend on
# localhost:5000 (see frontend/vite.config.ts), so the browser only talks to
# the forwarded frontend port and never hits Codespaces private-port auth
# on the separately forwarded backend port.
API_URL="/api/v1"

if [ ! -f backend/.env ]; then
  JWT_SECRET_VALUE="$(openssl rand -hex 32)"
  cat > backend/.env <<EOF
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://mongo:27017/bizagent-ai
JWT_SECRET=${JWT_SECRET_VALUE}
JWT_EXPIRES_IN=7d
AI_SERVICE_URL=http://127.0.0.1:8000
AI_SERVICE_TIMEOUT_MS=30000
CORS_ORIGIN=${FRONTEND_ORIGIN}
EOF
  echo "Created backend/.env (local MongoDB, generated JWT secret)."
fi

if [ ! -f frontend/.env ]; then
  printf 'VITE_API_URL=%s\n' "$API_URL" > frontend/.env
  echo "Created frontend/.env with relative API path (Vite proxies /api to the backend)."
fi

echo "Installing backend dependencies..."
(cd backend && npm ci)
echo "Installing frontend dependencies..."
(cd frontend && npm ci)
echo "Installing AI service dependencies..."
python3 -m venv ai-service/.venv
ai-service/.venv/bin/pip install --upgrade pip
ai-service/.venv/bin/pip install -r ai-service/requirements.txt

echo ""
echo "Setup complete. Start everything with:"
echo "  bash scripts/start-codespaces.sh"
echo "Then open the forwarded port 5173 (BizAgent frontend)."
