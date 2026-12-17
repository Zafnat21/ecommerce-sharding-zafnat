# Panduan Step by Step: E-Commerce Database Terdistribusi 3 Shard

**Nama:** Zafnat Paaneah Matusal
**NIM:** 2330511002
**Kelas:** 7A
**Mata kuliah:** Database Terdistribusi
**Laptop:** laptop utama Zafnat, WSL2 Ubuntu 22.04, prompt terminal `zafna@Zafnat`

Panduan ini adalah kerangka laporan proyek akhir (maksimal 15 halaman).
Jalankan tahap berurutan, jangan lompat. Setiap perintah ditulis satu per
blok kode. Tanda **[SS]** berarti tahap itu wajib discreenshot untuk
laporan, dengan keterangan persis apa yang harus terlihat. Pada semua
screenshot terminal, prompt `zafna@Zafnat` jangan sampai kepotong, itu
bukti pengerjaan di laptop sendiri. Tahap tanpa tanda [SS] tidak perlu
discreenshot.

Sumber adaptasi: *Buku Petunjuk Praktikum DDBMS* Modul 0-6 dan Proyek
Akhir. Pemetaan tahap ke modul: Tahap 2-4 Modul 0, Tahap 3 dan 5 Modul 1,
Tahap 7 Modul 2, Tahap 6 dan 8 Modul 3, Tahap 9-10 Modul 4, Tahap 13-15
Modul 5, Tahap 17-19 benchmark Proyek Akhir.

---

## Tahap 0: Memeriksa Docker di WSL

Tujuan: memastikan Docker dan Compose siap.

```bash
docker --version
```

```bash
docker compose version
```

```bash
docker ps
```

Hasil yang diharapkan: Docker 29.10.2, Compose v5.8.1, tabel container
(kosong bila belum ada yang jalan). Bila `permission denied`, jalankan
`newgrp docker` lalu ulangi `docker ps`.

**[SS]** Terminal berisi tiga perintah di atas beserta hasilnya, prompt
`zafna@Zafnat` terlihat.

## Tahap 1: Menyiapkan Folder Proyek di WSL

Tujuan: memindahkan ZIP proyek dari Downloads Windows ke WSL dan
mengekstraknya. Bila folder lama dari ZIP sebelumnya masih ada dan
container lama pernah jalan, hentikan dulu dari folder lama:

```bash
docker compose down -v
```

Lalu ekstrak ZIP baru:

```bash
cp /mnt/c/Users/zafna/Downloads/ecommerce-sharding.zip ~/
```

```bash
cd ~
```

```bash
python3 -m zipfile -e ecommerce-sharding.zip .
```

```bash
cd ~/ecommerce-sharding
```

```bash
ls -la
```

**[SS]** Hasil `ls -la`: prompt `zafna@Zafnat:~/ecommerce-sharding$` dan
daftar berkas terlihat, termasuk `docker-compose.yml`, `init.sql`,
`README.md`, `PANDUAN_STEP_BY_STEP.md`, dan folder `src`.

## Tahap 2: Menjalankan Aplikasi dan Tiga Shard

Tujuan: menyalakan 4 container mode 3 shard. Pertama kali image
PostgreSQL dan Node diunduh, tunggu sampai prompt kembali.

```bash
SHARD_COUNT=3 docker compose up -d --build
```

```bash
docker compose ps
```

Hasil yang diharapkan: `app`, `shard1`, `shard2`, `shard3` berstatus
`Up`, ketiga shard `healthy`.

**[SS]** Hasil `docker compose ps` dengan 4 container `Up` dan shard
`healthy`, prompt terlihat.

Kesalahan umum: unduhan image timeout berarti internet WSL bermasalah,
bukan kode. Periksa dengan `curl -m 10 -I https://www.google.com` di WSL.

## Tahap 3: Mengisi Data Seed dan Melihat Sebaran Shard

Tujuan: mengisi 900 customer, 900 account saldo 1000, 60 produk per
replika, 600 order, lalu membuktikan sebaran hash sharding (Modul 1).

```bash
docker compose exec -e SHARD_COUNT=3 app npm run seed
```

```bash
curl http://localhost:3000/stats
```

Hasil yang diharapkan: sebaran customer mode 3 sekitar 308 / 281 / 311,
total customer 900, produk 60 per replika.

**[SS]** Keluaran seed per shard dan hasil `/stats`, prompt terlihat.
Catat angka sebaran persisnya untuk laporan.

## Tahap 4: Memeriksa Kesehatan dan Parameter 2PC

Tujuan: membuktikan semua shard hidup dan `PREPARE TRANSACTION` aktif
(Modul 0).

```bash
curl http://localhost:3000/health
```

