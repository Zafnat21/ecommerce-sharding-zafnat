'use strict';

const express = require('express');
const {
  SHARD_COUNT,
  activeShards,
  shardById,
  checkShard,
  formatError,
} = require('./db');
const { shardIndexForId, shardNameForIndex } = require('./sharding');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

function parsePositiveInt(value, field) {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    const err = new Error(`${field} harus berupa bilangan bulat positif`);
    err.statusCode = 400;
    throw err;
  }
  return number;
}

function parsePagination(req) {
  const rawLimit = req.query.limit === undefined ? 100 : Number(req.query.limit);
  const rawOffset = req.query.offset === undefined ? 0 : Number(req.query.offset);
  if (!Number.isInteger(rawLimit) || rawLimit <= 0) {
    const err = new Error('limit harus berupa bilangan bulat positif');
    err.statusCode = 400;
    throw err;
  }
  if (!Number.isInteger(rawOffset) || rawOffset < 0) {
    const err = new Error('offset harus berupa bilangan bulat non-negatif');
    err.statusCode = 400;
    throw err;
  }
  return {
    // Batas ini menjaga payload benchmark tetap masuk akal.
    limit: Math.min(rawLimit, 500),
    offset: rawOffset,
  };
}

function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

app.get('/', (req, res) => {
  res.type('html').send(`<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>E-Commerce Database Terdistribusi</title>
  <style>
    :root { --accent: #4f46e5; --accent-dark: #3730a3; --ink: #1e293b; --muted: #64748b; --line: #e2e8f0; --bg: #f1f5f9; --ok: #15803d; --bad: #b91c1c; }
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; margin: 0; background: var(--bg); color: var(--ink); line-height: 1.55; }
    header { background: linear-gradient(135deg, var(--accent-dark), var(--accent)); color: #fff; padding: 34px 20px 28px; }
    .wrap { max-width: 1080px; margin: 0 auto; padding: 0 20px; }
    header h1 { margin: 0 0 4px; font-size: 30px; }
    header p { margin: 0; opacity: .92; }
    .badge { display: inline-block; margin-top: 14px; background: rgba(255,255,255,.18); border: 1px solid rgba(255,255,255,.45); padding: 4px 14px; border-radius: 999px; font-weight: 600; font-size: 14px; }
    main { padding: 24px 0 8px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 18px; margin-bottom: 18px; }
    .card { background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 20px; box-shadow: 0 2px 10px rgba(15,23,42,.06); }
    .card h2 { margin: 0 0 6px; font-size: 18px; }
    .card h2 .tag { font-size: 12px; font-weight: 600; color: var(--accent); background: #eef2ff; border-radius: 999px; padding: 2px 10px; margin-left: 8px; vertical-align: 2px; }
    .hint { color: var(--muted); font-size: 14px; margin: 0 0 14px; }
    .shards { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; }
    .shard { border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; background: #f8fafc; }
    .shard h3 { margin: 0 0 8px; font-size: 16px; display: flex; justify-content: space-between; align-items: center; }
    .dot { font-size: 12px; font-weight: 700; padding: 2px 10px; border-radius: 999px; }
    .dot.up { background: #dcfce7; color: var(--ok); }
    .dot.down { background: #fee2e2; color: var(--bad); }
    .shard dl { margin: 0; display: grid; grid-template-columns: 1fr auto; row-gap: 3px; font-size: 14px; }
    .shard dt { color: var(--muted); }
    .shard dd { margin: 0; font-weight: 600; }
    .totals { display: flex; flex-wrap: wrap; gap: 10px 28px; margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--line); font-size: 15px; }
    .totals b { color: var(--accent-dark); }
    label { display: block; font-size: 13px; font-weight: 600; color: var(--muted); margin-bottom: 4px; }
    input { width: 100%; padding: 9px 12px; border: 1px solid var(--line); border-radius: 9px; font-size: 15px; margin-bottom: 12px; }
    input:focus { outline: 2px solid #c7d2fe; border-color: var(--accent); }
    .row { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; }
    button { background: var(--accent); color: #fff; border: 0; border-radius: 9px; padding: 10px 18px; font-size: 15px; font-weight: 600; cursor: pointer; }
    button:hover { background: var(--accent-dark); }
    button:disabled { opacity: .55; cursor: wait; }
    button.ghost { background: #fff; color: var(--accent); border: 1px solid var(--accent); }
    button.ghost:hover { background: #eef2ff; }
    .summary { margin-top: 14px; font-size: 15px; }
    .summary:empty { display: none; }
    .status-ok { color: var(--ok); font-weight: 700; }
    .status-bad { color: var(--bad); font-weight: 700; }
    .summary ul { margin: 8px 0 0; padding-left: 20px; font-size: 14px; color: #334155; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; margin-top: 12px; }
    th, td { text-align: left; padding: 7px 8px; border-bottom: 1px solid var(--line); }
    th { color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: .04em; }
    .pill { background: #eef2ff; color: var(--accent-dark); border-radius: 999px; padding: 1px 9px; font-size: 12px; font-weight: 600; }
    pre { background: #0f172a; color: #e2e8f0; border-radius: 12px; padding: 16px; overflow: auto; font-size: 13px; max-height: 420px; margin: 0; }
    .links { font-size: 13px; color: var(--muted); padding: 6px 0 34px; }
    .links a { color: var(--accent); text-decoration: none; margin-right: 14px; white-space: nowrap; }
    .links a:hover { text-decoration: underline; }
    .head-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; flex-wrap: wrap; }
    @media (max-width: 640px) { .row { grid-template-columns: 1fr; } header h1 { font-size: 24px; } }
  </style>
</head>
<body>
  <header>
    <div class="wrap">
      <h1>E-Commerce Database Terdistribusi</h1>
      <p>Distributed Database Management System (DDBMS)</p>
      <span class="badge">Mode aktif: ${SHARD_COUNT} shard</span>
    </div>
  </header>
  <main class="wrap">
    <section class="card" style="margin-bottom:18px">
      <div class="head-row">
        <div>
          <h2>Status Shard</h2>
          <p class="hint">Customer dan account di-shard dengan hash MD5 customer_id mod ${SHARD_COUNT}. Katalog produk direplikasi ke semua shard.</p>
        </div>
        <button class="ghost" id="btn-refresh" type="button">Muat Ulang</button>
      </div>
      <div class="shards" id="shard-cards"><p class="hint">Memuat status shard...</p></div>
      <div class="totals" id="totals"></div>
    </section>

    <div class="grid">
      <section class="card">
        <h2>Cari Customer<span class="tag">query satu shard</span></h2>
        <p class="hint">Router langsung menuju shard pemilik customer, tanpa bertanya ke shard lain.</p>
        <label for="lookup-id">ID customer</label>
        <input id="lookup-id" type="number" value="7" min="1">
        <button id="btn-lookup" type="button">Cari Customer</button>
        <div class="summary" id="lookup-summary"></div>
      </section>

      <section class="card">
        <h2>Data Lintas Shard<span class="tag">scatter-gather</span></h2>
        <p class="hint">Daftar customer digabung dari semua shard. Daftar produk dibaca dari replika katalog.</p>
        <button id="btn-customers" type="button">Muat Customer</button>
        <button class="ghost" id="btn-products" type="button">Muat Produk</button>
        <div id="list-area"></div>
      </section>

      <section class="card">
        <h2>Transfer Saldo<span class="tag">Two-Phase Commit</span></h2>
        <p class="hint">Transfer antar shard disiapkan di kedua shard dulu, baru di-commit bersama.</p>
        <div class="row">
          <div><label for="tf-from">Dari customer</label><input id="tf-from" type="number" value="7" min="1"></div>
          <div><label for="tf-to">Ke customer</label><input id="tf-to" type="number" value="1" min="1"></div>
          <div><label for="tf-amount">Jumlah</label><input id="tf-amount" type="number" value="250" min="1"></div>
        </div>
        <button id="btn-transfer" type="button">Transfer</button>
        <div class="summary" id="transfer-summary"></div>
      </section>

      <section class="card">
        <h2>Checkout<span class="tag">Saga</span></h2>
        <p class="hint">Order dibuat PENDING, stok direservasi di shard pemilik produk, lalu order dikonfirmasi. Bila gagal, Saga menjalankan kompensasi.</p>
        <div class="row">
          <div><label for="co-customer">ID customer</label><input id="co-customer" type="number" value="7" min="1"></div>
          <div><label for="co-product">ID produk</label><input id="co-product" type="number" value="2" min="1"></div>
          <div><label for="co-qty">Jumlah</label><input id="co-qty" type="number" value="1" min="1"></div>
        </div>
        <button id="btn-checkout" type="button">Checkout</button>
        <div class="summary" id="checkout-summary"></div>
      </section>
    </div>

    <section class="card" style="margin-bottom:18px">
      <h2>Hasil Terakhir (JSON)</h2>
      <p class="hint">Respons mentah dari endpoint yang terakhir dipanggil.</p>
      <pre id="result">Belum ada panggilan. Klik salah satu tombol di atas.</pre>
    </section>

    <p class="links">
      Endpoint:
      <a href="/health">GET /health</a>
      <a href="/customers/7">GET /customers/7</a>
      <a href="/customers">GET /customers</a>
      <a href="/products">GET /products</a>
      <a href="/stats">GET /stats</a>
      <a href="/total-balance">GET /total-balance</a>
      <a href="/stats/revenue">GET /stats/revenue</a>
      <a href="/orders?customer_id=7">GET /orders?customer_id=7</a>
    </p>
  </main>
  <script>
    function esc(value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }
    function num(value) {
      var n = Number(value);
      return isNaN(n) ? esc(value) : n.toLocaleString('id-ID');
    }
    function showJson(body) {
      document.getElementById('result').textContent = JSON.stringify(body, null, 2);
    }
    function api(path, options) {
      return fetch(path, options).then(function (res) {
        return res.json().catch(function () { return { error: 'Respons bukan JSON' }; })
          .then(function (body) { return { ok: res.ok, status: res.status, body: body }; });
      });
    }
    function busy(btn, label) {
      var old = btn.textContent;
      btn.disabled = true;
      btn.textContent = label;
      return function () { btn.disabled = false; btn.textContent = old; };
    }
    function stepsHtml(steps) {
      if (!steps || !steps.length) return '';
      var items = steps.map(function (s) {
        var label = s.phase || ('langkah ' + s.step);
        var text = label + (s.shard ? ' di ' + s.shard : '') + ': ' + (s.status || '');
        if (s.detail) text += '. ' + s.detail;
        return '<li>' + esc(text) + '</li>';
      }).join('');
      return '<ul>' + items + '</ul>';
    }

    function loadStatus() {
      var btn = document.getElementById('btn-refresh');
      var done = busy(btn, 'Memuat...');
      return Promise.allSettled([api('/health'), api('/stats'), api('/total-balance')])
        .then(function (results) {
          var health = results[0].status === 'fulfilled' ? results[0].value.body : {};
          var stats = results[1].status === 'fulfilled' ? results[1].value.body : {};
          var balance = results[2].status === 'fulfilled' ? results[2].value.body : {};
          var healthByShard = {};
          (health.shards || []).forEach(function (s) { healthByShard[s.shard] = s; });
          var cards = (stats.per_shard || []).map(function (row) {
            var h = healthByShard[row.shard] || {};
            var up = h.status === 'up';
            return '<div class="shard"><h3>' + esc(row.shard) +
              '<span class="dot ' + (up ? 'up' : 'down') + '">' + (up ? 'UP' : 'DOWN') + '</span></h3>' +
              '<dl>' +
              '<dt>Customer</dt><dd>' + num(row.customers) + '</dd>' +
              '<dt>Account</dt><dd>' + num(row.accounts) + '</dd>' +
              '<dt>Order</dt><dd>' + num(row.orders) + '</dd>' +
              '<dt>Produk replika</dt><dd>' + num(row.products) + '</dd>' +
              (h.latency_ms != null ? '<dt>Latensi</dt><dd>' + num(h.latency_ms) + ' ms</dd>' : '') +
              '</dl></div>';
          }).join('');
          (stats.shards_offline || []).forEach(function (name) {
            cards += '<div class="shard"><h3>' + esc(name) +
              '<span class="dot down">DOWN</span></h3>' +
              '<p class="hint">Shard tidak dapat dijangkau. Data shard ini tidak ditampilkan.</p></div>';
          });
          document.getElementById('shard-cards').innerHTML =
            cards || '<p class="hint">Status shard tidak dapat dimuat. Pastikan container shard berjalan.</p>';
          var totals = stats.totals || {};
          document.getElementById('totals').innerHTML =
            '<span>Total customer <b>' + num(totals.customers) + '</b></span>' +
            '<span>Total order <b>' + num(totals.orders) + '</b></span>' +
            '<span>Produk per replika <b>' + num(totals.products_per_replica) + '</b></span>' +
            '<span>Total saldo <b>' + num(balance.total) + '</b></span>' +
            (stats.partial ? '<span class="status-bad">Hasil parsial, ada shard offline</span>' : '');
        })
        .catch(function () {
          document.getElementById('shard-cards').innerHTML =
            '<p class="hint">Status shard tidak dapat dimuat. Pastikan aplikasi dan container shard berjalan.</p>';
        })
        .then(done, done);
    }

    function lookup() {
      var btn = document.getElementById('btn-lookup');
      var id = document.getElementById('lookup-id').value;
      var box = document.getElementById('lookup-summary');
      var done = busy(btn, 'Mencari...');
      api('/customers/' + encodeURIComponent(id)).then(function (r) {
        showJson(r.body);
        if (r.ok && r.body.data) {
          var d = r.body.data;
          box.innerHTML = '<b>' + esc(d.name) + '</b> dari ' + esc(d.city) +
            ', saldo <b>' + num(d.balance) + '</b>, tersimpan di <span class="pill">' +
            esc(r.body.routing.shard) + '</span><br><span class="hint">Routing: ' +
            esc(r.body.routing.rule) + '</span>';
        } else {
          box.innerHTML = '<span class="status-bad">Gagal:</span> ' + esc(r.body.error || 'Customer tidak ditemukan');
        }
      }).catch(function () {
        box.innerHTML = '<span class="status-bad">Gagal:</span> aplikasi tidak dapat dijangkau.';
      }).then(done, done);
    }

    function loadCustomers() {
      var btn = document.getElementById('btn-customers');
      var done = busy(btn, 'Memuat...');
      api('/customers?limit=5').then(function (r) {
        showJson(r.body);
        var rows = (r.body.data || []).map(function (c) {
          return '<tr><td>' + num(c.id) + '</td><td>' + esc(c.name) + '</td><td>' +
            esc(c.city) + '</td><td><span class="pill">' + esc(c.shard) + '</span></td></tr>';
        }).join('');
        var routing = r.body.routing || {};
        document.getElementById('list-area').innerHTML =
          '<table><tr><th>ID</th><th>Nama</th><th>Kota</th><th>Shard asal</th></tr>' + rows + '</table>' +
          '<p class="hint">Scatter-gather ke ' + esc((routing.shards_queried || []).join(', ')) +
          (routing.partial ? '. Hasil parsial, offline: ' + esc((routing.shards_offline || []).join(', ')) : '') + '.</p>';
      }).catch(function () {
        document.getElementById('list-area').innerHTML = '<p class="hint">Daftar customer tidak dapat dimuat.</p>';
      }).then(done, done);
    }

    function loadProducts() {
      var btn = document.getElementById('btn-products');
      var done = busy(btn, 'Memuat...');
      api('/products?limit=5').then(function (r) {
        showJson(r.body);
        var rows = (r.body.data || []).map(function (p) {
          return '<tr><td>' + num(p.id) + '</td><td>' + esc(p.name) + '</td><td>' +
            num(p.price) + '</td><td>' + num(p.stock) + '</td></tr>';
        }).join('');
        var routing = r.body.routing || {};
        document.getElementById('list-area').innerHTML =
          '<table><tr><th>ID</th><th>Produk</th><th>Harga</th><th>Stok katalog</th></tr>' + rows + '</table>' +
          '<p class="hint">Baca replika katalog, dilayani oleh ' + esc(routing.served_by || '-') +
          '. Stok otoritatif diperiksa saat checkout di shard pemilik produk.</p>';
      }).catch(function () {
        document.getElementById('list-area').innerHTML = '<p class="hint">Daftar produk tidak dapat dimuat.</p>';
      }).then(done, done);
    }

    function transfer() {
      var btn = document.getElementById('btn-transfer');
      var box = document.getElementById('transfer-summary');
      var payload = {
        from: Number(document.getElementById('tf-from').value),
        to: Number(document.getElementById('tf-to').value),
        amount: Number(document.getElementById('tf-amount').value)
      };
      var done = busy(btn, 'Memproses...');
      api('/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function (r) {
        showJson(r.body);
        var b = r.body;
        if (b.status === 'COMMITTED') {
          box.innerHTML = '<span class="status-ok">COMMITTED</span> (' + esc(b.mode) + '). ' +
            'Saldo customer ' + num(b.from.customer_id) + ' di ' + esc(b.from.shard) + ' menjadi <b>' + num(b.from.balance) + '</b>, ' +
            'saldo customer ' + num(b.to.customer_id) + ' di ' + esc(b.to.shard) + ' menjadi <b>' + num(b.to.balance) + '</b>.' +
            stepsHtml(b.steps);
          loadStatus();
        } else {
          box.innerHTML = '<span class="status-bad">ABORTED:</span> ' + esc(b.error || 'Transfer dibatalkan') +
            stepsHtml(b.steps);
        }
      }).catch(function () {
        box.innerHTML = '<span class="status-bad">Gagal:</span> aplikasi tidak dapat dijangkau.';
      }).then(done, done);
    }

    function checkout() {
      var btn = document.getElementById('btn-checkout');
      var box = document.getElementById('checkout-summary');
      var payload = {
        customer_id: Number(document.getElementById('co-customer').value),
        product_id: Number(document.getElementById('co-product').value),
        qty: Number(document.getElementById('co-qty').value)
      };
      var done = busy(btn, 'Memproses...');
      api('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function (r) {
        showJson(r.body);
        var b = r.body;
        if (b.saga_status === 'CONFIRMED' && b.data) {
          box.innerHTML = '<span class="status-ok">CONFIRMED</span>. Order <b>' + esc(b.data.id) + '</b> ' +
            'total <b>' + num(b.data.total) + '</b>, customer di ' + esc(b.customer_shard) +
            ', stok produk di ' + esc(b.product_owner_shard) + '.' + stepsHtml(b.steps);
          loadStatus();
        } else {
          var comp = (b.compensation || []).map(function (c) {
            return { phase: 'kompensasi ' + c.action, shard: c.shard, status: c.status, detail: c.detail };
          });
          box.innerHTML = '<span class="status-bad">' + esc(b.saga_status || 'GAGAL') + ':</span> ' +
            esc(b.error || 'Checkout gagal') + stepsHtml((b.steps || []).concat(comp));
        }
      }).catch(function () {
        box.innerHTML = '<span class="status-bad">Gagal:</span> aplikasi tidak dapat dijangkau.';
      }).then(done, done);
    }

    document.getElementById('btn-refresh').addEventListener('click', loadStatus);
    document.getElementById('btn-lookup').addEventListener('click', lookup);
    document.getElementById('btn-customers').addEventListener('click', loadCustomers);
    document.getElementById('btn-products').addEventListener('click', loadProducts);
    document.getElementById('btn-transfer').addEventListener('click', transfer);
    document.getElementById('btn-checkout').addEventListener('click', checkout);
    loadStatus();
  </script>
</body>
</html>`);
});

