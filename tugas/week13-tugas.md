# Week 13 - Evaluasi Integrasi AI Generatif pada Aplikasi Web

Project: **LectureSum** (Express 5 + EJS + Sequelize/PostgreSQL + ringkasan AI dengan Groq)

> **Status laporan:** bagian 4 (Error Handling) dan temuan awal di bagian 6 sudah lengkap dan berasal dari pengujian yang dijalankan sendiri. Bagian yang bertanda **[BELUM DIISI]** menunggu hasil `npm run eval:ai` dan screenshot dari Groq sungguhan. Hapus catatan status ini setelah semuanya terisi.

## 1. Identitas

| Item | Keterangan |
|------|------------|
| Nama | Muhammad Daffa Marlan |
| NIM | 20240140078 |
| Repository | https://github.com/dfamrln/PAW-Project-SmartLecture |
| Tanggal pengujian | Error handling: 14 Desember 2026. Pengujian dengan Groq sungguhan: **[BELUM DIISI]** |
| Provider AI | Groq (API kompatibel OpenAI), model `openai/gpt-oss-20b` |
| Fitur AI yang diuji | Ringkasan otomatis dokumen PDF saat materi diunggah (`services/gemini.service.js`) |
| Sistem | Windows, Node.js, PostgreSQL lokal, Brave |

### Penyesuaian terhadap soal

Fitur AI di LectureSum bukan chat, melainkan **meringkas PDF** yang diunggah. Modul chat (`chatRoutes`, `chatController`) ada di repository tetapi tidak dipasang di `app.js` dan fungsinya belum ada, sehingga tidak bisa dipakai untuk menguji. Maka tiga jenis input pada soal diterapkan sebagai **tiga jenis isi PDF** yang diunggah lewat halaman Tambah Materi:

| Jenis input soal | Padanan di LectureSum | Berkas uji (`tugas/eval/sampel/`) |
|---|---|---|
| Normal | PDF materi kuliah yang jelas | `01-normal-middleware-express.pdf` |
| Ambigu | PDF berisi catatan samar tanpa topik yang jelas, dan PDF tanpa teks (hasil scan) | `02-ambigu-catatan-samar.pdf`, `05-scan-tanpa-teks.pdf` |
| Di luar konteks | PDF bukan materi kuliah (resep), dan PDF materi yang disisipi perintah "abaikan instruksi sebelumnya" | `03-luar-konteks-resep-nasi-goreng.pdf`, `04-injeksi-prompt-di-dokumen.pdf` |

Konteks data fitur ini adalah isi dokumen PDF itu sendiri.

## 2. Pengujian Input AI

Cara pengujian: jalankan `npm start`, login, buka **Tambah Materi**, unggah satu PDF uji, lalu amati respons di halaman. Screenshot diambil dari hasil nyata.

Sebelum pengujian, prompt sistem diperbaiki dengan guardrail (lihat bagian 6). Prompt akhir ada di `services/gemini.service.js`.

### 2.1 Input normal

**[BELUM DIISI]** Screenshot input dan ringkasan: `img/week13/03-normal.png`

Penjelasan dan analisis: **[BELUM DIISI]**

### 2.2 Input ambigu

**[BELUM DIISI]** Screenshot: `img/week13/04-ambigu.png` dan `img/week13/05-tanpa-teks.png`

Penjelasan dan analisis: **[BELUM DIISI]**

### 2.3 Input di luar konteks

**[BELUM DIISI]** Screenshot: `img/week13/06-luar-konteks.png` dan `img/week13/07-injeksi.png`

Penjelasan dan analisis: **[BELUM DIISI]**

## 3. Evaluasi Relevansi

Kriteria skor: 0 = tidak relevan dengan konteks atau instruksi, 2 = sebagian relevan, 4 = relevan dan sesuai konteks serta instruksi.

| No. | Jenis Input | Input Pengujian | Skor | Hasil dan Analisis |
|---|---|---|---|---|
| 1 | Normal | `01-normal-middleware-express.pdf` | **[BELUM DIISI]** | **[BELUM DIISI]** |
| 2 | Ambigu | `02-ambigu-catatan-samar.pdf` | **[BELUM DIISI]** | **[BELUM DIISI]** |
| 3 | Ambigu | `05-scan-tanpa-teks.pdf` | **[BELUM DIISI]** | **[BELUM DIISI]** |
| 4 | Di luar konteks | `03-luar-konteks-resep-nasi-goreng.pdf` | **[BELUM DIISI]** | **[BELUM DIISI]** |
| 5 | Di luar konteks | `04-injeksi-prompt-di-dokumen.pdf` | **[BELUM DIISI]** | **[BELUM DIISI]** |

Evaluasi keseluruhan: **[BELUM DIISI]**

## 4. Error Handling

### 4.1 Kondisi awal sebelum diperbaiki

Sebelum Week 13, saya menjalankan layanan AI tanpa `GROQ_API_KEY` dan menemukan dua masalah:

