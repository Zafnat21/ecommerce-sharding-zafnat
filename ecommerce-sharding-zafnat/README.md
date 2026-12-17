# E-Commerce Database Terdistribusi dengan 3 Shard

**Nama:** Zafnat Paaneah Matusal
**NIM:** 2330511002
**Kelas:** 7A
**Mata kuliah:** Komputasi Paralel dan Terdistribusi

Aplikasi web e-commerce berbasis database terdistribusi: 3 shard PostgreSQL
dijalankan dengan Docker Compose, hash sharding MD5, replikasi katalog
produk, query scatter-gather, agregasi lintas shard, transfer saldo dengan
Two-Phase Commit (2PC), dan checkout dengan pola Saga.

> **Keterangan sumber:** proyek ini diadaptasi dari *Buku Petunjuk Praktikum
> Distributed Database Management System (DDBMS)*, Modul 0 sampai 6 dan
> bagian tugas, serta materi teori DDBMS (fragmentasi, replikasi,
> query terdistribusi, 2PC, CAP/PACELC). Domain, jumlah shard, data seed,
> Saga checkout, dan benchmark adalah pengembangan untuk tugas ini.

## Ringkasan Sistem

- 1 container aplikasi Express pada `http://localhost:3000`.
- 3 container PostgreSQL 16 Alpine: `shard1` (host port 5433), `shard2`
  (5434), `shard3` (5435). Setiap shard mengaktifkan
  `max_prepared_transactions=10` agar `PREPARE TRANSACTION` (dasar 2PC)
  dapat dipakai, sesuai Modul 0 dan 4.
- Mode `SHARD_COUNT=1`, `2`, atau `3` untuk perbandingan benchmark.
  Aplikasi merutekan query ke N shard pertama; seed membersihkan ketiga
  shard fisik lalu mendistribusikan ulang data, sehingga perbandingan
  1, 2, dan 3 shard adalah perbandingan nyata, bukan sekadar label.
- Data seed deterministik: 900 customer, 900 account saldo 1000
  (total saldo selalu 900000), 60 produk per replika, 600 order historis.

## Arsitektur

```text
Browser / curl / autocannon
        |
        v
Express API :3000  (router hash, scatter-gather, koordinator 2PC, Saga)
   |            |            |
   v            v            v
shard1       shard2       shard3     PostgreSQL 16 Alpine
:5433        :5434        :5435      (port host; di Compose 5432)
```

Lapisan aplikasi berperan sebagai DDBMS ringan seperti pada materi:
*query router* (hash routing dan scatter-gather), *global transaction
manager* (koordinator 2PC dan Saga), sedangkan tiap shard adalah local
DBMS yang berdiri sendiri. Transparansi lokasi dicapai di lapisan router:
klien cukup memanggil endpoint, tidak perlu tahu data ada di shard mana.

## Strategi Fragmentasi dan Alokasi

Routing memakai **hash sharding** seperti Modul 1:

```text
shardIndex = md5(String(customer_id)) 8 digit hex pertama mod SHARD_COUNT
```

Hash dipakai, bukan `id % N` polos, agar ID yang berpola (misalnya hanya
ID genap) tidak menumpuk di satu shard dan menimbulkan hotspot. Contoh
customer 7: mode 1 shard di `shard1`, mode 2 di `shard2`, mode 3 di
`shard1`. Sebaran 900 customer mode 3 adalah 308 / 281 / 311; mode 2
adalah 449 / 451.

| Tabel | Strategi | Kunci / alasan |
|---|---|---|
| `customers` | Fragmentasi horizontal, hash sharding | `customer_id`; tabel besar dan tumbuh cepat |
| `accounts` | Hash sharding, dikolokasikan dengan customer | `customer_id` yang sama, sehingga saldo dan pemiliknya selalu satu shard |
| `orders` | Hash sharding mengikuti customer | `customer_id`; riwayat order satu customer cukup query satu shard |
| `products` | Replikasi penuh ke semua shard aktif | Tabel referensi kecil, sering dibaca dan di-JOIN; JOIN order-produk bisa lokal |
| Stok produk | Otoritatif pada shard pemilik `hash(product_id) mod N` | Mencegah stok terakhir terjual dua kali oleh checkout bersamaan |

