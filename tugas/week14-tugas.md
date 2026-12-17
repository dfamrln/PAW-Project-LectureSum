# Week 14 - Implementasi Integrasi Telegram pada Aplikasi Web

Project: **LectureSum** (Express 5 + EJS + Sequelize/PostgreSQL + ringkasan AI dengan Groq)

## 1. Identitas

| Item | Keterangan |
|------|------------|
| Nama | Muhammad Daffa Marlan |
| NIM | 20240140078 |
| Repository | https://github.com/dfamrln/PAW-Project-SmartLecture |
| Tanggal pengujian | 17 Desember 2026 (pengujian otomatis dan pengujian dengan bot sungguhan) |
| Bot | Nama "Sumai", username `@Lecturesum_bot` |
| Mekanisme penerimaan | Long Polling (`getUpdates`), tanpa webhook |
| Sistem | Windows, Node.js, PostgreSQL lokal, Brave |

Project dilanjutkan dari repository Week 13, tidak membuat repository baru.

## 2. Ringkasan Integrasi

LectureSum punya dua proses bisnis yang mengubah data: **pendaftaran akun** dan **penambahan materi** (termasuk ringkasan AI). Integrasi Telegram dipasang di keduanya.

| Bagian | Yang dilakukan |
|---|---|
| Notifikasi otomatis | Admin menerima pesan Telegram saat **materi baru berhasil disimpan** dan saat **akun baru berhasil dibuat** |
| Bot command | `/start`, `/bantuan` (terbuka), `/statistik` dan `/materi` (hanya admin, datanya dari database aplikasi) |
| Long Polling | Proses `npm run bot` meminta update ke Telegram secara berkala (timeout 30 detik) |
| DRY | Satu service untuk mengirim pesan, satu service untuk angka statistik. Dipakai bersama oleh controller web dan bot |

### Pembagian file

| File | Tanggung jawab |
|---|---|
| `services/telegram.service.js` | Satu-satunya pintu ke Telegram Bot API: kirim pesan, pemetaan error, penyusun teks notifikasi |
| `services/statistik.service.js` | Angka statistik dan materi terbaru. Dipakai dashboard admin (web) **dan** bot `/statistik` |
| `services/telegramBot.js` | Command handler dan loop Long Polling |
| `scripts/telegram-bot.js` | Titik masuk `npm run bot` |
| `controllers/apiController.js` | Memanggil `notifMateriBaru` setelah materi tersimpan |
| `controllers/authController.js` | Memanggil `notifPenggunaBaru` setelah akun dibuat |
| `controllers/adminController.js` | Sekarang memakai `statistik.service` (sebelumnya menghitung sendiri) |

Penerapan **DRY**: sebelum Week 14, perhitungan statistik (`ambilStatistik`) ada langsung di `adminController`. Perhitungan itu dipindah ke `statistik.service` supaya dashboard admin di web dan perintah `/statistik` di Telegram memakai kode yang sama dan selalu menampilkan angka yang sama. Begitu pula pengiriman pesan: controller dan bot sama-sama memakai `telegram.service`, tidak ada kode `fetch` ke Telegram di tempat lain.

## 3. Pembuatan Bot

Bot dibuat lewat @BotFather dengan perintah `/newbot`, lalu token disimpan di `.env`.

**Screenshot pembuatan bot lewat BotFather:**

![Pembuatan bot lewat BotFather](img/week14/01-botfather.png)

Percakapan dengan @BotFather: `/newbot`, nama "Sumai", username pertama ditolak (sudah dipakai dan tidak valid), lalu `Lecturesum_bot` berhasil. Token ditutup.

Langkah yang dilakukan:

1. Buka Telegram, cari `@BotFather`.
2. Kirim `/newbot`, isi nama dan username bot.
3. Simpan token yang diberikan.
4. Buka bot yang baru dibuat, kirim `/start`. Bot membalas dengan **Chat ID** Anda.
5. Isi `TELEGRAM_CHAT_ID` dengan angka itu.

