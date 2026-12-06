# Week 12 — Implementasi dan Pengujian Keamanan Aplikasi

Project: **LectureSum** (Express 5 + EJS + Sequelize/PostgreSQL + ringkasan AI)

Dokumen ini memuat lima pengujian keamanan (validasi server-side, sanitasi, HTML escaping, SQL injection, XSS), temuan **sebelum** perbaikan, perbaikan yang dilakukan, dan hasil uji ulang **sesudah** perbaikan. Semua screenshot berasal dari pengujian yang dijalankan sendiri pada aplikasi ini.

## Lingkungan Pengujian

| Item | Nilai |
|---|---|
| Sistem | Windows, terminal PowerShell di VS Code |
| Aplikasi | LectureSum (`npm start`, `http://localhost:5173`), PostgreSQL lokal |
| Browser | Brave (DevTools: Console) |
| Alat HTTP | `curl.exe` (melewati validasi frontend) dan `fetch` dari Console browser |
| Test otomatis | Vitest 3.2.7 + Supertest |

**Cara memperoleh kondisi "sebelum".** Perubahan Week 12 disimpan sementara dengan `git stash -u`, sehingga yang berjalan adalah kode Week 11 (commit `fc7b834`). Setelah pengujian selesai, perubahan dikembalikan dengan `git stash pop` dan aplikasi dijalankan ulang untuk pengujian "sesudah".

![Kode Week 11 dijalankan setelah git stash](img/week12/00-sebelum-stash-start.png)

Bagian "sebelum" yang **tidak** diuji ulang di terminal ditandai *"dari pembacaan kode Week 11"*. Bagian itu bersumber dari isi kode, bukan dari screenshot.

## Ringkasan Temuan

| # | Pengujian | Sebelum | Sesudah |
|---|---|---|---|
| 1 | Validasi server-side | Data tidak valid ditolak oleh **model/ORM** dengan **HTTP 500**, dan pesan internal ORM bocor ke klien | HTTP **400** dengan pesan per-field; tetap berlaku walau validasi frontend dilewati |
| 2 | Sanitasi | Tidak ada sanitasi (dari pembacaan kode) | Spasi di-trim dan tag HTML dibuang sebelum disimpan |
| 3 | HTML escaping | View memakai `<%= %>` (aman) | `<%= %>` tetap dipakai; kalaupun `<%- %>` dipakai, **CSP** memblokir script inline |
| 4 | SQL injection | Tidak ada fitur pencarian; ID langsung diteruskan ke `findByPk` (dari pembacaan kode) | Pencarian dengan query aman; payload `' OR '1'='1` hanya menjadi teks pencarian |
| 5 | XSS | **File `.html` yang menyamar sebagai PDF tersimpan di server dan menjalankan script** saat dibuka | Upload ditolak (HTTP 400), tidak ada file tersimpan; CSP dan header keamanan ditambahkan |

---

## 1. Validasi Input Server-Side

Validasi frontend (`required`, `min`, `max`) hanya ada di HTML. Pengujian dilakukan dengan `curl.exe` dan dengan menghapus atribut validasi di browser, sehingga yang diuji adalah validasi di server.

### Sebelum perbaikan

Perintah (data tidak valid: `pertemuan=-5`, `status=Hacked`):

```powershell
curl.exe -i -X POST http://localhost:5173/api/materi -F "judul=Tes" -F "mata_kuliah=Tes" -F "pertemuan=-5" -F "status=Hacked"
```

![Validasi sebelum](img/week12/01-validasi-sebelum.png)

Pengamatan:

- Respons **HTTP 500 Internal Server Error**, padahal kesalahan ada pada input klien (seharusnya 4xx).
- Body respons berisi pesan internal ORM: `Validation error: Nilai pertemuan minimal adalah 1,\nValidation error: Validation isIn on status failed`. Pesan itu membocorkan aturan validasi di model.
- Header `X-Powered-By: Express` ikut terkirim.
- Penolakan terjadi di lapisan **model Sequelize**, bukan validasi di route/controller. Dari pembacaan kode Week 11, controller meneruskan `req.body` apa adanya (`{ ...req.body }`) dan mengirim `error.message` ke klien.

### Perbaikan