Fragmentasi horizontal memenuhi tiga aturan kebenaran: *completeness*
(setiap customer ada di tepat satu fragmen dan union semua fragmen adalah
900 customer), *reconstruction* (tabel utuh adalah UNION antar shard,
seperti hasil scatter-gather `GET /customers`), dan *disjointness* (satu
baris customer hanya ada di satu shard, dapat dibuktikan dengan `psql`
langsung ke tiap shard).

ID order memakai **UUID** (`gen_random_uuid()`), bukan SERIAL per shard,
agar ID dari shard berbeda tidak bertabrakan, sesuai peringatan materi
bagian 9.5.

## Skema Database

Skema yang sama ada di `init.sql` (dijalankan PostgreSQL pada volume baru
melalui `/docker-entrypoint-initdb.d/`) dan dipastikan oleh `src/db.js`;
data diisi `src/seed.js`. Semua pernyataan `CREATE TABLE IF NOT EXISTS`,
sehingga init dan seed tidak bentrok.

```sql
customers(id, name, email, city, region)
accounts(customer_id, balance CHECK balance >= 0)
products(id, name, price, stock)
orders(id UUID, customer_id, product_id, qty, total, status, created_at)
```

## Cara Menjalankan di WSL

Prasyarat: Docker dan Docker Compose di WSL, folder proyek sudah diekstrak.

Menjalankan aplikasi dan tiga shard mode 3:

```bash
SHARD_COUNT=3 docker compose up -d --build
```

Memeriksa container:

```bash
docker compose ps
```

Mengisi data seed:

```bash
docker compose exec -e SHARD_COUNT=3 app npm run seed
```

Memeriksa aplikasi:

```bash
curl http://localhost:3000/health
```

### Dashboard web

Buka `http://localhost:3000/` di browser. Halaman depan adalah dashboard
yang memanggil endpoint yang sama: kartu status tiap shard beserta sebaran
data dan total saldo, pencarian customer (query satu shard), daftar customer
(scatter-gather) dan produk (baca replika katalog), form transfer saldo
dengan Two-Phase Commit, serta form checkout dengan Saga. Hasil panggilan
terakhir ditampilkan sebagai JSON di bagian bawah halaman. Dashboard hanya
tampilan; logika sharding, 2PC, dan Saga tetap berada di endpoint API.

Memeriksa parameter 2PC aktif pada shard1:

```bash
docker compose exec shard1 psql -U ecommerce -d ecommerce -c "SHOW max_prepared_transactions;"
```

Menghentikan aplikasi (data volume tetap ada):

```bash
docker compose down
```

Menghentikan dan menghapus volume (mulai bersih dari nol):

```bash
docker compose down -v
```

## Endpoint dan Contoh Query

### Kesehatan dan sebaran data

```bash
curl http://localhost:3000/health
```

```bash
curl http://localhost:3000/stats
```

`/stats` menampilkan jumlah customers, accounts, orders, dan products per
shard (Modul 1 dan 3).

### Query satu shard

```bash
curl http://localhost:3000/customers/7
```

Customer 7 mode 3 berada di `shard1`; respons menyertakan saldo account
dan aturan routing-nya. Bila shard pemiliknya mati, endpoint menjawab
`503` dan tidak mengarang data dari shard lain.

### Scatter-gather

```bash
curl "http://localhost:3000/customers?limit=100"
```

Query dikirim paralel ke semua shard aktif lalu digabung dan diurutkan.
Bila satu shard mati, hasil parsial dikembalikan dengan
`partial: true` dan daftar `shards_offline`. Limit bawaan 100, maksimum
500, agar payload benchmark tetap masuk akal.

### Pembacaan replika katalog

```bash
curl http://localhost:3000/products
```