## 4. Konfigurasi

Kredensial hanya disimpan di `.env` (sudah ada di `.gitignore`). Di repository hanya ada `.env.example` dengan nilai contoh.

```env
TELEGRAM_BOT_TOKEN=isi_token_dari_botfather
TELEGRAM_CHAT_ID=isi_chat_id_admin
#TELEGRAM_API_BASE=
```

| Variabel | Fungsi |
|---|---|
| `TELEGRAM_BOT_TOKEN` | Token dari BotFather. Tidak pernah dicetak ke log, ke respons, atau ke source code |
| `TELEGRAM_CHAT_ID` | Tujuan notifikasi, sekaligus **satu-satunya chat yang boleh memakai perintah admin** |
| `TELEGRAM_API_BASE` | Opsional, alamat API untuk pengujian. Kosong berarti `https://api.telegram.org` |

Jika `TELEGRAM_BOT_TOKEN` atau `TELEGRAM_CHAT_ID` kosong, aplikasi tetap berjalan normal dan notifikasi dilewati tanpa error.

Pengamanan token: token ada di dalam URL Telegram, jadi setiap pesan error dibersihkan dulu (`sembunyikanToken`) sebelum masuk log. Ini diuji di `tests/unit/services/telegram.service.test.js` dan `tests/integration/telegram.test.js`.

## 5. Notifikasi dari Proses Bisnis

### Skenario

| Proses bisnis | Kapan notifikasi dikirim | Tidak dikirim jika |
|---|---|---|
| Tambah materi (`POST /api/materi`) | Setelah materi **berhasil disimpan** ke database | validasi gagal (400), AI gagal (422, 429, 502, 503, 504), database error (500) |
| Daftar akun (`POST /register`) | Setelah akun **berhasil dibuat** | isian tidak valid (400), email sudah terpakai (409) |

Notifikasi dikirim **setelah respons ke pengguna dibuat** dan tidak ditunggu (`telegramService.notifMateriBaru(...)` tanpa `await`). Dua akibatnya:

- Pengguna tidak menunggu Telegram. Jika Telegram lambat atau tidak menjawab, halaman web tetap cepat.
- Kegagalan Telegram tidak bisa menggagalkan proses bisnis. Fungsi `notif*` menangkap semua error sendiri dan hanya mencatat kode kegagalan di log server.

### Isi notifikasi

Materi baru:

```text
MATERI BARU

Pengguna: Budi Santoso (budi@kampus.ac.id)
Judul: Normalisasi Basis Data
Mata kuliah: Basis Data
Pertemuan: 4
Status belajar: Belum dipelajari
Dokumen: PDF
Ringkasan AI: Ada
Waktu: 17 Des 2026, 21.36 WIB

Status: Berhasil disimpan
```

Pendaftaran baru:

```text
PENDAFTARAN BARU

Nama: Dewi Amelia
Email: dewi@kampus.id
Peran: mahasiswa
Waktu: 17 Des 2026, 21.36 WIB

Status: Akun berhasil dibuat
```

(Contoh di atas dihasilkan dari kode penyusun pesan dengan data contoh. Pesan asli dari pengujian ada di screenshot bagian 8.)

Teks dikirim sebagai **teks polos** (tanpa `parse_mode`), judul materi dibersihkan dari karakter kontrol dan dipotong, sehingga judul berisi `*`, `<b>`, atau baris baru tidak merusak pesan.

## 6. Bot Command dan Long Polling

### Command

| Command | Akses | Data yang diambil |
|---|---|---|
| `/start` | semua | Pesan awal, daftar perintah, dan **Chat ID** pengirim |
| `/bantuan` | semua | Daftar perintah |
| `/statistik` | **admin** | Jumlah pengguna, admin, akun nonaktif, materi, ringkasan AI, dan materi tanpa pemilik, dihitung dari database lewat `statistik.service` |
| `/materi` | **admin** | 5 materi terbaru beserta pemilik dan status ringkasan AI, dari database |

