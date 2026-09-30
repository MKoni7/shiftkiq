#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
BACKEND_PORT="${BACKEND_PORT:-9050}"
DOMAIN="shiftkiq.com"
STATIC_DIR="/var/www/shiftkiq"
NGINX_CONF="/etc/nginx/sites-available/shiftkiq"

echo "=== Shiftkiq Production Deploy ==="

# --- Backend ---
echo ""
echo "[backend] Setting up virtualenv..."
if [ ! -d "$BACKEND/.venv" ]; then
  python3 -m venv "$BACKEND/.venv"
fi
"$BACKEND/.venv/bin/pip" install -q -r "$BACKEND/requirements.txt"

echo "[backend] (Re)starting via PM2..."
pm2 delete shiftkiq-api 2>/dev/null || true
pm2 start "$BACKEND/.venv/bin/uvicorn" \
  --name shiftkiq-api \
  --interpreter "$BACKEND/.venv/bin/python" \
  --cwd "$BACKEND" \
  -- app.main:app --host 127.0.0.1 --port "$BACKEND_PORT"
pm2 save

# --- Frontend ---
echo ""
echo "[frontend] Installing dependencies..."
cd "$FRONTEND"
npm install --silent

echo "[frontend] Building production bundle..."
npx vite build

echo "[frontend] Deploying to $STATIC_DIR..."
sudo mkdir -p "$STATIC_DIR"
sudo rm -rf "$STATIC_DIR"/*
sudo cp -r "$FRONTEND/dist/"* "$STATIC_DIR/"

# --- SSL Certificate ---
echo ""
echo "[certbot] Obtaining/renewing SSL certificate for $DOMAIN..."
if ! sudo certbot certificates 2>/dev/null | grep -q "$DOMAIN"; then
  sudo certbot certonly --nginx -d "$DOMAIN" -d "www.$DOMAIN" --non-interactive --agree-tos -m admin@shiftkiq.com
else
  sudo certbot renew --cert-name "$DOMAIN" --quiet
fi

# --- Nginx ---
echo ""
echo "[nginx] Updating config..."
sudo tee "$NGINX_CONF" > /dev/null <<NGINX
server {
    server_name $DOMAIN www.$DOMAIN;

    root $STATIC_DIR;
    index index.html;

    # Frontend — serve static files, fallback to index.html for SPA routing
    location / {
        try_files \$uri \$uri/ /index.html;
    }

    # Cache static assets
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Backend API
    location /api/ {
        proxy_pass http://127.0.0.1:$BACKEND_PORT/api/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # API docs
    location /docs {
        proxy_pass http://127.0.0.1:$BACKEND_PORT/docs;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location /openapi.json {
        proxy_pass http://127.0.0.1:$BACKEND_PORT/openapi.json;
        proxy_set_header Host \$host;
    }

    location /redoc {
        proxy_pass http://127.0.0.1:$BACKEND_PORT/redoc;
        proxy_set_header Host \$host;
    }

    listen [::]:443 ssl ipv6only=on; # managed by Certbot
    listen 443 ssl; # managed by Certbot
    ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem; # managed by Certbot
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem; # managed by Certbot
    include /etc/letsencrypt/options-ssl-nginx.conf; # managed by Certbot
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem; # managed by Certbot
}

server {
    if (\$host = $DOMAIN) {
        return 301 https://\$host\$request_uri;
    } # managed by Certbot
    if (\$host = www.$DOMAIN) {
        return 301 https://$DOMAIN\$request_uri;
    } # www redirect

    listen 80;
    listen [::]:80;
    server_name $DOMAIN www.$DOMAIN;
    return 404; # managed by Certbot
}
NGINX

# Symlink to sites-enabled if not already linked
if [ ! -L "/etc/nginx/sites-enabled/shiftkiq" ]; then
  sudo ln -sf "$NGINX_CONF" /etc/nginx/sites-enabled/shiftkiq
fi

# Remove legacy worksync site if still present
sudo rm -f /etc/nginx/sites-enabled/worksync

echo "[nginx] Testing config..."
sudo nginx -t

echo "[nginx] Reloading..."
sudo systemctl reload nginx

echo ""
echo "=== Deploy complete ==="
echo "  Site:     https://shiftkiq.com"
echo "  API:      https://shiftkiq.com/api/"
echo "  API docs: https://shiftkiq.com/docs"
echo "  PM2:      pm2 status / pm2 logs shiftkiq-api"
