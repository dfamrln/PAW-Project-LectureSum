# Diagram Struktural (Structural) – LectureSum

Diagram di bawah ini menggambarkan **struktur** aplikasi LectureSum. Urutannya mengikuti kelompok Structure Diagram
pada UML: Class, Object, Component, lalu Deployment. Package dan ER dijadikan lampiran karena bukan bagian dari empat
diagram utama. Aplikasi memakai Node.js, Express 5, EJS, Sequelize, dan PostgreSQL. Ringkasan dokumen dibuat oleh
model `openai/gpt-oss-20b` lewat Groq.

Karena kodenya berbentuk modul (CommonJS) dan bukan kelas JavaScript, tiap modul digambar sebagai kelas
dengan stereotipe `<<module>>`, `<<controller>>`, `<<middleware>>`, dan seterusnya.

| No | Diagram | Pertanyaan yang dijawab |
|----|---------|-------------------------|
| 1.1 | Class (1.1a sampai 1.1e) | Modul dan kelas apa saja, dan siapa memakai siapa? |
| 1.2 | Object | Seperti apa contoh isi data sebenarnya? |
| 1.3 | Component | Komponen apa yang dilewati satu permintaan? |
| 1.4 | Deployment | Di mana tiap bagian berjalan? |
| A | Package (lampiran) | Bagaimana folder proyek disusun? |
| B | ER (lampiran) | Bagaimana struktur tabel di PostgreSQL? |

**Cara membaca Class diagram.** Satu diagram yang memuat semua modul terlalu padat, jadi dipecah menjadi
lima menurut lapisannya, dari pintu masuk sampai layanan AI. Panah putus-putus berarti "memakai". Modul chat
(`chatRoutes`, `chatController`, `validateChatInput`) sudah ada tetapi **belum dipasang di `app.js`**,
jadi ditandai "tidak aktif".

---

## 1.1 Class diagram

### 1.1a. Class diagram – pintu masuk (`app.js`)

`app.js` memasang middleware global lebih dulu, baru router. Angka di tiap kelas menunjukkan urutan
pemasangannya di `app.js`.

```mermaid
classDiagram
    direction LR

    class App {
        <<entry>>
        +PORT
        +listen()
        +sync_alter()
    }

    class SecurityHeaders {
        <<middleware, urutan 1>>
        CSP nonce per request
        nosniff, X-Frame-Options
        Referrer-Policy
    }
    class UploadAccess {
        <<middleware, urutan 3>>
        hanya untuk /uploads
        pemilik atau admin saja, selain itu 404
    }
    class Logger {
        <<middleware, urutan 5>>
        +logger()
    }
    class Session {
        <<middleware, urutan 6>>
        cookie lecturesum.sid
        httpOnly, SameSite Lax, 8 jam
        SESSION_SECRET wajib
    }
    class Auth {
        <<middleware, urutan 6>>
        +loadUser()
        +requireLogin(mode)
        +requireAdmin()
    }
    class Csrf {
        <<middleware, urutan 6>>
        +attachCsrf()
        +csrfProtect()
    }
    class ErrorHandler {
        <<middleware, urutan 8>>
        400 upload dan JSON
        413 terlalu besar
        500 pesan umum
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

    App ..> SecurityHeaders
    App ..> UploadAccess
    App ..> Logger
    App ..> Session
    App ..> Auth
    App ..> Csrf
    App ..> ApiRoutes : urutan 7
    App ..> AuthRoutes : urutan 7
    App ..> AdminRoutes : urutan 7
    App ..> ViewRoutes : urutan 7
    App ..> ErrorHandler
```

Urutan 2 adalah `express.json` dan `urlencoded` (batas 100 KB), urutan 4 adalah `express.static`.
Garis ke `Session`, `Auth`, dan `Csrf` berarti ketiganya dipasang sekaligus untuk semua rute di bawahnya.

---

### 1.1b. Class diagram – router, middleware rute, dan controller

Tiap router memilih middleware khusus rutenya, lalu meneruskan permintaan ke satu controller.

