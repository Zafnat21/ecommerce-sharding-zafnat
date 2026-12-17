# Naskah Presentasi Laporan Komputasi Paralel dan Terdistribusi

Distributed Database Management System (DDBMS)

Nama: Zafnat Paaneah Matusal (2330511002), Kelas 7A
Proyek: ecommerce-sharding-zafnat
Repositori kode: https://github.com/Zafnat21/ecommerce-sharding-zafnat
Video presentasi YouTube: https://youtu.be/mfmOIZDlDVU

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

## Menit 0.00 sampai 1.00: Pembuka, sharding, dan replikasi

Ucapkan: "Assalamualaikum, saya Zafnat Paaneah Matusal, NIM 2330511002, kelas 7A. Aplikasi yang saya buat adalah aplikasi e-commerce, atau toko online, berbasis database terdistribusi dengan tiga shard PostgreSQL dan satu aplikasi Express yang dijalankan melalui Docker Compose di WSL."

Ucapkan: "Shard itu satu bagian database. Jadi data pelanggan tidak disimpan di satu tempat, tetapi dibagi ke shard1, shard2, dan shard3. Cara membagi data pelanggan seperti ini disebut sharding."

Ucapkan: "Di aplikasi ini, customer, account atau saldo, dan order atau pesanan dibagi berdasarkan nomor customer. Nomor customer dihitung dengan hash MD5 supaya pelanggan tersebar merata ke tiga shard."

Ucapkan: "Kalau replikasi, artinya data yang sama disalin ke semua shard. Yang disalin di sini katalog produk, jadi shard1, shard2, dan shard3 sama-sama punya 60 produk. Stok yang dipakai untuk penjualan tetap dijaga oleh shard pemilik produk supaya stok terakhir tidak terjual dua kali."

## Menit 1.00 sampai 2.30: Dashboard web, arsitektur, dan data

Buka browser ke `http://localhost:3000/`. Tunjukkan kartu status shard1, shard2, dan shard3 yang semuanya UP beserta sebaran customer 308, 281, dan 311 dan total saldo 900000. Pada bagian Cari Customer, ID 7 sudah terisi, klik Cari Customer dan tunjukkan customer 7 tersimpan di shard1. Dashboard ini memanggil endpoint API yang sama dengan demo terminal berikutnya.

Ucapkan: "Ini dashboard webnya. Tiga kartu ini menunjukkan tiga bagian database tadi, semuanya hidup. Customer-nya tersebar 308, 281, dan 311. Pencarian customer 7 menunjukkan customer ini tersimpan di shard1."

Ucapkan: "Transfer, uji shard mati, dan pengukuran kecepatan saya tunjukkan lewat terminal supaya langkahnya terlihat jelas."

Kembali ke terminal, tampilkan container dan sebaran data.

```bash
docker compose ps
```

```bash
curl -s http://localhost:3000/stats | python3 -m json.tool
```

Ucapkan: "Ada empat container, yaitu app pada port 3000 dan shard1, shard2, shard3 pada port 5433, 5434, dan 5435. Datanya ada 900 customer yang tersebar 308, 281, dan 311, serta 60 produk pada setiap salinan. Sebaran ini menunjukkan hasil hitungan hash MD5 cukup merata."

## Menit 2.30 sampai 4.00: Query satu shard, scatter-gather, dan agregasi

Ucapkan: "Sekarang query, atau pencarian data. Kalau nomor customer diketahui, aplikasi bisa menghitung dia tinggal di shard mana. Pencarian seperti ini disebut query satu shard, karena yang ditanya hanya satu shard."

```bash
curl -s http://localhost:3000/customers/7 | python3 -m json.tool
```

Ucapkan: "Customer 7 diarahkan langsung ke shard1. Saldonya masih 1000."

```bash
docker compose exec shard1 psql -U ecommerce -d ecommerce -c "SELECT * FROM customers WHERE id=7;"
```

