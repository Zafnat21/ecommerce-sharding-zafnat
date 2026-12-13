'use strict';

const crypto = require('crypto');

/**
 * Hash sharding sesuai Modul 1 Buku Petunjuk Praktikum DDBMS.
 *
 * Indeks shard dimulai dari 0: 0 -> shard1, 1 -> shard2, 2 -> shard3.
 * Rumus: shardIndex = md5(String(id)) 8 digit hex pertama sebagai integer
 *        mod SHARD_COUNT
 *
 * Hash dipakai, bukan id % N polos, agar sebaran tetap merata walaupun
 * ID yang masuk berpola (misalnya hanya ID genap, yang pada id % 2 akan
 * menumpuk di satu shard dan menimbulkan hotspot).
 *
 * Contoh customer_id = 7 (terverifikasi dengan fungsi di bawah):
 *   SHARD_COUNT=1 -> shard1
 *   SHARD_COUNT=2 -> shard2
 *   SHARD_COUNT=3 -> shard1
 */
function hashId(id) {
  return parseInt(
    crypto.createHash('md5').update(String(id)).digest('hex').slice(0, 8),
    16,
  );
}

function shardIndexForId(id, shardCount) {
  const numericId = Number(id);
  const count = Number(shardCount);
  if (!Number.isInteger(numericId) || numericId < 0) {
    throw new TypeError('id harus berupa bilangan bulat non-negatif');
  }
  if (![1, 2, 3].includes(count)) {
    throw new RangeError('SHARD_COUNT harus 1, 2, atau 3');
  }
  return hashId(numericId) % count;
}

function shardNameForIndex(index) {
  return `shard${Number(index) + 1}`;
}

function shardNameForId(id, shardCount) {
  return shardNameForIndex(shardIndexForId(id, shardCount));
}

function parseShardCount(value) {
  const count = Number(value === undefined || value === '' ? 3 : value);
  if (![1, 2, 3].includes(count)) {
    throw new RangeError('SHARD_COUNT harus 1, 2, atau 3');
  }
  return count;
}

module.exports = {
  hashId,
  shardIndexForId,
  shardNameForIndex,
  shardNameForId,
  parseShardCount,
};