`middlewares/validateMateri.js` (dipasang di route POST dan PUT setelah `multer`):

- `judul`, `mata_kuliah`, dan `pertemuan` wajib diisi; teks harus berupa string dan tidak kosong setelah dibersihkan.
- Batas panjang: `judul` 150 dan `mata_kuliah` 100 karakter.
- `pertemuan` harus bilangan bulat 1–100; `status` harus salah satu dari tiga nilai yang diizinkan.
- Respons `400` berisi daftar kesalahan per field. Pesan error database tidak lagi dikirim ke klien: `500` hanya berisi pesan umum, detailnya masuk log server (`middlewares/errorHandler.js`).

### Sesudah perbaikan

Empat permintaan `POST /api/materi` dikirim lewat `fetch` dari Console browser. Semuanya dijawab **400** dengan pesan per field:

| Respons | Pesan dari server |
|---|---|
| 1 | `pertemuan`: "Pertemuan harus antara 1 dan 100." |
| 2 | `judul`: "Judul wajib diisi." |
| 3 | `pertemuan`: "Pertemuan harus berupa bilangan bulat." |
| 4 | `judul`, `mata_kuliah`, dan `pertemuan` wajib diisi (tiga pesan sekaligus) |

![Validasi sesudah di konsol](img/week12/04-validasi-sesudah-konsol.png)

Validasi tetap berjalan walau frontend dilewati. Pada gambar di bawah, atribut `required`, `min`, dan `max` dihapus lewat JavaScript di Console (`removeAttribute`), lalu form di-submit dengan judul kosong dan `pertemuan` yang sangat besar. Server membalas **400 (Bad Request)** dan form menampilkan pesan dari server: "Judul wajib diisi." dan "Pertemuan harus antara 1 dan 100."

![Validasi server saat validasi browser dimatikan](img/week12/05-validasi-bypass-form.png)

**Kesimpulan:** sebelumnya validasi hanya di lapisan model (status 500, pesan bocor); sekarang **aman**: validasi ada di server, statusnya benar (400), dan pesan error tidak membocorkan detail internal.

---

## 2. Sanitasi Input

Payload: spasi di awal/akhir judul dan markup HTML pada `mata_kuliah` (`<b>tes</b>`).

### Sebelum perbaikan

*Dari pembacaan kode Week 11:* tidak ada sanitasi. Nilai dari `req.body` disimpan apa adanya, jadi spasi tambahan dan tag HTML ikut tersimpan.

### Perbaikan

`utils/sanitize.js` → `sanitizeText()`, dipanggil dari `validateMateri`:

1. Membuang karakter kontrol/NULL.
2. Membuang blok `<script>`/`<style>` beserta isinya, lalu tag HTML lain (teks di dalam tag dipertahankan). Proses diulang sampai stabil agar trik tag bersarang (`<<script>script>`) tidak lolos.
3. Merapikan spasi/tab/newline berlebih menjadi satu spasi, lalu `trim()`.

Keputusan desain: `judul` dan `mata_kuliah` adalah teks biasa, jadi markup memang tidak dibutuhkan. Sanitasi input adalah **lapisan tambahan**; perlindungan utama tetap *output escaping* (bagian 3). Teks yang sengaja ditulis menyerupai tag (misalnya `<tag>`) akan ikut terbuang.

### Sesudah perbaikan

Input di form: Mata Kuliah `<b>tes</b>`, Judul `Clean Code`.

![Input form dengan tag HTML](img/week12/07-sanitasi-form.png)

Setelah disimpan, dashboard mengelompokkan materi di bawah mata kuliah **`tes`**: tag `<b>` sudah dibuang.

![Hasil sanitasi di dashboard](img/week12/08-sanitasi-hasil.png)

Untuk spasi, judul dikirim dengan spasi di awal dan akhir (`'   Uji Spasi   '`) lewat `fetch` di Console browser. Server menjawab "Materi ditambahkan!".

![Permintaan dengan spasi di awal dan akhir judul](img/week12/09a-sanitasi-trim-konsol.png)

Hasilnya dicek di `http://localhost:5173/api/materi?q=Uji%20Spasi`: judul tersimpan sebagai `"Uji Spasi"` tanpa spasi di awal dan akhir.