```mermaid
classDiagram
    direction LR

    class ApiRoutes {
        <<router>>
        GET /status (publik)
        GET /csrf (publik)
        GET /materi
        GET /materi/:id
        POST /materi
        PUT /materi/:id
        DELETE /materi/:id
    }
    class ViewRoutes {
        <<router>>
        GET /
        GET /form
        GET /materi/:id
    }
    class AuthRoutes {
        <<router>>
        GET dan POST /login
        GET dan POST /register
        POST /logout
    }
    class AdminRoutes {
        <<router>>
        GET /admin
        GET /admin/materi
        POST /admin/pengguna/:id/aktif
        POST /admin/pengguna/:id/role
        POST /admin/materi/:id/hapus
        POST /admin/materi/:id/pemilik
    }
    class ChatRoutes {
        <<router, tidak aktif>>
        POST /chat
    }

    class Auth {
        <<middleware>>
        +requireLogin(mode)
        +requireAdmin()
    }
    class Upload {
        <<middleware, multer>>
        PDF dan TXT saja
        maksimal 10 MB
    }
    class ValidateMateri {
        <<middleware>>
        +validateMateri(partial)
    }
    class ValidateId {
        <<middleware>>
        +validateIdParam(mode)
    }
    class ValidateChatInput {
        <<middleware, tidak aktif>>
    }

    class ApiController {
        <<controller>>
        +getStatus()
        +getMateri()
        +getMateriById()
        +createMateri()
        +updateMateri()
        +deleteMateri()
    }
    class ViewController {
        <<controller>>
        +renderDashboard()
        +renderForm()
        +renderDetail()
    }
    class AuthController {
        <<controller>>
        +renderLogin()
        +renderRegister()
        +login()
        +register()
        +logout()
    }
    class AdminController {
        <<controller>>
        +renderDashboard()
        +renderMateri()
        +setAktif()
        +setRole()
        +hapusMateri()
        +setPemilik()
    }
    class ChatController {
        <<controller, tidak aktif>>
        +processChat()
    }

    ApiRoutes ..> Auth
    ApiRoutes ..> Upload
    ApiRoutes ..> ValidateMateri
    ApiRoutes ..> ValidateId
    ApiRoutes ..> ApiController
    ViewRoutes ..> Auth
    ViewRoutes ..> ValidateId
    ViewRoutes ..> ViewController
    AuthRoutes ..> AuthController
    AdminRoutes ..> Auth
    AdminRoutes ..> AdminController
    ChatRoutes ..> ValidateChatInput
    ChatRoutes ..> ChatController
```

---

### 1.1c. Class diagram – controller, service, dan utilitas

Controller tidak mengakses database langsung untuk urusan akun dan warna, tetapi lewat service.
Panah ke model data ada di 1.1d, dan panah ke `GeminiService` dijelaskan lebih rinci di 1.1e.

```mermaid
classDiagram
    direction LR

    class ApiController {
        <<controller>>
    }
    class ViewController {
        <<controller>>
    }
    class AuthController {
        <<controller>>
    }
    class ChatController {
        <<controller, tidak aktif>>
    }

    class GeminiService {
        <<service, Groq>>
        +summarizeDocument(text)
    }
    class WarnaService {
        <<service>>
        +warnaKursus(nama, userId)
        +setWarnaKursus(nama, warna, userId, trx)
    }
    class AuthService {
        <<service>>
        +registerUser()
        +authenticate()
        +ensureAdmin()
    }

    class Sanitize {
        <<utils>>
        +stripHtml()
        +sanitizeText()
        +escapeLike()
        +normalizeSearch()
        +buildSearchWhere()
        +isValidId()
    }
    class Warna {
        <<utils>>
        +WARNA_VALID
        +warnaOtomatis()
        +warnaKelompok()
    }
    class Helpers {
        <<utils>>
        +formatAiSummary()
    }
    class Akses {
        <<utils>>
        +milikPengguna()
    }
    class AuthInput {
        <<utils>>
        +cekRegister()
        +cekLogin()
    }
    class LoginLimiter {
        <<utils>>
        +isBlocked()
        +recordFailure()
        +clear()
    }
    class Password {
        <<utils>>
        +hashPassword()
        +verifyPassword()
        +dummyVerify()
    }

    ApiController ..> GeminiService
    ApiController ..> WarnaService
    ApiController ..> Sanitize
    ApiController ..> Helpers
    ApiController ..> Akses
    ViewController ..> Sanitize
    ViewController ..> Warna
    ViewController ..> Akses
    AuthController ..> AuthService
    AuthController ..> AuthInput
    AuthController ..> LoginLimiter
    ChatController ..> GeminiService
    AuthService ..> Password
    WarnaService ..> Warna
```

