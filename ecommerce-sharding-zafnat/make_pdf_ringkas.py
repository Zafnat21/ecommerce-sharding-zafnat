#!/usr/bin/env python3
from fpdf import FPDF
import os

IMG = os.path.expanduser("~/workspace/user/media_library/image")
OUT = os.path.expanduser("~/workspace/ecommerce-sharding-zafnat/Laporan_Komputasi_Paralel_dan_Terdistribusi_Zafnat_2330511002.pdf")
W = 180  # usable width mm

class PDF(FPDF):
    def footer(self):
        self.set_y(-12)
        self.set_font("helvetica", "", 8)
        self.set_text_color(110, 110, 110)
        self.cell(0, 6, f"Laporan Komputasi Paralel dan Terdistribusi - Zafnat Paaneah Matusal (2330511002) - halaman {self.page_no()}", align="C")
        self.set_text_color(0, 0, 0)

pdf = PDF("P", "mm", "A4")
pdf.set_margins(15, 14, 15)
pdf.set_auto_page_break(True, 16)
pdf.add_page()

def h(text, size=13, before=5, after=2):
    pdf.ln(before)
    pdf.set_font("helvetica", "B", size)
    pdf.multi_cell(0, 6, text)
    pdf.ln(after)

def p(text, size=10.5):
    pdf.set_font("helvetica", "", size)
    pdf.multi_cell(0, 5.2, text)

def bullet(text, size=10.5):
    pdf.set_font("helvetica", "", size)
    x = pdf.get_x()
    pdf.cell(5, 5.2, "-")
    pdf.multi_cell(W - 5, 5.2, text)
    pdf.set_x(x)

def numbered(n, text, size=10.5):
    pdf.set_font("helvetica", "", size)
    x = pdf.get_x()
    pdf.cell(7, 5.2, f"{n}.")
    pdf.multi_cell(W - 7, 5.2, text)
    pdf.set_x(x)

def table(headers, rows, widths, size=9.5, header_fill=(30, 60, 110)):
    pdf.set_font("helvetica", "B", size)
    pdf.set_fill_color(*header_fill)
    pdf.set_text_color(255, 255, 255)
    for hd, wd in zip(headers, widths):
        pdf.cell(wd, 6.5, hd, border=1, fill=True, align="C")
    pdf.ln()
    pdf.set_text_color(0, 0, 0)
    pdf.set_font("helvetica", "", size)
    for i, row in enumerate(rows):
        # row height from wrapped text
        lines = 1
        for txt, wd in zip(row, widths):
            n = len(pdf.multi_cell(wd, 5, str(txt), dry_run=True, output="LINES"))
            lines = max(lines, n)
        rh = max(6, lines * 5 + 1)
        if pdf.get_y() + rh > 281:
            pdf.add_page()
        y = pdf.get_y(); x = pdf.get_x()
        if i % 2 == 1:
            pdf.set_fill_color(235, 240, 248)
        else:
            pdf.set_fill_color(255, 255, 255)
        for txt, wd in zip(row, widths):
            pdf.set_xy(x, y)
            pdf.multi_cell(wd, 5, str(txt), border=1, fill=True)
            # fill rest of cell height
            pdf.rect(x, y, wd, rh)
            x += wd
        pdf.set_xy(15, y + rh)
    pdf.ln(1)

fig_no = 0
def figure(fname, caption, width=170):
    global fig_no
    fig_no += 1
    width = width * 0.88
    from PIL import Image
    path = os.path.join(IMG, fname)
    iw, ih = Image.open(path).size
    fh = width * ih / iw
    need = fh + 12
    if pdf.get_y() + need > 281:
        pdf.add_page()
    x = 15 + (W - width) / 2
    pdf.image(path, x=x, y=pdf.get_y(), w=width)
    pdf.set_y(pdf.get_y() + fh + 1)
    pdf.set_font("helvetica", "I", 9)
    pdf.multi_cell(0, 4.6, f"Gambar {fig_no}. {caption}", align="C")
    pdf.ln(2)

# ---------- COVER ----------
pdf.ln(22)
pdf.set_font("helvetica", "B", 17)
pdf.multi_cell(0, 8, "LAPORAN KOMPUTASI PARALEL DAN TERDISTRIBUSI", align="C")
pdf.set_font("helvetica", "", 12.5)
pdf.set_x(15)
pdf.multi_cell(0, 6.5, "Distributed Database Management System (DDBMS)", align="C")
pdf.ln(2)
pdf.set_line_width(0.7)
pdf.line(15, pdf.get_y(), 195, pdf.get_y())
pdf.set_line_width(0.2)
pdf.ln(4)
pdf.set_font("helvetica", "", 11.5)
for line in [
    "Nama: Zafnat Paaneah Matusal",
    "Kelas: 7A",
    "NIM: 2330511002",
]:
    pdf.cell(0, 7, line); pdf.ln()