![Judul ter-trim pada API](img/week12/09-sanitasi-trim-api.png)

**Kesimpulan:** sebelumnya data tidak dibersihkan; sekarang spasi di-trim dan markup dibuang sebelum disimpan, sementara makna input yang valid tidak berubah.

---

## 3. HTML Escaping (`<%= %>` vs `<%- %>`)

Data uji pada mata kuliah **Demo Escape**: judul `<b>apa gitu</b>` dan `<img src=x onerror=alert(1)>`.

### `<%= item.judul %>` (auto-escape): dipakai di aplikasi

Tag ditampilkan sebagai **teks biasa**. Tidak ada teks tebal, tidak ada gambar, dan tidak ada dialog `alert`.

![Auto-escape pada dashboard](img/week12/10-escape-auto.png)

### `<%- item.judul %>` (raw HTML): hanya untuk perbandingan, tidak dipakai di aplikasi

Pada percobaan ini `views/index.ejs` diubah sementara memakai `<%- %>`, lalu dikembalikan ke `<%= %>` setelah screenshot diambil.

![Raw HTML dengan CSP](img/week12/11-raw-csp-konsol.png)

- `<b>apa gitu</b>` ditampilkan **tebal** ("apa gitu"): browser memperlakukan input sebagai HTML.
- `<img src=x onerror=alert(1)>` menjadi elemen gambar (ikon gambar rusak; konsol mencatat `GET /x 404`).
- Handler `onerror` **tidak dijalankan**. Konsol Brave mencatat bahwa Content Security Policy memblokir *inline event handler* karena tidak memiliki nonce, sehingga tidak ada dialog `alert`.

### Analisis

| | `<%= %>` | `<%- %>` |
|---|---|---|
| Perlakuan | `& < > " '` diubah menjadi entitas HTML | ditulis apa adanya |
| `<b>` | tampil sebagai teks | menjadi tebal (HTML diproses) |
| `<img onerror>` | tampil sebagai teks | elemen dibuat; script diblokir CSP |

Output dari input pengguna sebaiknya memakai auto-escape sebagai default karena escaping dilakukan di titik tampilan, sehingga tetap aman walau data di database tercemar atau validasi di hulu terlewat. Pada project ini tidak ada `<%-` di `views/*.ejs` (`index.ejs`, `detail.ejs`, `form.ejs`), jadi semua view memakai auto-escape. CSP bekerja sebagai **lapisan kedua**, bukan pengganti escaping.

**Kesimpulan:** aplikasi **aman** dari sisi escaping; kalaupun suatu saat `<%- %>` terpakai, CSP membatasi dampaknya.

---

## 4. SQL Injection

Payload: `' OR '1'='1`

### Sebelum perbaikan

*Dari pembacaan kode Week 11:* aplikasi belum punya fitur pencarian. Input pengguna yang menyentuh query hanya `:id` (`Materi.findByPk(req.params.id)`), diteruskan tanpa validasi. Karena ORM tidak menggabungkan `id` ke string SQL, kondisi ini bukan terbukti rentan, tetapi nilai tak valid tetap sampai ke database.

### Perbaikan