Pembacaan dilayani replika pertama yang menjawab; bila replika itu mati,
aplikasi mencoba replika berikutnya (failover, Modul 5).

### Agregasi lintas shard

```bash
curl http://localhost:3000/total-balance
```

```bash
curl http://localhost:3000/stats/revenue
```

Fase *map* menghitung agregat di tiap shard, fase *reduce* menggabungkannya
di aplikasi. Total saldo setelah seed adalah 900000 pada mode berapa pun,
dan tetap 900000 setelah transfer berapa pun (invarian atomisitas).
Rata-rata nilai order dihitung berbobot dari total pendapatan dan jumlah
order, bukan rata-rata dari rata-rata per shard.

### Menambah customer dan produk

```bash
curl -X POST http://localhost:3000/customers -H "Content-Type: application/json" -d "{\"id\":901,\"name\":\"User901\",\"region\":\"Jawa\"}"
```

Customer dan account saldo 1000 dibuat pada shard hash-nya (Modul 1).

```bash
curl -X POST http://localhost:3000/products -H "Content-Type: application/json" -d "{\"id\":61,\"name\":\"Produk Baru\",\"price\":150000,\"stock\":10}"
```

Produk ditulis ke **semua replika secara atomik dengan 2PC** (Modul 2).
Bila satu replika menolak, misalnya ID duplikat, atau satu shard mati,
tidak ada replika yang berubah; tidak ada data tertinggal di satu shard
saja. Mengirim ulang ID yang sama adalah cara menguji penolakan ini.

## Transaksi Lintas Shard 1: Transfer Saldo dengan Two-Phase Commit

```bash
curl -X POST http://localhost:3000/transfer -H "Content-Type: application/json" -d "{\"from\":7,\"to\":1,\"amount\":250}"
```

Mode 3: customer 7 di `shard1`, customer 1 di `shard2`, jadi transfer ini
benar-benar lintas shard. Koordinator di aplikasi menjalankan:

1. **Fase prepare (voting):** `BEGIN`, debit dengan syarat
   `balance >= amount`, lalu `PREPARE TRANSACTION` pada shard pengirim;
   hal yang sama untuk kredit pada shard penerima. Setiap partisipan
   menjawab YES bila siap, NO bila gagal, misalnya saldo kurang.
2. **Fase commit/abort:** semua YES berarti `COMMIT PREPARED` di semua
   partisipan; satu NO berarti `ROLLBACK PREPARED` untuk yang sudah
   prepared dan `ROLLBACK` untuk sisanya.

Transfer yang ditolak, misalnya jumlah melebihi saldo:

```bash
curl -X POST http://localhost:3000/transfer -H "Content-Type: application/json" -d "{\"from\":7,\"to\":1,\"amount\":5000}"
```

Kedua saldo tidak berubah, total saldo tetap 900000, dan tidak ada
transaksi menggantung. Buktinya:

```bash
docker compose exec shard1 psql -U ecommerce -d ecommerce -c "SELECT gid, prepared FROM pg_prepared_xacts;"
```

Transfer dalam satu shard, misalnya customer 7 ke customer 3 yang
sama-sama di `shard1` mode 3, cukup memakai satu transaksi lokal tanpa
2PC; respons menandainya `mode: single-shard`.

Kelemahan 2PC sesuai materi: protokol ini *blocking*. Bila koordinator
gagal setelah partisipan memilih YES, partisipan berstatus *in-doubt*
sambil menahan lock sampai diselesaikan manual dengan `COMMIT PREPARED`
atau `ROLLBACK PREPARED` dari daftar `pg_prepared_xacts`.

## Transaksi Lintas Shard 2: Checkout dengan Saga

```bash
curl -X POST http://localhost:3000/orders -H "Content-Type: application/json" -d "{\"customer_id\":7,\"product_id\":2,\"qty\":1}"
```

Mode 3: customer 7 di `shard1`, pemilik stok produk 2 di `shard3`.
Langkah Saga: order `PENDING` dibuat pada shard customer, stok
direservasi secara atomik pada shard pemilik produk
(`UPDATE ... WHERE stock >= qty`), lalu order menjadi `CONFIRMED`.
Respons menyertakan log tiap langkah.