Pembatasan: perintah administratif (`/statistik`, `/materi`) hanya dijalankan jika chat pengirim sama dengan `TELEGRAM_CHAT_ID`. Selain itu dijawab "Perintah ini hanya untuk admin." **tanpa mengambil data sama sekali** (diuji: fungsi pengambil data tidak dipanggil). Command yang tidak dikenal dijawab petunjuk `/bantuan`, dan pesan biasa diabaikan.

Contoh balasan `/statistik`:

```text
STATISTIK LECTURESUM

Pengguna: 7 (admin 1, nonaktif 2)
Materi: 12
Ringkasan AI: 5
Materi tanpa pemilik: 3
```

### Long Polling

Bot dijalankan dengan `npm run bot` di terminal terpisah dari `npm start`.

```text
bot  --getUpdates(offset, timeout=30)-->  Telegram   (ditahan sampai ada pesan atau 30 detik)
bot  <--[update]------------------------  Telegram
bot  --> handler command --> database --> sendMessage
bot  --getUpdates(offset+1, ...)-->       Telegram   (langsung meminta lagi)
```

| Hal | Penanganan |
|---|---|
| Update yang sudah diproses | `offset` dinaikkan ke `update_id + 1`, sehingga tidak diproses dua kali |
| Satu pesan gagal diproses | Dicatat, polling lanjut ke pesan berikutnya |
| Jaringan putus sementara | Mencoba lagi setelah jeda 3 detik |
| **Satu proses polling per token** | Jika Telegram menjawab 409 (ada bot lain dengan token sama), bot berhenti dengan pesan jelas. Di dalam satu proses, memulai polling kedua ditolak |
| Token salah (401) | Berhenti dengan pesan "Token ditolak Telegram" |
| Webhook | Dimatikan (`deleteWebhook`) saat bot mulai, karena webhook dan polling tidak bisa dipakai bersamaan |
| Berhenti | `Ctrl+C` membatalkan permintaan polling yang sedang menunggu, lalu menutup koneksi database |

## 7. Cara Menjalankan

```bash
npm start        # terminal 1: aplikasi web
npm run bot      # terminal 2: bot Telegram (Long Polling)
```

## 8. Pengujian

### 8.1 Pengujian otomatis

Pengujian otomatis memakai Telegram palsu (`fetch` dipalsukan), jadi tidak memakai token sungguhan dan tidak mengirim apa pun ke Telegram.

| Hasil | Jumlah |
|---|---|
| File tes | 34 (sebelumnya 30) |
| Total tes | **524 lulus** (sebelumnya 449) |
| Unit | 341 (tambahan 60) |
| Integrasi | 183 (tambahan 15) |

| File tes baru | Tes | Yang diuji |
|---|---|---|
| `tests/unit/services/telegram.service.test.js` | 27 | konfigurasi, pemetaan error (401, 409, 400, timeout, jaringan), token tidak bocor, isi pesan, notifikasi tidak melempar error |
| `tests/unit/services/statistik.service.test.js` | 6 | penjumlahan statistik, materi tanpa pemilik, materi terbaru |
| `tests/unit/services/telegramBot.test.js` | 27 | command, pembatasan admin, input aneh, loop Long Polling (offset, 409, 401, jaringan putus, satu polling per proses) |
| `tests/integration/telegram.test.js` | 15 | proses bisnis lewat halaman web sampai notifikasi, dan skenario Telegram gagal |

Skenario penting yang diuji otomatis:

| Skenario soal | Hasil |
|---|---|
| Proses bisnis dijalankan lewat web, notifikasi terkirim | Lulus: isi pesan memuat pengguna, judul, mata kuliah, status |
| Notifikasi hanya setelah proses berhasil | Lulus: tidak ada notifikasi saat validasi gagal, AI gagal, database gagal, atau email sudah terpakai |
| Telegram error (400) saat menyimpan materi | Lulus: tetap 201, materi tersimpan, kegagalan hanya di log |
| Jaringan ke Telegram putus | Lulus: tetap 201 |
| Telegram tidak pernah menjawab | Lulus: pengguna tetap mendapat respons tanpa menunggu |
| Telegram belum dikonfigurasi | Lulus: aplikasi normal, Telegram tidak dipanggil |
| Command dikenali dan membalas berdasarkan data aplikasi | Lulus |
| Command admin dari chat lain | Lulus: ditolak, data tidak diambil |
| Token bot tidak bocor di log atau respons | Lulus |

Selain tes otomatis, alur Long Polling dicoba di komputer pengembang melawan server HTTP lokal sebagai pengganti Telegram: bot menerima `/statistik`, membalas, menaikkan offset, dan berhenti dalam hitungan milidetik saat dihentikan.

### 8.2 Pengujian dengan bot Telegram sungguhan

**Bagian ini dikerjakan di laptop dengan token sungguhan.** Jalankan `npm start` dan `npm run bot`, lakukan langkah di tabel, lalu isi hasilnya.

| No | Langkah | Hasil yang diharapkan | Hasil sebenarnya |
|---|---|---|---|
| 1 | Kirim `/start` ke bot | Bot membalas dengan daftar perintah dan Chat ID | Sesuai. Bot membalas daftar perintah, Chat ID, dan "Anda terdaftar sebagai admin" |
| 2 | Tambah materi lewat halaman web | Halaman kembali ke dashboard, admin menerima "MATERI BARU" | Sesuai. Materi tersimpan (`POST /api/materi` 201) dan notifikasi masuk beberapa detik kemudian |
| 3 | Tambah materi dengan PDF | Notifikasi menyebut `Dokumen: PDF` dan `Ringkasan AI: Ada` | Sesuai. Materi "ITIL" memuat `Dokumen: PDF` dan `Ringkasan AI: Ada`. Materi tanpa file memuat `Tanpa dokumen` dan `Tidak ada` |
| 4 | Daftar akun baru lewat halaman web | Admin menerima "PENDAFTARAN BARU" | Sesuai. Akun "qwerty" mendaftar dan notifikasi masuk (22.03 WIB) |
| 5 | Kirim `/statistik` | Angka sama dengan halaman `/admin` | Sesuai. Bot: 4 pengguna (admin 2), 9 materi, 5 ringkasan AI, 0 tanpa pemilik. Halaman `/admin` menampilkan angka yang sama. Sebelum pendaftaran "qwerty" dan materi ke-9, bot menampilkan 3 pengguna dan 8 materi, jadi angkanya ikut berubah |
| 6 | Kirim `/materi` | 5 materi terbaru | Sesuai. Lima materi terbaru tampil dengan pemilik dan penanda ringkasan AI. Materi yang baru ditambahkan langsung muncul di urutan pertama |
| 7 | Kirim `/statistik` dari chat yang bukan `TELEGRAM_CHAT_ID` | "Perintah ini hanya untuk admin." | Sesuai. Bot membalas "Perintah ini hanya untuk admin." dan tidak menampilkan data apa pun |
| 8 | Isi `TELEGRAM_BOT_TOKEN` dengan token salah, tambah materi | Materi tetap tersimpan, hanya ada catatan gagal di terminal server | Sesuai. `POST /api/materi` tetap 201, materi "Kenapa lampu dinamakan lampu" tersimpan dan muncul di `/materi`, terminal server hanya mencatat "Notifikasi gagal dikirim (TELEGRAM_API). Proses aplikasi tetap berjalan." Token tidak tercetak |
| 9 | Jalankan `npm run bot` di dua terminal | Proses kedua berhenti dengan pesan "Ada proses bot lain" | Sesuai. Proses kedua mencetak "Ada proses bot lain yang memakai token yang sama. Hentikan salah satunya." lalu keluar ke prompt |

### 8.3 Screenshot

