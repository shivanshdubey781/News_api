# Ubuntu deployment

The Node gateway is the public API on port `3005`. FastAPI listens on
`127.0.0.1:8011` and only accepts requests from the gateway. Do not expose
`8011` in the cloud firewall. The app uses the gateway URL, not the AI service
URL.

The requested public IP is `72.61.250.120`. This smoke-test setup has no login
or logout: anyone who can reach the server can use the app and API. The public
gateway uses plain HTTP at `http://72.61.250.120:3005`; traffic is unencrypted,
so use it only for smoke testing and avoid sensitive data. The AI service stays
private on `127.0.0.1:8011` and must not be opened in the cloud firewall.

## Upload from Windows PowerShell

Run these commands from the repository root. They exclude local environment
files, virtual environments, dependencies, generated model data, and Git data.

```powershell
tar.exe -czf .\news-generator-deploy.tar.gz `
  --exclude=.git `
  --exclude=ai-service/.env --exclude=server/.env --exclude=mobile/.env `
  --exclude=ai-service/.venv --exclude=ai-service/chroma_data --exclude=ai-service/training_artifacts `
  --exclude=server/node_modules --exclude=client/node_modules --exclude=mobile/node_modules `
  --exclude=client/dist --exclude=mobile/.expo `
  ai-service server client mobile deploy DEPLOY_UBUNTU.md

scp .\news-generator-deploy.tar.gz root@72.61.250.120:/tmp/news-generator-deploy.tar.gz
ssh root@72.61.250.120 "mkdir -p /opt/news-generator && tar -xzf /tmp/news-generator-deploy.tar.gz -C /opt/news-generator"
```

## Install and configure on Ubuntu

```bash
apt update
apt install -y python3-venv python3-pip nginx
```

Install a supported Node.js LTS release if it is not already installed. Then:

```bash
cd /opt/news-generator/ai-service
cp .env.example .env
nano .env
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

cd /opt/news-generator/server
cp .env.example .env
nano .env
npm ci

cd /opt/news-generator/client
npm ci
npm run build
```

Create a dedicated service account and set ownership after installing:

```bash
id newsapp >/dev/null 2>&1 || useradd --system --home /opt/news-generator --shell /usr/sbin/nologin newsapp
chmod 600 /opt/news-generator/server/.env /opt/news-generator/ai-service/.env
chown -R newsapp:newsapp /opt/news-generator
```

Set the Node environment to production, mocks off, and port `3005` in
`server/.env`. Set `AI_SERVICE_URL=http://127.0.0.1:8011`. In
`ai-service/.env`, set `NODE_ENV=production`, `AI_SERVICE_HOST=127.0.0.1`, and
`AI_SERVICE_PORT=8011`. Use the **same** random `INTERNAL_SERVICE_TOKEN` in
both files. Generate separate secrets with:

```bash
openssl rand -hex 32  # INTERNAL_SERVICE_TOKEN; copy the same value to both files
```

In `server/.env`, set `CORS_ORIGINS=http://72.61.250.120:3005,http://localhost:5173,http://localhost:3005`. Keep `USE_MOCKS=false`, `PORT=3005`, and `AI_SERVICE_URL=http://127.0.0.1:8011`. In `ai-service/.env`, keep `AI_SERVICE_HOST=127.0.0.1` and `AI_SERVICE_PORT=8011`. Keep both `.env` files readable only by the service account (`chmod 600`). Do not copy local `.env` files to the server.

Run the services for a smoke check from separate SSH sessions:

```bash
cd /opt/news-generator/ai-service
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8011
```

```bash
cd /opt/news-generator/server
npm start
```

Then check from the server:

```bash
curl http://127.0.0.1:8011/health
curl http://127.0.0.1:3005/api/health
```

Install and start the included systemd services:

```bash
cp /opt/news-generator/deploy/systemd/news-ai.service /etc/systemd/system/news-ai.service
cp /opt/news-generator/deploy/systemd/news-api.service /etc/systemd/system/news-api.service
systemctl daemon-reload
systemctl enable --now news-ai.service news-api.service
systemctl status news-ai.service news-api.service --no-pager
```

View logs if either service fails to start:

```bash
journalctl -u news-ai.service -n 100 --no-pager
journalctl -u news-api.service -n 100 --no-pager
```

The project root contains `client/dist` after the build; the production Node
gateway serves that SPA and its `/api/*` routes. Allow TCP port `3005` in the
Ubuntu/cloud firewall and leave `8011` closed. Build the mobile app with
`EXPO_PUBLIC_USE_MOCKS=false` and
`EXPO_PUBLIC_API_BASE_URL=http://72.61.250.120:3005/api`.
