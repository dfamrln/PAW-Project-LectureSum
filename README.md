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
