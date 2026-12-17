# Diagram Struktural (Structural) – LectureSum

Diagram di bawah ini menggambarkan **struktur** aplikasi LectureSum. Urutannya mengikuti kelompok Structure Diagram
pada UML: Class, Object, Component, lalu Deployment. Package dan ER dijadikan lampiran karena bukan bagian dari empat
diagram utama. Aplikasi memakai Node.js, Express 5, EJS, Sequelize, dan PostgreSQL. Ringkasan dokumen dibuat oleh
model `openai/gpt-oss-20b` lewat Groq.

| No | Diagram | Pertanyaan yang dijawab |
|----|---------|-------------------------|
| 1.1 | Class | Modul apa saja, dan siapa memakai siapa? |
| 1.2 | Object | Seperti apa contoh isi data sebenarnya? |
| 1.3 | Component | Komponen apa yang dilewati satu permintaan? |
| 1.4 | Deployment | Di mana tiap bagian berjalan? |
| A | Package (lampiran) | Bagaimana folder proyek disusun? |
| B | ER (lampiran) | Bagaimana struktur tabel di PostgreSQL? |

---

## 1.1 Class diagram

Satu diagram untuk seluruh aplikasi. Kodenya berbentuk modul (CommonJS), bukan kelas JavaScript, jadi tiap modul
digambar sebagai kelas dengan stereotipe seperti `<<controller>>` dan `<<service>>`. Isi kotak mengikuti notasi UML:

- **Atribut**: `visibilitas nama: Tipe`, misalnya `+nama: String`.
- **Method**: `visibilitas nama(parameter: Tipe) TipeKembalian`, misalnya `+authenticate(email: String, password: String) HasilLogin`.
- Visibilitas `+` berarti diekspor (publik). Semua method service dan controller bersifat `async`, jadi
  nilai kembaliannya sebenarnya `Promise` dari tipe yang tertulis.
- `Handler` berarti fungsi middleware Express `(req, res, next)`. Semua method controller bertanda `(req, res)`.
- Kotak tanpa isi (`App`, `Groq`, `TelegramAPI`) tidak punya field atau method yang dipakai kode lain.
- Daftar rute router **tidak** digambar di dalam kotak, karena rute bukan atribut maupun method. Daftarnya ada di tabel di bawah diagram.

Setiap garis diberi **kata kerja** supaya dibaca seperti kalimat ("ApiController meminta ringkasan ke GeminiService").
Garis asosiasi memakai nama peran dan multiplisitas.

