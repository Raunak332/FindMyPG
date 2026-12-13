-- Owner dashboard: pause flag, per-room deposit, owner assignments,
-- pending change requests and a field-level audit log.

CREATE TYPE "pg_change_type" AS ENUM ('UPDATE_DETAILS', 'NEW_PG');
CREATE TYPE "pg_change_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

ALTER TABLE "pg" ADD COLUMN "is_paused" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "pg_rooms" ADD COLUMN "deposit" DECIMAL(10,2);

CREATE TABLE "pg_owners" (
    "pg_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "assigned_by" UUID NOT NULL,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "pg_owners_pkey" PRIMARY KEY ("pg_id", "owner_id"),
    CONSTRAINT "pg_owners_pg_id_fkey" FOREIGN KEY ("pg_id") REFERENCES "pg"("pg_id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "idx_pg_owners_owner_id" ON "pg_owners"("owner_id");

CREATE TABLE "pg_change_requests" (
    "id" UUID NOT NULL,
    "pg_id" UUID,
    "owner_id" UUID NOT NULL,
    "type" "pg_change_type" NOT NULL,
    "status" "pg_change_status" NOT NULL DEFAULT 'PENDING',
    "payload" JSONB NOT NULL,
    "review_note" VARCHAR(500),
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "pg_change_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "pg_change_requests_pg_id_fkey" FOREIGN KEY ("pg_id") REFERENCES "pg"("pg_id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "idx_pg_change_requests_status" ON "pg_change_requests"("status", "created_at");
CREATE INDEX "idx_pg_change_requests_owner" ON "pg_change_requests"("owner_id", "created_at" DESC);
CREATE INDEX "idx_pg_change_requests_pg_id" ON "pg_change_requests"("pg_id");
-- At most one pending details change per PG, so approvals never race each other.
CREATE UNIQUE INDEX "uq_pg_change_requests_pending_details" ON "pg_change_requests"("pg_id")
    WHERE "status" = 'PENDING' AND "type" = 'UPDATE_DETAILS';

CREATE TABLE "pg_audit_log" (
    "id" UUID NOT NULL,
    "pg_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "actor_role" VARCHAR(20) NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "changes" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "pg_audit_log_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "pg_audit_log_pg_id_fkey" FOREIGN KEY ("pg_id") REFERENCES "pg"("pg_id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "idx_pg_audit_log_pg_id" ON "pg_audit_log"("pg_id", "created_at" DESC);