app.get('/health', asyncHandler(async (req, res) => {
  const shards = await Promise.all(activeShards.map(checkShard));
  const up = shards.filter((shard) => shard.status === 'up').length;
  res.status(up === 0 ? 503 : 200).json({
    status: up === shards.length ? 'ok' : 'degraded',
    shard_count: SHARD_COUNT,
    shards_up: up,
    shards,
  });
}));

// Query satu shard: routing langsung berdasarkan customer_id.
app.get('/customers/:id', asyncHandler(async (req, res) => {
  const customerId = parsePositiveInt(req.params.id, 'customer_id');
  const shard = shardById(customerId);

  let result;
  try {
    result = await shard.pool.query(
      `SELECT c.id, c.name, c.email, c.city, c.region, a.balance
         FROM customers c
         LEFT JOIN accounts a ON a.customer_id = c.id
        WHERE c.id = $1`,
      [customerId],
    );
  } catch (err) {
    return res.status(503).json({
      error: `Shard pemilik customer ${customerId} (${shard.name}) tidak dapat dijangkau. Data tidak dikarang dari shard lain.`,
      customer_id: customerId,
      shard: shard.name,
      detail: formatError(err),
    });
  }

  if (result.rowCount === 0) {
    return res.status(404).json({
      error: `Customer ${customerId} tidak ditemukan`,
      customer_id: customerId,
      shard: shard.name,
    });
  }

  return res.json({
    data: result.rows[0],
    routing: {
      type: 'single-shard',
      shard: shard.name,
      shard_index: shard.index,
      rule: `md5(customer_id) mod ${SHARD_COUNT} (hash sharding, Modul 1)`,
    },
  });
}));

