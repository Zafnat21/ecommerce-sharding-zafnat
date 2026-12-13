# Naskah Presentasi Laporan Komputasi Paralel dan Terdistribusi

Distributed Database Management System (DDBMS)

Nama: Zafnat Paaneah Matusal (2330511002), Kelas 7A
Proyek: ecommerce-sharding-zafnat
Repositori kode: https://github.com/Zafnat21/ecommerce-sharding-zafnat
Video presentasi YouTube: [ISI URL YOUTUBE]

## Persiapan sebelum merekam

Buka WSL Ubuntu, masuk folder proyek, nyalakan Docker, jalankan mode 3 shard, dan seed data bersih. Siapkan terminal dengan ukuran huruf yang terbaca di rekaman. Buka juga laporan PDF sebagai cadangan bila demo langsung bermasalah.

```bash
cd ~/ecommerce-sharding-zafnat
```

```bash
sudo systemctl start docker
```

```bash
SHARD_COUNT=3 docker compose up -d --build
```

```bash
docker compose exec -e SHARD_COUNT=3 app npm run seed
```

## Menit 0.00 sampai 1.00: Pembuka dan desain

Ucapkan: "Assalamualaikum, saya Zafnat Paaneah Matusal, NIM 2330511002, kelas 7A. Aplikasi yang saya buat adalah aplikasi e-commerce berbasis database terdistribusi dengan tiga shard PostgreSQL dan satu aplikasi Express yang dijalankan melalui Docker Compose di WSL."

Jelaskan desain: customers, accounts, dan orders di-shard berdasarkan customer_id dengan hash MD5; products direplikasi penuh ke semua shard; stok otoritatif berada pada shard pemilik produk; order memakai UUID. Sebutkan alasan kolokasi accounts dan orders dengan customers serta alasan replikasi katalog produk.

## Menit 1.00 sampai 2.30: Dashboard web, arsitektur, dan data

Buka browser ke `http://localhost:3000/`. Tunjukkan kartu status shard1, shard2, dan shard3 yang semuanya UP beserta sebaran customer 308, 281, dan 311 dan total saldo 900000. Pada bagian Cari Customer, ID 7 sudah terisi, klik Cari Customer dan tunjukkan customer 7 tersimpan di shard1. Dashboard ini memanggil endpoint API yang sama dengan demo terminal berikutnya.

Ucapkan: "Ini dashboard webnya. Tiga kartu ini status tiap shard beserta sebaran datanya, dan pencarian customer 7 menunjukkan routing satu shard ke shard1. Transfer, kegagalan node, dan benchmark saya tunjukkan lewat terminal agar langkahnya terlihat jelas."

Kembali ke terminal, tampilkan container dan sebaran data.

```bash
docker compose ps
```

```bash
curl -s http://localhost:3000/stats | python3 -m json.tool
```

Ucapkan: "Ada empat container, yaitu app pada port 3000 dan shard1, shard2, shard3 pada port 5433, 5434, dan 5435. Data seed terdiri atas 900 customer yang tersebar 308, 281, dan 311, serta 60 produk pada setiap replika. Sebaran ini menunjukkan hash MD5 cukup merata."

## Menit 2.30 sampai 4.00: Query satu shard, scatter-gather, dan agregasi

```bash
curl -s http://localhost:3000/customers/7 | python3 -m json.tool
```

Ucapkan: "Customer 7 adalah query dengan shard key, sehingga router hanya mengarahkannya ke shard1."

```bash
docker compose exec shard1 psql -U ecommerce -d ecommerce -c "SELECT * FROM customers WHERE id=7;"
```

```bash
docker compose exec shard2 psql -U ecommerce -d ecommerce -c "SELECT * FROM customers WHERE id=7;"
```

Ucapkan: "Baris customer 7 ada pada shard1 dan tidak ada pada shard2. Ini membuktikan disjointness fragmentasi horizontal."

```bash
curl -s "http://localhost:3000/customers?limit=3" | python3 -m json.tool
```

Ucapkan: "Tanpa shard key, aplikasi melakukan scatter-gather ke tiga shard lalu menggabungkan hasilnya. Customer 1 berasal dari shard2, customer 2 dari shard3, dan customer 3 dari shard1."

```bash
curl -s http://localhost:3000/total-balance | python3 -m json.tool
```

Ucapkan: "Agregasi saldo menjalankan fase map pada setiap shard dan fase reduce di aplikasi. Total saldo 900000 dari 308000, 281000, dan 311000."

## Menit 4.00 sampai 6.00: Transaksi 2PC dan Saga