- Fitur pencarian ditambahkan (`GET /?q=...` di dashboard dan `GET /api/materi?q=...`) agar skenario ini bisa diuji pada fitur yang nyata. Pencarian memakai `Op.iLike` Sequelize. Kata kunci dinormalisasi (trim, maksimal 100 karakter, hanya string), dan karakter `%`, `_`, `\` di-escape agar dipakai secara literal.
- Parameter `:id` divalidasi (bilangan bulat positif yang muat di `INTEGER`) sebelum menyentuh database: API membalas 400, halaman membalas 404.

Catatan teknis: Sequelize melakukan *escaping* nilai pada query yang ia bangun (tanda kutip pada payload digandakan sehingga seluruh payload menjadi satu string literal), bukan mengirim parameter terpisah (`$1`) ke PostgreSQL. Hasilnya aman. Untuk *prepared statement* yang sesungguhnya dapat dipakai opsi `bind`.

### Sesudah perbaikan

Pencarian normal (`?q=Clean`) menampilkan satu materi yang cocok:

![Pencarian normal](img/week12/12-pencarian-normal.png)

Pencarian dengan payload `' OR '1'='1` (`?q=%27+OR+%271%27%3D%271`) menghasilkan **0 materi**: "Tidak ada materi yang cocok". Payload diperlakukan sebagai teks pencarian, bukan potongan SQL. Seandainya kondisi `OR '1'='1'` ikut dievaluasi, semua materi akan tampil.

![Pencarian dengan payload SQL injection](img/week12/13-pencarian-payload.png)

Pengujian otomatis (`tests/integration/security.test.js`) juga mencakup parameter `q` berupa array/objek (diabaikan) dan halaman dengan `id` berisi SQL (404 tanpa query).

**Kesimpulan:** aplikasi **aman** dari SQL injection pada fitur yang menerima input; input diperlakukan sebagai data, bukan perintah SQL.

---

## 5. XSS (Cross-Site Scripting)

Payload: `<script>alert('XSS dari ' + document.cookie)</script>`

**Catatan cakupan:** fitur chat AI belum terhubung di project ini (`routes/chatRoutes.js` tidak dipasang di `app.js`). Karena itu XSS diuji pada field yang menampilkan kembali input pengguna (`judul`, `mata_kuliah`) dan pada file unggahan.

### Sebelum perbaikan

Field teks sudah aman saat ditampilkan (bagian 3). Celahnya ada pada **upload file**. Dari pembacaan kode Week 11, filter upload hanya memeriksa `mimetype` yang dikirim klien, dan ekstensi file tersimpan diambil dari nama file asli (`path.extname(file.originalname)`).

Pengujian: file `xss.html` berisi payload dikirim dengan mimetype palsu `application/pdf`:

```powershell
Set-Content "$env:TEMP\xss.html" "<script>alert('XSS dari ' + document.cookie)</script>"
curl.exe -i -X POST http://localhost:5173/api/materi -F "judul=Upload XSS" -F "mata_kuliah=Tes" -F "pertemuan=1" -F "status=Belum dipelajari" -F "dokumen=@$env:TEMP\xss.html;type=application/pdf"
```

Respons (keluaran terminal):

```
HTTP/1.1 500 Internal Server Error
X-Powered-By: Express
Content-Type: application/json; charset=utf-8
...
{"error":"Invalid PDF structure."}
```

Aplikasi menjawab 500 karena gagal membaca isi PDF, tetapi **file sudah telanjur tersimpan** di `public/uploads/docs/` dengan ekstensi `.html`:

![File .html tersimpan di folder upload](img/week12/02-xss-upload-sebelum-folder.png)

File itu disajikan oleh `express.static` dari origin aplikasi sebagai halaman HTML, sehingga script di dalamnya berjalan saat dibuka di `http://localhost:5173/uploads/docs/dokumen-….html`:

![Alert XSS dari file upload](img/week12/03-xss-upload-sebelum-alert.png)

Teks setelah "XSS dari" kosong karena aplikasi ini belum memakai cookie. Pada aplikasi dengan cookie sesi yang tidak ber-`HttpOnly`, `document.cookie` berisi cookie tersebut, sehingga script dari file unggahan bisa membacanya.

### Perbaikan

1. **Upload** (`middlewares/upload.js`): hanya `application/pdf` dengan ekstensi `.pdf` dan `text/plain` dengan ekstensi `.txt` yang diterima. Ekstensi file tersimpan diambil dari whitelist, bukan dari nama kiriman klien. Ukuran maksimal 10 MB. Isi PDF diperiksa lewat *magic bytes* (`%PDF-`), dan file dihapus bila validasi gagal.
2. **Mass assignment**: hanya `judul`, `mata_kuliah`, `pertemuan`, dan `status` yang diteruskan. `id`, `ringkasan`, `file_dokumen`, dan `nama_file_asli` hanya diisi server (diuji otomatis pada `security.test.js`).
3. **Sanitasi input** (bagian 2) membuang `<script>` dan tag lain sebelum disimpan.
4. **Content Security Policy dan header keamanan** (`middlewares/securityHeaders.js`): `script-src 'self' 'nonce-…'` dengan nonce acak per request, tanpa `unsafe-inline`; `object-src 'none'`; `frame-ancestors 'none'`; `X-Content-Type-Options: nosniff`; `X-Frame-Options: DENY`; `Referrer-Policy: no-referrer`; header `X-Powered-By` dimatikan. Skrip dan gaya inline di view diberi nonce, dan atribut `onclick` dipindah ke `addEventListener`.
5. File lama di `public/uploads` yang bukan PDF/TXT disajikan sebagai unduhan (`Content-Disposition: attachment`).
6. **Penanganan error global** (`middlewares/errorHandler.js`): pesan internal dan stack trace tidak dikirim ke klien.