# ---------- SOAL ----------
h("Soal", 13, before=8)
for t in [
    "Buat aplikasi web berbasis database terdistribusi, domain bebas (dipilih e-commerce).",
    "Minimal 3 shard (atau 2 shard + 1 replika), dijalankan dengan Docker Compose.",
    "Strategi fragmentasi dan alokasi harus dijustifikasi: tabel yang di-shard, yang direplikasi, dan shard key.",
    "Query satu shard dan scatter-gather, minimal satu agregasi lintas shard.",
    "Minimal satu transaksi lintas shard (2PC atau Saga) dengan penanganan kegagalan.",
    "Uji kegagalan node dan analisis CAP/PACELC per fitur.",
    "Benchmark autocannon /customers/7, /customers, /products; catat req/sec, latensi rata-rata, p99; bandingkan 1, 2, dan 3 shard.",
    "Pengumpulan: repositori kode (README cara menjalankan), laporan PDF maksimal 15 halaman, presentasi 10 menit di YouTube.",
]:
    bullet(t)

# ---------- JAWABAN ----------
h("Jawaban", 14, before=7)

h("1. Tujuan", 12, before=2)
p("Membangun aplikasi e-commerce dengan 3 shard PostgreSQL dan membuktikan sharding, replikasi, query terdistribusi, transaksi 2PC dan Saga, perilaku saat node mati, serta performa 1, 2, dan 3 shard. Express berperan sebagai router query dan koordinator transaksi.")

h("2. Desain Data", 12)
table(
    ["Tabel", "Strategi", "Kunci / penempatan", "Alasan"],
    [
        ["customers", "Hash sharding", "md5(customer_id) mod jumlah shard", "Tabel besar; hash menyebar merata, anti hotspot"],
        ["accounts", "Sharding, kolokasi", "customer_id sama dengan customers", "Saldo diakses bersama pelanggan; transfer lokal murah"],
        ["orders", "Sharding, kolokasi", "customer_id; ID UUID", "Riwayat ada di shard pelanggan; UUID tidak tabrakan"],
        ["products", "Replikasi penuh katalog", "Semua shard; stok otoritatif di shard pemilik hash(product_id)", "Tabel referensi kecil, sering dibaca dan di-JOIN lokal"],
    ],
    [26, 38, 56, 60],
)
bullet("Routing: 8 karakter hex pertama MD5(customer_id) diubah ke bilangan bulat, lalu modulo jumlah shard aktif (SHARD_COUNT 1, 2, atau 3).")
bullet("Data seed: 900 customer, 900 account saldo 1000 (total 900000), 60 produk per replika, 600 order historis.")
bullet("Sebaran customer: mode 3 shard 308/281/311, mode 2 shard 449/451, mode 1 shard 900 di shard1. Hash cukup merata.")
bullet("Completeness: tiap baris tepat di satu shard. Disjointness: customer 7 hanya di shard1. Reconstruction: UNION hasil scatter-gather.")
bullet("Arsitektur: app Express port 3000; shard1/2/3 PostgreSQL 16-alpine port host 5433/5434/5435; max_prepared_transactions=10 untuk 2PC.")

h("3. Langkah Kerja", 12)
steps = [
    "Cek Docker dan Compose di WSL, buka folder ecommerce-sharding-zafnat.",
    "SHARD_COUNT=3 docker compose up -d --build, lalu docker compose ps.",
    "Seed: docker compose exec -e SHARD_COUNT=3 app npm run seed, cek /stats dan /health.",
    "Uji /customers/7 (satu shard), /customers (scatter-gather), /products (replika), /total-balance dan /stats/revenue (agregasi).",
    "Uji transfer 2PC berhasil dan ditolak, tulis produk ke semua replika, checkout Saga berhasil dan dikompensasi.",
    "docker compose stop shard2, uji semua fitur, lalu start shard2 dan cek pemulihan.",
    "Ulangi seed dan benchmark autocannon pada mode 3, 2, dan 1 shard.",
]
for i, s in enumerate(steps, 1):
    numbered(i, s)

h("4. Hasil dan Bukti", 12)
p("Semua hasil berikut dari praktik nyata di laptop penulis, mode 3 shard kecuali disebut lain.")
pdf.ln(2)