// Scatter-gather: query semua shard aktif secara paralel, lalu gabungkan.
// Jika satu shard mati, hasil parsial dikembalikan secara eksplisit.
app.get('/customers', asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req);
  const fetchPerShard = limit + offset;

  const settled = await Promise.allSettled(
    activeShards.map(async (shard) => {
      const result = await shard.pool.query(
        `SELECT id, name, email, city
           FROM customers
          ORDER BY id ASC
          LIMIT $1`,
        [fetchPerShard],
      );
      return result.rows.map((row) => ({ ...row, shard: shard.name }));
    }),
  );

  const rows = [];
  const shardsQueried = [];
  const shardsOffline = [];

  settled.forEach((item, index) => {
    const shard = activeShards[index];
    if (item.status === 'fulfilled') {
      shardsQueried.push(shard.name);
      rows.push(...item.value);
    } else {
      shardsOffline.push(shard.name);
    }
  });

  rows.sort((a, b) => a.id - b.id);
  const page = rows.slice(offset, offset + limit);

  res.status(shardsOffline.length === activeShards.length ? 503 : 200).json({
    data: page,
    pagination: { limit, offset, returned: page.length },
    routing: {
      type: 'scatter-gather',
      shard_count: SHARD_COUNT,
      shards_queried: shardsQueried,
      shards_offline: shardsOffline,
      partial: shardsOffline.length > 0,
    },
  });
}));

