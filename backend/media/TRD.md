# FindMyPG — Media Service TRD (V1 sub-doc)

| Field | Value |
|---|---|
| **Service** | media |
| **Port** | 8083 |
| **Parent TRD** | ../FindMyPG - Technical Requirements Document (V1).md |
| **Parent version** | 1.29 |
| **Last updated** | 2026-06-30 |

> Sub-document scoped to this service only. Cross-cutting rules (identity headers,
> error envelope, S2S key, upload idempotency §4.8) remain in the parent TRD.

## 1. Responsibilities & boundaries

- Multipart file uploads to S3/MinIO with magic-byte MIME validation
- Persist metadata in `media`; track usage via `link_count`
- Public metadata reads with IDOR checks (owner or ADMIN)
- Internal batch/link/unlink APIs for User and PG services
- Daily orphan cleanup (unlinked uploads > 24h) + idempotency row purge
- **Must NOT** validate JWTs — uses `X-User-Id` for `uploaded_by`
- **Must NOT** be publicly accessible (objects served via CDN/S3 URL)

## 2. Database schema

Tables: `media`, `media_idempotency_keys` (see parent TRD §7.3).

Enums: `media_type` (IMAGE, VIDEO, DOCUMENT); `idempotency_status` (PROCESSING, COMPLETED, FAILED).

Partial index `idx_media_orphan_candidates` on `(created_at) WHERE link_count = 0`.

## 3. API endpoints

| Method | Path | Auth | Behavior |
|---|---|---|---|
| `POST` | `/v1/media/upload` | Internal key + identity | Multipart `file` + `mediaType`; mandatory `X-Idempotency-Key`; `201` `{ mediaId, mediaType, url }` |
| `GET` | `/v1/media/:mediaId` | Internal key + identity | Metadata; IDOR: owner or ADMIN |
| `GET` | `/internal/v1/media/batch?ids=` | Internal key only (`@Public()`) | Max 20 UUIDs; omit unknown IDs |
| `POST` | `/internal/v1/media/:mediaId/link` | Internal key only | `link_count++`; `404` if missing |
| `POST` | `/internal/v1/media/:mediaId/unlink` | Internal key only | `GREATEST(link_count-1,0)` |

**Upload errors**: missing idempotency key → `400`; fingerprint mismatch → `409 IDEMPOTENCY_KEY_REUSE`; in-flight → `409 IDEMPOTENCY_IN_PROGRESS`; file > 10 MB → `413 PAYLOAD_TOO_LARGE`; bad MIME → `415 UNSUPPORTED_MEDIA_TYPE`.

**Batch/GET item fields**: `mediaId`, `mediaType`, `url`, `mimeType`, `fileSize`, `uploadedBy`, `createdAt`.

**Link/unlink `200`**: `{ mediaId, linkCount }`.

### S3 keys and URLs

| mediaType | S3 key |
|---|---|
| IMAGE | `images/{mediaId}/original.{ext}` |
| VIDEO | `videos/{mediaId}/original.{ext}` |
| DOCUMENT | `documents/{mediaId}/original.{ext}` |

`s3_url` = `{MEDIA_PUBLIC_BASE_URL}/{s3_key}`.

**Allowed MIME** (§7.4): IMAGE — jpeg/png/webp; VIDEO — mp4/webm; DOCUMENT — pdf.

**Idempotency fingerprint**: `SHA-256(mediaType + "\0" + fileBytes)` lowercase hex.

## 4. Inbound / outbound S2S calls

**Inbound**:

- Auth proxy → `POST /v1/media/upload`, `GET /v1/media/:mediaId` (with identity headers)
- User Service / PG Service → internal batch, link, unlink (key only)

**Outbound**: S3 via `@aws-sdk/client-s3` + `@aws-sdk/lib-storage` (PutObject, DeleteObject, HeadBucket).