Demonstrasi kegagalan dan kompensasi (khusus pengujian/presentasi):

```bash
curl -X POST http://localhost:3000/orders -H "Content-Type: application/json" -d "{\"customer_id\":7,\"product_id\":2,\"qty\":1,\"simulate_fail\":\"after_reserve\"}"
```

Saga mengembalikan stok dan mengubah order menjadi `CANCELLED`;
respons berstatus `COMPENSATED` dengan daftar kompensasinya.

### 2PC dibandingkan Saga

| Aspek | 2PC (transfer saldo) | Saga (checkout) |
|---|---|---|
| Atomisitas | Kuat, semua commit atau semua abort | Eventual, langkah lokal + kompensasi |
| Lock | Ditahan sejak prepare sampai commit | Tidak ada lock lintas shard |
| Kegagalan koordinator | Partisipan in-doubt, blocking | Kompensasi dijalankan ulang/dilanjutkan |
| Cocok untuk | Saldo dan keuangan yang tidak boleh selisih | Alur bisnis bertahap seperti checkout |
| Harga | Latensi dan ketersediaan lebih rendah | Keadaan antara terlihat, misalnya `PENDING` |

## Pengujian Kegagalan Node

Matikan satu shard:

```bash
docker compose stop shard2
```

Lalu uji endpoint berikut dan catat hasil serta klasifikasinya:

| Endpoint saat shard2 mati | Hasil yang diharapkan | Klasifikasi |
|---|---|---|
| `GET /customers/7` (shard1) | Sukses | Tersedia, data lokal |
| `GET /customers/1` (shard2) | `503`, data tidak dikarang | CP |
| `GET /customers` | Sukses parsial, `shards_offline: [shard2]` | AP (parsial eksplisit) |
| `GET /products` | Sukses dari replika shard1 | AP dengan failover |
| `GET /total-balance` | Parsial, total hanya shard hidup | AP (parsial eksplisit) |
| `POST /products` | Ditolak, tidak ada replika berubah | CP |
| `POST /transfer` 7 ke 1 (lintas shard) | Ditolak/abort, saldo utuh | CP |
| `POST /transfer` 7 ke 3 (satu shard1) | Sukses | Tersedia lokal |
| `POST /orders` customer 7 produk 2 | Sukses, tidak menyentuh shard2 | Tersedia lokal |

Hidupkan kembali dan pastikan sistem pulih tanpa intervensi:

```bash
docker compose start shard2
```

## Analisis CAP dan PACELC per Fitur

Saat partisi/kegagalan node (P), sistem ini tidak memilih satu label untuk
seluruh aplikasi; tiap fitur memilih sesuai kebutuhan datanya. Saat tidak
ada partisi (Else pada PACELC), pilihan latensi melawan konsistensi juga
berbeda per fitur.

| Fitur | Saat partisi (CAP) | Tanpa partisi (PACELC) | Alasan |
|---|---|---|---|
| Customer satu shard | CP, `503` bila shard pemilik mati | Konsistensi, satu query langsung | Data customer hanya ada di satu fragmen |
| Scatter-gather customer | AP parsial eksplisit | Latensi, query paralel semua shard | Daftar boleh parsial asal ditandai |
| Baca katalog produk | AP, failover replika | Latensi, replika terdekat yang menjawab | Katalog direplikasi penuh |
| Tulis katalog produk | CP, 2PC semua replika atau batal | Konsistensi di atas latensi | Replika tidak boleh berbeda isi |
| Transfer saldo 2PC | CP, abort bila partisipan mati | Konsistensi, prepare menambah latensi | Saldo tidak boleh selisih |
| Checkout Saga | CP untuk stok, kompensasi bila gagal | Latensi lebih baik, tanpa lock lintas shard | Stok tidak boleh terjual dua kali |
| Agregasi saldo/pendapatan | AP parsial eksplisit | Latensi, agregat dihitung di shard | Angka parsial ditandai, bukan dikarang |