// Baca replika katalog: coba shard secara berurutan sampai ada yang menjawab.
// Stok yang tampil di daftar ini adalah stok replika katalog. Stok yang
// otoritatif untuk checkout diperiksa pada shard pemilik produk.
app.get('/products', asyncHandler(async (req, res) => {
  const { limit, offset } = parsePagination(req);
  const attempts = [];

  for (const shard of activeShards) {
    try {
      const result = await shard.pool.query(
        `SELECT id, name, price, stock
           FROM products
          ORDER BY id ASC
          LIMIT $1 OFFSET $2`,
        [limit, offset],
      );
      return res.json({
        data: result.rows,
        pagination: { limit, offset, returned: result.rowCount },
        routing: {
          type: 'replica-read',
          served_by: shard.name,
          attempts,
          note: 'Stok daftar adalah stok replika katalog; stok otoritatif diperiksa saat checkout pada shard pemilik produk.',
        },
      });
    } catch (err) {
      attempts.push({ shard: shard.name, error: formatError(err) });
    }
  }

  return res.status(503).json({
    error: 'Semua replika katalog produk tidak dapat dijangkau',
    attempts,
  });
}));

// Agregasi lintas shard: agregat dihitung di tiap shard, lalu digabungkan.
// Rata-rata global dihitung berbobot dari total revenue dan jumlah order,
// bukan rata-rata dari rata-rata tiap shard.
app.get('/stats/revenue', asyncHandler(async (req, res) => {
  const settled = await Promise.allSettled(
    activeShards.map(async (shard) => {
      const result = await shard.pool.query(
        `SELECT
           COUNT(*)::INTEGER AS total_orders,
           COALESCE(SUM(total), 0)::NUMERIC AS total_revenue
         FROM orders
         WHERE status = 'CONFIRMED'`,
      );
      const row = result.rows[0];
      return {
        shard: shard.name,
        total_orders: Number(row.total_orders),
        total_revenue: Number(row.total_revenue),
      };
    }),
  );

  const perShard = [];
  const shardsOffline = [];
  settled.forEach((item, index) => {
    if (item.status === 'fulfilled') perShard.push(item.value);
    else shardsOffline.push(activeShards[index].name);
  });

  const totalOrders = perShard.reduce((sum, row) => sum + row.total_orders, 0);
  const totalRevenue = perShard.reduce((sum, row) => sum + row.total_revenue, 0);

  res.status(shardsOffline.length === activeShards.length ? 503 : 200).json({
    data: {
      total_orders: totalOrders,
      total_revenue: totalRevenue,
      avg_order_value: totalOrders === 0 ? 0 : totalRevenue / totalOrders,
      currency: 'IDR',
    },
    per_shard: perShard,
    routing: {
      type: 'cross-shard-aggregation',
      shards_queried: perShard.map((row) => row.shard),
      shards_offline: shardsOffline,
      partial: shardsOffline.length > 0,
    },
  });
}));