figure("image-113e9d73.png", "docker compose ps: app dan shard1, shard2, shard3 semua Up (healthy).", 175)
figure("image-58fb0a5c.png", "Seed mode 3 shard: customer 308/281/311, produk 60 per replika, order 209/182/209.", 145)
bullet("Hasil: /stats total 900 customer, 900 account, 600 order, 60 produk per replika, partial false. /health ok, 3 shard up.")
pdf.ln(1)
figure("image-6acfcb86.png", "Customer 7 ada di shard1 (1 baris), tidak ada di shard2 (0 baris); max_prepared_transactions = 10.", 170)
bullet("Hasil: GET /customers/7 hanya ke shard1 (single-shard), saldo 1000. Fragmentasi terbukti disjoint.")
pdf.ln(1)
figure("image-ab946dff.png", "Scatter-gather /customers?limit=3: data dari shard2, shard3, shard1 digabung router.", 122)
bullet("Hasil: agregasi /total-balance = 900000 (308000/281000/311000). /stats/revenue: 600 order, total 1090099830, rata-rata 1816833,05.")
pdf.ln(1)
figure("image-64c726a5.png", "Transfer 2PC 250 dari customer 7 (shard1) ke customer 1 (shard2): prepare YES, commit ok, COMMITTED.", 150)
bullet("Hasil: saldo menjadi 750 dan 1250, total saldo tetap 900000. Invariant terjaga.")
pdf.ln(1)
figure("image-d04879e0.png", "Transfer 5000 ditolak: saldo tidak cukup, status ABORTED.", 170)
bullet("Hasil: pg_prepared_xacts kosong di shard1 dan shard2. Tidak ada transaksi menggantung.")
pdf.ln(1)
figure("image-f2aedbca.png", "Produk 61 identik di shard1, shard2, dan shard3 setelah penulisan replikasi 2PC.", 145)
bullet("Hasil: POST /products id 61 prepare YES dan commit ok di 3 replika. POST duplikat ditolak, tidak ada replika berubah.")
pdf.ln(1)
figure("image-9d394fe5.png", "Checkout Saga customer 7 produk 2: CONFIRMED, stok otoritatif shard3 berkurang 34 ke 33.", 145)
figure("image-08ce1800.png", "Saga gagal setelah reservasi stok: COMPENSATED, order CANCELLED, stok dikembalikan.", 150)
bullet("Hasil: kompensasi Saga = restock di shard pemilik produk + cancel order di shard customer.")
pdf.ln(1)
figure("image-ed4fa196.png", "shard2 dihentikan; tersisa app, shard1, dan shard3.", 150)
figure("image-6b0ec70e.png", "Scatter-gather saat shard2 mati: partial true, shards_offline [shard2], data dari shard1 dan shard3.", 115)
bullet("Hasil: /customers/7 tetap bisa (shard1). /customers/1 error jelas, data tidak dikarang. /products tetap bisa dari replika shard1.")
bullet("Hasil: POST /products dan transfer lintas shard saat shard2 mati dibatalkan (abort), tidak ada perubahan sebagian. Transfer satu shard (7 ke 3) tetap COMMITTED, saldo 740 dan 1010.")
pdf.ln(1)
figure("image-43e53747.png", "shard2 dihidupkan lagi: semua container Up (healthy), customer 1 bisa diakses, saldo 1250.", 150)