### Sesudah perbaikan

Perintah `curl.exe` yang **sama persis** dijalankan ulang pada kode Week 12. Hasilnya **HTTP 400 Bad Request** dengan pesan "Format tidak didukung. Harap unggah dokumen PDF atau TXT!". Header respons juga memperlihatkan CSP dengan nonce, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, dan **tidak ada** `X-Powered-By`.

![Upload HTML ditolak dengan 400 dan header keamanan](img/week12/14-xss-upload-sesudah-400.png)

Folder `public/uploads/docs` setelah percobaan: tidak ada file `.html` baru (file terbaru kembali berupa PDF yang diunggah sebelumnya).

![Folder upload tanpa file HTML baru](img/week12/15-folder-uploads-sesudah.png)

Payload yang sama pada field `judul` lewat form di browser: tag `<script>` dibuang oleh sanitasi sehingga judul menjadi kosong, dan server membalas validasi **"Judul wajib diisi."** Tidak ada data yang tersimpan dan tidak ada dialog `alert`. (Nama file pada kotak unggah disamarkan.)

![Payload script pada judul ditolak](img/week12/06-xss-form-script.png)

Perbandingan header sebelum dan sesudah: pada gambar bagian 1 respons masih memuat `X-Powered-By: Express` tanpa header keamanan lain; pada gambar di atas header keamanan lengkap dan `X-Powered-By` hilang.

**Kesimpulan:** sebelum perbaikan aplikasi **rentan terhadap stored XSS lewat upload file HTML** (field teks sendiri sudah aman berkat auto-escape). Sesudah perbaikan vektor itu tertutup, dan CSP menambah lapisan pertahanan.

---

## 6. Analisis Hasil Pengujian

**Aman sejak awal:**

- Output di semua view memakai `<%= %>`, sehingga input berbahaya selalu tampil sebagai teks.
- Query memakai ORM; `id` tidak digabung ke string SQL.

**Rentan sebelum perbaikan, penyebab, dan perlindungan:**

| Kerentanan | Penyebab | Perlindungan yang ditambahkan |
|---|---|---|
| Validasi hanya di model (500, pesan ORM bocor) | Tidak ada validasi di route/controller; `error.message` dikirim ke klien | `validateMateri` (tipe, wajib, panjang, rentang); `errorHandler` global dengan pesan umum |
| Data tidak disanitasi | Tidak ada trim atau pembersihan markup | `sanitizeText` |
| Stored XSS lewat upload `.html` | Filter hanya memeriksa mimetype dari klien; ekstensi dari nama file asli | Whitelist mimetype + ekstensi, ekstensi dari server, cek magic bytes, batas ukuran |
| Mass assignment (`{ ...req.body }`) | `req.body` diteruskan utuh ke `create/update` | Whitelist field |
| Tidak ada CSP/header keamanan | Tidak ada middleware keamanan | `securityHeaders` (CSP nonce, nosniff, dsb.) |
| `id` tak valid sampai ke database | Tidak ada validasi parameter | `validateIdParam` |

**Dampak perubahan perilaku:** beberapa test lama dari Week 11 sengaja diubah karena kini aplikasi menjawab 400 (bukan 500) untuk data tidak valid dan tidak lagi mengirim `error.message` ke klien.

## 7. Berkas yang Ditambah / Diubah