app.get('/orders', asyncHandler(async (req, res) => {
  if (req.query.customer_id === undefined) {
    return res.status(400).json({
      error: 'Parameter customer_id wajib diisi, contoh: /orders?customer_id=7',
    });
  }
  const customerId = parsePositiveInt(req.query.customer_id, 'customer_id');
  const { limit, offset } = parsePagination(req);
  const shard = shardById(customerId);

  try {
    const result = await shard.pool.query(
      `SELECT id, customer_id, product_id, qty, total, status, created_at
         FROM orders
        WHERE customer_id = $1
        ORDER BY created_at DESC, id DESC
        LIMIT $2 OFFSET $3`,
      [customerId, limit, offset],
    );
    return res.json({
      data: result.rows,
      pagination: { limit, offset, returned: result.rowCount },
      routing: { type: 'single-shard', shard: shard.name },
    });
  } catch (err) {
    return res.status(503).json({
      error: `Shard pemilik customer ${customerId} (${shard.name}) tidak dapat dijangkau`,
      detail: formatError(err),
    });
  }
}));

// ---------------------------------------------------------------------------
// Endpoint sesuai modul praktikum: POST /customers (Modul 1),
// POST /products dan GET /stats (Modul 2), GET /total-balance (Modul 3),
// POST /transfer Two-Phase Commit (Modul 4).
// ---------------------------------------------------------------------------

function parseAmount(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    const err = new Error(`${field} harus berupa angka positif`);
    err.statusCode = 400;
    throw err;
  }
  return number;
}

let gidCounter = 0;
function makeGid(prefix) {
  gidCounter += 1;
  // GID hanya huruf, angka, dan underscore agar aman dipakai sebagai
  // literal pada PREPARE TRANSACTION / COMMIT PREPARED (parameter $1
  // tidak diterima PostgreSQL untuk perintah tersebut).
  return `${prefix}_${Date.now()}_${gidCounter}_${Math.floor(Math.random() * 1e9)}`;
}

/**
 * Koordinator Two-Phase Commit generik (Modul 4).
 * participants: [{ shard, work(client) }] — work menjalankan perubahan
 * lokal di dalam transaksi client tersebut.
 *
 * Fase prepare: BEGIN + work + PREPARE TRANSACTION di tiap partisipan.
 * Bila ada partisipan yang gagal (vote NO), semua yang sudah prepared
 * di-ROLLBACK PREPARED dan yang belum prepared di-ROLLBACK, sehingga
 * tidak ada transaksi menggantung di pg_prepared_xacts.
 * Fase commit: COMMIT PREPARED di semua partisipan.
 */
async function twoPhaseCommit(prefix, participants, steps) {
  const prepared = [];
  const clients = [];

  try {
    for (const participant of participants) {
      const client = await participant.shard.pool.connect();
      clients.push({ ...participant, client });
      await client.query('BEGIN');
      const result = await participant.work(client);
      participant.result = result;
      const gid = makeGid(prefix);
      await client.query(`PREPARE TRANSACTION '${gid}'`);
      prepared.push({ shard: participant.shard, gid });
      steps.push({
        phase: 'prepare',
        shard: participant.shard.name,
        status: 'YES',
        gid,
        detail: participant.prepareDetail || 'Partisipan siap commit',
      });
    }
  } catch (err) {
    steps.push({
      phase: 'prepare',
      status: 'NO',
      detail: formatError(err),
    });
    // Abort: rollback prepared yang sudah terbentuk, rollback sisanya.
    for (const item of prepared) {
      try {
        await item.shard.pool.query(`ROLLBACK PREPARED '${item.gid}'`);
        steps.push({ phase: 'abort', shard: item.shard.name, status: 'ok', gid: item.gid });
      } catch (rollbackErr) {
        steps.push({
          phase: 'abort', shard: item.shard.name, status: 'failed',
          gid: item.gid, detail: formatError(rollbackErr),
        });
      }
    }
    for (const item of clients) {
      try { await item.client.query('ROLLBACK'); } catch (ignored) { /* sudah prepared/selesai */ }
    }
    const abortErr = new Error(formatError(err));
    abortErr.statusCode = err.statusCode || 409;
    abortErr.steps = steps;
    throw abortErr;
  } finally {
    for (const item of clients) item.client.release();
  }

  const commitFailures = [];
  for (const item of prepared) {
    try {
      await item.shard.pool.query(`COMMIT PREPARED '${item.gid}'`);
      steps.push({ phase: 'commit', shard: item.shard.name, status: 'ok', gid: item.gid });
    } catch (err) {
      commitFailures.push({ shard: item.shard.name, gid: item.gid, error: formatError(err) });
      steps.push({
        phase: 'commit', shard: item.shard.name, status: 'failed',
        gid: item.gid, detail: formatError(err),
      });
    }
  }
  if (commitFailures.length > 0) {
    const err = new Error(
      'Sebagian COMMIT PREPARED gagal; transaksi prepared yang tersisa ' +
      'berstatus in-doubt dan harus diselesaikan manual dari pg_prepared_xacts',
    );
    err.statusCode = 500;
    err.steps = steps;
    err.commitFailures = commitFailures;
    throw err;
  }
  return participants.map((participant) => participant.result);
}