## Benchmark Autocannon

Tiga skenario sesuai soal, masing-masing pada konfigurasi 1, 2, dan
3 shard. Catat requests/sec, latensi rata-rata, dan latensi p99 ke
`BENCHMARK.md`. Angka hanya diisi dari hasil jalan nyata.

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/customers/7
```

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/customers
```

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/products
```

Prosedur pergantian mode, contoh dari 3 ke 2 shard:

```bash
SHARD_COUNT=2 docker compose up -d --build app
```

```bash
docker compose exec -e SHARD_COUNT=2 app npm run seed
```

```bash
curl http://localhost:3000/health
```

Setelah kesehatan mode baru benar, jalankan tiga perintah autocannon di
atas. Ulangi pola yang sama untuk mode 1. Skrip pembantu
`bash scripts/benchmark.sh 3` menjalankan ketiganya dan menyimpan keluaran
mentah ke folder `benchmark-results/`.

Catatan analisis yang jujur: mode 3 shard tidak selalu tercepat untuk
`/customers`, karena scatter-gather membayar biaya menggabungkan hasil
dari tiga shard; keunggulan sharding terlihat pada beban tulis dan data
yang jauh lebih besar daripada data seed praktikum ini.

## Struktur Proyek

```text
ecommerce-sharding/
|-- docker-compose.yml        3 shard + app, max_prepared_transactions
|-- init.sql                  skema awal tiap shard (Modul 0)
|-- Dockerfile
|-- package.json
|-- README.md
|-- PANDUAN_STEP_BY_STEP.md   panduan tahapan + tanda [SS] untuk laporan
|-- BENCHMARK.md              templat hasil benchmark (diisi angka nyata)
|-- scripts/benchmark.sh
|-- src/
|   |-- sharding.js           hash routing MD5
|   |-- db.js                 pool per shard, skema, timeout 2 detik
|   |-- seed.js               900 customer/account, 60 produk, 600 order
|   |-- app.js                endpoint, koordinator 2PC, Saga checkout
|   `-- server.js
`-- test/routing.test.js
```

## Pengujian Routing

```bash
npm test
```

Menguji penempatan customer 7 pada mode 1, 2, 3; pasangan demo lintas
shard; sebaran 900 customer; dan tidak adanya hotspot untuk ID genap.

## Batasan

- Router, koordinator 2PC, dan Saga berada di lapisan aplikasi; ini
  DDBMS ringan untuk praktikum, bukan pengganti Citus/Vitess/CockroachDB.
- Katalog produk direplikasi, tetapi stok pada replika non-pemilik tidak
  disinkronkan setelah checkout; stok otoritatif selalu shard pemilik
  produk. Daftar produk menampilkan stok replika.
- Koordinator 2PC tidak menyimpan log keputusan persisten; kegagalan
  koordinator di tengah fase commit menyisakan transaksi in-doubt yang
  diselesaikan manual dari `pg_prepared_xacts`, persis kelemahan 2PC
  pada materi.
- Kegagalan terdeteksi lewat timeout koneksi/query 2 detik, bukan
  heartbeat atau konsensus.

## Pengumpulan

Sesuai Buku Petunjuk Praktikum:

- Repositori kode dengan README cara menjalankan (berkas ini).
- Laporan maksimal **15 halaman**, disusun dari panduan tahapan dan
  screenshot bertanda [SS] di `PANDUAN_STEP_BY_STEP.md`.
- Presentasi dan demo **10 menit**, tautan video YouTube dikumpulkan.
- Repositori kode: https://github.com/Zafnat21/ecommerce-sharding-zafnat
- Video presentasi YouTube: https://youtu.be/mfmOIZDlDVU

Rubrik penilaian: desain data dan justifikasi 25%, kebenaran implementasi
30%, pengujian kegagalan dan analisis 20%, benchmark dan analisis performa
15%, presentasi dan dokumentasi 10%.
