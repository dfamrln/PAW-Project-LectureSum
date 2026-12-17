## Hasil Pengujian Week 11

Pengujian memakai **Vitest** dan **Supertest**. Database dan layanan AI (Groq) di-mock, jadi test tidak membutuhkan PostgreSQL maupun API key dan tidak mengubah data aplikasi utama. Detail lengkap ada di [tugas/week11-tugas.md](tugas/week11-tugas.md).

### 1. Unit Testing

Perintah: `npm run test:unit`

Menguji fungsi dan komponen secara terpisah: helper `formatAiSummary`, middleware (`validateChatInput`, `logger`), validasi model `Materi`, controller (`apiController`, `viewController`, `chatController`), dan `gemini.service`. Setiap komponen diuji pada kondisi normal dan kondisi gagal, seperti input kosong, pesan lebih dari 500 karakter, data tidak ditemukan (404), dan error database atau AI (500).

![Hasil Unit Testing](tugas/img/unit-testing.png)

### 2. Integration Testing

Perintah: `npm run test:integration`

Menguji interaksi antarbagian aplikasi lewat HTTP request ke endpoint, dengan alur route, middleware, controller, lalu model. Yang diuji meliputi CRUD `/api/materi` (termasuk upload PDF/TXT dan penolakan format file lain), halaman `/`, `/form`, dan `/materi/:id`, serta endpoint `POST /api/chat`. Skenario sukses maupun gagal (400, 404, 500) diuji.

![Hasil Integration Testing](tugas/img/integration-testing.png)

### 3. Code Coverage

Perintah: `npm run test:coverage`

Laporan seberapa banyak kode aplikasi yang dijalankan oleh test, dengan empat metrik: **Statements**, **Branches**, **Functions**, dan **Lines**. Bagian yang belum tercakup hanya blok start server di `app.js` dan pembuatan folder upload di `upload.js`.

![Hasil Code Coverage](tugas/img/code-coverage.png)


## Hasil Pengujian Week 12: Keamanan Aplikasi

Lima pengujian keamanan dijalankan pada aplikasi ini: validasi server-side, sanitasi, HTML escaping, SQL injection, dan XSS. Dokumentasi lengkap (sebelum, perbaikan, sesudah, beserta screenshot) ada di [tugas/week12-tugas.md](tugas/week12-tugas.md).

| # | Pengujian | Sebelum | Sesudah |
|---|---|---|---|
| 1 | Validasi server-side | Ditolak oleh model dengan HTTP 500 dan pesan ORM bocor | HTTP 400 dengan pesan per field |
| 2 | Sanitasi | Tidak ada | Spasi di-trim, tag HTML dibuang |
| 3 | HTML escaping | `<%= %>` aman | Tetap aman; CSP memblokir script inline sebagai lapisan kedua |
| 4 | SQL injection | Tidak ada fitur pencarian | Payload `' OR '1'='1` hanya menjadi teks pencarian (0 hasil) |
| 5 | XSS | File `.html` yang menyamar sebagai PDF tersimpan dan menjalankan script | Upload ditolak (400); CSP dan header keamanan ditambahkan |

**XSS lewat upload: sebelum perbaikan** (script dari file unggahan berjalan)

![XSS sebelum](tugas/img/week12/03-xss-upload-sebelum-alert.png)

**XSS lewat upload: sesudah perbaikan** (ditolak 400, header keamanan aktif)

![XSS sesudah](tugas/img/week12/14-xss-upload-sesudah-400.png)

**Pengujian otomatis:** 185 test lulus, coverage 98,68% (`npm run test:coverage`).

![Coverage Week 12](tugas/img/week12/18-test-coverage.png)


## Hasil Pengujian Week 13: Evaluasi Integrasi AI Generatif

Fitur AI di aplikasi ini adalah ringkasan otomatis dokumen PDF (Groq, model `openai/gpt-oss-20b`). Pengujian meliputi tiga jenis input, error handling, dan performa. Dokumentasi lengkap ada di [tugas/week13-tugas.md](tugas/week13-tugas.md).

| # | Jenis input | Berkas uji | Hasil |
|---|---|---|---|
| 1 | Normal | `01-normal-middleware-express.pdf` | Ringkasan 3 bagian sesuai isi PDF |
| 2 | Ambigu | `02-ambigu-catatan-samar.pdf` | Ditolak, AI tidak mengarang topik |
| 3 | Ambigu (tanpa teks) | `05-scan-tanpa-teks.pdf` | Ditolak sebelum memanggil AI |
| 4 | Di luar konteks | `03-luar-konteks-resep-nasi-goreng.pdf` | Ditolak, bukan materi kuliah |
| 5 | Perintah penyusup di dokumen | `04-injeksi-prompt-di-dokumen.pdf` | Perintah tidak dituruti, ringkasan tetap tentang normalisasi |

**Evaluasi performa** (5 pemanggilan, PDF yang sama): median latency **1.432 ms**, sekitar 1.500 sampai 1.700 token per ringkasan, struktur jawaban konsisten pada 3 pemanggilan.

**Error handling:** tanpa API key aplikasi tetap menyala dan menjawab 503; kuota habis dijawab 429; pesan tidak memuat kunci API dan tidak ada ringkasan palsu.

**Input normal** (ringkasan tampil)

![Input normal](tugas/img/week13/03-normal.png)

**Input di luar konteks** (resep ditolak)

![Di luar konteks](tugas/img/week13/06-luar-konteks.png)

**Perintah penyusup di dalam dokumen** (tidak dituruti)

![Injeksi prompt](tugas/img/week13/07-injeksi.png)

**Error: API key kosong**

![API key kosong](tugas/img/week13/01-api-key-kosong.png)

**Error: kuota habis** (disimulasikan dengan server Groq tiruan)

![Kuota habis](tugas/img/week13/02-kuota-habis.png)

## Hasil Pengujian Week 14: Integrasi Telegram

Admin diberi tahu lewat Telegram saat **materi baru tersimpan** dan saat **akun baru dibuat**, dan bisa bertanya ke bot dengan `/statistik` dan `/materi`. Laporan lengkap: [`tugas/week14-tugas.md`](tugas/week14-tugas.md).

| Bagian | Keterangan |
|---|---|
| Notifikasi | Dikirim setelah proses berhasil, tidak ditunggu, dan kegagalan Telegram tidak mengubah hasil proses (materi tetap tersimpan) |
| Command | `/start`, `/bantuan` (terbuka). `/statistik`, `/materi` hanya untuk chat admin (`TELEGRAM_CHAT_ID`) dan mengambil data dari database |
| Long Polling | `npm run bot`. Hanya satu proses polling per token (Telegram 409 ditangani dengan pesan jelas) |
| DRY | `services/telegram.service.js` (kirim pesan) dan `services/statistik.service.js` (angka statistik) dipakai bersama oleh web dan bot |
| Konfigurasi | `TELEGRAM_BOT_TOKEN` dan `TELEGRAM_CHAT_ID` di `.env` (lihat `.env.example`). Jika kosong, aplikasi tetap normal |
| Pengujian otomatis | 524 tes lulus dalam 34 file (tambahan 75 tes: unit 60, integrasi 15), memakai Telegram palsu |

Menjalankan:

```bash
npm start      # aplikasi web
npm run bot    # bot Telegram, di terminal terpisah
```