// Modul 1: tambah customer + account pada shard hash-nya.
app.post('/customers', asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.body && req.body.id, 'id');
  const name = req.body && req.body.name;
  if (!name || typeof name !== 'string') {
    return res.status(400).json({ error: 'name wajib diisi' });
  }
  const region = (req.body && (req.body.region || req.body.city)) || 'Sukabumi';
  const email = (req.body && req.body.email) || `customer${id}@example.test`;
  const balance = req.body && req.body.balance !== undefined
    ? Number(req.body.balance) : 1000;
  if (!Number.isFinite(balance) || balance < 0) {
    return res.status(400).json({ error: 'balance harus angka >= 0' });
  }
  const shard = shardById(id);
  const client = await shard.pool.connect().catch((err) => {
    err.statusCode = 503;
    throw err;
  });
  try {
    await client.query('BEGIN');
    const inserted = await client.query(
      `INSERT INTO customers (id, name, email, city, region)
       VALUES ($1, $2, $3, $4, $4)
       RETURNING id, name, email, city, region`,
      [id, name, email, region],
    );
    await client.query(
      'INSERT INTO accounts (customer_id, balance) VALUES ($1, $2)',
      [id, balance],
    );
    await client.query('COMMIT');
    return res.status(201).json({
      data: { ...inserted.rows[0], balance },
      routing: { type: 'hash-sharding', shard: shard.name, shard_index: shard.index },
    });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (ignored) { /* abaikan */ }
    const status = err.code === '23505' ? 409 : 503;
    return res.status(status).json({
      error: status === 409
        ? `Customer ${id} sudah ada pada ${shard.name}`
        : `Gagal menulis customer pada ${shard.name}`,
      shard: shard.name,
      detail: formatError(err),
    });
  } finally {
    client.release();
  }
}));

// Modul 2: tulis produk ke SEMUA replika secara atomik dengan 2PC.
// Bila satu replika menolak (misalnya id duplikat) atau mati, tidak ada
// replika yang berubah; tidak ada data yang tertinggal di satu shard saja.
app.post('/products', asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.body && req.body.id, 'id');
  const name = req.body && req.body.name;
  if (!name || typeof name !== 'string') {
    return res.status(400).json({ error: 'name wajib diisi' });
  }
  const price = parseAmount(req.body && req.body.price, 'price');
  const stock = req.body && req.body.stock !== undefined
    ? Number(req.body.stock) : 0;
  if (!Number.isInteger(stock) || stock < 0) {
    return res.status(400).json({ error: 'stock harus bilangan bulat >= 0' });
  }

  const steps = [];
  try {
    await twoPhaseCommit('product', activeShards.map((shard) => ({
      shard,
      prepareDetail: `Insert produk ${id} pada replika ${shard.name}`,
      work: async (client) => {
        await client.query(
          'INSERT INTO products (id, name, price, stock) VALUES ($1, $2, $3, $4)',
          [id, name, price, stock],
        );
      },
    })), steps);
  } catch (err) {
    return res.status(err.statusCode || 409).json({
      error: 'Penulisan produk ke semua replika dibatalkan; tidak ada replika yang berubah',
      detail: formatError(err),
      steps,
    });
  }

  return res.status(201).json({
    data: { id, name, price, stock },
    routing: {
      type: 'replicated-write-2pc',
      replicas: activeShards.map((shard) => shard.name),
    },
    steps,
  });
}));

// Modul 1/3: sebaran data per shard.
app.get('/stats', asyncHandler(async (req, res) => {
  const settled = await Promise.allSettled(
    activeShards.map(async (shard) => {
      const result = await shard.pool.query(
        `SELECT
           (SELECT COUNT(*) FROM customers)::INTEGER AS customers,
           (SELECT COUNT(*) FROM accounts)::INTEGER AS accounts,
           (SELECT COUNT(*) FROM orders)::INTEGER AS orders,
           (SELECT COUNT(*) FROM products)::INTEGER AS products`,
      );
      return { shard: shard.name, ...result.rows[0] };
    }),
  );
  const perShard = [];
  const shardsOffline = [];
  settled.forEach((item, index) => {
    if (item.status === 'fulfilled') perShard.push(item.value);
    else shardsOffline.push(activeShards[index].name);
  });
  const totals = perShard.reduce(
    (acc, row) => ({
      customers: acc.customers + row.customers,
      accounts: acc.accounts + row.accounts,
      orders: acc.orders + row.orders,
      products_per_replica: row.products,
    }),
    { customers: 0, accounts: 0, orders: 0, products_per_replica: 0 },
  );
  res.status(shardsOffline.length === activeShards.length ? 503 : 200).json({
    shard_count: SHARD_COUNT,
    per_shard: perShard,
    totals,
    partial: shardsOffline.length > 0,
    shards_offline: shardsOffline,
  });
}));

// Modul 3: agregasi saldo lintas shard (map di tiap shard, reduce di app).
app.get('/total-balance', asyncHandler(async (req, res) => {
  const settled = await Promise.allSettled(
    activeShards.map(async (shard) => {
      const result = await shard.pool.query(
        'SELECT COALESCE(SUM(balance), 0)::NUMERIC AS s FROM accounts',
      );
      return { shard: shard.name, balance: Number(result.rows[0].s) };
    }),
  );
  const perShard = [];
  const shardsOffline = [];
  settled.forEach((item, index) => {
    if (item.status === 'fulfilled') perShard.push(item.value);
    else shardsOffline.push(activeShards[index].name);
  });
  res.status(shardsOffline.length === activeShards.length ? 503 : 200).json({
    total: perShard.reduce((sum, row) => sum + row.balance, 0),
    per_shard: perShard,
    partial: shardsOffline.length > 0,
    shards_offline: shardsOffline,
  });
}));