```mermaid
classDiagram
    direction TB

    class App {
        <<app.js>>
    }
    class MiddlewareGlobal {
        <<middleware>>
        +securityHeaders() Handler
        +logger() Handler
        +session() Handler
        +loadUser() Handler
        +attachCsrf() Handler
        +csrfProtect() Handler
        +uploadAccess() Handler
        +errorHandler(err: Error, req, res, next) void
    }
    class ApiRoutes {
        <<router /api>>
    }
    class AuthRoutes {
        <<router />>
    }
    class AdminRoutes {
        <<router /admin>>
    }
    class ViewRoutes {
        <<router />>
    }
    class MiddlewareRute {
        <<middleware>>
        +requireLogin() Handler
        +requireAdmin() Handler
        +upload() Handler
        +validateMateri() Handler
        +validateId() Handler
    }
    class ApiController {
        <<controller>>
        +getStatus(req, res) void
        +getMateri(req, res) void
        +getMateriById(req, res) void
        +createMateri(req, res) void
        +updateMateri(req, res) void
        +deleteMateri(req, res) void
    }
    class AuthController {
        <<controller>>
        +renderLogin(req, res) void
        +renderRegister(req, res) void
        +login(req, res) void
        +register(req, res) void
        +logout(req, res) void
    }
    class AdminController {
        <<controller>>
        +renderDashboard(req, res) void
        +renderMateri(req, res) void
        +setAktif(req, res) void
        +setRole(req, res) void
        +hapusMateri(req, res) void
        +setPemilik(req, res) void
    }
    class ViewController {
        <<controller>>
        +renderDashboard(req, res) void
        +renderForm(req, res) void
        +renderDetail(req, res) void
    }
    class AuthService {
        <<service>>
        +registerUser(data: DataAkun) HasilAkun
        +authenticate(email: String, password: String) HasilAkun
        +ensureAdmin(data: DataAkun) HasilAdmin
    }
    class WarnaService {
        <<service>>
        +warnaKursus(nama: String, userId: Integer) String
        +setWarnaKursus(nama: String, warna: String, userId: Integer, transaction: Transaction) void
    }
    class GeminiService {
        <<service>>
        +MODEL: String
        +MIN_TEXT_LENGTH: Integer
        +summarizeDocument(text: String) String
        +summarizeDocumentDetailed(text: String) HasilRingkasan
    }
    class StatistikService {
        <<service>>
        +ambilStatistik() Statistik
        +susunRingkasan(users: User[], statistik: Statistik) Ringkasan
        +ambilRingkasan() Ringkasan
        +materiTerbaru(batas: Integer) Materi[]
    }
    class TelegramService {
        <<service>>
        +BATAS_PESAN: Integer
        +terkonfigurasi() Boolean
        +panggilApi(metode: String, payload: Object) Object
        +kirimPesan(chatId: String, teks: String) Object
        +kirimKeAdmin(teks: String) HasilKirim
        +notifMateriBaru(data: Object) HasilKirim
        +notifPenggunaBaru(pengguna: User) HasilKirim
    }
    class TelegramBot {
        <<service, proses terpisah>>
        +BANTUAN: String
        +diizinkan(chatId: String) Boolean
        +susunBalasan(update: Object) Balasan
        +prosesUpdate(update: Object) Balasan
        +mulaiPolling(opsi: Object) KendaliPolling
    }
    class Error {
        <<bawaan JavaScript>>
        +message: String
    }
    class AiError {
        <<turunan Error>>
        +code: String
        +publicMessage: String
        +httpStatus: Integer
    }
    class TelegramError {
        <<turunan Error>>
        +code: String
        +status: Integer
    }
    class User {
        <<model>>
        +id: Integer
        +nama: String
        +email: String
        +password_hash: String
        +role: String
        +aktif: Boolean
    }
    class Materi {
        <<model>>
        +id: Integer
        +user_id: Integer
        +judul: String
        +mata_kuliah: String
        +pertemuan: Integer
        +status: String
        +file_dokumen: String
        +nama_file_asli: String
        +ringkasan: String
        +warna: String
    }
    class Database {
        <<Sequelize PostgreSQL>>
    }
    class Groq {
        <<layanan luar>>
    }
    class TelegramAPI {
        <<layanan luar>>
    }

    App ..> MiddlewareGlobal : memasang lebih dulu
    App ..> ApiRoutes : memasang di /api
    App ..> AuthRoutes : memasang
    App ..> AdminRoutes : memasang di /admin
    App ..> ViewRoutes : memasang

    ApiRoutes ..> MiddlewareRute : memakai
    AdminRoutes ..> MiddlewareRute : memakai
    ViewRoutes ..> MiddlewareRute : memakai
    ApiRoutes ..> ApiController : meneruskan ke
    AuthRoutes ..> AuthController : meneruskan ke
    AdminRoutes ..> AdminController : meneruskan ke
    ViewRoutes ..> ViewController : meneruskan ke

    ApiController ..> GeminiService : meminta ringkasan
    ApiController ..> WarnaService : menentukan warna
    ApiController ..> TelegramService : memberi tahu admin
    AuthController ..> AuthService : memeriksa login
    AuthController ..> TelegramService : memberi tahu admin
    AdminController ..> StatistikService : mengambil statistik
    TelegramBot ..> StatistikService : mengambil statistik
    TelegramBot ..> TelegramService : mengirim balasan

    ApiController ..> Materi : membaca dan menulis
    ViewController ..> Materi : membaca
    AdminController ..> Materi : memoderasi
    AdminController ..> User : mengelola
    AuthService ..> User : mencari akun
    WarnaService ..> Materi : menyamakan warna
    StatistikService ..> User : menghitung
    StatistikService ..> Materi : menghitung
    MiddlewareGlobal ..> User : memuat pengguna
    MiddlewareGlobal ..> Materi : mengecek pemilik file

    GeminiService ..> Groq : memanggil API
    GeminiService ..> AiError : melempar
    TelegramService ..> TelegramAPI : memanggil API
    TelegramService ..> TelegramError : melempar
    Error <|-- AiError : turunan dari
    Error <|-- TelegramError : turunan dari

    User "0..1" <-- "*" Materi : pemilik / materi
    User ..> Database : tersimpan di
    Materi ..> Database : tersimpan di
```

