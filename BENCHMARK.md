# Hasil Benchmark Autocannon

Proyek: ecommerce-sharding-zafnat
Nama: Zafnat Paaneah Matusal (2330511002), Kelas 7A
Tanggal pengujian: 13 Desember 2026
Lingkungan: laptop utama, WSL2 Ubuntu, Docker Engine 29.10.2, Docker Compose v5.8.1

## Metode

Setiap konfigurasi di-seed ulang secara bersih sebelum benchmark dengan total data yang sama, yaitu 900 customer, 900 account, 60 produk per replika, dan 600 order historis. Aplikasi dijalankan dengan `SHARD_COUNT=1`, `SHARD_COUNT=2`, atau `SHARD_COUNT=3` sesuai konfigurasi yang diuji.

Perintah benchmark untuk setiap endpoint:

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/customers/7
```

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/customers
```

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/products
```

Node.js belum terpasang di dalam WSL, sehingga autocannon 9.0.0 dijalankan melalui `npx` dari instalasi Node.js Windows yang terhubung melalui interop WSL. Parameter beban tetap sama, yaitu 20 koneksi selama 15 detik. Seluruh shard dan aplikasi berjalan pada satu laptop yang sama, sehingga berbagi CPU, RAM, dan disk yang sama.

## Sebaran data per konfigurasi

| Konfigurasi | Customer per shard | Order per shard |
| --- | --- | --- |
| 1 shard | shard1: 900 | shard1: 600 |
| 2 shard | shard1: 449, shard2: 451 | shard1: 310, shard2: 290 |
| 3 shard | shard1: 308, shard2: 281, shard3: 311 | shard1: 209, shard2: 182, shard3: 209 |

## Hasil

| Konfigurasi | Endpoint | Req/sec rata-rata | Latensi rata-rata (ms) | Latensi p99 (ms) |
| --- | --- | ---: | ---: | ---: |
| 1 shard | `/customers/7` | 848,40 | 23,09 | 97 |
| 1 shard | `/customers` | 807,27 | 24,29 | 69 |
| 1 shard | `/products` | 1302,74 | 14,84 | 53 |
| 2 shard | `/customers/7` | 962,54 | 20,28 | 91 |
| 2 shard | `/customers` | 442,07 | 44,76 | 107 |
| 2 shard | `/products` | 1080,94 | 18,01 | 62 |
| 3 shard | `/customers/7` | 946,14 | 20,70 | 92 |
| 3 shard | `/customers` | 309,94 | 64,14 | 164 |
| 3 shard | `/products` | 1061,34 | 18,33 | 61 |

## Analisis singkat

Query satu shard `/customers/7` relatif datar pada semua konfigurasi karena hanya menyentuh satu shard. Scatter-gather `/customers` melambat ketika jumlah shard bertambah, dari 807,27 req/sec pada 1 shard menjadi 309,94 req/sec pada 3 shard, karena biaya fan-out, penggabungan hasil, dan kontensi container pada satu laptop. Baca produk dari replika juga tercepat pada 1 shard dalam pengujian ini; manfaat replikasi yang terbukti adalah ketersediaan dan failover saat satu shard mati, bukan peningkatan kecepatan pada satu mesin. Manfaat throughput sharding diharapkan muncul pada data yang jauh lebih besar atau node fisik yang terpisah.