// Modul 4: transfer saldo lintas shard dengan Two-Phase Commit.
// Saldo kurang = vote NO pada fase prepare, kedua saldo tidak berubah,
// dan tidak ada transaksi prepared yang tertinggal. Transfer dalam satu
// shard cukup memakai satu transaksi lokal (tanpa 2PC).
app.post('/transfer', asyncHandler(async (req, res) => {
  const from = parsePositiveInt(req.body && req.body.from, 'from');
  const to = parsePositiveInt(req.body && req.body.to, 'to');
  const amount = parseAmount(req.body && req.body.amount, 'amount');
  if (from === to) {
    return res.status(400).json({ error: 'from dan to tidak boleh sama' });
  }
  const fromShard = shardById(from);
  const toShard = shardById(to);
  const steps = [];

  async function debit(client) {
    const result = await client.query(
      `UPDATE accounts SET balance = balance - $1
        WHERE customer_id = $2 AND balance >= $1
        RETURNING balance`,
      [amount, from],
    );
    if (result.rowCount === 0) {
      const exists = await client.query(
        'SELECT balance FROM accounts WHERE customer_id = $1', [from],
      );
      const err = new Error(exists.rowCount === 0
        ? `Account customer ${from} tidak ditemukan`
        : `Saldo customer ${from} tidak mencukupi untuk transfer ${amount}`);
      err.statusCode = exists.rowCount === 0 ? 404 : 409;
      throw err;
    }
    return Number(result.rows[0].balance);
  }

  async function credit(client) {
    const result = await client.query(
      `UPDATE accounts SET balance = balance + $1
        WHERE customer_id = $2
        RETURNING balance`,
      [amount, to],
    );
    if (result.rowCount === 0) {
      const err = new Error(`Account customer ${to} tidak ditemukan`);
      err.statusCode = 404;
      throw err;
    }
    return Number(result.rows[0].balance);
  }

  try {
    if (fromShard.name === toShard.name) {
      const client = await fromShard.pool.connect();
      try {
        await client.query('BEGIN');
        const fromBalance = await debit(client);
        const toBalance = await credit(client);
        await client.query('COMMIT');
        steps.push({
          phase: 'local-transaction', shard: fromShard.name, status: 'ok',
          detail: 'Kedua account satu shard; 2PC tidak diperlukan',
        });
        return res.json({
          status: 'COMMITTED', mode: 'single-shard',
          from: { customer_id: from, shard: fromShard.name, balance: fromBalance },
          to: { customer_id: to, shard: toShard.name, balance: toBalance },
          amount, steps,
        });
      } catch (err) {
        try { await client.query('ROLLBACK'); } catch (ignored) { /* abaikan */ }
        throw err;
      } finally {
        client.release();
      }
    }

    const [fromBalance, toBalance] = await twoPhaseCommit('transfer', [
      {
        shard: fromShard,
        prepareDetail: `Debit ${amount} dari customer ${from}`,
        work: debit,
      },
      {
        shard: toShard,
        prepareDetail: `Kredit ${amount} ke customer ${to}`,
        work: credit,
      },
    ], steps);

    return res.json({
      status: 'COMMITTED', mode: 'two-phase-commit', cross_shard: true,
      from: { customer_id: from, shard: fromShard.name, balance: fromBalance },
      to: { customer_id: to, shard: toShard.name, balance: toBalance },
      amount, steps,
    });
  } catch (err) {
    return res.status(err.statusCode || 503).json({
      status: 'ABORTED',
      error: formatError(err),
      from: { customer_id: from, shard: fromShard.name },
      to: { customer_id: to, shard: toShard.name },
      amount,
      steps: err.steps || steps,
    });
  }
}));

/**
 * Saga checkout lintas shard.
 *
 * Langkah:
 * 1. Buat order PENDING pada shard customer.
 * 2. Reservasi stok secara atomik pada shard pemilik produk:
 *      UPDATE products SET stock = stock - qty
 *       WHERE id = product_id AND stock >= qty
 * 3. Konfirmasi order menjadi CONFIRMED pada shard customer.
 *
 * Kompensasi bila langkah setelah pembuatan order gagal:
 * - order diubah menjadi CANCELLED;
 * - bila stok sudah tereservasi, stok dikembalikan pada shard pemilik produk.
 *
 * Demo kegagalan (hanya untuk presentasi/pengujian):
 *   { "simulate_fail": "after_pending" }
 *   { "simulate_fail": "after_reserve" }
 */
