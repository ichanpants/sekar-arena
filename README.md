# SEKAR Arena

**Sentra Edukasi Keuangan digitAl dan Rupiah — Akses Responsif Edukasi & Nilai Aktual**

Aplikasi web untuk edukasi publik dan UMKM KPwBI Jember. Peserta masuk dengan PIN, mengerjakan pre-test bila ada, mengunduh materi yang dibuka host, lalu dinilai lewat kuis live atau post-test. Nilai lima pilar (EKD, PeKA, CBP, Kebanksentralan, SIAPIK) dicatat dan dilaporkan terpisah.

## Halaman

| Halaman | Untuk | Isi |
|---|---|---|
| `index.html` | Peserta | Masuk dengan PIN dan nama tampilan |
| `arena.html` | Peserta | Pre-test, kuis live atau post-test, remedial, papan skor, podium |
| `belajar.html` | Peserta | Ringkasan pilar dan unduhan modul |
| `siapik.html` | UMKM | Panduan dan latihan pencatatan keuangan |
| `host.html` | Host | Fase, pilar, buka/tutup materi, TTL, sinkronisasi |
| `monitoring.html` | Monitoring | Rekap, skala 1–5 per soal, grafik, ekspor, laporan Microsoft 365 |
| `soal.html` | Host, Admin | Ubah soal, pilihan, kunci, dan pembahasan untuk sesi baru |
| `admin.html` | Admin | Semua sesi, penyesuaian nilai yang tercatat, hapus sesi |

## Mencoba di komputer sendiri

```
python -m http.server 5173
```

Buka `http://localhost:5173`. Membuka berkas langsung (`file://`) tidak bisa karena modul JavaScript butuh server HTTP.

Bila `CONFIG` di `supabase-client.js` dikosongkan dan `DEMO_KEYS` diisi dari `private/demo-keys.js`, aplikasi berjalan dalam **mode demo**. Data tersimpan di browser itu saja, jadi ponsel lain tidak bisa ikut. Untuk mencobanya, buka `host.html` di satu tab, buat sesi, lalu masuk sebagai peserta di tab lain. Di halaman Host ada tombol untuk menambah 8, 50, atau 300 pemain simulasi yang ikut menjawab. Di `monitoring.html` ada tombol "Muat data contoh".

## Menyiapkan versi produksi

### 1. Supabase
1. Buat proyek baru, buka SQL Editor, lalu jalankan seluruh isi `supabase/schema.sql`, lalu `private/seed-kunci.sql`, `supabase/admin.sql`, `supabase/bank-soal.sql`, dan `supabase/tambah-soal.sql`, sesuai urutan ini.
2. Buat akun staf di Authentication > Users dan matikan pendaftaran mandiri.
3. Beri peran `host`, `monitoring`, atau `admin` (contoh perintahnya ada di awal `schema.sql`). Staf perlu keluar lalu masuk lagi setelah peran diubah.
4. Isi `CONFIG` di `assets/js/supabase-client.js` dengan URL proyek dan anon/publishable key.
5. Kunci jawaban awal ada di `private/seed-kunci.sql`. Folder `private/` tidak ikut ke GitHub, jadi simpan salinannya.

### 2. Apps Script
1. Buat proyek di script.google.com, tempel `apps-script/Code.gs`, dan isi Script Properties sesuai komentar di awal berkas. Ini cukup untuk mengirim rekap ke Excel.
2. Untuk unduhan materi, simpan modul di Google Drive dengan akses private, lalu tambahkan `apps-script/Materi.gs` beserta Script Properties-nya.
3. Deploy sebagai Web app: *Execute as* **Me**, *Who has access* **Anyone**.
4. Salin URL `/exec` ke `PROXY_URL` di `assets/js/drive-proxy.js`.

Kunci di `MATERIAL_MAP` harus sama dengan `key` di daftar `MATERIALS` (`data-modules.js`). Ukuran berkas maksimal 20 MB.

### 3. Microsoft 365 (opsional)
- **Webhook rekap:** buat alur Power Automate dengan trigger HTTP, lalu simpan URL-nya di Script Property `POWER_AUTOMATE_URL`. Alur menerima `{ "rows": [...] }`, satu baris per pilar, dan menambahkannya ke tabel Excel. Mengirim dua kali menambah baris dua kali. Selama kosong, tombol kirim di halaman Host menjalankan simulasi.
- **Tautan Excel di Host:** tempel sekali di kartu Sinkronisasi Microsoft 365. Tersimpan di browser itu saja, jadi tiap laptop perlu mengisinya sendiri.
- **Laporan tersemat:** tempel tautan embed SharePoint Excel atau Power BI di halaman Monitoring. Tautan "Publish to web" ditolak karena terbuka untuk umum.
- **Paket ekspor:** ZIP berisi satu folder per pilar (CSV + manifest) dan `manifest.json`. Manifest mencatat pemisah kolom, tanda desimal, baris judul tabel (`header_line`), dan SHA-256.