| Berkas | Perubahan |
|---|---|
| `utils/sanitize.js` | **baru**: sanitasi teks, normalisasi dan WHERE pencarian, validasi ID |
| `middlewares/validateMateri.js` | **baru**: validasi + sanitasi + whitelist field |
| `middlewares/validateId.js` | **baru**: validasi parameter `:id` |
| `middlewares/securityHeaders.js` | **baru**: CSP nonce + header keamanan |
| `middlewares/errorHandler.js` | **baru**: penanganan error tanpa kebocoran detail |
| `middlewares/upload.js` | whitelist mimetype/ekstensi, batas 10 MB |
| `middlewares/validateChatInput.js` | `message` harus string |
| `controllers/apiController.js` | whitelist field, error umum, pencarian `q` |
| `controllers/viewController.js` | pencarian `q`, validasi `id` di form |
| `routes/apiRoutes.js`, `routes/viewRoutes.js` | pasang validator dan `router.param('id')` |
| `app.js` | middleware keamanan, `x-powered-by` dimatikan, header file upload, error handler |
| `views/index.ejs`, `detail.ejs`, `form.ejs` | nonce CSP, tanpa event inline, form pencarian, kotak pesan validasi |
| `public/css/dashboard.css` | gaya form pencarian dan kotak pesan validasi |
| `tugas/demo/sqli-demo.js` | **baru**: skrip pembanding SQL injection rentan vs aman (opsional, hanya untuk lab lokal) |
| `tests/…` | 109 test baru dan 7 test lama diperbarui |

## 8. Pengujian Otomatis (Vitest)

Pengujian di atas juga diwujudkan sebagai test otomatis (database dan AI di-mock): `tests/unit/utils/sanitize.test.js`, `tests/unit/middlewares/validateMateri.test.js`, `tests/unit/middlewares/securityMiddlewares.test.js`, dan `tests/integration/security.test.js` (34 test: validasi, sanitasi, mass assignment, upload, SQL injection, escaping/XSS, CSP).

| Perintah | Hasil |
|---|---|
| `npm run test:unit` | 11 file, **123 test** lulus |
| `npm run test:integration` | 4 file, **62 test** lulus |
| `npm run test:coverage` | 15 file, **185 test** lulus; coverage 98,68% statements / 97,02% branch / 100% functions |

![Unit test](img/week12/16-test-unit.png)

![Integration test](img/week12/17-test-integration.png)

![Coverage](img/week12/18-test-coverage.png)

Konfigurasi `vitest.config.js` memakai `fileParallelism: false` karena beberapa test memeriksa folder `public/uploads/docs` yang dipakai bersama; tanpa itu test bisa saling mengganggu.

## 9. Cara Mengulang Pengujian

```powershell
npm install
npm run test:coverage            # seluruh test otomatis
npm start                        # jalankan aplikasi (butuh PostgreSQL dan .env)

# Validasi server-side (melewati frontend)
curl.exe -i -X POST http://localhost:5173/api/materi -F "judul=Tes" -F "mata_kuliah=Tes" -F "pertemuan=-5" -F "status=Hacked"

# SQL injection (di browser)
# http://localhost:5173/?q=%27+OR+%271%27%3D%271

# Upload berbahaya
Set-Content "$env:TEMP\xss.html" "<script>alert('XSS dari ' + document.cookie)</script>"
curl.exe -i -X POST http://localhost:5173/api/materi -F "judul=Upload XSS" -F "mata_kuliah=Tes" -F "pertemuan=1" -F "status=Belum dipelajari" -F "dokumen=@$env:TEMP\xss.html;type=application/pdf"
```

## 10. Catatan dan Keterbatasan

- Bagian "sebelum" untuk sanitasi dan SQL injection disimpulkan dari pembacaan kode Week 11, bukan dari pengujian ulang di terminal. Bagian yang diuji langsung pada kode Week 11 adalah validasi (bagian 1) dan upload XSS (bagian 5).
- Fitur **chat AI** belum terhubung ke aplikasi. Saat fitur itu diaktifkan, balasan AI harus ditampilkan dengan `textContent` atau di-escape, bukan `innerHTML`. Validasi input chat (harus string) sudah diperketat.
- Aplikasi belum memiliki login, sesi, atau proteksi CSRF dan *rate limiting*, sehingga hal-hal tersebut di luar cakupan tugas ini.
- Pada hasil pencarian, kartu statistik di dashboard mengikuti hasil pencarian (menghitung materi yang sedang ditampilkan).
