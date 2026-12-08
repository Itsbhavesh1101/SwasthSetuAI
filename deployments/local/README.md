# Local container foundation

This environment contains only PostgreSQL and the backend container. P3-A enables backend database
connectivity using the committed synthetic local credentials; migrations remain an explicit command.

## Prerequisites

- Docker Desktop or Docker Engine with Compose support.
- Ports 5432 and 8000 available, or alternate loopback ports configured in the local `.env`.

## Configure local values

From the repository root in PowerShell:

```powershell
Copy-Item deployments/local/.env.example deployments/local/.env
```

The committed password is explicitly synthetic and local-only. Change the ignored `.env` value if
the environment is shared with other local users.

## Start and verify PostgreSQL

```powershell
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml config
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml up -d postgres
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml ps
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml exec -T postgres pg_isready -U swasthyasetu_dev -d swasthyasetu
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml exec -T postgres psql -U swasthyasetu_dev -d swasthyasetu -c "SELECT 1;"
```

PostgreSQL uses the official pinned `postgres:16.12-bookworm` image and a named Docker volume. It is
bound to loopback rather than exposed publicly.

## Start the backend container

```powershell
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml build backend
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml run --rm backend alembic -c /app/alembic.ini upgrade head
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml up -d backend
Invoke-RestMethod http://127.0.0.1:8000/health/live
Invoke-RestMethod http://127.0.0.1:8000/health/ready
```

The ready response must contain `required.database = "ok"`. API startup never runs migrations, so
deployments must execute the Alembic command once before starting or updating application replicas.

The backend image runs as non-root user `10001:10001` and exposes port 8000 locally.
It uses the official immutable
`python:3.12.15-alpine3.23@sha256:3d0ca66b723a0ff2a7a6e424cc2d01443e1b7c75ffcc110145f75d0f4daf6d63`
base without mutating its operating-system package set during the build.

## Run the patient product

The repository-level launcher is the recommended college-demo path:

```powershell
py scripts/demo.py start
```

It starts this PostgreSQL/backend stack, explicitly applies migrations, and launches only the patient
application at <http://127.0.0.1:3100>. `py scripts/demo.py status` checks `/health/ready`, not merely
the backend port. `py scripts/demo.py stop` preserves both named volumes.

Patient document storage is enabled for the local backend and uses the dedicated
`swasthyasetu-local-patient-documents` volume. Gemini guidance remains disabled unless the ignored
`.env` sets `GEMINI_ENABLED=true`, `GEMINI_API_KEY`, and `GEMINI_MODEL`. Never commit a real key.

## Run the full stack + shareable public link with Docker

`infra/docker/patient-web.Dockerfile` and `deployments/local/compose.share.yaml` extend `compose.yaml` to containerize `patient-web` (on port `3100`) and optionally expose it via Cloudflare Quick Tunnel (`--profile tunnel`):

```powershell
# 1. Start PostgreSQL, FastAPI backend, patient-web container, and Cloudflare tunnel
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml -f deployments/local/compose.share.yaml --profile tunnel up -d --build

# 2. Read the assigned https://*.trycloudflare.com URL from tunnel logs
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml -f deployments/local/compose.share.yaml logs cloudflared

# 3. Set SWASTHYASETU_PUBLIC_ORIGIN to that exact https://...trycloudflare.com URL in deployments/local/.env (or env) and recreate patient-web so CSRF origin verification accepts the public HTTPS host:
$env:SWASTHYASETU_PUBLIC_ORIGIN = "https://your-assigned-subdomain.trycloudflare.com"
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml -f deployments/local/compose.share.yaml up -d patient-web
```

## Stop or reset

Stop containers while preserving the PostgreSQL volume:

```powershell
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml down
```

Intentionally delete this environment's synthetic database volume and all local data:

```powershell
docker compose --env-file deployments/local/.env -f deployments/local/compose.yaml down -v
```

The volume command targets only `swasthyasetu-local-postgres-data`. Do not use broad Docker prune
commands.