```bash
curl -s -X POST http://localhost:3000/transfer -H "Content-Type: application/json" -d '{"from":7,"to":1,"amount":250}' | python3 -m json.tool
```

Ucapkan: "Transfer customer 7 di shard1 ke customer 1 di shard2 memakai Two-Phase Commit. Fase prepare menjawab YES pada dua shard, lalu koordinator mengirim commit. Saldo menjadi 750 dan 1250, sedangkan total saldo tetap 900000. Ini membuktikan atomisitas."

```bash
curl -s -X POST http://localhost:3000/transfer -H "Content-Type: application/json" -d '{"from":7,"to":1,"amount":5000}' | python3 -m json.tool
```

Ucapkan: "Transfer 5000 ditolak karena saldo tidak cukup. Voting NO menyebabkan abort bersih dan tidak ada transaksi prepared yang tertinggal."

```bash
curl -s -X POST http://localhost:3000/orders -H "Content-Type: application/json" -d '{"customer_id":7,"product_id":2,"qty":1}' | python3 -m json.tool
```

Ucapkan: "Checkout memakai Saga karena customer berada pada shard1 dan stok produk 2 berada pada shard3. Order dibuat PENDING, stok direservasi, lalu order dikonfirmasi. Bila langkah setelah reservasi gagal, Saga mengembalikan stok dan membatalkan order sebagai kompensasi, seperti yang dibuktikan pada laporan."

## Menit 6.00 sampai 8.00: Kegagalan node dan CAP/PACELC

```bash
docker compose stop shard2
```

```bash
curl -s http://localhost:3000/customers/7 | python3 -m json.tool
```

```bash
curl -s http://localhost:3000/customers/1 | python3 -m json.tool
```

```bash
curl -s "http://localhost:3000/customers?limit=3" | python3 -m json.tool
```

```bash
curl -s "http://localhost:3000/products?limit=3" | python3 -m json.tool
```

Ucapkan: "Saat shard2 mati, customer 7 tetap dapat diakses, customer 1 gagal karena shard pemiliknya mati dan datanya tidak dikarang, daftar customer berhasil secara parsial dengan tanda shard2 offline, dan produk tetap berhasil dari replika. Fitur saldo dan penulisan replika memilih konsistensi atau CP, sedangkan baca produk dan daftar parsial memilih ketersediaan atau AP. Jadi pilihan CAP berbeda per fitur."

```bash
docker compose start shard2
```

```bash
curl -s http://localhost:3000/health | python3 -m json.tool
```

Ucapkan: "Setelah shard2 dihidupkan kembali, health kembali ok dan data customer 1 dapat diakses lagi tanpa perbaikan manual."

## Menit 8.00 sampai 9.30: Benchmark

Tampilkan tabel benchmark pada laporan atau BENCHMARK.md. Bila waktu memungkinkan, jalankan satu contoh benchmark langsung.

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/customers
```

Ucapkan: "Benchmark memakai autocannon 20 koneksi selama 15 detik pada konfigurasi 1, 2, dan 3 shard dengan data yang di-seed ulang secara bersih. Query satu shard relatif datar, sekitar 848 sampai 963 request per detik. Scatter-gather justru melambat dari 807 request per detik pada 1 shard menjadi 310 request per detik pada 3 shard. Penyebabnya, semua shard berjalan pada satu laptop yang sama, sehingga biaya fan-out dan penggabungan hasil tidak tertutup oleh perangkat keras tambahan. Manfaat tiga shard pada praktik ini adalah distribusi dan toleransi kegagalan, bukan kecepatan mentah pada satu mesin."

## Menit 9.30 sampai 10.00: Kesimpulan

Ucapkan: "Kesimpulannya, aplikasi berhasil menunjukkan hash sharding, replikasi tabel referensi, query satu shard, scatter-gather, agregasi lintas shard, transaksi 2PC, Saga dengan kompensasi, serta perilaku CAP yang berbeda per fitur. Terima kasih."

## Cadangan bila demo langsung gagal

Bila Docker atau container gagal saat perekaman, jangan mengarang hasil. Tampilkan laporan PDF, jelaskan gambar bukti pada setiap tahap, dan sebutkan bahwa hasil tersebut berasal dari praktik pada laptop yang sama. Perintah pemulihan yang dapat dicoba satu kali adalah menyalakan Docker, menjalankan ulang compose mode 3 shard, lalu seed ulang.

```bash
sudo systemctl start docker
```

```bash
SHARD_COUNT=3 docker compose up -d --build
```

```bash
docker compose exec -e SHARD_COUNT=3 app npm run seed
```