**Proses bisnis di web (tambah materi) dan notifikasi di Telegram:**

[BELUM DIISI: screenshot halaman Tambah Materi yang berhasil disimpan]

![Notifikasi materi baru](img/week14/02-start-dan-notifikasi-materi.png)

`/start` dan dua notifikasi "MATERI BARU": satu dengan PDF dan ringkasan AI, satu tanpa dokumen.

![Notifikasi pendaftaran baru, statistik, materi](img/week14/03-pendaftaran-statistik-materi.png)

Notifikasi "PENDAFTARAN BARU", lalu `/statistik` dan `/materi`.

**Bot command dan balasannya:**

`/start`, `/statistik`, dan `/materi` terlihat pada dua screenshot di atas. Perbandingan dengan halaman admin:

![Halaman admin](img/week14/04-halaman-admin.png)

Angka di halaman `/admin` (4 pengguna, 9 materi, 5 ringkasan AI, 0 tanpa pemilik) sama dengan balasan `/statistik` pukul 22.10.

Perintah admin dari chat yang bukan admin:

![Ditolak](img/week14/05-ditolak-bukan-admin.png)

Dua proses polling dengan token yang sama:

![Konflik dua bot](img/week14/06-konflik-dua-bot.png)

**Telegram gagal tetapi aplikasi tetap berjalan:**

![Server mencatat notifikasi gagal](img/week14/07-server-notifikasi-gagal.png)

`POST /api/materi` tetap 201, lalu server hanya mencatat "Notifikasi gagal dikirim (TELEGRAM_API). Proses aplikasi tetap berjalan."

## 9. Analisis dan Kendala

- **Kegagalan Telegram tidak boleh mengganggu aplikasi.** Karena itu notifikasi tidak ditunggu dan semua error ditangkap di dalam `telegram.service`. Konsekuensinya, jika Telegram gagal, notifikasi **hilang** (tidak ada antrean ulang). Untuk aplikasi ini hal itu dapat diterima karena notifikasi hanya pemberitahuan. Untuk kebutuhan yang tidak boleh kehilangan pesan, perlu antrean dengan percobaan ulang.
- **Satu proses polling per token.** Telegram hanya mengizinkan satu `getUpdates` aktif per token. Jika `npm run bot` dijalankan dua kali, proses kedua mendapat 409 dan berhenti dengan pesan jelas, bukan saling merebut pesan.
- **Bot terpisah dari server web.** Bot berjalan sebagai proses sendiri (`npm run bot`) supaya `nodemon` yang memulai ulang server web tidak ikut menggandakan polling. Konsekuensinya ada dua terminal yang harus dijalankan.
- **Hak akses.** Pembatasan admin memakai Chat ID di `TELEGRAM_CHAT_ID`. Ini cukup untuk satu admin, tetapi belum mendukung beberapa admin atau pengaitan ke akun admin di database.
- **Token salah dijawab 404, bukan 401.** Saat pengujian dengan token asal-asalan, Telegram menjawab 404 dan log mencatat `TELEGRAM_API` (kode umum). Untuk token yang salah format atau tidak dikenal, Telegram memakai 404, sedangkan token yang dicabut memakai 401. Keduanya sekarang dipetakan ke `TELEGRAM_AUTH`, sehingga bot yang dijalankan dengan token salah berhenti dengan pesan "Token ditolak Telegram" dan tidak mengulang polling terus-menerus. Perbaikan ini ditambahkan setelah pengujian dan sudah punya tes.
- **Tidak ada penyuntikan markup.** Teks dikirim tanpa `parse_mode`, jadi judul materi dari pengguna tidak dapat memformat atau merusak pesan.
- **Username bot.** Saat membuat bot, `Sumai_bot` ditolak karena sudah dipakai, dan `Sumaix-bot` ditolak karena username Telegram hanya boleh huruf, angka, dan garis bawah (tanda hubung tidak boleh). Username diganti menjadi `Lecturesum_bot`.
