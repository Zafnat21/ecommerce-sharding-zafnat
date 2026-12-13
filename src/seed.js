'use strict';

/**
 * Seed deterministik dan dapat diulang (reseed) untuk SHARD_COUNT 1, 2, 3.
 *
 * - 900 customer: id 1..900, didistribusikan dengan hash MD5 customer_id
 *   mod SHARD_COUNT (Modul 1). Sebaran mode 3: 308/281/311.
 * - 900 account: saldo 1000 per customer, dikolokasikan dengan customer,
 *   sehingga total-balance selalu 900000 pada mode berapa pun.
 * - 60 produk: katalog direplikasi ke semua shard aktif.
 * - 600 order historis CONFIRMED: didistribusikan mengikuti shard customer.
 *
 * Seed menghubungi ketiga shard fisik, membuat skema, lalu mengosongkan
 * ketiganya. Dengan begitu, perpindahan mode benchmark 3 -> 2 -> 1 shard
 * tidak menyisakan data lama pada shard yang tidak lagi aktif.
 */

const { SHARD_COUNT, allPools, activeShards, ensureSchema, closeAllPools } = require('./db');
const { shardIndexForId } = require('./sharding');

const CITIES = [
  'Sukabumi',
  'Bogor',
  'Bandung',
  'Jakarta',
  'Depok',
  'Bekasi',
  'Cianjur',
  'Tangerang',
];

const PRODUCT_NAMES = [
  'Laptop', 'Mouse', 'Keyboard', 'Monitor', 'Headset',
  'Webcam', 'SSD', 'RAM', 'Printer', 'Router',
];

function customerRow(id) {
  return {
    id,
    name: `Customer ${String(id).padStart(3, '0')}`,
    email: `customer${id}@example.test`,
    city: CITIES[(id - 1) % CITIES.length],
    region: CITIES[(id - 1) % CITIES.length],
  };
}

function productRow(id) {
  const baseName = PRODUCT_NAMES[(id - 1) % PRODUCT_NAMES.length];
  const variant = Math.ceil(id / PRODUCT_NAMES.length);
  return {
    id,
    name: `${baseName} Seri ${variant}`,
    // Harga deterministik: Rp50.000 sampai Rp2.000.000.
    price: 50000 + ((id * 37000) % 1950001),
    // Stok awal sama pada semua replika katalog.
    stock: 20 + ((id * 7) % 81),
  };
}

function orderRow(sequence) {
  // Rumus deterministik, bukan Math.random(), agar benchmark dan laporan
  // dapat diulang dengan data yang sama persis.
  const customerId = ((sequence * 37) % 900) + 1;
  const productId = ((sequence * 17) % 60) + 1;
  const qty = (sequence % 3) + 1;
  const product = productRow(productId);
  return {
    customer_id: customerId,
    product_id: productId,
    qty,
    total: product.price * qty,
    status: 'CONFIRMED',
  };
}

async function insertCustomers() {
  const byShard = activeShards.map(() => []);
  for (let id = 1; id <= 900; id += 1) {
    byShard[shardIndexForId(id, SHARD_COUNT)].push(customerRow(id));
  }

  for (let index = 0; index < activeShards.length; index += 1) {
    const shard = activeShards[index];
    const rows = byShard[index];
    if (rows.length === 0) continue;
    const values = [];
    const params = [];
    rows.forEach((row, rowIndex) => {
      const offset = rowIndex * 5;
      values.push(
        `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5})`,
      );
      params.push(row.id, row.name, row.email, row.city, row.region);
    });
    await shard.pool.query(
      `INSERT INTO customers (id, name, email, city, region) VALUES ${values.join(', ')}`,
      params,
    );
    console.log(`[${shard.name}] customers: ${rows.length}`);
  }
}


async function insertAccounts() {
  const byShard = activeShards.map(() => []);
  for (let id = 1; id <= 900; id += 1) {
    byShard[shardIndexForId(id, SHARD_COUNT)].push(id);
  }
  for (let index = 0; index < activeShards.length; index += 1) {
    const shard = activeShards[index];
    const ids = byShard[index];
    if (ids.length === 0) continue;
    const values = ids.map((unused, i) => `($${i + 1}, 1000)`);
    await shard.pool.query(
      `INSERT INTO accounts (customer_id, balance) VALUES ${values.join(', ')}`,
      ids,
    );
    console.log(`[${shard.name}] accounts (saldo 1000): ${ids.length}`);
  }
}

async function insertProducts() {
  const rows = Array.from({ length: 60 }, (_, index) => productRow(index + 1));
  const values = [];
  const params = [];
  rows.forEach((row, rowIndex) => {
    const offset = rowIndex * 4;
    values.push(`($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4})`);
    params.push(row.id, row.name, row.price, row.stock);
  });

  for (const shard of activeShards) {
    await shard.pool.query(
      `INSERT INTO products (id, name, price, stock) VALUES ${values.join(', ')}`,
      params,
    );
    console.log(`[${shard.name}] products (replika katalog): ${rows.length}`);
  }
}

async function insertOrders() {
  const byShard = activeShards.map(() => []);
  for (let sequence = 1; sequence <= 600; sequence += 1) {
    const row = orderRow(sequence);
    byShard[shardIndexForId(row.customer_id, SHARD_COUNT)].push(row);
  }

  for (let index = 0; index < activeShards.length; index += 1) {
    const shard = activeShards[index];
    const rows = byShard[index];
    if (rows.length === 0) continue;
    const values = [];
    const params = [];
    rows.forEach((row, rowIndex) => {
      const offset = rowIndex * 5;
      values.push(
        `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5})`,
      );
      params.push(row.customer_id, row.product_id, row.qty, row.total, row.status);
    });
    await shard.pool.query(
      `INSERT INTO orders (customer_id, product_id, qty, total, status)
       VALUES ${values.join(', ')}`,
      params,
    );
    console.log(`[${shard.name}] orders historis: ${rows.length}`);
  }
}

async function main() {
  console.log(`Seed dimulai untuk SHARD_COUNT=${SHARD_COUNT}`);

  const schemaResults = await ensureSchema(allPools);
  const failed = schemaResults.filter((result) => !result.ok);
  if (failed.length > 0) {
    throw new Error(
      `Seed membutuhkan ketiga shard fisik dalam keadaan hidup. Gagal: ${failed
        .map((result) => `${result.shard} (${result.error})`)
        .join('; ')}`,
    );
  }

  for (const shard of allPools) {
    await shard.pool.query(
      'TRUNCATE TABLE orders, products, accounts, customers CASCADE',
    );
    console.log(`[${shard.name}] tabel dikosongkan untuk reseed`);
  }

  await insertCustomers();
  await insertAccounts();
  await insertProducts();
  await insertOrders();

  console.log('Seed selesai: 900 customers, 900 accounts saldo 1000 (total 900000), 60 produk per replika, 600 orders historis.');
  console.log(
    `Customer 7 berada pada shard indeks ${shardIndexForId(7, SHARD_COUNT)} ` +
      `(shard${shardIndexForId(7, SHARD_COUNT) + 1}) untuk SHARD_COUNT=${SHARD_COUNT}.`,
  );
}

main()
  .then(async () => {
    await closeAllPools();
  })
  .catch(async (err) => {
    console.error(`Seed gagal: ${err.message}`);
    await closeAllPools();
    process.exit(1);
  });