**Rute yang dilayani tiap router** (bukan atribut, jadi tidak ada di dalam kotak):

| Router | Rute |
|---|---|
| `ApiRoutes` (`/api`) | `GET /status`, `GET /csrf`, `GET /materi`, `GET /materi/:id`, `POST /materi`, `PUT /materi/:id`, `DELETE /materi/:id` |
| `AuthRoutes` (`/`) | `GET` dan `POST /login`, `GET` dan `POST /register`, `POST /logout` |
| `AdminRoutes` (`/admin`) | `GET /`, `GET /materi`, `POST /pengguna/:id/aktif`, `POST /pengguna/:id/role`, `POST /materi/:id/hapus`, `POST /materi/:id/pemilik` |
| `ViewRoutes` (`/`) | `GET /`, `GET /form`, `GET /materi/:id` |

**Arti garis** (notasi UML standar). Hanya tiga jenis yang benar-benar ada di kode:

| Garis | Nama UML | Dipakai untuk |
|---|---|---|
| Putus-putus, panah terbuka | Dependency | Satu modul memanggil atau me-`require` modul lain. Contoh: `ApiController` memanggil `GeminiService`. |
| Garis penuh, panah terbuka, multiplisitas `*` dan `0..1`, nama peran | Navigable association | `Materi` punya kolom `user_id` yang menunjuk ke `User`. Satu `User` boleh punya banyak `Materi` (peran `materi`), dan sebuah `Materi` punya paling banyak satu pemilik (peran `pemilik`, boleh kosong). |
| Garis penuh, segitiga kosong | Inheritance | `AiError` dan `TelegramError` adalah turunan `Error` bawaan JavaScript (`extends Error`). |

Aggregation, composition, dan realization **tidak digambar** karena tidak ada di kode: tidak ada `interface`, dan
materi tidak ikut terhapus saat pengguna dihapus (`ON DELETE SET NULL`), jadi hubungannya bukan komposisi.

**Tipe yang disederhanakan.** `Handler`, `DataAkun`, `HasilAkun`, `HasilAdmin`, `HasilRingkasan`, `Statistik`,
`Ringkasan`, `HasilKirim`, `Balasan`, dan `KendaliPolling` adalah objek biasa (`{ ok, ... }` dan sejenisnya), bukan kelas.
Isinya, misalnya `HasilAkun = { ok: Boolean, user?: User, reason?: String }`,
`HasilKirim = { ok: Boolean, reason?: String }`, `Balasan = { chatId, teks } | null`, dan
`KendaliPolling = { selesai: Promise, berhenti: Function }`.

**Yang diringkas supaya terbaca.**
- `MiddlewareGlobal` mewakili middleware yang dipasang di `app.js`. `MiddlewareRute` mewakili middleware yang dipasang per rute.
- Modul utilitas (`sanitize`, `warna`, `akses`, `helpers`, `password`, `authInput`, `loginLimiter`) dipakai oleh controller, service, dan middleware, tetapi garisnya tidak digambar karena akan menutupi diagram.
- Modul chat (`chatRoutes`, `chatController`, `validateChatInput`) sudah ada tetapi **belum dipasang di `app.js`**, jadi tidak digambar.
- `AuthController` juga membuat sesi lewat middleware `session`, dan semua model terhubung ke database lewat `config/appConfig`. Hubungan pertama tidak digambar, yang kedua diwakili oleh kotak `Database`.
- `TelegramBot` dijalankan oleh `scripts/telegram-bot.js` (`npm run bot`) sebagai **proses terpisah** dari `npm start`. Skrip itu hanya memulai polling, jadi tidak digambar sebagai kelas.

`GeminiService` melempar `AiError` dengan salah satu kode berikut:

