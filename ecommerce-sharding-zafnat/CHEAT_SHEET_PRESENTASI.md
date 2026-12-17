# Cheat Sheet Presentasi

## Kalimat utama

Tugas ini membuat aplikasi toko online yang databasenya tidak disimpan di satu tempat, tetapi dibagi ke tiga database PostgreSQL. Tujuannya membuktikan data bisa dibagi, dicari, diubah, dan tetap aman saat satu database mati. Customer dibagi berdasarkan nomor customer, sedangkan katalog produk disalin ke semua database.

## Arti istilah

- Shard: satu bagian database. Di sini ada shard1, shard2, shard3.
- Customer: pelanggan toko. Ada 900 customer contoh.
- Account: saldo customer. Setiap customer awalnya saldo 1000.
- Product: barang yang dijual. Ada 60 produk.
- Order: pesanan atau riwayat belanja customer.
- Hash MD5: cara menghitung customer masuk shard mana dari nomor customer, supaya sebarannya merata.
- Replikasi: data yang sama disalin ke semua shard. Katalog produk direplikasi.
- Query satu shard: mencari data yang sudah diketahui tempatnya, contoh customer 7 hanya dicari di shard1.
- Scatter-gather: mencari data ke semua shard lalu hasilnya digabung, contoh daftar customer.
- Agregasi: menghitung total dari semua shard, contoh total saldo 900000.
- 2PC: cara transfer saldo antar shard supaya dua-duanya berhasil atau dua-duanya batal.
- Saga: cara checkout bertahap. Kalau gagal setelah stok diambil, stok dikembalikan dan order dibatalkan.
- CAP: pilihan saat satu shard mati, layanan tetap jalan walaupun data tidak lengkap, atau layanan berhenti supaya data tetap benar.
- PACELC: lanjutan CAP. Kalau tidak ada shard yang mati, pilihannya antara jawaban cepat atau data yang paling baru dan konsisten.
- Autocannon: alat untuk menembak website berkali-kali dan mengukur kecepatannya sebelum aplikasi dipakai banyak orang.
- Req/sec: jumlah permintaan yang selesai dalam satu detik.
- Latensi: waktu tunggu jawaban. Semakin kecil semakin cepat.
- p99: 99 persen permintaan selesai dalam waktu itu atau lebih cepat.

## Angka penting

- 900 customer: shard1 308, shard2 281, shard3 311.
- Saldo awal tiap customer: 1000. Total saldo: 900000.
- Produk: 60 di tiap shard.
- Order historis: 600.
- Transfer customer 7 ke customer 1 sebesar 250: saldo menjadi 750 dan 1250, total tetap 900000.
- Transfer 5000: ditolak karena saldo tidak cukup.
- Checkout customer 7 produk 2: total 124000, status CONFIRMED, stok otoritatif tersisa 33.
- Benchmark daftar customer: 1 shard 807,27 req/sec, 2 shard 442,07 req/sec, 3 shard 309,94 req/sec.

## Kalau ditanya

Kenapa customer dibagi? Karena customer jumlahnya besar dan terus bertambah, jadi bebannya dibagi ke tiga database.

Kenapa produk disalin ke semua shard? Karena produk jumlahnya lebih kecil dan sering dibaca, jadi tiap shard punya katalog yang sama.

Kenapa benchmark 1 shard lebih cepat? Karena semua shard berjalan di satu laptop yang sama dan berebut CPU. Menambah shard tidak menambah komputer. Keuntungan sharding baru terasa kalau shard berada di mesin terpisah dan datanya jauh lebih besar.

Apa yang terjadi kalau shard2 mati? Customer di shard lain tetap bisa diakses, daftar customer tampil sebagian, produk tetap bisa dibaca dari salinan, tetapi customer yang tinggal di shard2 tidak bisa diakses dan transfer lintas shard dibatalkan supaya saldo tidak salah.

Sudah sesuai tugas? Sudah. Ada web, 3 shard Docker Compose, pembagian dan penyalinan data, query satu shard, scatter-gather, agregasi, transfer 2PC, checkout Saga, uji shard mati, analisis CAP/PACELC, benchmark 1, 2, dan 3 shard, repo GitHub, laporan PDF, dan presentasi YouTube.
