# PixFlow

A production-quality multi-tenant web photo editor. Upload images, edit them non-destructively, save versioned snapshots, and export processed results via a background worker.

---

## Features

### Image Editing
- **Non-destructive** — the original image is never modified; all edits are stored as a JSON configuration
- **Crop** — select a region with an interactive drag overlay
- **Resize** — set explicit output dimensions in pixels
- **Rotate** — 0 / 90 / 180 / 270°
- **Brightness** — 0× to 2× (1 = original)
- **Contrast** — 0× to 2× with midpoint-preserving linear transform
- **Saturation** — 0× to 3×
- **Grayscale** — toggle
- **Live preview** — all adjustments reflected instantly in the canvas via CSS filters

### Versioning & History
- **Save version** — snapshot the current config with an optional label
- **Version history** — view all past versions with timestamp and author
- **Restore** — restoring creates a new version from the old config (history is never deleted)
- **Undo / Redo** — client-side history stack for the current editing session; only one DB record created per Save

### Export
- **Async processing** — export queued to a BullMQ worker; Sharp applies the full config to the original image
- **Status polling** — frontend polls every 2 s (QUEUED → PROCESSING → COMPLETED / FAILED)
- **Direct download** — presigned S3 URL served on completion

### Upload
- Direct browser → MinIO upload via presigned PUT URL (API never handles binary data)
- Accepts JPEG, PNG, WebP · max 10 MB
- MIME-type validation on the server; upload confirmed via a separate API call
- Thumbnail generated automatically in the background after upload

### Auth & Multi-tenancy
- Register / Login / Logout with argon2-hashed passwords and JWT
- Each user gets their own Organization on registration
- Every resource (project, version, export) is scoped to an `organizationId` extracted from the JWT — never trusted from the client
- Cross-tenant access returns 403

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Zustand |
| Backend | NestJS 10, TypeScript, Prisma, JWT, class-validator |
| Database | PostgreSQL 16 |
| Queue | BullMQ + Redis |
| Image processing | Sharp |
| Object storage | MinIO (S3-compatible; swap endpoint for AWS S3 in prod) |
| Infrastructure | Docker Compose |

---

## Project Structure

```
pix-flow/
├── apps/
│   ├── api/                   # NestJS monolith — API server + background worker
│   │   ├── src/
│   │   │   ├── main.ts            # HTTP server entry point
│   │   │   ├── worker.ts          # Worker process entry point
│   │   │   ├── auth/              # Register, login, JWT strategy
│   │   │   ├── projects/          # CRUD, presigned upload URLs
│   │   │   ├── versions/          # Version create, list, restore
│   │   │   ├── exports/           # Export job create, poll, download URL
│   │   │   ├── storage/           # S3/MinIO abstraction
│   │   │   ├── image-processing/  # Sharp service + BullMQ processors
│   │   │   └── prisma/            # Shared Prisma module
│   │   └── prisma/
│   │       └── schema.prisma
│   └── web/                   # React SPA
│       └── src/
│           ├── pages/             # Login, Register, Projects, Editor
│           ├── components/        # Slider, VersionHistory, ExportPanel
│           ├── api/               # Typed axios client per resource
│           └── store/             # auth.store (persisted), editor.store (undo/redo)
├── docker-compose.yml
└── .env.example
```

---

## Quick Start (Docker — recommended)

> Requires Docker and Docker Compose.

```bash
git clone <repo-url>
cd pix-flow

cp .env.example .env
# Edit .env if you want to change secrets (optional for local dev)

docker compose up -d
```

| Service | URL |
|---------|-----|
| App | http://localhost:5173 |
| API | http://localhost:3000 |
| MinIO console | http://localhost:9001 (minioadmin / minioadmin) |

Database migrations run automatically when the API container starts.

---

## Local Development (without Docker)

### Prerequisites
- Node 20+, pnpm
- PostgreSQL 16 running locally
- Redis running locally
- MinIO server running locally (or substitute with AWS S3)

### Setup

```bash
# Install all workspace dependencies
pnpm install

# Copy and configure env
cp .env.example .env
# Edit DATABASE_URL, REDIS_HOST, STORAGE_ENDPOINT, etc.
```

### Database

```bash
cd apps/api

# Create the DB and run migrations
npx prisma migrate deploy

# (Optional) seed a demo user: demo@pixflow.dev / Password123!
npx ts-node prisma/seed.ts
```

### Run the API

```bash
cd apps/api
pnpm dev           # API server on :3000
```

### Run the Worker (separate terminal)

```bash
cd apps/api
pnpm dev:worker    # Background worker — processes thumbnails and exports
```

### Run the Frontend (separate terminal)

```bash
cd apps/web
pnpm dev           # Vite dev server on :5173
```

Open **http://localhost:5173** in your browser.

---

## Running Tests

```bash
# Unit tests (no DB required)
pnpm --filter api test

# E2E tests (requires running PostgreSQL and Redis)
DATABASE_URL=postgresql://pixflow:pixflow@localhost:5432/pixflow \
pnpm --filter api test:e2e
```

### Test coverage

| Suite | Tests | What's covered |
|-------|-------|----------------|
| Unit | 13 | Upload validation (MIME, size), tenant authorization, export idempotency, version restore cross-project guard, image processing service |
| E2E | 11 | Full register→login→create project→save version→list versions flow; 3 tenant isolation scenarios (403 on all cross-tenant reads/writes/deletes) |

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | — | PostgreSQL connection string |
| `REDIS_HOST` | `localhost` | Redis hostname |
| `REDIS_PORT` | `6379` | Redis port |
| `JWT_SECRET` | — | JWT signing secret (change in production) |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `STORAGE_ENDPOINT` | `http://localhost:9000` | MinIO / S3 endpoint |
| `STORAGE_ACCESS_KEY` | `minioadmin` | Storage access key |
| `STORAGE_SECRET_KEY` | `minioadmin` | Storage secret key |
| `STORAGE_BUCKET` | `pixflow` | Bucket name |
| `STORAGE_USE_PATH_STYLE` | `true` | Required for MinIO; set `false` for AWS S3 |
| `STORAGE_PUBLIC_ENDPOINT` | `http://localhost:9000` | Public endpoint used to build presigned URLs returned to the browser |
| `API_PORT` | `3000` | API HTTP port |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed CORS origin |

---

## API Overview

```
POST   /api/auth/register
POST   /api/auth/login
POST   /api/auth/logout

GET    /api/projects              # paginated
POST   /api/projects
GET    /api/projects/:id
PATCH  /api/projects/:id
DELETE /api/projects/:id
POST   /api/projects/:id/upload-url       # get presigned PUT URL
POST   /api/projects/:id/confirm-upload   # notify API after direct upload

GET    /api/projects/:id/versions
POST   /api/projects/:id/versions
POST   /api/projects/:id/versions/:vid/restore

POST   /api/projects/:id/exports
GET    /api/exports/:id
GET    /api/exports/:id/download-url
```

All endpoints except `/auth/register` and `/auth/login` require `Authorization: Bearer <token>`.

---

## Production Notes

- Swap `STORAGE_ENDPOINT` for an AWS S3 endpoint and set `STORAGE_USE_PATH_STYLE=false`
- Set a strong random `JWT_SECRET`
- Run `npx prisma migrate deploy` (not `migrate dev`) in production
- Scale the worker independently — it shares the codebase but has no HTTP server