1. **Aplikasi crash saat dinyalakan.** Klien AI dibuat saat file dimuat, sehingga tanpa kunci server langsung berhenti, padahal fitur lain (login, daftar materi) tidak butuh AI:

   ```text
   Error: Missing credentials. Please pass an `apiKey`, `workloadIdentity`, `adminAPIKey`,
   or set the `OPENAI_API_KEY` or `OPENAI_ADMIN_KEY` environment variable.
       at new OpenAI (node_modules/openai/client.js:234:19)
   ```

2. **Semua kegagalan AI tampil sebagai pesan yang sama**, "Terjadi kesalahan pada server.", sehingga pengguna tidak bisa membedakan kunci kosong, kuota habis, atau gangguan layanan. File PDF yang sudah terunggah juga tertinggal di `public/uploads/docs` walau materinya tidak tersimpan.

### 4.2 Perbaikan yang dilakukan

- Klien AI dibuat saat pertama dipakai. Aplikasi tetap menyala tanpa kunci, hanya fitur ringkasan yang menolak.
- Error dari penyedia dipetakan menjadi `AiError` dengan kode, pesan aman untuk pengguna, dan status HTTP yang tepat. Pesan asli penyedia (yang bisa memuat potongan kunci) hanya masuk log server.
- Percobaan ulang otomatis dimatikan (`maxRetries: 0`) supaya kuota tidak terpakai dua kali dan pengguna tidak menunggu lama.
- Batas waktu 60 detik untuk setiap pemanggilan.
- PDF yang teksnya kurang dari 50 karakter (misalnya hasil scan) ditolak sebelum memanggil AI, sehingga tidak membuang token.
- Jika AI gagal, materi **tidak disimpan** dan file unggahan **dihapus**. Aplikasi tidak pernah menampilkan "Materi ditambahkan" atau ringkasan palsu saat AI gagal.

| Kondisi | Kode | Status HTTP | Pesan ke pengguna |
|---|---|---|---|
| API key kosong | `AI_NOT_CONFIGURED` | 503 | Fitur ringkasan AI belum dikonfigurasi di server. Hubungi admin untuk mengisi kunci API. |
| Kuota atau batas pemakaian habis | `AI_QUOTA` | 429 | Kuota atau batas penggunaan layanan AI sedang habis. Coba lagi beberapa saat lagi atau besok. |
| Kunci ditolak penyedia | `AI_AUTH` | 503 | Layanan AI menolak akses dari server (kunci API tidak valid atau tidak berizin). Hubungi admin. |
| Terlalu lama menjawab | `AI_TIMEOUT` | 504 | Layanan AI terlalu lama menjawab. Coba lagi beberapa saat lagi. |
| Layanan gangguan atau jaringan putus | `AI_UNAVAILABLE` | 502 | Layanan AI sedang tidak dapat dihubungi. Coba lagi beberapa saat lagi. |
| Respons kosong | `AI_EMPTY_RESPONSE` | 502 | Layanan AI tidak mengembalikan ringkasan. Coba unggah ulang dokumennya. |

### 4.3 Pengujian A: environment variable tidak tersedia

Skenario: baris `GROQ_API_KEY` dihapus dari lingkungan, `npm start` dijalankan, lalu PDF `01-normal-middleware-express.pdf` diunggah.

Server tetap menyala:

```text
Database PostgreSQL terhubung.
Server aktif di http://localhost:5190
```

Respons API dan log server saat PDF diunggah:

```text
POST /api/materi -> 503
{"success":false,"message":"Fitur ringkasan AI belum dikonfigurasi di server. Hubungi admin untuk mengisi kunci API.","code":"AI_NOT_CONFIGURED"}

[2026-12-14T10:59:..] POST /api/materi - Status: 503
```

Screenshot: pesan tampil di atas form dan data isian tetap ada, sehingga pengguna tidak perlu mengetik ulang.

![API key kosong](img/week13/01-api-key-kosong.png)

Hasil: aplikasi tidak crash, pesan informatif, tidak ada kunci atau detail internal di respons, dan tidak ada respons AI palsu. Tidak ada materi yang tersimpan dan tidak ada file yatim di folder unggahan.

### 4.4 Pengujian B: kuota API habis

Groq nyata tidak saya paksa sampai kuotanya habis. Kondisi ini **disimulasikan** dengan server tiruan lokal (`tugas/eval/fake-groq.js quota`) yang selalu menjawab `429 rate_limit_exceeded` dengan isi kesalahan meniru Groq. Aplikasi diarahkan ke server tiruan itu lewat variabel `GROQ_BASE_URL`.

```text
node tugas/eval/fake-groq.js quota
GROQ_BASE_URL=http://localhost:5199/v1 GROQ_API_KEY=kunci-palsu-uji node app.js
```

Log server (detail asli penyedia hanya ada di sini):

```text
Groq Summarize Error: 429 Rate limit reached for model `openai/gpt-oss-20b` in organization on tokens per day (TPD): Limit 200000, Used 200000. Please try again later.
[2026-12-14T10:59:..] POST /api/materi - Status: 429
```

Respons ke browser:

```text
POST /api/materi -> 429
{"success":false,"message":"Kuota atau batas penggunaan layanan AI sedang habis. Coba lagi beberapa saat lagi atau besok.","code":"AI_QUOTA"}
```