h("5. Analisis", 12)
bullet("Query satu shard cepat dan murah karena router tahu shard tujuan dari hash. Scatter-gather harus menanya semua shard lalu menggabung hasil, jadi lebih lambat.")
bullet("Agregasi lintas shard memakai pola map-reduce: tiap shard menghitung subtotal, router menjumlahkan.")
bullet("2PC memberi atomicity kuat (semua commit atau semua abort) tetapi bisa memblokir saat koordinator mati. Saga tidak memblokir, tetapi konsistensi akhirnya lewat kompensasi. Koordinator 2PC di app belum punya recovery log, jadi kegagalan koordinator di tengah commit belum diuji.")
bullet("Replikasi products membuat baca dan JOIN lokal serta tetap tersedia saat satu shard mati. Harga yang dibayar: tulis harus ke semua replika dan dibatalkan bila satu replika mati. Stok katalog replika bisa tertinggal dari stok otoritatif shard pemilik (terlihat 34 padahal otoritatif 33 setelah Saga); stok otoritatif itulah yang dipakai untuk penjualan.")
pdf.ln(1)
p("Perilaku saat shard2 mati dan klasifikasi CAP/PACELC:")
pdf.ln(1)
table(
    ["Fitur", "Hasil saat shard2 mati", "CAP", "PACELC"],
    [
        ["/customers/7 (shard1)", "Berhasil", "AP untuk shard hidup", "Latensi rendah, data shard sendiri konsisten"],
        ["/customers/1 (shard2)", "Error, data tidak dikarang", "CP", "Konsistensi dijaga, ketersediaan dikorbankan"],
        ["/customers scatter-gather", "Berhasil parsial, ditandai partial", "AP", "Latensi dan ketersediaan diutamakan"],
        ["/products baca replika", "Berhasil dari shard1", "AP", "Replika memberi ketersediaan"],
        ["POST /products replikasi", "Dibatalkan, tidak ada replika berubah", "CP", "Konsistensi antar replika dijaga"],
        ["Transfer lintas shard 2PC", "Dibatalkan (abort)", "CP", "Atomicity di atas ketersediaan"],
        ["Transfer satu shard", "Berhasil, transaksi lokal", "AP untuk shard hidup", "Tidak perlu koordinasi lintas shard"],
    ],
    [48, 58, 34, 40],
)
p("Benchmark. Metode: autocannon -c 20 -d 15, reseed bersih tiap konfigurasi, dijalankan via npx Node Windows melalui interop WSL.")
pdf.ln(1)
table(
    ["Konfigurasi", "Endpoint", "Req/sec rata-rata", "Latensi rata-rata (ms)", "Latensi p99 (ms)"],
    [
        ["1 shard", "/customers/7", "848,40", "23,09", "97"],
        ["1 shard", "/customers", "807,27", "24,29", "69"],
        ["1 shard", "/products", "1302,74", "14,84", "53"],
        ["2 shard", "/customers/7", "962,54", "20,28", "91"],
        ["2 shard", "/customers", "442,07", "44,76", "107"],
        ["2 shard", "/products", "1080,94", "18,01", "62"],
        ["3 shard", "/customers/7", "946,14", "20,70", "92"],
        ["3 shard", "/customers", "309,94", "64,14", "164"],
        ["3 shard", "/products", "1061,34", "18,33", "61"],
    ],
    [30, 40, 40, 40, 30],
)
figure("image-e2eb337f.png", "Contoh hasil autocannon mode 3 shard endpoint /customers: 309,94 req/sec, p99 164 ms.", 145)
bullet("Scatter-gather /customers makin lambat saat shard bertambah (807 ke 442 ke 310 req/sec) karena biaya fan-out dan penggabungan hasil.")
bullet("Query satu shard /customers/7 relatif stabil di semua mode (848 sampai 963 req/sec).")
bullet("Di satu laptop semua shard berbagi CPU dan RAM yang sama, jadi menambah shard tidak menambah perangkat keras. Manfaat sharding baru terasa di mesin terpisah dan data jauh lebih besar.")
bullet("Manfaat replikasi yang terbukti di praktik ini adalah ketersediaan dan failover, bukan kecepatan baca.")

h("6. Kesimpulan", 12)
bullet("Aplikasi e-commerce 3 shard berjalan dengan Docker Compose dan memenuhi semua poin soal.")
bullet("Hash sharding menyebar data merata; replikasi products menjaga baca tetap tersedia saat satu shard mati.")
bullet("2PC menjaga total saldo tetap 900000 dan abort bersih tanpa transaksi menggantung; Saga mengompensasi kegagalan dengan restock dan cancel.")
bullet("Fitur uang dan tulis replika bersifat CP, baca replika dan scatter-gather bersifat AP. Benchmark menunjukkan overhead koordinasi di satu laptop.")

h("Sumber", 12)
p("Buku Petunjuk Praktikum Distributed Database Management System (DDBMS), Modul 0 sampai 6, mata kuliah Sistem Basis Data Terdistribusi. Kode diadaptasi dari materi tersebut untuk domain e-commerce 3 shard.")
pdf.ln(3)
pdf.set_font("helvetica", "", 10)
pdf.cell(0, 5.5, "Repositori kode: https://github.com/Zafnat21/ecommerce-sharding-zafnat"); pdf.ln()
pdf.cell(0, 5.5, "Video presentasi YouTube: https://youtu.be/mfmOIZDlDVU"); pdf.ln()

pdf.output(OUT)
print(OUT, pdf.page_no(), "pages", os.path.getsize(OUT), "bytes, figures", fig_no)
