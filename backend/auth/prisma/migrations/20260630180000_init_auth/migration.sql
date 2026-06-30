-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'CUSTOMER');

-- CreateTable
CREATE TABLE "user_auth" (
    "user_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "phone_number" VARCHAR(15) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'CUSTOMER',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_auth_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "uq_user_auth_phone" UNIQUE ("phone_number"),
    CONSTRAINT "chk_phone_format" CHECK ("phone_number" ~ '^\+91[6-9]\d{9}$')
);

-- CreateTable
CREATE TABLE "refresh_sessions" (
    "session_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "device_label" VARCHAR(100),
    "user_agent" TEXT,
    "last_used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "refresh_sessions_pkey" PRIMARY KEY ("session_id"),
    CONSTRAINT "uq_refresh_sessions_token_hash" UNIQUE ("token_hash")
);

-- CreateTable
CREATE TABLE "admin_audit_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "admin_id" UUID NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "entity_type" VARCHAR(50) NOT NULL,
    "entity_id" UUID NOT NULL,
    "payload" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_user_auth_phone" ON "user_auth"("phone_number");

-- CreateIndex
CREATE INDEX "idx_refresh_sessions_user_id" ON "refresh_sessions"("user_id");

-- CreateIndex
CREATE INDEX "idx_refresh_sessions_user_active" ON "refresh_sessions"("user_id") WHERE "revoked_at" IS NULL;

-- CreateIndex
CREATE INDEX "idx_refresh_sessions_expires" ON "refresh_sessions"("expires_at") WHERE "revoked_at" IS NULL;

-- CreateIndex
CREATE INDEX "idx_admin_audit_log_admin_id" ON "admin_audit_log"("admin_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_admin_audit_log_entity" ON "admin_audit_log"("entity_type", "entity_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "refresh_sessions" ADD CONSTRAINT "refresh_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_auth"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_audit_log" ADD CONSTRAINT "admin_audit_log_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "user_auth"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