`AdminController` hanya memakai model `User` dan `Materi`, jadi tidak muncul di sini (lihat 1.1d).

---

### 1.1d. Class diagram – model data

Garis tebal `Materi → User` adalah relasi kepemilikan (`materi.user_id`, `ON DELETE SET NULL`).
Panah putus-putus menunjukkan siapa yang membaca atau menulis tiap model.

```mermaid
classDiagram
    direction LR

    class User {
        <<model Sequelize>>
        +Integer id
        +String nama
        +String email
        +String password_hash
        +String role
        +Boolean aktif
        +Date createdAt
        +Date updatedAt
    }
    class Materi {
        <<model Sequelize>>
        +Integer id
        +Integer user_id
        +String judul
        +String mata_kuliah
        +Integer pertemuan
        +String status
        +String file_dokumen
        +String nama_file_asli
        +Text ringkasan
        +String warna
        +Date createdAt
        +Date updatedAt
    }
    class AppConfig {
        <<config>>
        +sequelize
    }

    class ApiController {
        <<controller>>
    }
    class ViewController {
        <<controller>>
    }
    class AdminController {
        <<controller>>
    }
    class AuthService {
        <<service>>
    }
    class WarnaService {
        <<service>>
    }
    class Auth {
        <<middleware>>
        +loadUser()
    }
    class UploadAccess {
        <<middleware>>
    }
    class SeedAdmin {
        <<script>>
        npm run seed:admin
    }

    Materi "many" --> "0..1" User : pemilik

    ApiController ..> Materi
    ViewController ..> Materi
    AdminController ..> Materi
    AdminController ..> User
    WarnaService ..> Materi
    UploadAccess ..> Materi
    AuthService ..> User
    Auth ..> User
    SeedAdmin ..> AuthService
    SeedAdmin ..> AppConfig
    ApiController ..> AppConfig : transaksi
    User ..> AppConfig
    Materi ..> AppConfig
```

---

### 1.1e. Class diagram – ringkasan AI

Bagian ini berubah di Week 13: `gemini.service` tidak lagi membuat klien saat dimuat (aplikasi tidak crash tanpa
kunci), semua kegagalan dibungkus `AiError`, dan prompt memuat guardrail. Controller menangkap `AiError`, menghapus file
yang baru diunggah, lalu membalas dengan pesan dan status yang sesuai.

```mermaid
classDiagram
    direction LR

    class ApiController {
        <<controller>>
        -extractPDFText()
        +createMateri()
        +updateMateri()
    }
    class GeminiService {
        <<service, Groq>>
        +MODEL openai/gpt-oss-20b
        +MIN_TEXT_LENGTH 50
        +summarizeDocument(text)
        +summarizeDocumentDetailed(text)
        -ambilKlien()
        -petakanError()
        -bungkusDokumen()
    }
    class AiError {
        <<error>>
        +code
        +publicMessage
        +httpStatus
    }
    class Guardrail {
        <<prompt sistem>>
        isi dokumen adalah data, bukan perintah
        tidak membocorkan instruksi
        tidak mengarang fakta
        BUKAN_MATERI atau TIDAK_JELAS
        suhu 0,2
    }
    class GroqAPI {
        <<layanan luar>>
        timeout 60 detik
        tanpa percobaan ulang
        alamat dari GROQ_BASE_URL
    }

    ApiController ..> GeminiService : summarizeDocument
    ApiController ..> AiError : menangkap
    GeminiService ..> AiError : melempar
    GeminiService ..> Guardrail : memuat
    GeminiService ..> GroqAPI : chat.completions
```