```bash
docker compose exec shard1 psql -U ecommerce -d ecommerce -c "SHOW max_prepared_transactions;"
```

Hasil yang diharapkan: `status: ok`, 3 shard `up`, dan
`max_prepared_transactions` bernilai `10`.

**[SS]** Hasil `/health` dan nilai `10` tersebut, prompt terlihat.

## Tahap 5: Query Satu Shard dan Bukti Penempatan Customer 7

Tujuan: query dengan shard key hanya menyentuh satu shard (Modul 1 dan 3).
Mode 3 customer 7 berada di `shard1` hasil hash MD5.

```bash
curl http://localhost:3000/customers/7
```

Buktikan langsung di database bahwa customer 7 hanya ada di shard1:

```bash
docker compose exec shard1 psql -U ecommerce -d ecommerce -c "SELECT id, name, region FROM customers WHERE id = 7;"
```

```bash
docker compose exec shard2 psql -U ecommerce -d ecommerce -c "SELECT id, name, region FROM customers WHERE id = 7;"
```

Hasil yang diharapkan: shard1 menampilkan 1 baris, shard2 menampilkan
0 baris. Ini bukti disjointness fragmentasi horizontal.

**[SS]** Respons `/customers/7` (terlihat `shard: shard1` dan saldo) dan
dua hasil psql di atas, prompt terlihat.

## Tahap 6: Query Scatter-Gather

Tujuan: query tanpa shard key dikirim ke semua shard lalu digabung
(Modul 3).

```bash
curl "http://localhost:3000/customers?limit=10"
```

Hasil yang diharapkan: daftar customer terurut, `type: scatter-gather`,
`shards_queried` berisi ketiga shard, `partial: false`.

**[SS]** Respons scatter-gather dengan daftar shard yang di-query,
prompt atau URL browser terlihat.

## Tahap 7: Replikasi Katalog Produk dan Penulisan Atomik

Tujuan: membaca replika, menulis produk baru ke semua replika dengan 2PC,
dan membuktikan penulisan duplikat ditolak tanpa mengubah replika
(Modul 2).

```bash
curl http://localhost:3000/products
```

```bash
curl -X POST http://localhost:3000/products -H "Content-Type: application/json" -d "{\"id\":61,\"name\":\"Produk Baru\",\"price\":150000,\"stock\":10}"
```

Periksa produk 61 identik di dua shard berbeda:

```bash
docker compose exec shard1 psql -U ecommerce -d ecommerce -c "SELECT * FROM products WHERE id = 61;"
```

```bash
docker compose exec shard3 psql -U ecommerce -d ecommerce -c "SELECT * FROM products WHERE id = 61;"
```

Uji penulisan duplikat, harus ditolak:

```bash
curl -X POST http://localhost:3000/products -H "Content-Type: application/json" -d "{\"id\":61,\"name\":\"Produk Duplikat\",\"price\":1,\"stock\":1}"
```

**[SS]** Respons POST produk 61 berhasil dengan log prepare/commit,
hasil psql shard1 dan shard3 yang identik, dan respons penolakan
duplikat. Prompt terlihat.

## Tahap 8: Agregasi Lintas Shard

Tujuan: agregasi map-reduce saldo dan pendapatan (Modul 3). Lakukan
sebelum transfer agar total saldo awal tercatat.

```bash
curl http://localhost:3000/total-balance
```

```bash
curl http://localhost:3000/stats/revenue
```

Hasil yang diharapkan: `total` saldo 900000 dengan rincian per shard,
dan total order/pendapatan dari 600 order historis.

**[SS]** Kedua respons agregasi beserta rincian per shard-nya, prompt
terlihat. Catat total saldo 900000 sebagai invarian untuk Tahap 9-10.

## Tahap 9: Transfer Saldo Lintas Shard dengan Two-Phase Commit

Tujuan: transaksi atomik lintas shard (Modul 4). Mode 3 customer 7 di
shard1 dan customer 1 di shard2.

```bash
curl -X POST http://localhost:3000/transfer -H "Content-Type: application/json" -d "{\"from\":7,\"to\":1,\"amount\":250}"
```

```bash
curl http://localhost:3000/total-balance
```

Hasil yang diharapkan: status `COMMITTED`, mode `two-phase-commit`,
log fase prepare YES dan commit pada shard1 dan shard2, saldo customer 7
menjadi 750, customer 1 menjadi 1250, total saldo tetap 900000.

**[SS]** Respons transfer dengan log prepare/commit dan total saldo yang
tetap 900000, prompt terlihat.

## Tahap 10: Transfer Ditolak dan Tidak Ada Transaksi Menggantung

Tujuan: voting NO pada fase prepare karena saldo kurang (Modul 4).

