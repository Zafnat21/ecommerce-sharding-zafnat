'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  shardIndexForId,
  shardNameForId,
  parseShardCount,
} = require('../src/sharding');

// Routing hash MD5 sesuai Modul 1: md5(String(id)) 8 hex pertama mod N.
test('customer 7 routing hash untuk 1, 2, dan 3 shard', () => {
  assert.equal(shardNameForId(7, 1), 'shard1');
  assert.equal(shardNameForId(7, 2), 'shard2');
  assert.equal(shardNameForId(7, 3), 'shard1');
});

test('contoh demo mode 3 benar-benar lintas shard', () => {
  // Transfer 2PC: customer 7 di shard1, customer 1 di shard2.
  assert.equal(shardNameForId(1, 3), 'shard2');
  assert.notEqual(shardIndexForId(7, 3), shardIndexForId(1, 3));
  // Transfer satu shard: customer 7 dan 3 sama-sama di shard1.
  assert.equal(shardNameForId(3, 3), 'shard1');
  // Saga checkout: customer 7 di shard1, pemilik stok produk 2 di shard3.
  assert.equal(shardNameForId(2, 3), 'shard3');
});

test('distribusi customer 1..900 dengan hash cukup merata', () => {
  const counts3 = [0, 0, 0];
  const counts2 = [0, 0];
  for (let id = 1; id <= 900; id += 1) {
    counts3[shardIndexForId(id, 3)] += 1;
    counts2[shardIndexForId(id, 2)] += 1;
  }
  assert.deepEqual(counts3, [308, 281, 311]);
  assert.deepEqual(counts2, [449, 451]);
});

test('ID genap saja tidak menimbulkan hotspot pada hash', () => {
  const counts = [0, 0];
  for (let id = 2; id <= 100; id += 2) counts[shardIndexForId(id, 2)] += 1;
  assert.ok(counts[0] > 0 && counts[1] > 0, `sebaran genap: ${counts}`);
});

test('SHARD_COUNT hanya menerima 1, 2, atau 3', () => {
  assert.equal(parseShardCount(undefined), 3);
  assert.equal(parseShardCount('1'), 1);
  assert.equal(parseShardCount('2'), 2);
  assert.throws(() => parseShardCount('4'), /SHARD_COUNT/);
});
