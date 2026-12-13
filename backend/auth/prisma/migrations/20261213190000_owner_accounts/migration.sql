-- Owner dashboard accounts (invite-only, created by an admin) and their sessions.

CREATE TABLE "owner_accounts" (
    "owner_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "phone_number" VARCHAR(15) NOT NULL,
    "display_name" VARCHAR(100),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID NOT NULL,
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "owner_accounts_pkey" PRIMARY KEY ("owner_id")
);
CREATE UNIQUE INDEX "owner_accounts_phone_number_key" ON "owner_accounts"("phone_number");

CREATE TABLE "owner_refresh_sessions" (
    "session_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "user_agent" TEXT,
    "last_used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),
    CONSTRAINT "owner_refresh_sessions_pkey" PRIMARY KEY ("session_id"),
    CONSTRAINT "owner_refresh_sessions_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "owner_accounts"("owner_id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "owner_refresh_sessions_token_hash_key" ON "owner_refresh_sessions"("token_hash");
CREATE INDEX "idx_owner_refresh_sessions_owner_id" ON "owner_refresh_sessions"("owner_id");