```bash
curl -X POST http://localhost:3000/transfer -H "Content-Type: application/json" -d "{\"from\":7,\"to\":1,\"amount\":5000}"
```

```bash
docker compose exec shard1 psql -U ecommerce -d ecommerce -c "SELECT gid, prepared FROM pg_prepared_xacts;"
```

```bash
docker compose exec shard2 psql -U ecommerce -d ecommerce -c "SELECT gid, prepared FROM pg_prepared_xacts;"
```

Hasil yang diharapkan: status `ABORTED`, saldo tidak berubah, dan
`pg_prepared_xacts` kosong (0 baris) pada kedua shard.

**[SS]** Respons ABORTED dan dua hasil `pg_prepared_xacts` 0 baris,
prompt terlihat.

## Tahap 11: Checkout Saga Berhasil

Tujuan: transaksi lintas shard pola Saga. Mode 3 customer 7 di shard1,
pemilik stok produk 2 di shard3, stok awal produk 2 adalah 34.

```bash
curl -X POST http://localhost:3000/orders -H "Content-Type: application/json" -d "{\"customer_id\":7,\"product_id\":2,\"qty\":1}"
```

Hasil yang diharapkan: order berstatus `CONFIRMED` dengan ID UUID,
`cross_shard: true`, log 3 langkah Saga.

**[SS]** Respons checkout dengan ID order UUID, status CONFIRMED, dan log
langkah Saga, prompt terlihat.

## Tahap 12: Checkout Saga Gagal dan Kompensasi

Tujuan: membuktikan kompensasi mengembalikan stok dan membatalkan order.

```bash
curl -X POST http://localhost:3000/orders -H "Content-Type: application/json" -d "{\"customer_id\":7,\"product_id\":2,\"qty\":1,\"simulate_fail\":\"after_reserve\"}"
```

Hasil yang diharapkan: status `COMPENSATED`, order `CANCELLED`,
kompensasi restock dan cancel_order tercatat.

**[SS]** Respons COMPENSATED beserta daftar kompensasinya, prompt
terlihat.

## Tahap 13: Mematikan Satu Shard

Tujuan: menyiapkan pengujian kegagalan node (Modul 5).

```bash
docker compose stop shard2
```

```bash
docker compose ps
```

```bash
curl http://localhost:3000/health
```

Hasil yang diharapkan: shard2 berhenti, kesehatan `degraded`,
2 dari 3 shard `up`.

**[SS]** `docker compose ps` dengan shard2 berhenti dan hasil `/health`
degraded, prompt terlihat.

## Tahap 14: Menguji Fitur Saat Shard2 Mati

Tujuan: mengklasifikasikan perilaku tiap endpoint sebagai CP atau AP
(Modul 5). Jalankan satu per satu dan catat hasilnya ke tabel laporan.

Customer pada shard yang hidup, harus sukses:

```bash
curl http://localhost:3000/customers/7
```

Customer pada shard yang mati, harus `503` (CP):

```bash
curl http://localhost:3000/customers/1
```

Scatter-gather, harus parsial eksplisit (AP):

```bash
curl "http://localhost:3000/customers?limit=10"
```

Katalog produk, harus sukses dari replika lain (AP failover):

```bash
curl http://localhost:3000/products
```

Agregasi saldo, harus parsial eksplisit:

```bash
curl http://localhost:3000/total-balance
```

Tulis produk, harus ditolak tanpa mengubah replika (CP):

```bash
curl -X POST http://localhost:3000/products -H "Content-Type: application/json" -d "{\"id\":62,\"name\":\"Produk Gagal\",\"price\":1000,\"stock\":1}"
```

Transfer lintas shard ke shard mati, harus abort (CP):

```bash
curl -X POST http://localhost:3000/transfer -H "Content-Type: application/json" -d "{\"from\":7,\"to\":1,\"amount\":100}"
```

Transfer satu shard yang hidup, harus sukses. Customer 7 dan 3
sama-sama di shard1 mode 3:

```bash
curl -X POST http://localhost:3000/transfer -H "Content-Type: application/json" -d "{\"from\":7,\"to\":3,\"amount\":100}"
```

**[SS]** Minimal tiga bukti: `503` customer 1, `/products` tetap sukses,
dan transfer lintas shard ABORTED. Sisanya cukup dicatat angkanya ke
tabel CP/AP laporan. Prompt terlihat pada tiap screenshot.

## Tahap 15: Menghidupkan Kembali Shard

Tujuan: membuktikan sistem pulih tanpa intervensi manual.

```bash
docker compose start shard2
```

```bash
curl http://localhost:3000/health
```

```bash
curl http://localhost:3000/customers/1
```

