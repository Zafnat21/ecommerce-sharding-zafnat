# Naskah Ringkas Dialog dan Langkah

Nama: Zafnat Paaneah Matusal, NIM 2330511002, Kelas 7A.

## Empat container

- app: aplikasi webnya. Tugasnya menerima permintaan dari browser, menghitung customer tinggal di shard mana, bertanya ke shard yang benar, menggabungkan jawaban, mengatur transfer 2PC, dan mengatur checkout Saga.
- shard1: database PostgreSQL bagian pertama. Isinya 308 customer.
- shard2: database PostgreSQL bagian kedua. Isinya 281 customer.
- shard3: database PostgreSQL bagian ketiga. Isinya 311 customer.

Kalimatnya: "Ada empat container. App adalah aplikasi web yang mengatur semuanya. Shard1, shard2, dan shard3 adalah tiga bagian databasenya."

## Persiapan, tidak direkam

Buka WSL, browser dashboard http://localhost:3000/, laporan PDF, dan naskah ini di HP. Data sudah bersih. Jangan klik transfer atau checkout sebelum rekam.

## 1. Pembuka

Langkah: tampilkan dashboard.

Ucapkan: "Assalamualaikum, saya Zafnat Paaneah Matusal, NIM 2330511002, kelas 7A. Aplikasi yang saya buat adalah toko online berbasis database terdistribusi dengan tiga shard PostgreSQL dan satu aplikasi Express melalui Docker Compose di WSL."

Ucapkan: "Shard itu satu bagian database. Data pelanggan tidak disimpan di satu tempat, tetapi dibagi ke shard1, shard2, dan shard3. Cara membagi data pelanggan seperti ini disebut sharding."

Ucapkan: "Customer, saldo, dan pesanan dibagi berdasarkan nomor customer yang dihitung dengan hash MD5 supaya tersebar merata. Katalog produk disalin ke semua shard. Menyalin data yang sama ke semua shard disebut replikasi."

## 2. Dashboard dan empat container

Langkah: tunjukkan tiga kartu shard, klik Cari Customer ID 7.

Ucapkan: "Ini dashboard webnya. Tiga kartu ini tiga bagian databasenya, semuanya hidup. Customer tersebar 308, 281, dan 311. Customer 7 tersimpan di shard1."

Langkah: pindah ke terminal WSL.

```
docker compose ps
```

```
curl -s http://localhost:3000/stats | python3 -m json.tool
```

Ucapkan: "Ada empat container. App adalah aplikasi web yang mengatur semuanya, pada port 3000. Shard1, shard2, dan shard3 adalah tiga databasenya, pada port 5433, 5434, dan 5435. Total customer 900 dan produk 60 pada setiap salinan."

## 3. Query

Ucapkan: "Kalau nomor customer diketahui, aplikasi menghitung dia tinggal di shard mana, lalu hanya bertanya ke shard itu. Ini disebut query satu shard."

```
curl -s http://localhost:3000/customers/7 | python3 -m json.tool
```

```
docker compose exec shard1 psql -U ecommerce -d ecommerce -c "SELECT * FROM customers WHERE id=7;"
```

```
docker compose exec shard2 psql -U ecommerce -d ecommerce -c "SELECT * FROM customers WHERE id=7;"
```

Ucapkan: "Customer 7 ada di shard1, kosong di shard2, saldonya 1000. Artinya satu customer hanya tinggal di satu shard."

Ucapkan: "Kalau mencari daftar customer, aplikasi bertanya ke semua shard lalu menggabungkan jawabannya. Ini disebut scatter-gather."

```
curl -s "http://localhost:3000/customers?limit=3" | python3 -m json.tool
```

Ucapkan: "Customer 1 dari shard2, customer 2 dari shard3, customer 3 dari shard1."

Ucapkan: "Agregasi itu menghitung total dari semua shard. Di sini total saldo."

```
curl -s http://localhost:3000/total-balance | python3 -m json.tool
```

Ucapkan: "Shard1 308000, shard2 281000, shard3 311000. Totalnya 900000."

## 4. Transfer 2PC

Ucapkan: "Transfer saldo memakai 2PC, atau Two-Phase Commit. Tahap pertama aplikasi bertanya ke dua shard, siap atau tidak. Tahap kedua, kalau dua-duanya siap transfer dijalankan, kalau satu menolak transfer dibatalkan. Ini menjaga uang tidak keluar dari satu shard tetapi gagal masuk ke shard lain."