| Kode | Status | Penyebab |
|---|---|---|
| `AI_NOT_CONFIGURED` | 503 | Kunci API belum diisi di server |
| `AI_AUTH` | 503 | Layanan AI menolak kunci API |
| `AI_QUOTA` | 429 | Kuota atau batas penggunaan habis |
| `AI_TIMEOUT` | 504 | Layanan AI terlalu lama menjawab |
| `AI_UNAVAILABLE` | 502 | Layanan AI tidak dapat dihubungi |
| `AI_EMPTY_RESPONSE` | 502 | Layanan AI tidak mengembalikan ringkasan |
| `AI_TEXT_TOO_SHORT` | 422 | Teks di PDF terlalu sedikit (misalnya PDF hasil scan) |
| `AI_REJECTED_NOT_MATERIAL` | 422 | Dokumen bukan materi perkuliahan |
| `AI_REJECTED_UNCLEAR` | 422 | Isi dokumen terlalu samar atau tidak lengkap |

---

## 1.2 Object diagram – contoh data nyata

Object diagram menunjukkan **contoh isi** (instansi) dari kelas `User` dan `Materi` pada satu saat, untuk memeriksa
bahwa relasi di Class diagram 1.1 masuk akal. Contoh: mahasiswa Budi punya dua materi Basis Data. Kedua materi memakai
warna yang sama karena warna disamakan per mata kuliah per pengguna. `m3` adalah materi lama dari sebelum ada login:
`user_id` masih kosong, jadi hanya terlihat di halaman admin sampai admin menetapkan pemiliknya (`admin1` di bawah).
Nilai `role`, `status`, dan `warna` memakai nilai yang benar-benar diterima aplikasi.

```mermaid
classDiagram
    direction LR

    class budi["budi : User"] {
        id = 7
        nama = "Budi Santoso"
        email = "budi@kampus.ac.id"
        role = "mahasiswa"
        aktif = true
    }
    class m1["m1 : Materi"] {
        id = 21
        user_id = 7
        judul = "Normalisasi Basis Data"
        mata_kuliah = "Basis Data"
        pertemuan = 4
        status = "Sedang dipelajari"
        file_dokumen = "docs/1765.pdf"
        ringkasan = "teks hasil Groq"
        warna = "biru"
    }
    class m2["m2 : Materi"] {
        id = 22
        user_id = 7
        judul = "Join dan Subquery"
        mata_kuliah = "Basis Data"
        pertemuan = 5
        status = "Belum dipelajari"
        file_dokumen = null
        ringkasan = null
        warna = "biru"
    }

    class admin1["admin1 : User"] {
        id = 1
        nama = "Admin"
        email = "admin@kampus.ac.id"
        role = "admin"
        aktif = true
    }
    class m3["m3 : Materi"] {
        id = 3
        user_id = null
        judul = "Pengantar Jaringan"
        mata_kuliah = "Jaringan Komputer"
        pertemuan = 1
        status = "Sudah Dipelajari"
        warna = null
    }

    m1 --> budi : milik
    m2 --> budi : milik
    m3 .. admin1 : belum punya pemilik
```

---

## 1.3 Component diagram – jalur satu permintaan

Dibaca dari atas ke bawah. Kotak middleware berisi urutan sebenarnya di `app.js`. Lapisan tes memakai `app` langsung
(tanpa server dan tanpa database), dan skrip evaluasi AI memanggil `gemini.service` langsung. Bot Telegram berjalan sebagai proses
terpisah yang memakai `statistik.service` dan `telegram.service` yang sama dengan aplikasi web (tidak ada kode yang digandakan).