## 5. Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `8083` | HTTP listen port |
| `DATABASE_URL` | Yes | — | PostgreSQL `media` DB |
| `INTERNAL_SERVICE_KEY` | Yes | — | S2S shared secret |
| `S3_ENDPOINT` | Yes | — | MinIO/S3 endpoint |
| `S3_REGION` | No | `us-east-1` | AWS region |
| `S3_ACCESS_KEY_ID` | Yes | — | S3 access key |
| `S3_SECRET_ACCESS_KEY` | Yes | — | S3 secret |
| `S3_FORCE_PATH_STYLE` | No | `true` | Path-style for MinIO |
| `MEDIA_BUCKET` | Yes | — | Bucket name |
| `MEDIA_PUBLIC_BASE_URL` | Yes | — | CDN/base URL prepended to `s3_key` |
| `LOG_LEVEL` | No | `info` | Pino level |
| `NODE_ENV` | No | `development` | Environment |

Local: `MEDIA_PUBLIC_BASE_URL=http://localhost:9000/findmypg-media`. Production: CloudFront CDN base.

## 6. Source layout (`src/`)

```
src/
├── main.ts              # Fastify + @fastify/multipart, bodyLimit 10 MB
├── app.module.ts
├── common/
│   ├── auth/
│   ├── config/env.schema.ts
│   ├── constants.ts     # MIME maps, headers, size limits
│   ├── error-codes.ts, http-exception.filter.ts
│   ├── metrics.interceptor.ts  # + s3_upload_duration_seconds
│   └── uuid.pipe.ts
├── storage/
│   └── s3.service.ts
├── media/
│   ├── media.controller.ts
│   ├── internal-media.controller.ts
│   ├── media.service.ts
│   ├── idempotency.service.ts
│   ├── media-cleanup.service.ts
│   └── media.module.ts
├── prisma/prisma.module.ts
└── health/health.controller.ts   # PG + S3 HeadBucket on /health/ready
```

## 7. Health, metrics, logging

| Endpoint | Auth | Check |
|---|---|---|
| `GET /health` | Public | `{ status: 'ok' }` |
| `GET /health/live` | Public | Liveness |
| `GET /health/ready` | Public | PostgreSQL + S3 `HeadBucket` |
| `GET /metrics` | Public | Prometheus |

Metrics: `http_request_duration_seconds`, `s3_upload_duration_seconds{media_type}`.

## 8. Background jobs

`MediaCleanupService` — cron `0 2 * * *` (02:00 UTC):

1. Orphans: `link_count = 0` AND `created_at < now() - 24h` → delete S3 object then DB row (batches of 500)
2. Purge `media_idempotency_keys` older than 24h

Errors logged; process continues (V1 single-runner).

## 9. Tests (§16.2 subset)

`test/media.e2e.spec.ts` — 14 cases against real Postgres (`:5434`) and MinIO (`:9000`):

- Upload JPEG `201`, `link_count=0`
- Missing `X-Idempotency-Key` → `400`
- Same key + same file → identical `201`, single DB row
- Same key + different bytes → `409 IDEMPOTENCY_KEY_REUSE`
- File > 10 MB → `413`
- Invalid MIME → `415`; `video/mp4` → `201`
- GET IDOR: owner `200`, other CUSTOMER `403`, ADMIN `200`
- Batch: found items only; >20 IDs or bad UUID → `400`
- Link/unlink increment/decrement; unlink floors at 0
- Orphan cleanup removes old unlinked media

## 10. OpenAPI

Internal JSON spec at `GET /docs-json` (OpenAPI 3.1, no Swagger UI). S2S routes under `/internal/*` are excluded. Auth aggregates into public `/docs` on :8080.

## 11. Run locally

```bash
cd backend && pnpm infra:up
cd media && cp .env.example .env
pnpm install && pnpm exec prisma migrate deploy
pnpm dev    # :8083

curl -X POST http://localhost:8083/v1/media/upload \
  -H "X-Internal-Service-Key: local-dev-secret" \
  -H "X-User-Id: 550e8400-e29b-41d4-a716-446655440000" \
  -H "X-User-Role: CUSTOMER" \
  -H "X-Idempotency-Key: $(uuidgen)" \
  -F "file=@photo.jpg" -F "mediaType=IMAGE"

pnpm test
```

## Change Log

| Version | Date | Notes |
|---|---|---|
| 1.0 | 2026-06-30 | Initial sub-doc — Phase 3 Media Service |
