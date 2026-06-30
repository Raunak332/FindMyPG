-- CreateTable
CREATE TABLE "users" (
    "user_id" UUID NOT NULL,
    "full_name" VARCHAR(100) NOT NULL,
    "age" INTEGER,
    "profile_photo_media_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "chk_age_range" CHECK ("age" IS NULL OR ("age" >= 16 AND "age" <= 100))
);

-- CreateIndex
CREATE INDEX "idx_users_created_at" ON "users"("created_at" DESC);