```mermaid
flowchart TB
    subgraph KLIEN["Browser"]
        VIEW["Halaman EJS: index, form, detail, login, register, admin"]
        ASET["Aset statis: dashboard.css, theme.js, font"]
    end

    subgraph SERVER["Server Node.js dan Express 5"]
        direction TB
        PIPE["Middleware global, berurutan:<br/>securityHeaders, express.json dan urlencoded (100 KB),<br/>penjaga /uploads, express.static, logger,<br/>session, loadUser, attachCsrf, csrfProtect"]
        RT["routes: apiRoutes, viewRoutes, authRoutes, adminRoutes"]
        MWR["Middleware rute: requireLogin, upload, validateMateri, validateId"]
        CT["controllers: apiController, viewController, authController, adminController"]
        SV["services: gemini.service, warna.service, auth.service,<br/>statistik.service, telegram.service"]
        UT["utils: sanitize, warna, helpers, password, loginLimiter, authInput, akses"]
        MD["models: User, Materi (Sequelize)"]
        EH["errorHandler (dipasang terakhir)"]
    end

    DB[("PostgreSQL: lecturesum_db")]
    FS[["Folder public/uploads/docs"]]
    GROQ{{"Groq API: model openai/gpt-oss-20b"}}
    TGAPI{{"Telegram Bot API"}}

    subgraph BOTP["Proses bot (npm run bot)"]
        BOT["telegramBot: Long Polling, perintah /start /bantuan /statistik /materi"]
    end

    subgraph UJI["Pengujian"]
        TES["tests/unit dan tests/integration (Vitest, Supertest)"]
        EVAL["tugas/eval: npm run eval:ai"]
    end

    VIEW -- "HTTP" --> PIPE
    ASET -- "HTTP" --> PIPE
    PIPE --> RT
    RT --> MWR
    MWR --> CT
    CT --> UT
    CT --> SV
    CT --> MD
    SV --> MD
    MD --> DB
    MWR -- "simpan file" --> FS
    PIPE -- "penjaga /uploads: baca file" --> FS
    SV -- "HTTPS, hanya untuk PDF" --> GROQ
    SV -- "HTTPS: notifikasi admin, tidak menghentikan proses jika gagal" --> TGAPI
    BOT -- "getUpdates dan sendMessage" --> TGAPI
    BOT --> SV
    CT -. "error" .-> EH
    TES -. "memanggil app, database dan AI dipalsukan" .-> PIPE
    EVAL -. "memanggil gemini.service" .-> SV
```

---

## 1.4 Deployment diagram

Tempat tiap bagian berjalan saat pengembangan di laptop. Sesi login disimpan di memori proses Node.js, jadi semua
pengguna harus login ulang setelah server dihidupkan ulang. Tes berjalan di Node.js yang sama dan tidak memerlukan
PostgreSQL maupun internet. Evaluasi AI (`npm run eval:ai`) butuh internet dan kunci Groq. Bot Telegram (`npm run bot`) berjalan di terminal terpisah, butuh internet dan token bot, dan hanya satu proses bot yang boleh aktif untuk satu token.

```mermaid
flowchart LR
    subgraph LAPTOP["Laptop pengembang (Windows)"]
        subgraph BROWSER["Browser (Brave atau Chrome)"]
            UI["Halaman LectureSum"]
        end

        subgraph NODE["Proses Node.js (npm start)"]
            EXP["Express 5, port 5173 (variabel PORT)"]
            ORM["Sequelize dan pg"]
            ENV[".env: DB_*, GROQ_API_KEY, SESSION_SECRET, ADMIN_*, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, GROQ_BASE_URL (opsional)"]
            MEM[("Sesi login di memori (hilang saat restart)")]
        end

        subgraph BOTN["Proses Node.js kedua (npm run bot)"]
            BOTX["Long Polling ke Telegram, membaca database lewat Sequelize"]
        end

        subgraph PGSRV["PostgreSQL lokal"]
            DBX[("lecturesum_db, tabel users dan materi")]
        end

        DISK[["public/uploads/docs (PDF dan TXT)"]]

        subgraph SKRIP["Proses sekali jalan"]
            SEEDP["npm run seed:admin: membuat akun admin pertama"]
            EVALP["npm run eval:ai: uji input, latency, konsistensi"]
            FAKE["node tugas/eval/fake-groq.js: server Groq tiruan, port 5199 (hanya uji error)"]
        end

        subgraph VT["Proses Vitest (npm test)"]
            TST["Supertest memanggil app, env dan database palsu"]
        end
    end

    subgraph CLOUD["Internet"]
        GROQ{{"api.groq.com: model openai/gpt-oss-20b"}}
        TG{{"api.telegram.org: Bot API"}}
    end

    UI -- "HTTP localhost:5173" --> EXP
    EXP --> ORM
    ORM -- "TCP 5432" --> DBX
    EXP -- "baca dan tulis file" --> DISK
    EXP -- "HTTPS, hanya untuk PDF" --> GROQ
    EVALP -- "HTTPS" --> GROQ
    EXP -- "HTTPS: notifikasi ke admin" --> TG
    BOTX -- "HTTPS: getUpdates dan sendMessage" --> TG
    BOTX -- "TCP 5432" --> DBX
    ENV -.-> BOTX
    EXP -. "GROQ_BASE_URL diarahkan ke sini saat uji error" .-> FAKE
    ENV -.-> EXP
    ENV -.-> SEEDP
    ENV -.-> EVALP
    EXP --> MEM
    SEEDP -- "INSERT users" --> DBX
    TST -. "require(app), tanpa listen" .-> EXP
```

