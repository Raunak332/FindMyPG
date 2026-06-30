-- CreateEnum
CREATE TYPE "media_type" AS ENUM ('IMAGE', 'VIDEO', 'DOCUMENT');

-- CreateEnum
CREATE TYPE "idempotency_status" AS ENUM ('PROCESSING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "media" (
    "media_id" UUID NOT NULL,
    "s3_bucket" VARCHAR(100) NOT NULL,
    "s3_key" VARCHAR(500) NOT NULL,
    "s3_url" VARCHAR(1000) NOT NULL,
    "media_type" "media_type" NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "file_size" BIGINT NOT NULL,
    "uploaded_by" UUID NOT NULL,
    "link_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_pkey" PRIMARY KEY ("media_id"),
    CONSTRAINT "chk_file_size" CHECK ("file_size" > 0 AND "file_size" <= 10485760),
    CONSTRAINT "chk_link_count" CHECK ("link_count" >= 0)
);

-- CreateTable
CREATE TABLE "media_idempotency_keys" (
    "user_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(128) NOT NULL,
    "request_fingerprint" CHAR(64) NOT NULL,
    "status" "idempotency_status" NOT NULL DEFAULT 'PROCESSING',
    "media_id" UUID,
    "http_status" SMALLINT,
    "response_body" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),

    CONSTRAINT "media_idempotency_keys_pkey" PRIMARY KEY ("user_id","idempotency_key")
);

-- CreateIndex
CREATE INDEX "idx_media_uploaded_by" ON "media"("uploaded_by");

-- CreateIndex
CREATE INDEX "idx_media_created_at" ON "media"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_media_orphan_candidates" ON "media"("created_at") WHERE "link_count" = 0;

-- CreateIndex
CREATE INDEX "idx_media_idempotency_created" ON "media_idempotency_keys"("created_at");

-- CreateIndex
CREATE INDEX "idx_media_idempotency_media_id" ON "media_idempotency_keys"("media_id") WHERE "media_id" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "media_idempotency_keys" ADD CONSTRAINT "media_idempotency_keys_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("media_id") ON DELETE SET NULL ON UPDATE CASCADE;
