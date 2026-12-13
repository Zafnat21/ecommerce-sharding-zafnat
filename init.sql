-- Skema awal setiap shard, diadaptasi dari Buku Petunjuk Praktikum DDBMS
-- (Modul 0 dan materi bagian 9.5: customers, accounts, products, orders).
-- Berkas ini dijalankan PostgreSQL hanya pada volume baru melalui
-- /docker-entrypoint-initdb.d/. Skema yang sama juga dipastikan oleh
-- src/db.js dan data diisi oleh src/seed.js, sehingga reseed untuk
-- SHARD_COUNT 1, 2, dan 3 tetap bekerja tanpa menghapus volume.
-- Semua pernyataan memakai IF NOT EXISTS agar tidak bentrok dengan seed.

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL,
  region TEXT
);

CREATE TABLE IF NOT EXISTS accounts (
  customer_id INTEGER PRIMARY KEY,
  balance NUMERIC(14, 2) NOT NULL CHECK (balance >= 0)
);

-- Tabel referensi: katalog produk direplikasi penuh ke semua shard.
-- Kolom stock adalah tambahan proyek ini untuk Saga checkout; stok
-- otoritatif diperiksa pada shard pemilik produk, hash(product_id) mod N.
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
  stock INTEGER NOT NULL CHECK (stock >= 0)
);

-- UUID, bukan SERIAL per shard, agar ID antar shard tidak bertabrakan.
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  total NUMERIC(14, 2) NOT NULL CHECK (total >= 0),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders (customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