app.post('/orders', asyncHandler(async (req, res) => {
  const customerId = parsePositiveInt(req.body && req.body.customer_id, 'customer_id');
  const productId = parsePositiveInt(req.body && req.body.product_id, 'product_id');
  const qty = parsePositiveInt(req.body && req.body.qty, 'qty');
  const simulateFail = req.body && req.body.simulate_fail;

  if (simulateFail && !['after_pending', 'after_reserve'].includes(simulateFail)) {
    return res.status(400).json({
      error: 'simulate_fail hanya boleh "after_pending" atau "after_reserve"',
    });
  }

  const customerShard = shardById(customerId);
  const productShard = shardById(productId);
  const steps = [];
  let order = null;
  let stockReserved = false;

  function logStep(step, status, shard, detail) {
    steps.push({ step, status, shard: shard.name, detail });
  }

  async function compensate(reason) {
    const compensation = [];

    if (stockReserved) {
      try {
        await productShard.pool.query(
          'UPDATE products SET stock = stock + $1 WHERE id = $2',
          [qty, productId],
        );
        compensation.push({
          action: 'restock',
          shard: productShard.name,
          status: 'ok',
          detail: `Stok produk ${productId} dikembalikan sebanyak ${qty}`,
        });
        stockReserved = false;
      } catch (err) {
        compensation.push({
          action: 'restock',
          shard: productShard.name,
          status: 'failed',
          detail: formatError(err),
        });
      }
    }

    if (order) {
      try {
        const cancelled = await customerShard.pool.query(
          `UPDATE orders
              SET status = 'CANCELLED'
            WHERE id = $1 AND status = 'PENDING'
            RETURNING id, customer_id, product_id, qty, total, status, created_at`,
          [order.id],
        );
        if (cancelled.rowCount > 0) order = cancelled.rows[0];
        compensation.push({
          action: 'cancel_order',
          shard: customerShard.name,
          status: 'ok',
          detail: `Order ${order.id} diubah menjadi CANCELLED`,
        });
      } catch (err) {
        compensation.push({
          action: 'cancel_order',
          shard: customerShard.name,
          status: 'failed',
          detail: formatError(err),
        });
      }
    }

    const compensationFailed = compensation.some((item) => item.status === 'failed');
    return res.status(compensationFailed ? 500 : 409).json({
      error: reason,
      saga_status: compensationFailed ? 'COMPENSATION_FAILED' : 'COMPENSATED',
      order,
      customer_shard: customerShard.name,
      product_owner_shard: productShard.name,
      steps,
      compensation,
    });
  }

  // Validasi awal sebelum order dibuat. Belum ada yang perlu dikompensasi
  // bila tahap ini gagal.
  let customer;
  let product;
  try {
    const customerResult = await customerShard.pool.query(
      'SELECT id, name, email, city FROM customers WHERE id = $1',
      [customerId],
    );
    if (customerResult.rowCount === 0) {
      return res.status(404).json({
        error: `Customer ${customerId} tidak ditemukan`,
        shard: customerShard.name,
        steps,
      });
    }
    customer = customerResult.rows[0];

    const productResult = await productShard.pool.query(
      'SELECT id, name, price, stock FROM products WHERE id = $1',
      [productId],
    );
    if (productResult.rowCount === 0) {
      return res.status(404).json({
        error: `Produk ${productId} tidak ditemukan pada shard pemiliknya`,
        shard: productShard.name,
        steps,
      });
    }
    product = productResult.rows[0];
  } catch (err) {
    return res.status(503).json({
      error: 'Validasi checkout gagal karena shard tidak dapat dijangkau; order belum dibuat',
      customer_shard: customerShard.name,
      product_owner_shard: productShard.name,
      detail: formatError(err),
      steps,
    });
  }

  const total = Number(product.price) * qty;

  // Langkah 1: order PENDING pada shard customer (colocated dengan customer).
  try {
    const inserted = await customerShard.pool.query(
      `INSERT INTO orders (customer_id, product_id, qty, total, status)
       VALUES ($1, $2, $3, $4, 'PENDING')
       RETURNING id, customer_id, product_id, qty, total, status, created_at`,
      [customerId, productId, qty, total],
    );
    order = inserted.rows[0];
    logStep(1, 'ok', customerShard, `Order ${order.id} dibuat dengan status PENDING`);
  } catch (err) {
    return res.status(503).json({
      error: 'Gagal membuat order PENDING; belum ada stok yang diubah',
      detail: formatError(err),
      steps,
    });
  }

  if (simulateFail === 'after_pending') {
    logStep(2, 'simulated_failure', productShard, 'Kegagalan demo setelah order PENDING (simulate_fail=after_pending)');
    return compensate('Kegagalan simulasi setelah order PENDING; Saga menjalankan kompensasi');
  }

  // Langkah 2: reservasi stok atomik pada shard pemilik produk.
  // Syarat stock >= qty pada UPDATE yang sama mencegah stok menjadi negatif
  // dan mencegah dua checkout bersamaan menjual stok terakhir dua kali.
  try {
    const reserved = await productShard.pool.query(
      `UPDATE products
          SET stock = stock - $1
        WHERE id = $2 AND stock >= $1
        RETURNING id, stock`,
      [qty, productId],
    );

    if (reserved.rowCount === 0) {
      logStep(2, 'failed', productShard, `Stok produk ${productId} tidak mencukupi untuk qty ${qty}`);
      return compensate(`Stok produk ${productId} tidak mencukupi; order dibatalkan melalui kompensasi Saga`);
    }

    stockReserved = true;
    logStep(
      2,
      'ok',
      productShard,
      `Stok produk ${productId} tereservasi sebanyak ${qty}; stok otoritatif tersisa ${reserved.rows[0].stock}`,
    );
  } catch (err) {
    logStep(2, 'failed', productShard, formatError(err));
    return compensate('Reservasi stok gagal; order dibatalkan melalui kompensasi Saga');
  }

  if (simulateFail === 'after_reserve') {
    logStep(3, 'simulated_failure', customerShard, 'Kegagalan demo setelah stok tereservasi (simulate_fail=after_reserve)');
    return compensate('Kegagalan simulasi setelah reservasi stok; Saga mengembalikan stok dan membatalkan order');
  }

  // Langkah 3: konfirmasi order pada shard customer.
  try {
    const confirmed = await customerShard.pool.query(
      `UPDATE orders
          SET status = 'CONFIRMED'
        WHERE id = $1 AND status = 'PENDING'
        RETURNING id, customer_id, product_id, qty, total, status, created_at`,
      [order.id],
    );
    if (confirmed.rowCount === 0) {
      throw new Error(`Order ${order.id} tidak lagi berstatus PENDING`);
    }
    order = confirmed.rows[0];
    logStep(3, 'ok', customerShard, `Order ${order.id} dikonfirmasi`);
  } catch (err) {
    logStep(3, 'failed', customerShard, formatError(err));
    return compensate('Konfirmasi order gagal; Saga mengembalikan stok dan membatalkan order');
  }

  return res.status(201).json({
    data: order,
    customer,
    product: { id: product.id, name: product.name, price: product.price },
    saga_status: 'CONFIRMED',
    customer_shard: customerShard.name,
    product_owner_shard: productShard.name,
    cross_shard: customerShard.name !== productShard.name,
    steps,
  });
}));

app.use((req, res) => {
  res.status(404).json({ error: `Endpoint ${req.method} ${req.path} tidak ditemukan` });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: formatError(err) || 'Kesalahan internal server' });
});

module.exports = app;