```bash
docker compose exec shard2 psql -U ecommerce -d ecommerce -c "SELECT * FROM customers WHERE id=7;"
```

Ucapkan: "Buktinya, baris customer 7 ada di shard1 dan kosong di shard2. Artinya satu customer hanya tinggal di satu shard, tidak dobel."

Ucapkan: "Kalau yang dicari daftar customer, aplikasi tidak tahu mereka tinggal di mana saja. Jadi aplikasi bertanya ke semua shard, lalu hasilnya digabung. Cara ini disebut scatter-gather. Scatter artinya menyebar pertanyaan, gather artinya mengumpulkan jawaban."

```bash
curl -s "http://localhost:3000/customers?limit=3" | python3 -m json.tool
```

Ucapkan: "Hasilnya, customer 1 berasal dari shard2, customer 2 dari shard3, dan customer 3 dari shard1. Tiga hasil dari tiga tempat digabung jadi satu daftar."

Ucapkan: "Terakhir, agregasi. Agregasi itu menghitung total dari semua shard. Di sini yang dihitung total saldo semua customer."

```bash
curl -s http://localhost:3000/total-balance | python3 -m json.tool
```

Ucapkan: "Setiap shard menghitung saldonya sendiri, lalu aplikasi menjumlahkannya. Shard1 308000, shard2 281000, shard3 311000. Totalnya 900000."

## Menit 4.00 sampai 6.00: Transaksi 2PC dan Saga

Ucapkan: "Sekarang transaksi antar shard. Yang pertama transfer saldo memakai 2PC, atau Two-Phase Commit. Artinya transaksi dijalankan dalam dua tahap."

Ucapkan: "Tahap pertama, aplikasi bertanya ke dua shard, siap atau tidak. Tahap kedua, kalau dua-duanya siap, transfer dijalankan. Kalau satu saja menolak, transfer dibatalkan. Cara ini dipakai untuk saldo supaya uang tidak keluar dari satu shard tetapi gagal masuk ke shard lain."

```bash
curl -s -X POST http://localhost:3000/transfer -H "Content-Type: application/json" -d '{"from":7,"to":1,"amount":250}' | python3 -m json.tool
```

Ucapkan: "Customer 7 di shard1 transfer 250 ke customer 1 di shard2. Dua shard menjawab YES pada tahap prepare, lalu commit dijalankan. Saldo customer 7 menjadi 750, customer 1 menjadi 1250, dan total saldo tetap 900000."

```bash
curl -s -X POST http://localhost:3000/transfer -H "Content-Type: application/json" -d '{"from":7,"to":1,"amount":5000}' | python3 -m json.tool
```

Ucapkan: "Kalau transfernya 5000, shard1 menolak karena saldo tidak cukup. Hasilnya ABORTED, artinya dibatalkan. Saldo tidak berubah dan tidak ada transaksi yang menggantung."

Ucapkan: "Yang kedua checkout memakai Saga. Saga itu transaksi yang dijalankan bertahap. Langkahnya satu per satu, bukan ditanya siap dulu seperti 2PC."

Ucapkan: "Di checkout ini langkahnya tiga. Pertama order dibuat dengan status PENDING. Kedua stok produk diambil. Ketiga order dikonfirmasi. Kalau gagal di tengah, Saga berjalan mundur. Stok dikembalikan dan order dibatalkan. Langkah mundur ini disebut kompensasi."

```bash
curl -s -X POST http://localhost:3000/orders -H "Content-Type: application/json" -d '{"customer_id":7,"product_id":2,"qty":1}' | python3 -m json.tool
```

Ucapkan: "Customer 7 ada di shard1, sedangkan stok produk 2 dijaga shard3. Order dibuat PENDING di shard1, stok diambil di shard3, lalu order menjadi CONFIRMED. Totalnya 124000 dan stok yang tersisa 33."

## Menit 6.00 sampai 8.00: Kegagalan node dan CAP/PACELC