---

## Lampiran A. Package diagram – folder proyek

Folder proyek (`Tugas akhir/`) dan arah ketergantungannya. Panah menunjuk ke folder yang dipakai.
Folder pendukung (skrip, tes, laporan) digambar terpisah, dengan panah putus-putus ke bagian yang dipakainya.

```mermaid
flowchart TB
    APP["app.js"]
    ROUTES["routes/<br/>apiRoutes, viewRoutes, authRoutes, adminRoutes<br/>chatRoutes (tidak aktif)"]
    MW["middlewares/<br/>securityHeaders, logger, errorHandler<br/>session, auth, csrf, uploadAccess<br/>upload, validateMateri, validateId<br/>validateChatInput (tidak aktif)"]
    CT["controllers/<br/>apiController, viewController<br/>authController, adminController<br/>chatController (tidak aktif)"]
    SV["services/<br/>gemini.service, warna.service, auth.service<br/>statistik.service, telegram.service, telegramBot"]
    UT["utils/<br/>sanitize, warna, helpers, password<br/>loginLimiter, authInput, akses"]
    MD["models/<br/>materiModel, userModel"]
    CF["config/<br/>appConfig (gemini.js tidak dipakai)"]
    VW["views/<br/>index, form, detail, login, register<br/>pesan, admin/, partials/"]
    PB["public/<br/>css/, js/, fonts/<br/>uploads/docs/ (tidak masuk git)"]

    APP --> ROUTES
    APP --> MW
    ROUTES --> MW
    ROUTES --> CT
    CT --> SV
    CT --> UT
    CT --> MD
    CT --> VW
    MW --> UT
    MW --> PB
    SV --> MD
    SV --> UT
    MD --> CF
    VW --> PB

    subgraph PENDUKUNG["Pendukung (di luar alur aplikasi)"]
        direction TB
        SC["scripts/<br/>seed-admin.js, telegram-bot.js"]
        TS["tests/<br/>unit, integration, setup, fixtures"]
        TG["tugas/<br/>laporan minggu 11 sampai 14, demo SQL injection<br/>eval/: skrip evaluasi AI, server Groq tiruan, PDF sampel"]
        UM["uml/<br/>diagram perilaku, struktural, struktur tes"]
    end

    SC -.-> SV
    TS -.-> APP
    TG -.-> SV
```

---

## Lampiran B. Entity relationship diagram – tabel `users` dan `materi`

Dua tabel. Setiap materi dimiliki satu pengguna lewat `materi.user_id`. Kolom itu boleh kosong: materi lama yang dibuat
sebelum ada login belum punya pemilik, hanya terlihat di halaman admin, dan admin yang menetapkan pemiliknya.
Jika akun dihapus, `user_id` materinya menjadi kosong (`ON DELETE SET NULL`), materinya tidak ikut terhapus.
Tidak ada tabel mata kuliah terpisah: mata kuliah adalah kolom teks, dan warna kartu disamakan untuk semua baris
milik pengguna yang sama dengan nama mata kuliah yang sama (tanpa membedakan kapital).

```mermaid
erDiagram
    USERS ||--o{ MATERI : "memiliki"
    USERS {
        integer id PK
        string nama "wajib, 2 sampai 80 karakter"
        string email UK "wajib, unik, huruf kecil, maksimal 120 karakter"
        string password_hash "hash scrypt, bukan password asli"
        string role "mahasiswa atau admin, bawaan mahasiswa"
        boolean aktif "bawaan true, false berarti tidak bisa masuk"
        datetime createdAt
        datetime updatedAt
    }
    MATERI {
        integer id PK
        integer user_id FK "pemilik, boleh kosong untuk materi lama"
        string judul "wajib, maksimal 150 karakter"
        string mata_kuliah "wajib, maksimal 100 karakter"
        integer pertemuan "wajib, 1 sampai 100"
        string status "Belum dipelajari, Sedang dipelajari, atau Sudah Dipelajari"
        string file_dokumen "jalur file, boleh kosong"
        string nama_file_asli "boleh kosong"
        text ringkasan "hasil AI, boleh kosong"
        string warna "salah satu dari 7 warna, kosong berarti otomatis"
        datetime createdAt
        datetime updatedAt
    }
```