Hasil yang diharapkan: kesehatan kembali `ok`, customer 1 dapat dibaca
lagi dengan saldo hasil transfer Tahap 9.

**[SS]** Hasil `/health` ok dan customer 1 terbaca lagi, prompt terlihat.

## Tahap 16: Persiapan Benchmark

Tujuan: memastikan autocannon dapat dijalankan dari WSL. Tidak perlu SS.

```bash
node --version
```

```bash
npx --yes autocannon --version
```

Bila Node tidak ada di WSL, autocannon dapat dijalankan dari container
Node resmi dengan parameter yang sama; catat cara yang dipakai di
laporan agar pengukuran dapat diulang.

## Tahap 17: Benchmark Mode 3 Shard

Tujuan: mengukur tiga skenario soal pada konfigurasi 3 shard. Pastikan
mode aktif 3 dan data baru di-seed agar bersih dari demo sebelumnya:

```bash
SHARD_COUNT=3 docker compose up -d --build app
```

```bash
docker compose exec -e SHARD_COUNT=3 app npm run seed
```

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/customers/7
```

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/customers
```

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/products
```

**[SS]** Ringkasan autocannon tiap skenario: Req/Sec, Latency Avg, dan
Latency p99 harus terbaca. Catat ketiga angka itu ke `BENCHMARK.md`.

## Tahap 18: Benchmark Mode 2 Shard

Tujuan: konfigurasi 2 shard dengan data yang sama, di-reseed ulang.

```bash
SHARD_COUNT=2 docker compose up -d --build app
```

```bash
docker compose exec -e SHARD_COUNT=2 app npm run seed
```

```bash
curl http://localhost:3000/health
```

Catatan: pada mode 2 customer 7 berpindah ke shard2 karena hash mod 2.
Itu normal dan justru bahan analisis resharding.

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/customers/7
```

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/customers
```

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/products
```

**[SS]** Ringkasan autocannon tiap skenario mode 2, Req/Sec, Latency Avg,
Latency p99 terbaca. Catat ke `BENCHMARK.md`.

## Tahap 19: Benchmark Mode 1 Shard

Tujuan: konfigurasi 1 shard sebagai pembanding dasar.

```bash
SHARD_COUNT=1 docker compose up -d --build app
```

```bash
docker compose exec -e SHARD_COUNT=1 app npm run seed
```

```bash
curl http://localhost:3000/health
```

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/customers/7
```

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/customers
```

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/products
```

**[SS]** Ringkasan autocannon tiap skenario mode 1, Req/Sec, Latency Avg,
Latency p99 terbaca. Catat ke `BENCHMARK.md`, lalu bandingkan 1, 2, dan
3 shard apa adanya, termasuk bila mode 3 tidak selalu tercepat pada
scatter-gather karena biaya penggabungan hasil.

## Tahap 20: Mengembalikan Mode Presentasi dan Menghentikan Aplikasi

Tujuan: sistem kembali mode 3 shard untuk demo presentasi 10 menit.
Tidak perlu SS.

```bash
SHARD_COUNT=3 docker compose up -d --build app
```

```bash
docker compose exec -e SHARD_COUNT=3 app npm run seed
```

```bash
curl http://localhost:3000/health
```

Bila selesai, hentikan container tanpa menghapus data:

```bash
docker compose down
```

---

## Daftar Periksa Bukti untuk Laporan

- [ ] Tahap 0 versi Docker dan Compose
- [ ] Tahap 1 isi folder proyek, prompt `zafna@Zafnat` terlihat
- [ ] Tahap 2 empat container Up, shard healthy
- [ ] Tahap 3 seed dan sebaran `/stats`
- [ ] Tahap 4 `/health` ok dan `max_prepared_transactions = 10`
- [ ] Tahap 5 customer 7 hanya di shard1, bukti psql dua shard
- [ ] Tahap 6 scatter-gather tiga shard
- [ ] Tahap 7 produk 61 identik di replika, duplikat ditolak
- [ ] Tahap 8 total saldo 900000 dan agregasi pendapatan
- [ ] Tahap 9 transfer 2PC sukses, total saldo tetap
- [ ] Tahap 10 transfer ditolak, `pg_prepared_xacts` kosong
- [ ] Tahap 11 Saga CONFIRMED dengan ID UUID
- [ ] Tahap 12 Saga COMPENSATED
- [ ] Tahap 13 shard2 mati, kesehatan degraded
- [ ] Tahap 14 tabel CP/AP terisi dari hasil nyata
- [ ] Tahap 15 shard2 hidup lagi, sistem pulih
- [ ] Tahap 17-19 benchmark 3, 2, 1 shard tercatat di `BENCHMARK.md`
