#!/bin/bash
# ============================================================
# Shree Yantra Astrology — Hostinger VPS one-shot server setup
# Installs: Node.js 20, MongoDB 7, Nginx, Certbot, PM2
# Deploys backend + admin panel, wires everything up.
# NO application code changes — code is deployed as-is.
# Run as: bash /root/deploy/server-setup.sh
# ============================================================
set -e

APP_DIR="/var/www/shreeyantra"
DEPLOY_DIR="/root/deploy"

echo "==> [1/8] System update + base packages"
apt-get update -y
apt-get install -y curl gnupg ca-certificates nginx git ufw lsb-release rsync

echo "==> [2/8] Firewall (SSH + HTTP + HTTPS only)"
ufw allow OpenSSH >/dev/null 2>&1 || true
ufw allow 80/tcp  >/dev/null 2>&1 || true
ufw allow 443/tcp >/dev/null 2>&1 || true
yes | ufw enable >/dev/null 2>&1 || true

echo "==> [3/8] Node.js 22 (Ubuntu repo)"
if ! command -v node >/dev/null 2>&1; then
  apt-get install -y nodejs npm
fi
node -v

echo "==> [4/8] MongoDB 8.0 (noble repo — compatible with Ubuntu 26.04)"
if ! command -v mongod >/dev/null 2>&1; then
  curl -fsSL https://www.mongodb.org/static/pgp/server-8.0.asc | gpg -o /usr/share/keyrings/mongodb-server-8.0.gpg --dearmor
  echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-8.0.gpg ] https://repo.mongodb.org/apt/ubuntu noble/mongodb-org/8.0 multiverse" > /etc/apt/sources.list.d/mongodb-org-8.0.list
  apt-get update -y
  apt-get install -y mongodb-org
fi
systemctl enable --now mongod
systemctl status mongod --no-pager | head -3

echo "==> [5/8] PM2 (process manager)"
npm install -g pm2 --silent

echo "==> [6/8] Deploy application code"
mkdir -p "$APP_DIR"
# fresh copy of code (rsync keeps existing uploads + .env safe)
if [ -d "$DEPLOY_DIR/backend" ]; then
  rsync -a --delete \
    --exclude 'node_modules' \
    --exclude 'uploads' \
    --exclude '.env' \
    "$DEPLOY_DIR/backend/" "$APP_DIR/"
fi
# uploads: extract only on FIRST deploy (existing uploads never overwritten)
if [ -f "$DEPLOY_DIR/uploads.tar" ] && [ ! -d "$APP_DIR/uploads/audio" ]; then
  echo "    extracting uploads (1.1 GB audio — please wait)..."
  mkdir -p "$APP_DIR/uploads"
  tar -xf "$DEPLOY_DIR/uploads.tar" -C "$APP_DIR"
fi
# production env (only if not already present)
if [ ! -f "$APP_DIR/.env" ] && [ -f "$DEPLOY_DIR/env.production" ]; then
  cp "$DEPLOY_DIR/env.production" "$APP_DIR/.env"
fi
cd "$APP_DIR"
npm ci --omit=dev --silent || npm install --omit=dev --silent
echo "    code deployed to $APP_DIR"

echo "==> [7/8] Nginx reverse proxy (API + Admin panel + Socket.io)"
cat > /etc/nginx/sites-available/shreeyantra <<'NGINX'
# Shree Yantra Astrology — backend API + admin panel
server {
    listen 80;
    server_name api.shreeyantraastrology.com;

    client_max_body_size 100M;

    # uploaded media (audio/avatars) served directly by nginx
    location /uploads/ {
        alias /var/www/shreeyantra/uploads/;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # Socket.io (support chat) — websocket upgrade
    location /socket.io/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400;
    }

    # everything else -> Node backend (API + /admin SPA)
    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300;
    }
}
NGINX
ln -sf /etc/nginx/sites-available/shreeyantra /etc/nginx/sites-enabled/shreeyantra
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo "==> [8/8] Start backend with PM2"
cd "$APP_DIR"
pm2 delete shreeyantra-backend >/dev/null 2>&1 || true
NODE_ENV=production pm2 start server.js --name shreeyantra-backend --time
pm2 save
pm2 startup systemd -u root --hp /root >/dev/null 2>&1 || true

echo ""
echo "=============================================="
echo " DONE — backend running (HTTP for now)"
echo " Health:  http://api.shreeyantraastrology.com/api/health"
echo " Admin:   http://api.shreeyantraastrology.com/admin"
echo ""
echo " NEXT (after DNS A record 'api' -> this server IP):"
echo "   apt-get install -y certbot python3-certbot-nginx"
echo "   certbot --nginx -d api.shreeyantraastrology.com"
echo "=============================================="