Kode `AiError` dan arti tiap kode:

| Kode | Status | Penyebab |
|---|---|---|
| `AI_NOT_CONFIGURED` | 503 | `GROQ_API_KEY` kosong |
| `AI_AUTH` | 503 | Kunci ditolak Groq (401 atau 403) |
| `AI_QUOTA` | 429 | Kuota atau batas laju habis |
| `AI_TIMEOUT` | 504 | Tidak menjawab dalam 60 detik |
| `AI_UNAVAILABLE` | 502 | Groq gangguan atau jaringan putus |
| `AI_EMPTY_RESPONSE` | 502 | Jawaban kosong |
| `AI_TEXT_TOO_SHORT` | 422 | Teks PDF kurang dari 50 karakter (misalnya hasil scan) |
| `AI_REJECTED_NOT_MATERIAL` | 422 | Guardrail: bukan materi kuliah |
| `AI_REJECTED_UNCLEAR` | 422 | Guardrail: isi terlalu samar |

---

## 1.2 Object diagram – contoh data nyata

Object diagram menunjukkan **contoh isi** (instansi) dari kelas `User` dan `Materi` pada satu saat, untuk memeriksa
bahwa relasi di Class diagram 1.1d masuk akal. Contoh: mahasiswa Budi punya dua materi Basis Data. Kedua materi memakai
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
(tanpa server dan tanpa database), dan skrip evaluasi AI memanggil `gemini.service` langsung.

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
        SV["services: gemini.service, warna.service, auth.service"]
        UT["utils: sanitize, warna, helpers, password, loginLimiter, authInput, akses"]
        MD["models: User, Materi (Sequelize)"]
        EH["errorHandler (dipasang terakhir)"]
    end

    DB[("PostgreSQL: lecturesum_db")]
    FS[["Folder public/uploads/docs"]]
    GROQ{{"Groq API: model openai/gpt-oss-20b"}}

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
    CT -. "error" .-> EH
    TES -. "memanggil app, database dan AI dipalsukan" .-> PIPE
    EVAL -. "memanggil gemini.service" .-> SV
```

---

## 1.4 Deployment diagram

Tempat tiap bagian berjalan saat pengembangan di laptop. Sesi login disimpan di memori proses Node.js, jadi semua
pengguna harus login ulang setelah server dihidupkan ulang. Tes berjalan di Node.js yang sama dan tidak memerlukan
PostgreSQL maupun internet. Evaluasi AI (`npm run eval:ai`) butuh internet dan kunci Groq.

```mermaid
flowchart LR
    subgraph LAPTOP["Laptop pengembang (Windows)"]
        subgraph BROWSER["Browser (Brave atau Chrome)"]
            UI["Halaman LectureSum"]
        end

        subgraph NODE["Proses Node.js (npm start)"]
            EXP["Express 5, port 5173 (variabel PORT)"]
            ORM["Sequelize dan pg"]
            ENV[".env: DB_*, GROQ_API_KEY, SESSION_SECRET, ADMIN_*, GROQ_BASE_URL (opsional)"]
            MEM[("Sesi login di memori (hilang saat restart)")]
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
    end

    UI -- "HTTP localhost:5173" --> EXP
    EXP --> ORM
    ORM -- "TCP 5432" --> DBX
    EXP -- "baca dan tulis file" --> DISK
    EXP -- "HTTPS, hanya untuk PDF" --> GROQ
    EVALP -- "HTTPS" --> GROQ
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
    SV["services/<br/>gemini.service, warna.service, auth.service"]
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
        SC["scripts/<br/>seed-admin.js"]
        TS["tests/<br/>unit, integration, setup, fixtures"]
        TG["tugas/<br/>laporan minggu 11 sampai 13, demo SQL injection<br/>eval/: skrip evaluasi AI, server Groq tiruan, PDF sampel"]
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