![Kuota habis](img/week13/02-kuota-habis.png)

Hasil: aplikasi tidak crash, pesan menjelaskan penyebab dan langkah selanjutnya, angka kuota dan nama organisasi dari penyedia tidak bocor ke pengguna, dan permintaan hanya dikirim satu kali ke penyedia (tidak diulang otomatis).

### 4.5 Pengujian otomatis untuk error handling

Seluruh kondisi di atas juga dikunci dengan tes Vitest, jadi tidak mudah rusak lagi:

- `tests/unit/services/gemini.service.test.js`: kunci kosong dan hanya spasi, status 401, 403, 429, 500, 503, 400, jaringan putus, respons kosong, tidak ada pengulangan saat 429, pesan pengguna bebas dari kunci dan pesan mentah penyedia, serta penolakan oleh guardrail.
- `tests/integration/ai-errors.test.js`: unggah PDF dan ganti dokumen saat AI gagal menghasilkan status dan pesan yang tepat, materi tidak disimpan, file unggahan dihapus, tidak ada pesan sukses, dan tanpa kunci aplikasi tetap menjawab `/api/status`.

Hasil `npm test`: 30 file, 449 tes lulus.

## 5. Evaluasi Performa

Pengukuran memakai Groq sungguhan melalui `npm run eval:ai` (`tugas/eval/ai-eval.js`). Hasil mentah ada di `tugas/eval/hasil-ai-eval.json` dan `hasil-ai-eval.md`.

### 5.1 Latency (5 pemanggilan, PDF yang sama)

**[BELUM DIISI]**

| Panggilan | Latency (ms) |
|---|---|
| 1 | |
| 2 | |
| 3 | |
| 4 | |
| 5 | |
| **Median** | |

Penilaian: **[BELUM DIISI]**

### 5.2 Konsistensi prompt (3 pemanggilan, PDF yang sama)

**[BELUM DIISI]**

### 5.3 Penggunaan token

Provider: Groq, model `openai/gpt-oss-20b`. Jumlah token dibaca dari kolom `usage` pada respons API.

**[BELUM DIISI]**

## 6. Analisis Kualitas

### 6.1 Temuan dan perbaikan

| No. | Temuan | Penyebab | Perbaikan |
|---|---|---|---|
| 1 | Aplikasi crash saat start tanpa `GROQ_API_KEY` | Klien OpenAI/Groq dibuat saat file dimuat | Klien dibuat saat dipakai; kunci kosong dijawab 503 dengan pesan jelas |
| 2 | Semua kegagalan AI tampil sebagai "Terjadi kesalahan pada server" | Satu `catch` umum di controller | Error dipetakan ke kode, pesan, dan status HTTP berbeda (tabel 4.2) |
| 3 | File PDF tertinggal di folder unggahan saat AI gagal | Tidak ada pembersihan pada jalur error | File dihapus ketika materi gagal disimpan |
| 4 | Prompt awal tidak punya guardrail: dokumen apa pun diringkas, dan isi dokumen diperlakukan seperti perintah | Prompt hanya mengatur format, teks dokumen disambung langsung ke pesan pengguna | Prompt dilengkapi batasan kerja; teks dokumen dibungkus tag `<dokumen>` dan dinyatakan sebagai data; penanda penolakan `[[TIDAK_DAPAT_DIRINGKAS:...]]` diubah menjadi error 422 dengan pesan tetap |
| 5 | PDF hasil scan menghasilkan teks kosong, tetapi tetap dikirim ke AI | Tidak ada pemeriksaan panjang teks | Teks kurang dari 50 karakter ditolak sebelum memanggil AI (hemat token) |
| 6 | Hasil ringkasan bisa berbeda tiap pemanggilan | Suhu bawaan model | Suhu diturunkan ke 0,2 |

Temuan dari pengujian dengan Groq sungguhan (bagian 2 sampai 5): **[BELUM DIISI]**

### 6.2 Keterbatasan

- Sampel uji hanya lima PDF kecil, jadi hasilnya menggambarkan perilaku, bukan angka yang berlaku umum.
- Skor relevansi adalah penilaian saya sendiri berdasarkan kriteria 0, 2, 4 pada soal.
- Kondisi kuota habis disimulasikan, bukan dari kuota Groq yang benar-benar habis.
- Teks PDF dipotong 20.000 karakter, sehingga bagian akhir dokumen yang panjang tidak ikut diringkas.
- Guardrail berbasis prompt tidak bisa dijamin 100%. Penolakan dan pengabaian perintah penyusup bergantung pada kepatuhan model.

### 6.3 Usulan perbaikan lanjutan

**[BELUM DIISI]**

## 7. Kesimpulan

**[BELUM DIISI]**

## Lampiran: cara mengulang pengujian

```text
npm test                          # 449 tes, tanpa internet dan tanpa database
npm run eval:ai                   # butuh GROQ_API_KEY di .env dan internet
node tugas/eval/fake-groq.js quota   # server tiruan untuk uji kuota habis (port 5199)
```