## Cara nilai dihitung

Host memilih format tes saat membuat sesi. Sesi per pilar memakai semua soal pilar itu di Bank soal (5 sampai 30 per jenis, disarankan minimal 10). Format gabungan memakai satu tes untuk semua materi, dan nilainya tetap dicatat per pilar.

| Skala mentah pre/post | Per pilar (contoh 5 soal) | Gabungan 10 soal | Gabungan 15 soal |
|---|---|---|---|
| EKD | 0–50 | 0–20 | 0–30 |
| PeKA | 0–25 | 0–10 | 0–15 |
| CBP | 0–15 | 0–6 | 0–9 |
| Kebanksentralan | 0–20 | 0–8 | 0–12 |
| SIAPIK | 0–100 | 0–40 | 0–60 |

Gabungan 10 soal hanya memuat 2 soal per pilar, jadi nilai per orang cukup kasar (0, 50, atau 100). Pakai 15 soal bila hasil per pilar penting.

- **Nilai 0–100** = nilai mentah / skala maksimal × 100.
- **Skala 1–5** = 1 + nilai / 25, dibulatkan ke satu angka di belakang koma (misalnya 4,1).
- **Nilai post** berasal dari satu sumber yang dipilih saat sesi dibuat: kuis live atau post-test. Kuis live menggantikan post-test. Nilainya dihitung dari jumlah jawaban benar, bukan dari poin kecepatan, dan soal yang tidak dijawab bernilai nol.
- **Pre-test** opsional. Tanpa pre-test, gain tidak dihitung.
- **Remedial** opsional, sekali per peserta, hanya untuk pilar yang nilainya di bawah target sesi. Soalnya dari bank soal yang belum dibahas di sesi itu.
- **Nilai akhir** = nilai tertinggi antara post dan remedial. Nilai post awal tidak ditimpa dan tetap tampil di laporan. Nilai tidak bisa diubah manual oleh host.
- **Gain dengan kuis live** membandingkan soal yang berbeda (bank tes dan bank live), jadi kurang setara dibanding post-test yang soalnya sama dengan pre-test.
- **Gain** = post − pre, hanya untuk peserta yang mengerjakan keduanya.
- **Gain ternormalisasi** = rata-rata gain / (100 − rata-rata pre).
- **Kuis live:** jawaban benar bernilai 500–1.000 sesuai kecepatan, ditambah bonus streak 100–400. Soal terakhir bernilai ganda. Papan skor menjumlahkan poin permainan, dan poin ini tidak masuk ke gain.

## Mekanik kuis live
Terinspirasi alur kuis di layar besar: lobi dengan karakter dan musik, hitung mundur, ubin jawaban bersimbol (kawung, daun, ombak, bintang) yang sama di layar host dan ponsel, grafik jumlah pemilih, naik-turun peringkat, soal akhir berpoin ganda, dan podium lima besar. Soal tertutup sendiri saat semua sudah menjawab atau waktu habis. Musik, efek suara, dan karakter dibuat khusus dalam kode, tanpa berkas pihak lain.

## Keamanan
- Peserta tidak punya akses ke tabel. Mereka hanya memanggil empat fungsi, dan jawaban dinilai di server.
- ID dan URL Google Drive hanya ada di Apps Script. Setiap unduhan memeriksa PIN, token peserta, status buka, dan `expires_at`.
- TTL membatasi waktu mengunduh. Berkas yang sudah terunduh tetap bisa disimpan atau dibagikan oleh peserta.
- PIN hanya 6 angka. Untuk acara terbuka, tutup sesi setelah selesai agar PIN tidak berlaku lagi.
- Teks soal ada di JavaScript sehingga bisa dibaca sebelum kuis; kunci jawabannya tidak, setelah langkah 1.5 dilakukan.

## Deploy
Situs ini statis tanpa proses build. Alamat resminya `https://sekar-arena.web.id`, dilayani GitHub Pages dari branch `main`. Folder yang sama bisa diunggah ke Vercel (Framework Preset: *Other*).

Sebelum commit yang mengubah `assets/js` atau `assets/css`, jalankan `python tools/versi.py`. Skrip ini memasang nomor versi pada setiap rujukan berkas, supaya browser tidak mencampur halaman baru dengan skrip lama.

DNS untuk GitHub Pages: empat record A pada `@` ke `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`, dan CNAME `www` ke `ichanpants.github.io`.
