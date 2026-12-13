'use strict';

const { Pool } = require('pg');
const { parseShardCount, shardNameForIndex } = require('./sharding');

const SHARD_COUNT = parseShardCount(process.env.SHARD_COUNT);
const QUERY_TIMEOUT_MS = Number(process.env.DB_QUERY_TIMEOUT_MS || 2000);

// Di Docker Compose host-nya adalah nama service: shard1, shard2, shard3.
// Jika aplikasi dijalankan langsung di host/WSL tanpa container app,
// port yang diteruskan Compose adalah 5433, 5434, dan 5435.
const ALL_SHARD_CONFIGS = [1, 2, 3].map((number) => ({
  name: `shard${number}`,
  index: number - 1,
  host: process.env[`SHARD${number}_HOST`] || 'localhost',
  port: Number(process.env[`SHARD${number}_PORT`] || 5432 + number),
  database: process.env.DB_NAME || 'ecommerce',
  user: process.env.DB_USER || 'ecommerce',
  password: process.env.DB_PASSWORD || 'ecommerce123',
}));

function formatError(err) {
  if (!err) return 'Kesalahan tidak diketahui';
  if (err.message) return err.message;
  if (Array.isArray(err.errors) && err.errors.length > 0) {
    return err.errors.map((item) => item.message || item.code || String(item)).join('; ');
  }
  return err.code || String(err);
}

function createPool(config) {
  const pool = new Pool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    max: Number(process.env.DB_POOL_MAX || 10),
    connectionTimeoutMillis: QUERY_TIMEOUT_MS,
    query_timeout: QUERY_TIMEOUT_MS,
    idleTimeoutMillis: 30000,
  });

  // Error pada client idle tidak boleh mematikan proses aplikasi.
  // Endpoint tetap akan melaporkan shard tersebut sebagai offline.
  pool.on('error', (err) => {
    console.error(`[${config.name}] pool error: ${formatError(err)}`);
  });

  return pool;
}

// Pool fisik untuk ketiga shard. Seed memakai ketiganya agar shard yang
// tidak aktif pada mode 1/2 shard dapat dibersihkan sebelum reseed.
const allPools = ALL_SHARD_CONFIGS.map((config) => ({
  ...config,
  pool: createPool(config),
}));

// Pool aktif sesuai SHARD_COUNT. Aplikasi hanya merutekan query ke pool ini.
const activeShards = allPools.slice(0, SHARD_COUNT);

function shardByIndex(index) {
  return activeShards[index];
}

function shardById(id) {
  const { shardIndexForId } = require('./sharding');
  return shardByIndex(shardIndexForId(id, SHARD_COUNT));
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL,
  region TEXT
);

ALTER TABLE customers ADD COLUMN IF NOT EXISTS region TEXT;

CREATE TABLE IF NOT EXISTS accounts (
  customer_id INTEGER PRIMARY KEY,
  balance NUMERIC(14, 2) NOT NULL CHECK (balance >= 0)
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
  stock INTEGER NOT NULL CHECK (stock >= 0)
);

-- ID order memakai UUID, bukan SERIAL per shard, agar ID dari shard
-- berbeda tidak bertabrakan (peringatan pada materi DDBMS bagian 9.5).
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
`;

async function ensureSchema(shards = activeShards) {
  const results = [];
  for (const shard of shards) {
    try {
      // Migrasi volume lama: orders versi awal memakai BIGSERIAL.
      // Tabel itu hanya berisi data seed, jadi aman dibuat ulang sebagai UUID.
      const legacy = await shard.pool.query(
        `SELECT data_type FROM information_schema.columns
          WHERE table_name = 'orders' AND column_name = 'id'`,
      );
      if (legacy.rowCount > 0 && legacy.rows[0].data_type !== 'uuid') {
        await shard.pool.query('DROP TABLE IF EXISTS orders CASCADE');
      }
      await shard.pool.query(SCHEMA_SQL);
      results.push({ shard: shard.name, ok: true });
    } catch (err) {
      results.push({ shard: shard.name, ok: false, error: formatError(err) });
    }
  }
  return results;
}

async function checkShard(shard) {
  const startedAt = Date.now();
  try {
    await shard.pool.query('SELECT 1 AS ok');
    return {
      shard: shard.name,
      status: 'up',
      latency_ms: Date.now() - startedAt,
    };
  } catch (err) {
    return {
      shard: shard.name,
      status: 'down',
      latency_ms: Date.now() - startedAt,
      error: formatError(err),
    };
  }
}

async function closeAllPools() {
  await Promise.allSettled(allPools.map((shard) => shard.pool.end()));
}

module.exports = {
  SHARD_COUNT,
  QUERY_TIMEOUT_MS,
  ALL_SHARD_CONFIGS,
  allPools,
  activeShards,
  shardByIndex,
  shardById,
  shardNameForIndex,
  SCHEMA_SQL,
  ensureSchema,
  checkShard,
  closeAllPools,
  formatError,
};