Ucapkan: "Sekarang uji kalau satu shard mati. Di bagian ini yang dilihat adalah CAP. CAP itu pilihan saat satu bagian database mati: layanan tetap jalan walaupun data tidak lengkap, atau layanan berhenti supaya data tetap benar."

Ucapkan: "PACELC melanjutkan pilihan itu. Kalau tidak ada shard yang mati, pilihannya antara jawaban cepat atau data yang paling baru dan konsisten. Di aplikasi ini pilihan CAP dan PACELC berbeda per fitur."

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

Ucapkan: "Shard2 sekarang mati. Customer 7 tetap bisa diakses karena dia tinggal di shard1. Customer 1 gagal karena dia tinggal di shard2, dan datanya tidak dikarang dari shard lain."

Ucapkan: "Daftar customer tetap tampil, tetapi hanya sebagian, dengan tanda shard2 offline. Produk tetap bisa dibaca karena katalognya disalin ke shard lain. Jadi baca produk dan daftar sebagian memilih layanan tetap jalan."

Ucapkan: "Sebaliknya, saldo dan penulisan ke semua salinan memilih data tetap benar. Kalau shard pemiliknya mati, transaksi dibatalkan supaya saldo dan katalog tidak berbeda antar shard."

```bash
docker compose start shard2
```

```bash
curl -s http://localhost:3000/health | python3 -m json.tool
```

Ucapkan: "Setelah shard2 dihidupkan kembali, health kembali ok dan tiga shard hidup lagi. Data customer 1 bisa diakses lagi tanpa perbaikan manual."

## Menit 8.00 sampai 9.30: Benchmark dengan autocannon

Ucapkan: "Terakhir benchmark, atau pengukuran kecepatan. Alatnya autocannon. Autocannon dipakai untuk menembak website berkali-kali dan mengukur kecepatannya sebelum aplikasi dipakai banyak orang."

Ucapkan: "Pengukurannya memakai 20 koneksi selama 15 detik. Alamat yang ditembak ada tiga: customer 7, daftar customer, dan produk. Pengukuran diulang pada mode 1, 2, dan 3 shard, dan datanya di-seed ulang secara bersih setiap mode."

Ucapkan: "Yang dicatat ada tiga. Req per sec adalah jumlah permintaan yang selesai dalam satu detik. Latensi adalah waktu tunggu jawaban, semakin kecil semakin cepat. P99 artinya 99 persen permintaan selesai dalam waktu itu atau lebih cepat."

Tampilkan tabel benchmark pada laporan atau BENCHMARK.md. Bila waktu memungkinkan, jalankan satu contoh benchmark langsung.

```bash
npx autocannon -c 20 -d 15 http://localhost:3000/customers
```

Ucapkan: "Hasilnya, pencarian customer 7 relatif datar, sekitar 848 sampai 963 permintaan per detik. Daftar customer justru melambat, dari 807 permintaan per detik pada 1 shard menjadi 310 permintaan per detik pada 3 shard."

Ucapkan: "Penyebabnya, semua shard berjalan pada satu laptop yang sama dan berebut CPU. Menambah shard tidak menambah komputer, sedangkan pertanyaan ke semua shard dan penggabungan hasilnya menambah pekerjaan. Manfaat tiga shard pada praktik ini adalah data terbagi dan tetap ada layanan saat satu shard mati, bukan kecepatan mentah pada satu mesin."

## Menit 9.30 sampai 10.00: Kesimpulan

Ucapkan: "Kesimpulannya, aplikasi ini membagi data pelanggan ke tiga shard, menyalin katalog produk ke semua shard, bisa mencari data di satu shard dan menggabungkan data dari semua shard, menjaga transfer saldo dengan 2PC, menjalankan checkout dengan Saga, tetap memberi layanan sebagian saat satu shard mati, dan kecepatannya sudah diukur dengan autocannon pada mode 1, 2, dan 3 shard. Terima kasih."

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