```
curl -s -X POST http://localhost:3000/transfer -H "Content-Type: application/json" -d '{"from":7,"to":1,"amount":250}' | python3 -m json.tool
```

Ucapkan: "Customer 7 di shard1 transfer 250 ke customer 1 di shard2. Dua shard menjawab YES, lalu commit. Saldo menjadi 750 dan 1250, total tetap 900000."

```
curl -s -X POST http://localhost:3000/transfer -H "Content-Type: application/json" -d '{"from":7,"to":1,"amount":5000}' | python3 -m json.tool
```

Ucapkan: "Transfer 5000 ditolak karena saldo tidak cukup. Hasilnya ABORTED dan saldo tidak berubah."

## 5. Checkout Saga

Ucapkan: "Checkout memakai Saga. Saga itu transaksi bertahap. Order dibuat PENDING, stok diambil, lalu order dikonfirmasi. Kalau gagal di tengah, Saga berjalan mundur: stok dikembalikan dan order dibatalkan."

```
curl -s -X POST http://localhost:3000/orders -H "Content-Type: application/json" -d '{"customer_id":7,"product_id":2,"qty":1}' | python3 -m json.tool
```

Ucapkan: "Customer 7 di shard1, stok produk 2 dijaga shard3. Order PENDING dibuat, stok diambil, lalu order CONFIRMED. Totalnya 124000 dan stok tersisa 33."

## 6. Shard mati dan CAP

Ucapkan: "Sekarang uji shard mati. CAP itu pilihan saat satu shard mati: layanan tetap jalan walaupun data tidak lengkap, atau layanan berhenti supaya data tetap benar."

```
docker compose stop shard2
```

```
curl -s http://localhost:3000/customers/7 | python3 -m json.tool
```

```
curl -s http://localhost:3000/customers/1 | python3 -m json.tool
```

```
curl -s "http://localhost:3000/customers?limit=3" | python3 -m json.tool
```

```
curl -s "http://localhost:3000/products?limit=3" | python3 -m json.tool
```

Ucapkan: "Shard2 mati. Customer 7 tetap bisa karena tinggal di shard1. Customer 1 gagal karena tinggal di shard2. Daftar customer tampil sebagian. Produk tetap bisa dibaca dari salinan di shard lain."

Ucapkan: "Jadi baca produk memilih layanan tetap jalan, sedangkan saldo memilih data tetap benar. Pilihan CAP berbeda per fitur."

```
docker compose start shard2
```

```
curl -s http://localhost:3000/health | python3 -m json.tool
```

Ucapkan: "Shard2 hidup lagi, health ok, tiga shard hidup lagi."

## 7. Benchmark autocannon

Langkah: buka laporan PDF, tampilkan tabel benchmark. Autocannon tidak perlu dijalankan lagi.

Ucapkan: "Terakhir benchmark. Alatnya autocannon, untuk menembak website berkali-kali dan mengukur kecepatannya sebelum dipakai banyak orang."

Ucapkan: "Pengukurannya 20 koneksi selama 15 detik, ke customer 7, daftar customer, dan produk, pada mode 1, 2, dan 3 shard. Yang dicatat req per sec, yaitu permintaan selesai per detik, latensi atau waktu tunggu, dan p99, yaitu 99 persen permintaan selesai dalam waktu itu atau lebih cepat."

Ucapkan: "Daftar customer paling cepat pada 1 shard, 807 permintaan per detik, dan melambat menjadi 310 pada 3 shard. Penyebabnya semua shard berjalan di satu laptop dan berebut CPU. Manfaat tiga shard di praktik ini adalah data terbagi dan layanan sebagian tetap jalan saat satu shard mati."

## 8. Kesimpulan

Ucapkan: "Kesimpulannya, aplikasi ini membagi data pelanggan ke tiga shard, menyalin katalog produk ke semua shard, mencari data di satu shard dan menggabungkan data dari semua shard, menjaga transfer saldo dengan 2PC, menjalankan checkout dengan Saga, tetap memberi layanan sebagian saat satu shard mati, dan kecepatannya diukur dengan autocannon. Terima kasih."

## Habis rekam

Upload YouTube sebagai Publik atau Tidak Terdaftar. Kirim link YouTube ke chat untuk dimasukkan ke laporan. Lalu kirim LMS: PDF laporan dan kolom teks berisi link repo https://github.com/Zafnat21/ecommerce-sharding-zafnat serta link YouTube.
