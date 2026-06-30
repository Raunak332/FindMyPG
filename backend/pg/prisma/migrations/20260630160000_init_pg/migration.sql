-- CreateEnum
CREATE TYPE "room_type" AS ENUM ('SINGLE', 'DOUBLE', 'TRIPLE');
CREATE TYPE "pg_idempotency_status" AS ENUM ('PROCESSING', 'COMPLETED', 'FAILED');

-- CreateTable cities
CREATE TABLE "cities" (
    "city_id" SMALLSERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    CONSTRAINT "cities_pkey" PRIMARY KEY ("city_id"),
    CONSTRAINT "uq_cities_name" UNIQUE ("name"),
    CONSTRAINT "uq_cities_slug" UNIQUE ("slug")
);

CREATE INDEX "idx_cities_active_sort" ON "cities" ("is_active", "sort_order") WHERE "is_active" = true;

-- CreateTable amenities
CREATE TABLE "amenities" (
    "amenity_id" SMALLSERIAL NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "slug" VARCHAR(50) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    CONSTRAINT "amenities_pkey" PRIMARY KEY ("amenity_id"),
    CONSTRAINT "uq_amenities_name" UNIQUE ("name"),
    CONSTRAINT "uq_amenities_slug" UNIQUE ("slug")
);

CREATE INDEX "idx_amenities_active_sort" ON "amenities" ("is_active", "sort_order") WHERE "is_active" = true;

-- CreateTable pg
CREATE TABLE "pg" (
    "pg_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pg_name" VARCHAR(200) NOT NULL,
    "pg_description" TEXT,
    "address" VARCHAR(500) NOT NULL,
    "city_id" SMALLINT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "contact_name" VARCHAR(100) NOT NULL,
    "contact_phone" VARCHAR(15) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT "pg_pkey" PRIMARY KEY ("pg_id"),
    CONSTRAINT "chk_contact_phone" CHECK ("contact_phone" ~ '^\+91[6-9]\d{9}$'),
    CONSTRAINT "pg_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("city_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "idx_pg_city_id" ON "pg"("city_id");
CREATE INDEX "idx_pg_is_active" ON "pg"("is_active") WHERE "is_active" = true;
CREATE INDEX "idx_pg_created_at" ON "pg"("created_at" DESC);
CREATE INDEX "idx_pg_location" ON "pg"("latitude", "longitude") WHERE "latitude" IS NOT NULL AND "longitude" IS NOT NULL;

-- CreateTable pg_media
CREATE TABLE "pg_media" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pg_id" UUID NOT NULL,
    "media_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT "pg_media_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "uq_pg_media" UNIQUE ("pg_id", "media_id"),
    CONSTRAINT "pg_media_pg_id_fkey" FOREIGN KEY ("pg_id") REFERENCES "pg"("pg_id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_pg_media_pg_id" ON "pg_media"("pg_id");

-- CreateTable pg_amenities
CREATE TABLE "pg_amenities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pg_id" UUID NOT NULL,
    "amenity_id" SMALLINT NOT NULL,
    CONSTRAINT "pg_amenities_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "uq_pg_amenity" UNIQUE ("pg_id", "amenity_id"),
    CONSTRAINT "pg_amenities_pg_id_fkey" FOREIGN KEY ("pg_id") REFERENCES "pg"("pg_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "pg_amenities_amenity_id_fkey" FOREIGN KEY ("amenity_id") REFERENCES "amenities"("amenity_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "idx_pg_amenities_pg_id" ON "pg_amenities"("pg_id");
CREATE INDEX "idx_pg_amenities_amenity_id" ON "pg_amenities"("amenity_id");

-- CreateTable pg_rooms
CREATE TABLE "pg_rooms" (
    "room_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pg_id" UUID NOT NULL,
    "room_type" "room_type" NOT NULL,
    "total_rooms" INTEGER NOT NULL,
    "available_rooms" INTEGER NOT NULL,
    "monthly_rent" DECIMAL(10,2) NOT NULL,
    CONSTRAINT "pg_rooms_pkey" PRIMARY KEY ("room_id"),
    CONSTRAINT "uq_pg_room_type" UNIQUE ("pg_id", "room_type"),
    CONSTRAINT "chk_total_rooms" CHECK ("total_rooms" >= 0),
    CONSTRAINT "chk_available_rooms" CHECK ("available_rooms" >= 0 AND "available_rooms" <= "total_rooms"),
    CONSTRAINT "chk_monthly_rent" CHECK ("monthly_rent" > 0),
    CONSTRAINT "pg_rooms_pg_id_fkey" FOREIGN KEY ("pg_id") REFERENCES "pg"("pg_id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_pg_rooms_pg_id" ON "pg_rooms"("pg_id");
CREATE INDEX "idx_pg_rooms_type_rent" ON "pg_rooms"("room_type", "monthly_rent");
CREATE INDEX "idx_pg_rooms_availability" ON "pg_rooms"("pg_id") WHERE "available_rooms" > 0;

-- CreateTable pg_idempotency_keys
CREATE TABLE "pg_idempotency_keys" (
    "user_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(128) NOT NULL,
    "request_fingerprint" CHAR(64) NOT NULL,
    "status" "pg_idempotency_status" NOT NULL DEFAULT 'PROCESSING',
    "pg_id" UUID,
    "http_status" SMALLINT,
    "response_body" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "completed_at" TIMESTAMPTZ,
    CONSTRAINT "pg_idempotency_keys_pkey" PRIMARY KEY ("user_id","idempotency_key"),
    CONSTRAINT "pg_idempotency_keys_pg_id_fkey" FOREIGN KEY ("pg_id") REFERENCES "pg"("pg_id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "idx_pg_idempotency_created" ON "pg_idempotency_keys"("created_at");
CREATE INDEX "idx_pg_idempotency_pg_id" ON "pg_idempotency_keys"("pg_id") WHERE "pg_id" IS NOT NULL;

-- Seed cities (§8.2)
INSERT INTO "cities" ("city_id", "name", "slug", "sort_order") VALUES
  (1, 'Bangalore', 'bangalore', 1),
  (2, 'Pune', 'pune', 2),
  (3, 'Hyderabad', 'hyderabad', 3),
  (4, 'Delhi', 'delhi', 4),
  (5, 'Mumbai', 'mumbai', 5),
  (6, 'Chennai', 'chennai', 6);

SELECT setval(pg_get_serial_sequence('cities', 'city_id'), 6);

-- Seed amenities (§8.2)
INSERT INTO "amenities" ("amenity_id", "name", "slug", "sort_order") VALUES
  (1, 'WiFi', 'wifi', 1),
  (2, 'AC', 'ac', 2),
  (3, 'Laundry', 'laundry', 3),
  (4, 'Food Included', 'food-included', 4),
  (5, 'Power Backup', 'power-backup', 5),
  (6, 'Parking', 'parking', 6),
  (7, 'CCTV', 'cctv', 7),
  (8, 'Gym', 'gym', 8),
  (9, 'Housekeeping', 'housekeeping', 9),
  (10, 'RO Water', 'ro-water', 10);

SELECT setval(pg_get_serial_sequence('amenities', 'amenity_id'), 10);
